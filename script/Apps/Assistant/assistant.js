/* ------------------------------------------------------------------
   Assistant — cgOS AI companion
   Chat UI + streaming client for /api/assistant/chat.
   The API key never touches this file: the server owns it.
------------------------------------------------------------------- */

(function () {
  'use strict';

  const STORE_KEY = 'cgos_assistant_conversations_v1';
  const ACTIVE_KEY = 'cgos_assistant_active_v1';

  const el = {
    app: document.getElementById('as-app'),
    sidebar: document.getElementById('as-sidebar'),
    sidebarClose: document.getElementById('as-sidebar-close'),
    menu: document.getElementById('as-menu'),
    newBtn: document.getElementById('as-new'),
    convList: document.getElementById('as-conv-list'),
    clearAll: document.getElementById('as-clear-all'),
    title: document.getElementById('as-title'),
    status: document.getElementById('as-status'),
    statusText: document.getElementById('as-status-text'),
    exportBtn: document.getElementById('as-export'),
    clearBtn: document.getElementById('as-clear'),
    notice: document.getElementById('as-notice'),
    thread: document.getElementById('as-thread'),
    welcome: document.getElementById('as-welcome'),
    suggestions: document.getElementById('as-suggestions'),
    form: document.getElementById('as-form'),
    input: document.getElementById('as-input'),
    send: document.getElementById('as-send'),
    stop: document.getElementById('as-stop')
  };

  let conversations = loadConversations();
  let activeId = localStorage.getItem(ACTIVE_KEY) || null;
  let streaming = false;
  let controller = null;
  let saveTimer = null;

  /* ---------------- storage ---------------- */

  function loadConversations() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.messages));
    } catch {
      return [];
    }
  }

  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(conversations.slice(0, 60)));
        if (activeId) localStorage.setItem(ACTIVE_KEY, activeId);
        else localStorage.removeItem(ACTIVE_KEY);
      } catch {
        /* storage full — the conversation stays in memory */
      }
    }, 180);
  }

  function activeConversation() {
    return conversations.find((c) => c.id === activeId) || null;
  }

  function newConversation() {
    const conv = {
      id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title: 'New conversation',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: []
    };
    conversations.unshift(conv);
    activeId = conv.id;
    persist();
    renderAll();
    el.input.focus();
    closeSidebar();
    return conv;
  }

  function ensureConversation() {
    return activeConversation() || newConversation();
  }

  function deleteConversation(id) {
    const index = conversations.findIndex((c) => c.id === id);
    if (index === -1) return;
    conversations.splice(index, 1);
    if (activeId === id) activeId = conversations[0] ? conversations[0].id : null;
    persist();
    renderAll();
  }

  /* ---------------- markdown ---------------- */

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function inline(text) {
    const codes = [];
    let out = text.replace(/`([^`\n]+)`/g, (m, code) => {
      codes.push('<code>' + code + '</code>');
      return '\u0001' + (codes.length - 1) + '\u0001';
    });
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    out = out.replace(/(^|[\s(])_([^_\n]+)_/g, '$1<em>$2</em>');
    out = out.replace(/\u0001(\d+)\u0001/g, (m, i) => codes[Number(i)] || '');
    return out;
  }

  function markdown(source) {
    const text = escapeHtml(source || '');
    const blocks = [];
    let body = text.replace(/```([a-zA-Z0-9+#-]*)\n?([\s\S]*?)```/g, (m, lang, code) => {
      blocks.push('<pre><code>' + code.replace(/\n$/, '') + '</code></pre>');
      return '\n\u0000' + (blocks.length - 1) + '\u0000\n';
    });

    const lines = body.split('\n');
    const html = [];
    let list = null;
    let paragraph = [];

    const flushParagraph = () => {
      if (paragraph.length) {
        html.push('<p>' + paragraph.map(inline).join('<br>') + '</p>');
        paragraph = [];
      }
    };
    const flushList = () => {
      if (list) {
        html.push('<' + list.tag + '>' + list.items.map((i) => '<li>' + inline(i) + '</li>').join('') + '</' + list.tag + '>');
        list = null;
      }
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        flushParagraph();
        flushList();
        continue;
      }
      const blockMatch = trimmed.match(/^\u0000(\d+)\u0000$/);
      if (blockMatch) {
        flushParagraph();
        flushList();
        html.push(blocks[Number(blockMatch[1])] || '');
        continue;
      }
      const heading = trimmed.match(/^(#{1,4})\s+(.*)$/);
      if (heading) {
        flushParagraph();
        flushList();
        const level = Math.min(3, heading[1].length);
        html.push('<h' + level + '>' + inline(heading[2]) + '</h' + level + '>');
        continue;
      }
      if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
        flushParagraph();
        flushList();
        html.push('<hr>');
        continue;
      }
      if (/^&gt;\s?/.test(trimmed)) {
        flushParagraph();
        flushList();
        html.push('<blockquote>' + inline(trimmed.replace(/^&gt;\s?/, '')) + '</blockquote>');
        continue;
      }
      const bullet = trimmed.match(/^[-*]\s+(.*)$/);
      if (bullet) {
        flushParagraph();
        if (!list || list.tag !== 'ul') {
          flushList();
          list = { tag: 'ul', items: [] };
        }
        list.items.push(bullet[1]);
        continue;
      }
      const numbered = trimmed.match(/^\d+[.)]\s+(.*)$/);
      if (numbered) {
        flushParagraph();
        if (!list || list.tag !== 'ol') {
          flushList();
          list = { tag: 'ol', items: [] };
        }
        list.items.push(numbered[1]);
        continue;
      }
      flushList();
      paragraph.push(trimmed);
    }
    flushParagraph();
    flushList();
    return html.join('');
  }

  /* ---------------- rendering ---------------- */

  function timeLabel(ts) {
    try {
      return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function renderSidebar() {
    el.convList.innerHTML = '';
    if (!conversations.length) {
      const empty = document.createElement('p');
      empty.className = 'as-foot-note';
      empty.style.padding = '8px 6px';
      empty.textContent = 'No conversations yet.';
      el.convList.appendChild(empty);
      return;
    }
    conversations.forEach((conv) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'as-conv' + (conv.id === activeId ? ' is-active' : '');
      btn.innerHTML =
        '<span class="as-conv-icon" aria-hidden="true">◌</span>' +
        '<span class="as-conv-body"><span class="as-conv-title"></span><span class="as-conv-meta"></span></span>' +
        '<span class="as-conv-del" role="button" aria-label="Delete conversation">×</span>';
      btn.querySelector('.as-conv-title').textContent = conv.title;
      const last = conv.messages[conv.messages.length - 1];
      btn.querySelector('.as-conv-meta').textContent = last
        ? String(last.content).replace(/\s+/g, ' ').slice(0, 44)
        : 'Empty conversation';
      btn.addEventListener('click', (event) => {
        if (event.target.closest('.as-conv-del')) {
          event.stopPropagation();
          deleteConversation(conv.id);
          return;
        }
        activeId = conv.id;
        persist();
        renderAll();
        closeSidebar();
      });
      el.convList.appendChild(btn);
    });
  }

  function messageNode(message, index) {
    const wrap = document.createElement('article');
    wrap.className = 'as-msg ' + (message.role === 'assistant' ? 'is-assistant' : 'is-user');
    wrap.dataset.index = String(index);

    const avatar = document.createElement('div');
    avatar.className = 'as-msg-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = message.role === 'assistant' ? 'A' : 'You';
    if (message.role === 'user') avatar.style.fontSize = '9px';

    const body = document.createElement('div');
    body.className = 'as-msg-body';
    const role = document.createElement('div');
    role.className = 'as-msg-role';
    const name = document.createElement('strong');
    name.textContent = message.role === 'assistant' ? 'Assistant' : 'You';
    const time = document.createElement('time');
    time.textContent = timeLabel(message.ts);
    role.append(name, time);

    const text = document.createElement('div');
    text.className = 'as-msg-text';
    if (message.error) {
      text.innerHTML = '<p style="color:#ffb4a8">' + escapeHtml(message.content) + '</p>';
    } else if (message.role === 'assistant') {
      text.innerHTML = markdown(message.content);
      if (message.streaming) {
        const caret = document.createElement('span');
        caret.className = 'as-caret';
        text.appendChild(caret);
      }
    } else {
      text.textContent = message.content;
    }

    body.append(role, text);

    if (message.role === 'assistant' && message.content && !message.streaming) {
      const actions = document.createElement('div');
      actions.className = 'as-msg-actions';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.textContent = 'Copy';
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(message.content);
          copy.textContent = 'Copied';
          setTimeout(() => { copy.textContent = 'Copy'; }, 1400);
        } catch {
          copy.textContent = 'Copy blocked';
        }
      });
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => retryFrom(index));
      actions.append(copy, retry);
      body.appendChild(actions);
    }

    wrap.append(avatar, body);
    return wrap;
  }

  function renderThread() {
    const conv = activeConversation();
    const messages = conv ? conv.messages : [];
    el.thread.innerHTML = '';
    el.welcome.hidden = messages.length > 0 || streaming;

    messages.forEach((message, index) => {
      el.thread.appendChild(messageNode(message, index));
    });

    if (streaming && !messages.some((m) => m.streaming)) {
      const typing = document.createElement('div');
      typing.className = 'as-msg is-assistant';
      typing.innerHTML =
        '<div class="as-msg-avatar" aria-hidden="true">A</div>' +
        '<div class="as-msg-body"><div class="as-msg-role"><strong>Assistant</strong></div>' +
        '<div class="as-typing"><i></i><i></i><i></i></div></div>';
      el.thread.appendChild(typing);
    }
    scrollToBottom();
  }

  function scrollToBottom() {
    el.thread.scrollTop = el.thread.scrollHeight;
  }

  function renderAll() {
    const conv = activeConversation();
    el.title.textContent = conv ? conv.title : 'New conversation';
    renderSidebar();
    renderThread();
  }

  /* ---------------- status ---------------- */

  async function checkStatus() {
    try {
      const res = await fetch('/api/assistant/status', { headers: { accept: 'application/json' } });
      const data = await res.json();
      if (data.configured) {
        el.status.classList.add('is-ready');
        el.status.classList.remove('is-bad');
        el.statusText.textContent = 'Connected · ' + (data.model || 'AI');
        el.notice.hidden = true;
        return true;
      }
      el.status.classList.add('is-bad');
      el.status.classList.remove('is-ready');
      el.statusText.textContent = 'Not configured';
      showNotice('Assistant is not connected yet. Add <code>GEMINI_API_KEY</code> in the app secrets, then reopen this window. The key stays on the server and is never sent to the browser.');
      return false;
    } catch {
      el.status.classList.add('is-bad');
      el.status.classList.remove('is-ready');
      el.statusText.textContent = 'Backend offline';
      showNotice('The Assistant backend is not reachable. Make sure the cgOS server is running, then try again.');
      return false;
    }
  }

  function showNotice(html) {
    el.notice.innerHTML = html;
    el.notice.hidden = false;
  }

  /* ---------------- sending ---------------- */

  function autoGrow() {
    el.input.style.height = 'auto';
    el.input.style.height = Math.min(168, el.input.scrollHeight) + 'px';
  }

  function setStreaming(value) {
    streaming = value;
    el.send.disabled = value;
    el.stop.hidden = !value;
    el.input.disabled = false;
  }

  function titleFor(text) {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length > 48 ? clean.slice(0, 48) + '…' : clean || 'New conversation';
  }

  async function sendMessage(rawText) {
    const content = (rawText || '').trim();
    if (!content || streaming) return;
    const conv = ensureConversation();

    conv.messages.push({ role: 'user', content, ts: Date.now() });
    if (conv.messages.filter((m) => m.role === 'user').length === 1) conv.title = titleFor(content);
    conv.updatedAt = Date.now();
    el.input.value = '';
    autoGrow();
    setStreaming(true);
    el.welcome.hidden = true;
    renderSidebar();
    renderThread();

    const reply = { role: 'assistant', content: '', ts: Date.now(), streaming: true };
    conv.messages.push(reply);
    renderThread();

    controller = new AbortController();
    let received = 0;
    let frame = null;
    const paint = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        renderThread();
      });
    };

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify({
          messages: conv.messages
            .filter((m) => !m.error)
            .map((m) => ({ role: m.role, content: m.content }))
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        let detail = 'The Assistant request failed (' + res.status + ').';
        try {
          const data = await res.json();
          if (data && data.message) detail = data.message;
        } catch {
          /* keep generic message */
        }
        throw new Error(detail);
      }

      if (!res.body) throw new Error('This browser cannot stream responses.');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let split;
        while ((split = buffer.indexOf('\n\n')) !== -1) {
          const chunk = buffer.slice(0, split);
          buffer = buffer.slice(split + 2);
          for (const line of chunk.split('\n')) {
            if (!line.startsWith('data:')) continue;
            const raw = line.slice(5).trim();
            if (!raw) continue;
            let payload;
            try {
              payload = JSON.parse(raw);
            } catch {
              continue;
            }
            if (typeof payload.text === 'string' && payload.text) {
              received += payload.text.length;
              reply.content += payload.text;
              paint();
            }
            if (payload.error) throw new Error(payload.message || 'The response was interrupted.');
          }
        }
      }

      reply.streaming = false;
      if (!reply.content) {
        reply.error = true;
        reply.content = 'The Assistant returned an empty response. Try again.';
      }
      conv.updatedAt = Date.now();
      persist();
      renderThread();
    } catch (err) {
      reply.streaming = false;
      if (err && err.name === 'AbortError') {
        if (!reply.content) {
          reply.error = true;
          reply.content = 'Generation stopped.';
        }
      } else {
        reply.error = true;
        reply.content = (err && err.message) || 'Something went wrong. Try again.';
        if (/not connected|GEMINI_API_KEY|not_configured/i.test(reply.content)) checkStatus();
      }
      conv.updatedAt = Date.now();
      persist();
      renderThread();
    } finally {
      setStreaming(false);
      controller = null;
      if (received === 0 && !reply.error && !reply.content) {
        reply.error = true;
        reply.content = 'No response was received. Try again.';
        renderThread();
      }
      persist();
      el.input.focus();
    }
  }

  function retryFrom(index) {
    const conv = activeConversation();
    if (!conv || streaming) return;
    let userIndex = index;
    while (userIndex >= 0 && conv.messages[userIndex].role !== 'user') userIndex--;
    if (userIndex < 0) return;
    const prompt = conv.messages[userIndex].content;
    conv.messages.splice(userIndex, conv.messages.length - userIndex);
    persist();
    sendMessage(prompt);
  }

  /* ---------------- sidebar helpers ---------------- */

  function openSidebar() {
    el.sidebar.classList.add('is-open');
  }
  function closeSidebar() {
    el.sidebar.classList.remove('is-open');
  }

  function exportConversation() {
    const conv = activeConversation();
    if (!conv || !conv.messages.length) return;
    const lines = ['# ' + conv.title, ''];
    conv.messages.forEach((m) => {
      lines.push('**' + (m.role === 'assistant' ? 'Assistant' : 'You') + ':**');
      lines.push('');
      lines.push(m.content);
      lines.push('');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = conv.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.md';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /* ---------------- wiring ---------------- */

  el.form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage(el.input.value);
  });

  el.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage(el.input.value);
    }
  });
  el.input.addEventListener('input', autoGrow);

  el.newBtn.addEventListener('click', () => newConversation());
  el.menu.addEventListener('click', openSidebar);
  el.sidebarClose.addEventListener('click', closeSidebar);
  el.stop.addEventListener('click', () => {
    if (controller) controller.abort();
  });
  el.exportBtn.addEventListener('click', exportConversation);

  el.clearBtn.addEventListener('click', () => {
    const conv = activeConversation();
    if (!conv) return;
    if (!conv.messages.length) return;
    if (!window.confirm('Clear this conversation?')) return;
    conv.messages = [];
    conv.title = 'New conversation';
    persist();
    renderAll();
  });

  el.clearAll.addEventListener('click', () => {
    if (!conversations.length) return;
    if (!window.confirm('Delete every conversation? This cannot be undone.')) return;
    conversations = [];
    activeId = null;
    persist();
    renderAll();
  });

  el.suggestions.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-prompt]');
    if (!btn) return;
    sendMessage(btn.getAttribute('data-prompt'));
  });

  if (!activeId && conversations.length) activeId = conversations[0].id;
  renderAll();
  autoGrow();
  checkStatus();
  setTimeout(() => el.input.focus(), 150);
})();
