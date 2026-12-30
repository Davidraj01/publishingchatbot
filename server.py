"""Python backend for Flora: serves the site and proxies Groq calls.

Run with:  python server.py
Requires Python 3.8+ (standard library only).
"""
import http.server
import json
import os
import socketserver
import threading
import time
import urllib.request
import urllib.error
from http import HTTPStatus

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", "4173"))
HOST = os.environ.get("HOST", "127.0.0.1")
RATE_LIMIT = int(os.environ.get("RATE_LIMIT_PER_MIN", "30"))

# Load .env without a dependency.
env_path = os.path.join(ROOT, ".env")
if os.path.exists(env_path):
    with open(env_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, val = line.partition("=")
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"

MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}

# Simple in-memory rate limiter.
_rate_buckets = {}
_rate_lock = threading.Lock()


def rate_limited(ip):
    now = time.time()
    with _rate_lock:
        bucket = [t for t in _rate_buckets.get(ip, []) if now - t < 60]
        if len(bucket) >= RATE_LIMIT:
            _rate_buckets[ip] = bucket
            return True
        bucket.append(now)
        _rate_buckets[ip] = bucket
        return False


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _send(self, status, body, content_type="text/plain; charset=utf-8", extra=None):
        data = body.encode("utf-8") if isinstance(body, str) else body
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "frame-ancestors 'self' https://www.davidrajpublications.com https://davidrajpublications.com https://david-books-website-frontend.vercel.app")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Access-Control-Allow-Origin", "*")
        if extra:
            for k, v in extra.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        url = self.path.split("?")[0]
        if url == "/health":
            self._send(200, json.dumps({"status": "ok", "uptime": round(time.time() - START_TIME)}), "application/json; charset=utf-8")
            return
        if url == "/":
            url = "/index.html"
        file_path = os.path.normpath(os.path.join(ROOT, url.lstrip("/")))
        if not file_path.startswith(ROOT):
            self._send(403, "Forbidden")
            return
        if not os.path.isfile(file_path):
            self._send(404, "Not found")
            return
        ext = os.path.splitext(file_path)[1].lower()
        mime = MIME.get(ext, "application/octet-stream")
        with open(file_path, "rb") as f:
            data = f.read()
        cache = "no-cache" if ext == ".html" else "public, max-age=3600"
        self._send(200, data, mime, {"Cache-Control": cache})

    def do_POST(self):
        url = self.path.split("?")[0]
        if url != "/api/chat":
            self._send(405, json.dumps({"error": "method not allowed"}), "application/json; charset=utf-8")
            return
        ip = (self.headers.get("X-Forwarded-For") or self.client_address[0] or "").split(",")[0].strip()
        if rate_limited(ip):
            self._send(429, json.dumps({"error": "too many requests, please wait a minute"}), "application/json; charset=utf-8")
            return
        key = os.environ.get("GROQ_API_KEY")
        if not key:
            self._send(503, json.dumps({"error": "no api key"}), "application/json; charset=utf-8")
            return
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length) if length else b""
        try:
            payload = json.loads(raw.decode("utf-8") if raw else "{}")
        except Exception:
            self._send(400, json.dumps({"error": "bad json"}), "application/json; charset=utf-8")
            return
        messages = payload.get("messages") if isinstance(payload, dict) else None
        if not isinstance(messages, list):
            messages = []
        model = os.environ.get("GROQ_MODEL", "openai/gpt-oss-20b")
        body = json.dumps({
            "model": model,
            "messages": messages,
            "temperature": 0.4,
            "max_tokens": 800,
        }).encode("utf-8")
        req = urllib.request.Request(
            GROQ_URL,
            data=body,
            headers={
                "Authorization": "Bearer " + key,
                "Content-Type": "application/json",
                "User-Agent": "FloraServer/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            reply = ""
            choices = data.get("choices") if isinstance(data, dict) else None
            if isinstance(choices, list) and choices:
                msg = choices[0].get("message", {}) if isinstance(choices[0], dict) else {}
                reply = msg.get("content", "") if isinstance(msg, dict) else ""
            if not (reply or "").strip():
                self._send(502, json.dumps({"error": "empty reply"}), "application/json; charset=utf-8")
                return
            self._send(200, json.dumps({"reply": reply}), "application/json; charset=utf-8")
        except urllib.error.HTTPError as e:
            try:
                err_data = json.loads(e.read().decode("utf-8"))
                err_msg = err_data.get("error", {}).get("message", "groq error") if isinstance(err_data, dict) else "groq error"
            except Exception:
                err_msg = "groq error"
            self._send(e.code, json.dumps({"error": err_msg}), "application/json; charset=utf-8")
        except Exception as e:
            if "timed out" in str(e).lower() or "timeout" in str(e).lower():
                self._send(504, json.dumps({"error": "request timed out"}), "application/json; charset=utf-8")
            else:
                self._send(502, json.dumps({"error": "network error"}), "application/json; charset=utf-8")

    def log_message(self, format, *args):
        # Keep logs quiet.
        pass


START_TIME = time.time()

if __name__ == "__main__":
    with socketserver.ThreadingTCPServer((HOST, PORT), Handler) as httpd:
        httpd.allow_reuse_address = True
        print("Flora server (Python) running at http://{}:{}/".format(HOST, PORT))
        if not os.environ.get("GROQ_API_KEY"):
            print("No GROQ_API_KEY found. Live AI is off; the local engine will answer.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down...")
            httpd.shutdown()
