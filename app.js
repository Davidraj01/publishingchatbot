/* Kavira — browser UI for the Story Keeper chat. */
(function () {
  'use strict';

  const D = window.KAVIRA_DATA;
  const engine = window.KaviraEngine.create(D);
  const bySlug = {};
  D.books.forEach(function (b) { bySlug[b.slug] = b; });

  const STORAGE_KEY = 'kavira-story-keeper-v1';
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

  const SYSTEM_PROMPT = 'You are Kavira, the Story Keeper for Davidraj International Publications. '
    + 'Speak in short, simple sentences. Use active voice. Use plain English. '
    + 'Help readers find books, answer price, delivery, refund, privacy, author, and order questions. '
    + 'Never invent a title, price, or policy. If you do not know, say so and point to +91 9994401291 or davidrajpublications@gmail.com. '
    + 'When you name a book from the catalogue, include its page link from the catalogue so the reader can open it. '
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
    threadBtn: $('threadBtn'),
    threadCount: $('threadCount'),
    newChatBtn: $('newChatBtn'),
    themeBtn: $('themeBtn'),
    exportBtn: $('exportBtn'),
    drawer: $('threadDrawer'),
    backdrop: $('drawerBackdrop'),
    drawerBody: $('drawerBody'),
    drawerFoot: $('drawerFoot'),
    closeDrawerBtn: $('closeDrawerBtn'),
    clearThreadBtn: $('clearThreadBtn'),
    toast: $('toast'),
    widget: $('kaviraWidget'),
    launcher: $('kaviraLauncher'),
    panel: $('kaviraPanel'),
    closeChatBtn: $('closeChatBtn')
  };
  const pageEls = [
    els.widget
  ];

  const state = {
    messages: [],
    saved: [],
    chips: [],
    isTyping: false,
    panelOpen: false,
    drawerOpen: false,
    lastAiFailToast: 0,
    drawerReturnFocus: null,
    clearArmed: false,
    clearTimer: null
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

  function linkify(value) {
    const escaped = esc(value);
    return escaped.replace(/(https?:\/\/[^\s<]+)/g, function (url) {
      const m = url.match(/^(.*?)([.,;:!?)\]]+)$/);
      const clean = m ? m[1] : url;
      const tail = m ? m[2] : '';
      return '<a href="' + clean + '" target="_blank" rel="noopener">' + clean + '</a>' + tail;
    }).replace(/\n/g, '<br>');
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
        saved: state.saved,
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
      state.saved = Array.isArray(raw.saved) ? raw.saved.filter(function (s) { return !!bySlug[s]; }) : [];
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

  function pinButton(book) {
    const pressed = state.saved.indexOf(book.slug) !== -1;
    const label = pressed ? 'Pinned to my thread' : 'Pin to my thread';
    const aria = pressed
      ? 'Remove ' + book.title + ' from my thread'
      : 'Pin ' + book.title + ' to my thread';
    return '<button class="pin-btn" type="button" data-pin="' + esc(book.slug) + '" aria-pressed="' + pressed + '" aria-label="' + esc(aria) + '">'
      + icon('i-bookmark') + '<span>' + label + '</span></button>';
  }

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
        + '<div class="stop-actions">' + pinButton(b)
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
      + '<footer class="thread-foot"><span>Official catalogue · prices from the publisher’s pages</span><span class="thread-mark">KAVIRA · THREAD</span></footer>'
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
      + '<img class="msg-avatar" src="assets/kavira-veyl.jpg" alt="" width="64" height="64">'
      + '<div class="msg-main">'
      + '<p class="msg-meta">Kavira <span>Story Keeper</span></p>'
      + '<div class="bubble">' + linkify(r.text || '') + cta + covers + '</div>'
      + (r.thread ? renderThread(r.thread) : '')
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

  function syncPinButtons() {
    const buttons = els.messages.querySelectorAll('[data-pin]');
    Array.prototype.forEach.call(buttons, function (btn) {
      const slug = btn.getAttribute('data-pin');
      const b = bySlug[slug];
      if (!b) return;
      const pressed = state.saved.indexOf(slug) !== -1;
      btn.setAttribute('aria-pressed', String(pressed));
      btn.setAttribute('aria-label', pressed ? 'Remove ' + b.title + ' from my thread' : 'Pin ' + b.title + ' to my thread');
      const label = btn.querySelector('span');
      if (label) label.textContent = pressed ? 'Pinned to my thread' : 'Pin to my thread';
    });
  }

  function updateCount(bump) {
    const count = state.saved.length;
    els.threadCount.textContent = String(count);
    els.threadCount.setAttribute('aria-label', count + ' pinned ' + (count === 1 ? 'book' : 'books'));
    els.threadCount.classList.toggle('has-items', count > 0);
    if (bump) {
      els.threadCount.classList.remove('bump');
      void els.threadCount.offsetWidth;
      els.threadCount.classList.add('bump');
    }
  }

  /* --------------------------------------------------------------- drawer */

  function emptyThreadMarkup() {
    return '<div class="empty-thread">'
      + '<div class="empty-art" aria-hidden="true">'
      + '<svg class="empty-line" viewBox="0 0 140 150"><path d="M70 20 C26 42 114 58 68 82 C34 102 96 114 70 134"/><circle cx="70" cy="20" r="4"/><circle cx="68" cy="82" r="4"/><circle cx="70" cy="134" r="4"/></svg>'
      + icon('i-butterfly')
      + '</div>'
      + '<h3>Your thread is empty</h3>'
      + '<p>No books pinned yet. Open a reading thread and tap <strong>Pin to my thread</strong>. Kavira will keep your books here, in order.</p>'
      + '<button class="btn-dark" type="button" data-action="ask">Ask Kavira for a thread ' + icon('i-arrow') + '</button>'
      + '</div>';
  }

  function renderDrawer() {
    const count = state.saved.length;
    updateCount(false);

    if (!count) {
      els.drawerBody.innerHTML = emptyThreadMarkup();
      els.drawerFoot.hidden = true;
      resetClearConfirm();
      return;
    }

    const items = state.saved.map(function (slug, i) {
      const b = bySlug[slug];
      if (!b) return '';
      const meta = [langLabel(b)];
      if (b.ebookPages) meta.push(b.ebookPages.toLocaleString('en-IN') + ' pages');
      const p = priceText(b);
      if (p) meta.push(p);
      return '<li class="saved-item">'
        + '<div class="saved-rail" aria-hidden="true"><span class="saved-node">' + (i + 1) + '</span><span class="saved-line"></span></div>'
        + '<a class="saved-cover" href="' + esc(b.bookUrl) + '" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">'
        + '<img src="' + esc(b.localCover) + '" alt="" loading="lazy" decoding="async" width="58" height="87"></a>'
        + '<div class="saved-info">'
        + '<h4 class="saved-title' + (b.language === 'ta' ? ' lang-ta' : '') + '"><a href="' + esc(b.bookUrl) + '" target="_blank" rel="noopener">' + esc(b.title) + '</a></h4>'
        + '<p class="saved-meta">' + esc(meta.join(' · ')) + '</p>'
        + '<a class="saved-view" href="' + esc(b.bookUrl) + '" target="_blank" rel="noopener">View book ' + icon('i-up-right') + '</a>'
        + '</div>'
        + '<button class="remove-btn" type="button" data-unpin="' + esc(slug) + '" aria-label="Remove ' + esc(b.title) + ' from my thread" title="Remove from my thread">' + icon('i-close') + '</button>'
        + '</li>';
    }).join('');

    els.drawerBody.innerHTML = '<ol class="saved-list">' + items + '</ol>';
    els.drawerFoot.hidden = false;
    resetClearConfirm();
  }

  function resetClearConfirm() {
    window.clearTimeout(state.clearTimer);
    state.clearArmed = false;
    els.clearThreadBtn.classList.remove('is-confirming');
    els.clearThreadBtn.textContent = 'Clear thread';
  }

  /* The chat stays closed until the reader clicks Kavira's floating icon. */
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
    try { localStorage.setItem('kavira-theme', theme); } catch (e) {}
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
      const who = m.role === 'user' ? 'You' : 'Kavira';
      const text = m.role === 'user' ? (m.text || '') : (m.response && m.response.text ? m.response.text : '');
      const time = m.ts ? new Date(m.ts).toLocaleString() : '';
      return '[' + time + '] ' + who + ': ' + text;
    });
    const blob = new Blob([lines.join('\n\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kavira-conversation.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Conversation exported.');
  }

  function openDrawer() {
    if (state.drawerOpen) return;
    state.drawerReturnFocus = document.activeElement;
    state.drawerOpen = true;
    renderDrawer();
    els.drawer.hidden = false;
    els.backdrop.hidden = false;
    pageEls.forEach(function (el) { if (el) el.inert = true; });
    document.body.classList.add('drawer-open');
    els.closeDrawerBtn.focus({ preventScroll: true });
  }

  function closeDrawer() {
    if (!state.drawerOpen) return;
    state.drawerOpen = false;
    els.drawer.hidden = true;
    els.backdrop.hidden = true;
    pageEls.forEach(function (el) { if (el) el.inert = false; });
    document.body.classList.remove('drawer-open');
    resetClearConfirm();
    const back = state.drawerReturnFocus && document.contains(state.drawerReturnFocus) ? state.drawerReturnFocus : els.threadBtn;
    if (back && typeof back.focus === 'function') back.focus({ preventScroll: true });
  }

  function togglePin(slug) {
    const b = bySlug[slug];
    if (!b) return;
    const at = state.saved.indexOf(slug);
    let added;
    if (at !== -1) {
      state.saved.splice(at, 1);
      added = false;
    } else {
      state.saved.push(slug);
      added = true;
    }
    save();
    syncPinButtons();
    renderDrawer();
    updateCount(true);
    showToast(added
      ? 'Pinned “' + truncate(b.title, 34) + '” to your thread.'
      : 'Removed “' + truncate(b.title, 34) + '” from your thread.');
  }

  /* ----------------------------------------------------------------- chat */

  function typingMarkup() {
    return '<div class="msg msg-bot msg-typing" id="typingRow" aria-hidden="true">'
      + '<img class="msg-avatar" src="assets/kavira-veyl.jpg" alt="" width="64" height="64">'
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
        const text = (data && data.reply ? String(data.reply).trim() : '');
        let cta = null;
        const mentioned = D.books.filter(function (b) {
          return text.toLowerCase().indexOf(b.title.toLowerCase()) !== -1;
        });
        if (mentioned.length === 1) {
          cta = { label: 'Open the book page', url: mentioned[0].bookUrl };
        }
        const covers = mentioned.slice(0, 3).map(function (b) {
          return { cover: b.localCover, url: b.bookUrl, title: b.title };
        });
        res = { text: text || 'I could not think of a reply. Please try again.', chips: [], cta: cta, covers: covers.length ? covers : null };
      } catch (e) {
        // Live AI is off or failed: use the local catalogue engine.
        console.warn('Live AI unavailable, falling back to local engine:', e && e.message);
        if (!state.lastAiFailToast || Date.now() - state.lastAiFailToast > 30000) {
          state.lastAiFailToast = Date.now();
          showToast('Live AI is off. Using the local shelf.');
        }
        res = engine.respond(clean);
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

  function clearSaved() {
    if (!state.saved.length) return;
    state.saved = [];
    save();
    syncPinButtons();
    renderDrawer();
    updateCount(true);
    showToast('Your pinned thread is clear.');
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
    const btn = e.target.closest('[data-pin]');
    if (btn) { togglePin(btn.getAttribute('data-pin')); return; }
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
  els.threadBtn.addEventListener('click', openDrawer);
  els.newChatBtn.addEventListener('click', startNewChat);
  els.themeBtn.addEventListener('click', toggleTheme);
  els.exportBtn.addEventListener('click', exportChat);
  els.closeDrawerBtn.addEventListener('click', closeDrawer);
  els.backdrop.addEventListener('click', closeDrawer);

  els.drawerBody.addEventListener('click', function (e) {
    const remove = e.target.closest('[data-unpin]');
    if (remove) {
      togglePin(remove.getAttribute('data-unpin'));
      return;
    }
    const ask = e.target.closest('[data-action="ask"]');
    if (ask) {
      closeDrawer();
      openChat();
      els.input.focus({ preventScroll: true });
    }
  });

  els.clearThreadBtn.addEventListener('click', function () {
    if (!state.clearArmed) {
      state.clearArmed = true;
      els.clearThreadBtn.textContent = 'Tap again to clear';
      els.clearThreadBtn.classList.add('is-confirming');
      window.clearTimeout(state.clearTimer);
      state.clearTimer = window.setTimeout(resetClearConfirm, 3200);
      return;
    }
    clearSaved();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (state.drawerOpen) { closeDrawer(); return; }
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
    try { theme = localStorage.getItem('kavira-theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch (e) {}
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
    renderDrawer();
    updateSendState();
    autoGrow();
    window.addEventListener('online', function () { showToast('Back online.'); });
    window.addEventListener('offline', function () { showToast('You are offline. Messages may not send.'); });
  }

  init();
})();
