/* Small server for Flora: serves the site and proxies Groq calls. */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || '127.0.0.1';

/* Simple in-memory rate limit for the chat endpoint. */
const RATE_LIMIT = Number(process.env.RATE_LIMIT_PER_MIN) || 30;
const rateBuckets = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const bucket = rateBuckets.get(ip) || [];
  const recent = bucket.filter(function (t) { return now - t < 60000; });
  if (recent.length >= RATE_LIMIT) { rateBuckets.set(ip, recent); return true; }
  recent.push(now);
  rateBuckets.set(ip, recent);
  return false;
}
setInterval(function () {
  const now = Date.now();
  for (const [ip, times] of rateBuckets) {
    const recent = times.filter(function (t) { return now - t < 60000; });
    if (recent.length) rateBuckets.set(ip, recent); else rateBuckets.delete(ip);
  }
}, 60000).unref();

// Load .env without a dependency.
try {
  const lines = fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] == null) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
} catch (e) { /* no .env file; that is fine */ }

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'text/plain; charset=utf-8' });
  res.end(body);
}

function serveStatic(req, res) {
  let url = req.url.split('?')[0];
  if (url === '/') url = '/index.html';
  const filePath = path.join(ROOT, url);
  if (!filePath.startsWith(ROOT)) { send(res, 403, 'Forbidden'); return; }
  fs.readFile(filePath, function (err, data) {
    if (err) { send(res, 404, 'Not found'); return; }
    const ext = path.extname(filePath).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (ext === '.html') headers['Cache-Control'] = 'no-cache';
    else headers['Cache-Control'] = 'public, max-age=3600';
    res.writeHead(200, headers);
    res.end(data);
  });
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    let body = '';
    req.on('data', function (c) { body += c; if (body.length > 1e6) req.destroy(); });
    req.on('end', function () { resolve(body); });
    req.on('error', reject);
  });
}

async function handleChat(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  if (rateLimited(ip)) {
    send(res, 429, JSON.stringify({ error: 'too many requests, please wait a minute' }), 'application/json; charset=utf-8');
    return;
  }
  if (req.method !== 'POST') { send(res, 405, JSON.stringify({ error: 'method not allowed' }), 'application/json; charset=utf-8'); return; }

  const key = process.env.GROQ_API_KEY;
  if (!key) {
    send(res, 503, JSON.stringify({ error: 'no api key' }), 'application/json; charset=utf-8');
    return;
  }

  let payload;
  try { payload = JSON.parse(await readBody(req)); }
  catch (e) { send(res, 400, JSON.stringify({ error: 'bad json' }), 'application/json; charset=utf-8'); return; }

  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';

  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, 20000);
  try {
    const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + key,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        temperature: 0.4,
        max_tokens: 1200
      }),
      signal: controller.signal
    });
    const data = await groqRes.json();
    if (!groqRes.ok) {
      send(res, groqRes.status, JSON.stringify({ error: data && data.error && data.error.message || 'groq error' }), 'application/json; charset=utf-8');
      return;
    }
    const reply = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
    if (!String(reply).trim()) {
      send(res, 502, JSON.stringify({ error: 'empty reply' }), 'application/json; charset=utf-8');
      return;
    }
    send(res, 200, JSON.stringify({ reply: reply }), 'application/json; charset=utf-8');
  } catch (e) {
    if (e && e.name === 'AbortError') {
      send(res, 504, JSON.stringify({ error: 'request timed out' }), 'application/json; charset=utf-8');
    } else {
      send(res, 502, JSON.stringify({ error: 'network error' }), 'application/json; charset=utf-8');
    }
  } finally {
    clearTimeout(timer);
  }
}

const server = http.createServer(function (req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'self' https://www.davidrajpublications.com https://davidrajpublications.com https://david-books-website-frontend.vercel.app");
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const url = req.url.split('?')[0];
  if (url === '/health') {
    send(res, 200, JSON.stringify({ status: 'ok', uptime: Math.round(process.uptime()) }), 'application/json; charset=utf-8');
    return;
  }
  if (url === '/api/chat') {
    handleChat(req, res);
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, HOST, function () {
  console.log('Flora server running at http://' + HOST + ':' + PORT + '/');
  if (!process.env.GROQ_API_KEY) console.log('No GROQ_API_KEY found. Live AI is off; the local engine will answer.');
});

function shutdown() {
  console.log('Shutting down...');
  server.close(function () { process.exit(0); });
  setTimeout(function () { process.exit(1); }, 5000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
