/* Flora — browser UI for the chat. */
(function () {
  'use strict';

  const D = window.FLORA_DATA;
  const engine = window.FloraEngine.create(D);
  const bySlug = {};
  const byUrl = {};
  D.books.forEach(function (b) {
    bySlug[b.slug] = b;
    byUrl[String(b.bookUrl || '').replace(/\/+$/, '').toLowerCase()] = b;
  });
  const SITE_URL = (D.site && D.site.url) || 'https://www.davidrajpublications.com/';

  const STORAGE_KEY = 'flora-story-keeper-v1';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sym = D.site.currencySymbol || '₹';

  function buildCatalogueSummary() {
    return D.books.map(function (b) {
      const p = [];
      if (b.hasEbook && b.ebookPrice) p.push('e-book ' + sym + b.ebookPrice);
      if (b.hasPaperback && b.paperbackPrice) p.push('paperback ' + sym + b.paperbackPrice);
      return '- ' + b.title + ' (' + (b.language === 'ta' ? 'Tamil' : 'English') + ', ' + (b.ebookPages || '?') + ' pages): ' + (p.join(', ') || 'price on request') + '. ' + b.bookUrl;
    }).join('\n');
  }

  const SYSTEM_PROMPT = 'You are Flora for Davidraj International Publications. '
    + 'Speak in short, simple sentences. Use active voice. Use plain English. '
    + 'Help readers find books, answer price, delivery, refund, privacy, author, and order questions. '     + 'Also answer general questions on any topic in short, simple words. Do not refuse a question just because it is not about books. After any general answer, the chat adds the "Visit our store" link for you. Do not write a website line or URL yourself. Always answer every question. Never refuse a question. If you are not sure, give your best short answer and say it may need checking. Do not claim to check public records or other sources. '
    + 'Never invent a title, price, or policy. If you do not know, say so and point to +91 9994401291 or davidrajpublications@gmail.com. '
    + 'When you name a book from the catalogue, write its title only. Do not write URLs, links, or a "Visit our" line. The chat adds a small card with the price and a View Book button for each book you name. '
    + 'Author: Dr. S. Davidraj. Phone +91 9994401291. Email davidrajpublications@gmail.com. '
    + 'Catalogue:\n' + buildCatalogueSummary();

  const $ = function (id) { return document.getElementById(id); };
  const els = {
    messages: $('messages'),
    scrollBtn: $('scrollToBottomBtn'),
    chips: $('chips'),
    form: $('chatForm'),
    input: $('chatInput'),
    sendBtn: $('sendBtn'),
    newChatBtn: $('newChatBtn'),
    themeBtn: $('themeBtn'),
    exportBtn: $('exportBtn'),
    toast: $('toast'),
    widget: $('floraWidget'),
    launcher: $('floraLauncher'),
    panel: $('floraPanel'),
    closeChatBtn: $('closeChatBtn')
  };
  const pageEls = [
    els.widget
  ];

  const state = {
    messages: [],
    chips: [],
    isTyping: false,
    panelOpen: false,
    lastAiFailToast: 0
  };
  let toastTimer = null;

  /* --------------------------------------------------------------- utils */

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function nl2br(value) {
    return esc(value).replace(/\n/g, '<br>');
  }

  function bookFromUrl(url) {
    const s = String(url || '').toLowerCase();
    const m = s.match(/\/books\/([a-z0-9-]+)/);
    if (m && bySlug[m[1]]) return bySlug[m[1]];
    return byUrl[s.replace(/^https?:\/\//, 'https://').replace(/\/+$/, '')]
      || byUrl['https://' + s.replace(/^https?:\/\//, '').replace(/\/+$/, '')] || null;
  }

  /* Short visible label, so long links do not wrap on a phone. */
  function linkLabel(url) {
    const clean = String(url || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/+$/, '');
    const parts = clean.split('/');
    const host = parts[0];
    if (parts.length === 1) return host;
    const tail = parts[parts.length - 1].replace(/[-_]/g, ' ');
    if (parts.length === 2) return host + '/' + tail;
    return tail.length <= 24 ? host + ' · ' + tail : host;
  }

  function linkify(value) {
    const slots = [];
    function hold(html) { slots.push(html); return '\u0000' + (slots.length - 1) + '\u0000'; }
    let out = esc(value);
    /* Markdown links: [Title](url) -> linked label, never a raw URL. */
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, label, url) {
      return hold('<a href="' + url + '" target="_blank" rel="noopener">' + label + '</a>');
    });
    /* Raw URLs: book page -> linked book title, other links -> short label. */
    out = out.replace(/(https?:\/\/[^\s<]+)/g, function (url) {
      const m = url.match(/^(.*?)([.,;:!?)\]]+)$/);
      const clean = m ? m[1] : url;
      const tail = m ? m[2] : '';
      const book = bookFromUrl(clean);
      const label = book ? book.title : linkLabel(clean);
      return hold('<a href="' + clean + '" target="_blank" rel="noopener">' + esc(label) + '</a>') + tail;
    });
    out = out.replace(/\u0000(\d+)\u0000/g, function (_, i) { return slots[Number(i)]; });
    return out.replace(/\n/g, '<br>');
  }

  /* Remove raw URLs and cut-off "Visit our..." lines from an AI reply. */
  function cleanAiText(text) {
    let t = String(text == null ? '' : text).replace(/\r\n/g, '\n').trim();
    const urlEnd = /(?:\n+|\s+)(?:https?:\/\/)?(?:www\.)?davidrajpublications\.com\S*[.,)]?\s*$/i;
    const dropVisit = /(^|[\n.!?]\s*|\s+)(?:please\s+)?(?:visit|explore|shop|browse|discover|check out)\s+(?:our|the|us)\b[^\n]{0,110}$/i;
    const dropParts = [
      /(?:^|\n)\s*(?:website|store|bookshop|shop|our books|our store|popular books)\s*[:\-]?\s*$/i,
      /(?:\n+|\s+)(?:to\s+)?(?:visit|browse|shop|explore|see|find)\b[^\n.!?]{0,60}?(?:store|website|site|bookshop|us)\s*[:\-.]?\s*$/i
    ];
    let changed = true;
    while (changed) {
      changed = false;
      let a = t.replace(urlEnd, '').trim();
      if (a !== t) { t = a; changed = true; }
      a = t.replace(dropVisit, function (m, pre) {
        const p = String(pre || '');
        return /[.!?]/.test(p) ? p.trim() : '';
      }).trim();
      if (a !== t) { t = a; changed = true; }
      for (let i = 0; i < dropParts.length; i += 1) {
        const b = t.replace(dropParts[i], '').trim();
        if (b !== t) { t = b; changed = true; }
      }
    }
    t = t.replace(/\n{3,}/g, '\n\n');
    t = t.replace(/[\s,;:\-–—]+$/, '').trim();
    return t || String(text == null ? '' : text).trim();
  }

  function bookCardsMarkup(list) {
    if (!Array.isArray(list) || !list.length) return '';
    return '<div class="book-cards">' + list.map(function (b) {
      const meta = [b.language === 'ta' ? 'Tamil' : 'English'];
      if (b.ebookPages) meta.push(b.ebookPages.toLocaleString('en-IN') + ' pages');
      const p = priceText(b);
      return '<a class="book-card" href="' + esc(b.bookUrl) + '" target="_blank" rel="noopener">'
        + '<img class="book-card-cover" src="' + esc(b.localCover) + '" alt="" width="42" height="63" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">'
        + '<span class="book-card-info">'
        + '<span class="book-card-title' + (b.language === 'ta' ? ' lang-ta' : '') + '">' + esc(b.title) + '</span>'
        + '<span class="book-card-meta">' + esc(meta.join(' · ')) + '</span>'
        + (p ? '<span class="book-card-price">' + esc(p) + '</span>' : '')
        + '</span>'
        + '<span class="book-card-btn">View Book</span>'
        + '</a>';
    }).join('') + '</div>';
  }

  function truncate(value, max) {
    const s = String(value || '');
    return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
  }

  function langLabel(book) {
    return book.language === 'ta' ? 'தமிழ்' : 'English';
  }

  function priceText(book) {
    const p = [];
    if (book.hasEbook && book.ebookPrice) p.push('e-book ' + sym + book.ebookPrice);
    if (book.hasPaperback && book.paperbackPrice) p.push('paperback ' + sym + book.paperbackPrice);
    return p.join(' · ');
  }

  function icon(id) {
    return '<svg class="icon" aria-hidden="true"><use href="#' + id + '"></use></svg>';
  }
  function formatTime(ts) {
    try {
      const d = new Date(ts);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        v: 1,
        messages: state.messages.slice(-40),
        chips: state.chips,
        engineState: engine.exportState()
      }));
    } catch (err) { /* storage can be full or blocked; the chat still works */ }
  }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!raw || !Array.isArray(raw.messages) || !raw.messages.length) return false;
      const valid = raw.messages.filter(function (m) {
        if (!m || (m.role !== 'user' && m.role !== 'bot')) return false;
        return m.role === 'user' ? typeof m.text === 'string' : !!(m.response && typeof m.response.text === 'string');
      });
      if (!valid.length) return false;
      state.messages = valid.slice(-40);
      const lastBot = state.messages.slice().reverse().filter(function (m) { return m.role === 'bot'; })[0];
      state.chips = Array.isArray(raw.chips) && raw.chips.length ? raw.chips : (lastBot && lastBot.response.chips) || [];
      if (raw.engineState) engine.importState(raw.engineState);
      return true;
    } catch (err) {
      return false;
    }
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { els.toast.classList.remove('show'); }, 2500);
  }

  /* ------------------------------------------------------------ rendering */

  function renderThread(thread) {
    if (!thread || !Array.isArray(thread.steps) || !thread.steps.length) return '';
    const n = thread.steps.length;

    const stops = thread.steps.map(function (s, i) {
      const b = s.book;
      const titleAttrs = b.language === 'ta' ? ' class="stop-title lang-ta"' : ' class="stop-title"';
      const metaBits = ['<span class="lang-chip' + (b.language === 'ta' ? ' lang-ta' : '') + '">' + langLabel(b) + '</span>'];
      if (b.ebookPages) metaBits.push('<span>' + b.ebookPages.toLocaleString('en-IN') + ' pages</span>');
      const p = priceText(b);
      if (p) metaBits.push('<span class="price-text">' + esc(p) + '</span>');

      return '<li class="stop">'
        + '<div class="stop-rail" aria-hidden="true"><span class="stop-node">' + (i + 1) + '</span>' + (i < n - 1 ? '<span class="stop-line"></span>' : '') + '</div>'
        + '<div class="stop-body">'
        + '<p class="stop-label">' + esc(s.label) + '</p>'
        + '<div class="stop-book">'
        + '<a class="cover-link" href="' + esc(b.bookUrl) + '" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">'
        + '<img class="stop-cover" src="' + esc(b.localCover) + '" alt="" loading="lazy" decoding="async" width="62" height="93"></a>'
        + '<div class="stop-info">'
        + '<h4' + titleAttrs + '><a href="' + esc(b.bookUrl) + '" target="_blank" rel="noopener">' + esc(b.title) + '</a></h4>'
        + '<p class="stop-note">' + esc(s.note) + '</p>'
        + '<p class="stop-meta">' + metaBits.join('') + '</p>'
        + '<div class="stop-actions">'
        + '<a class="text-link" href="' + esc(b.bookUrl) + '" target="_blank" rel="noopener">View book ' + icon('i-up-right') + '</a>'
        + '</div></div></div></div></li>';
    }).join('');

    return '<section class="thread-card" aria-label="' + esc(thread.title) + ' reading thread">'
      + '<header class="thread-head">'
      + '<p class="thread-kicker">' + icon('i-butterfly') + ' Reading thread</p>'
      + '<h3 class="thread-title">' + esc(thread.title) + '</h3>'
      + '<p class="thread-meta">' + esc(thread.meta || '') + '</p>'
      + '</header>'
      + '<ol class="thread-stops">' + stops + '</ol>'
      + '<footer class="thread-foot"><span>Official catalogue · prices from the publisher’s pages</span><span class="thread-mark">FLORA · THREAD</span></footer>'
      + '</section>';
  }

  function renderMessage(m) {
    if (m.role === 'user') {
      return '<article class="msg msg-user"><div class="msg-main"><div class="bubble">' + nl2br(m.text) + '</div></div></article>';
    }
    const r = m.response || {};
    let cta = '';
    if (r.cta && r.cta.url) {
      cta = '<div class="cta-row"><a class="cta-link" href="' + esc(r.cta.url) + '" target="_blank" rel="noopener">'
        + esc(r.cta.label || 'Open link') + icon('i-up-right') + '</a></div>';
    }
    const cards = bookCardsMarkup(r.cards);
    const showSite = r.siteLink && !/davidrajpublications\.com/i.test(r.text || '');
    const siteLine = showSite
      ? '<div class="msg-site"><span>Visit our store:</span><a href="' + esc(SITE_URL) + '" target="_blank" rel="noopener">davidrajpublications.com' + icon('i-up-right') + '</a></div>'
      : '';
    let covers = '';
    const coverList = Array.isArray(r.covers) ? r.covers : null;
    let singleBook = null;
    if (r.cta && r.cta.url) {
      singleBook = D.books.filter(function (b) { return b.bookUrl === r.cta.url; })[0] || null;
    }
    if (coverList && coverList.length) {
      covers = '<div class="cover-row">' + coverList.map(function (c) {
        return '<a class="cover-thumb" href="' + esc(c.url) + '" target="_blank" rel="noopener">'
          + '<img src="' + esc(c.cover) + '" alt="' + esc(c.title) + '" width="62" height="93" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">'
          + '</a>';
      }).join('') + '</div>';
    } else if (singleBook) {
      covers = '<div class="cover-row"><a class="cover-thumb" href="' + esc(singleBook.bookUrl) + '" target="_blank" rel="noopener">'
        + '<img src="' + esc(singleBook.localCover) + '" alt="' + esc(singleBook.title) + '" width="62" height="93" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">'
        + '</a></div>';
    }
    const ts = m.ts ? formatTime(m.ts) : '';
    return '<article class="msg msg-bot">'
      + '<img class="msg-avatar" src="assets/flora-veyl.jpg" alt="" width="64" height="64">'
      + '<div class="msg-main">'
      + '<p class="msg-meta">Flora</p>'
      + '<div class="bubble">' + linkify(r.text || '') + cta + covers + '</div>'
      + cards
      + (r.thread ? renderThread(r.thread) : '')
      + siteLine
      + '<div class="msg-foot"><span class="msg-time">' + esc(ts) + '</span>'
      + '<span class="msg-actions">'
      + '<button class="msg-copy" type="button" data-copy="' + esc(r.text || '') + '" aria-label="Copy message">' + icon('i-copy') + '</button>'
      + '<button class="msg-fb" type="button" data-fb="up" data-ts="' + (m.ts || '') + '" aria-label="Helpful" aria-pressed="' + (m.feedback === 'up' ? 'true' : 'false') + '">' + icon('i-thumb-up') + '</button>'
      + '<button class="msg-fb" type="button" data-fb="down" data-ts="' + (m.ts || '') + '" aria-label="Not helpful" aria-pressed="' + (m.feedback === 'down' ? 'true' : 'false') + '">' + icon('i-thumb-down') + '</button>'
      + '</span></div>'
      + '</div></article>';
  }

  function scrollToBottom() {
    els.messages.scrollTop = els.messages.scrollHeight;
  }

  function updateScrollBtn() {
    if (!els.scrollBtn) return;
    const el = els.messages;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    const hasOverflow = el.scrollHeight > el.clientHeight + 8;
    els.scrollBtn.hidden = atBottom || !hasOverflow;
  }

  if (els.messages) {
    els.messages.addEventListener('scroll', updateScrollBtn, { passive: true });
  }
  if (els.scrollBtn) {
    els.scrollBtn.addEventListener('click', function () {
      scrollToBottom();
      updateScrollBtn();
    });
  }

  function isNearBottom() {
    const el = els.messages;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  function renderMessages(instant) {
    const wasNear = isNearBottom();
    els.messages.innerHTML = state.messages.map(renderMessage).join('');
    if (instant || wasNear) scrollToBottom(!!instant);
    if (typeof updateScrollBtn === 'function') updateScrollBtn();
  }

  function renderChips() {
    if (!state.chips || !state.chips.length) {
      els.chips.innerHTML = '';
      return;
    }
    els.chips.innerHTML = state.chips.map(function (chip) {
      return '<button class="chip" type="button" data-prompt="' + esc(chip) + '">' + esc(chip) + '</button>';
    }).join('');
    els.chips.scrollLeft = 0;
  }

  /* The chat stays closed until the reader clicks Flora's floating icon. */
  function openChat() {
    if (state.panelOpen) return;
    state.panelOpen = true;
    els.panel.hidden = false;
    els.widget.classList.add('is-open');
    els.launcher.setAttribute('aria-expanded', 'true');
    renderMessages(true);
    if (window.matchMedia('(min-width: 760px)').matches) {
      els.input.focus({ preventScroll: true });
    } else {
      els.closeChatBtn.focus({ preventScroll: true });
    }
  }

  function closeChat() {
    if (document.documentElement.classList.contains('flora-embed')) {
      // The bookshop page holds the chat in a box. Ask it to hide the box.
      try { if (window.parent && window.parent !== window) window.parent.postMessage({ type: 'flora:close' }, '*'); } catch (e) {}
      return;
    }
    if (!state.panelOpen) return;
    state.panelOpen = false;
    els.panel.hidden = true;
    els.widget.classList.remove('is-open');
    els.launcher.setAttribute('aria-expanded', 'false');
    els.launcher.focus({ preventScroll: true });
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('theme-dark', isDark);
    document.body.classList.toggle('theme-dark', isDark);
    try { localStorage.setItem('flora-theme', theme); } catch (e) {}
    const use = isDark ? '#i-sun' : '#i-moon';
    els.themeBtn.querySelector('use').setAttribute('href', use);
    els.themeBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  }
  function toggleTheme() {
    const isDark = document.documentElement.classList.contains('theme-dark');
    applyTheme(isDark ? 'light' : 'dark');
  }
  function exportChat() {
    const lines = state.messages.map(function (m) {
      const who = m.role === 'user' ? 'You' : 'Flora';
      const text = m.role === 'user' ? (m.text || '') : (m.response && m.response.text ? m.response.text : '');
      const time = m.ts ? new Date(m.ts).toLocaleString() : '';
      return '[' + time + '] ' + who + ': ' + text;
    });
    const blob = new Blob([lines.join('\n\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'flora-conversation.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Conversation exported.');
  }

  /* ----------------------------------------------------------------- chat */

  function typingMarkup() {
    return '<div class="msg msg-bot msg-typing" id="typingRow" aria-hidden="true">'
      + '<img class="msg-avatar" src="assets/flora-veyl.jpg" alt="" width="64" height="64">'
      + '<div class="msg-main"><div class="typing-bubble"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div></div>'
      + '</div>';
  }

  function setTyping(on) {
    state.isTyping = on;
    const existing = $('typingRow');
    if (on) {
      if (!existing) els.messages.insertAdjacentHTML('beforeend', typingMarkup());
      scrollToBottom(false);
    } else if (existing) {
      existing.remove();
    }
    updateSendState();
  }

  function updateSendState() {
    els.sendBtn.disabled = state.isTyping || !els.input.value.trim();
  }

  function autoGrow() {
    els.input.style.height = 'auto';
    els.input.style.height = Math.min(els.input.scrollHeight || 38, 112) + 'px';
  }

  function pushBot(res) {
    state.messages.push({ role: 'bot', response: res, ts: Date.now() });
    state.chips = Array.isArray(res.chips) ? res.chips : [];
    save();
  }

  function sendMessage(text) {
    const clean = String(text || '').trim();
    if (!clean || state.isTyping) return;
    if (clean.length > 500) {
      showToast('Please keep your message under 500 characters.');
      return;
    }

    state.messages.push({ role: 'user', text: clean, ts: Date.now() });
    state.chips = [];
    els.input.value = '';
    autoGrow();
    save();
    renderMessages(false);
    renderChips();
    setTyping(true);

    const messages = [{ role: 'system', content: SYSTEM_PROMPT }].concat(
      state.messages.slice(-12).map(function (m) {
        if (m.role === 'user') return { role: 'user', content: m.text };
        return { role: 'assistant', content: (m.response && m.response.text) || '' };
      })
    );

    (async function () {
      let res;
      const wantsCatalogue = /(^books?$|all (the |your )?\d* ?books|list (of |all |the |your |\d+ )*(books?|titles)|books? list|every book|full list|how many books|total books|catalogue|catalog|show (me )?(all )?(the |your )?\d* ?books|what books|which books|your books|available books|all titles|title list|புத்தகங்கள்)/i.test(clean);
      if (wantsCatalogue) {
        res = engine.respond(clean);
      } else {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(function () { ctrl.abort(); }, 25000);
        const r = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: messages }),
          signal: ctrl.signal
        });
        clearTimeout(t);
        if (!r.ok) throw new Error('api ' + r.status);
        const data = await r.json();
        const rawText = (data && data.reply ? String(data.reply).trim() : '');
        if (!rawText) throw new Error('empty reply');
        const text = cleanAiText(rawText);
        const lower = text.toLowerCase();
        const mentioned = D.books.filter(function (b) {
          const title = String(b.title || '').toLowerCase();
          return title.length > 2 && lower.indexOf(title) !== -1;
        });
        res = { text: text, chips: [], cards: mentioned.slice(0, 8), siteLink: true };
      } catch (e) {
        // Live AI is off or failed: use the local catalogue engine.
        console.warn('Live AI unavailable, falling back to local engine:', e && e.message);
        if (!state.lastAiFailToast || Date.now() - state.lastAiFailToast > 30000) {
          state.lastAiFailToast = Date.now();
          showToast('Live AI is off. Using the local shelf.');
        }
        res = engine.respond(clean);
      }
      }
      setTyping(false);
      pushBot(res);
      renderMessages(false);
      renderChips();
      scrollToBottom(false);
      if (state.panelOpen && window.matchMedia('(min-width: 760px)').matches) {
        els.input.focus({ preventScroll: true });
      }
    })();
  }

  function submit() {
    if (state.isTyping) return;
    const value = els.input.value.trim();
    if (!value) return;
    sendMessage(value);
  }

  function startNewChat() {
    if (state.isTyping) return;
    const hadUserMessage = state.messages.some(function (m) { return m.role === 'user'; });
    engine.reset();
    const res = engine.welcome();
    state.messages = [{ role: 'bot', response: res }];
    state.chips = res.chips.slice();
    els.input.value = '';
    autoGrow();
    save();
    renderMessages(true);
    renderChips();
    updateSendState();
    showToast(hadUserMessage ? 'New thread started. Your pinned books are safe.' : 'A fresh page is ready.');
    els.input.focus({ preventScroll: true });
  }

  /* --------------------------------------------------------------- events */

  els.form.addEventListener('submit', function (e) {
    e.preventDefault();
    submit();
  });

  els.input.addEventListener('input', function () {
    autoGrow();
    updateSendState();
  });

  els.input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submit();
    }
  });

  els.chips.addEventListener('click', function (e) {
    const chip = e.target.closest('[data-prompt]');
    if (!chip || state.isTyping) return;
    sendMessage(chip.getAttribute('data-prompt'));
  });

  els.messages.addEventListener('click', function (e) {
    const copyBtn = e.target.closest('[data-copy]');
    if (copyBtn) {
      const text = copyBtn.getAttribute('data-copy') || '';
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () {
          copyBtn.classList.add('is-copied');
          setTimeout(function () { copyBtn.classList.remove('is-copied'); }, 1500);
        }).catch(function () {});
      }
    }
    const fbBtn = e.target.closest('[data-fb]');
    if (fbBtn) {
      const ts = fbBtn.getAttribute('data-ts');
      const kind = fbBtn.getAttribute('data-fb');
      const m = state.messages.filter(function (x) { return String(x.ts) === String(ts); })[0];
      if (m) {
        m.feedback = (m.feedback === kind) ? null : kind;
        save();
        renderMessages(false);
      }
    }
  });

  els.launcher.addEventListener('click', function () {
    if (state.panelOpen) closeChat(); else openChat();
  });

  els.closeChatBtn.addEventListener('click', closeChat);
  els.newChatBtn.addEventListener('click', startNewChat);
  els.themeBtn.addEventListener('click', toggleTheme);
  els.exportBtn.addEventListener('click', exportChat);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (state.panelOpen) closeChat();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      if (!state.panelOpen) openChat();
      if (els.input) {
        e.preventDefault();
        els.input.focus({ preventScroll: true });
      }
    }
  });

  /* ----------------------------------------------------------------- init */

  function init() {
    let theme = 'light';
    try { theme = localStorage.getItem('flora-theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch (e) {}
    applyTheme(theme);
    const restored = load();
    if (!restored) {
      const res = engine.welcome();
      state.messages = [{ role: 'bot', response: res, ts: Date.now() }];
      state.chips = res.chips.slice();
      save();
    }
    renderMessages(true);
    renderChips();
    updateSendState();
    autoGrow();
    window.addEventListener('online', function () { showToast('Back online.'); });
    window.addEventListener('offline', function () { showToast('You are offline. Messages may not send.'); });
  }

  init();
  // The publisher's website opens this page in a box with ?embed=1, so only the chat shows.
  // Other links open it with ?open=1 so the chat is already open.
  try {
    var q = new URLSearchParams(location.search);
    if (q.get('embed') === '1') {
      document.documentElement.classList.add('flora-embed');
      document.body.classList.add('flora-embed');
      openChat();
    } else if (q.get('open') === '1') {
      openChat();
    }
  } catch (e) {}
})();
