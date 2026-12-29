# Kavira, the Story Keeper — icon-launched chatbot

A chat widget for **Davidraj International Publications**. The page shows only Kavira's small portrait icon in the bottom-right corner. The chat opens when a reader clicks the icon. There is no other page content.

## Run it

Node.js (default):

```bash
node server.js
```

Python (alternative, standard library only):

```bash
python server.py
```

Open <http://127.0.0.1:4173/>. Click Kavira's icon at the bottom-right.

The server serves the site and proxies live AI replies. The site still works without an API key; the local catalogue engine answers instead.

## Live AI (optional)

1. Copy `.env.example` to `.env`.
2. Put your Groq API key in `GROQ_API_KEY`.
3. Pick a model in `GROQ_MODEL` if you want another one. The default is `openai/gpt-oss-20b`.
4. Run `node server.js` again.

The key stays on the server. It never reaches the browser.

No install, no build step, and no API key are needed.

## What works

- **Icon launcher:** click Kavira's portrait to open the chat. The X button or `Esc` closes it, and the icon returns.
- **Reading Threads:** a mood or goal returns three connected books in a reading order, with cover, price, pages, and language.
- **Real catalogue:** 31 titles, 16 English and 15 Tamil. Prices, author details, and policies come from the public website data fetched on 2026-12-29.
- **Book search and practical help:** title lookup, prices, buying, e-books, delivery, refunds, contact details, Tamil shelf, short reads, and the author.
- **Chat memory:** the conversation also stays in `localStorage`. `New chat` clears the messages, not the pinned books.
- **Privacy:** everything runs in the browser. No message is sent to a server.
- **Accessibility:** keyboard usable, focus returns to the launcher after closing, the launcher has `aria-expanded`, and motion is reduced when the OS asks for it.

The replies come from a local catalogue engine in `engine.js`, not from a live AI model. This keeps it fast, free, and unable to invent a book or price. To use a live model later, replace the `engine.respond()` call in `app.js` with an API request and keep the same response shape: `{ text, thread?, chips?, cta? }`.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Host page with only the widget markup (icon, chat, drawer) |
| `widget.css` | Icon launcher, chat panel, and responsive widget styles |
| `styles.css` | Base theme, thread cards, thread drawer, and chat styles |
| `app.js` | Launcher, panel, messages, pins, drawer, storage, and focus behaviour |
| `engine.js` | Offline chat logic and all Reading Thread content |
| `data.js` | Official catalogue data (books, prices, author, contacts) |
| `assets/kavira-veyl.jpg` | Kavira's character image and launcher icon |
| `assets/covers/` | 31 book cover thumbnails |
| `assets/kavira-veyl-profile.md` | Character profile and chatbot voice notes |
| `server.js` | Serves the site and proxies Groq replies |
| `.env.example` | Template for the Groq API key |

## Add the icon to the live site

The widget is plain HTML, CSS, and JavaScript. To add it to the existing site:

1. Upload `data.js`, `engine.js`, `app.js`, `styles.css`, `widget.css`, and `assets/` alongside the site (or under `/kavira/`).
2. Copy the `.kavira-widget` block from `index.html` into the site page, just before `</body>`.
3. Load `widget.css` after the site styles and keep `styles.css` scoped or loaded with it.
4. Load `data.js`, `engine.js`, and `app.js` at the end of `<body>`.

To keep the existing site untouched, host this folder at a separate address and link to it. A direct link to a hosted copy works without changing the React app at all.

## Refresh the catalogue

`data.js` is a snapshot of the public API at `https://api.davidrajpublications.com/api/books`, `/api/settings`, and `/api/author`. To update prices or add books, replace the records in `data.js` and add a cover thumbnail in `assets/covers/`. The topic tags in each book's `tags` array power the fallback search and "More like this".

## Checks done

- JavaScript syntax checks passed for `app.js`, `engine.js`, and `data.js`.
- Browser check at 1440 × 950 and 390 × 844: launcher visible while chat is closed; click opens the panel; a question returns a thread with covers, prices, and working chips.
- Pin, thread drawer, Escape close, and focus return were checked in the browser.
- Screenshots were reviewed for the closed launcher view, the open chat on desktop, and the open chat on a phone-sized viewport.

## Production notes

- `npm start` runs the server. `npm run check` runs the syntax checks.
- Health check: `GET /health` returns `{ status: "ok" }`.
- Rate limit: 30 chat requests per minute per IP by default. Set `RATE_LIMIT_PER_MIN` in `.env` to change it.
- The server handles `SIGTERM` and `SIGINT` for graceful shutdown.
- For a public site, put the server behind HTTPS (for example, nginx or Caddy) and set `PORT` in `.env`.
- Keep `.env` out of version control. It is already in `.gitignore`.
- The chat works without an API key: the local catalogue engine answers instead.
