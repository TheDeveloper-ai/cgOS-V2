/* ------------------------------------------------------------------
   Achroma inside cgOS
   Wires the captured Achroma shell to real browsing: tabs, URL bar,
   shortcuts, layout picker and settings, all backed by the existing
   Scramjet engine (/scramjet/scramjet.js) and the Wisp transport.
------------------------------------------------------------------- */

import LibcurlClient from './vendor/libcurl-transport.mjs';

const WISP_DEFAULT = 'wss://anura.pro/';
const HOME_DEFAULT = 'https://www.google.com';
const SEARCH_DEFAULT = 'https://duckduckgo.com/?q=';
const PREF_KEY = 'achroma_prefs_v1';
const TABS_KEY = 'achroma_tabs_v1';
const SHORTCUTS_KEY = 'achroma_shortcuts_v1';

const root = document.getElementById('f0-root');
const view = document.getElementById('achroma-view');
const frameHost = document.getElementById('achroma-frame');
const statusCard = document.getElementById('achroma-view-status');
const statusTitle = document.getElementById('achroma-view-title');
const statusMsg = document.getElementById('achroma-view-msg');
const statusRetry = document.getElementById('achroma-view-retry');
const home = document.getElementById('achroma-home');
const urlInput = document.getElementById('f0-url-input');
const tabList = document.getElementById('f0-sidebar-tabs');
const newTabBtn = document.getElementById('f0-new-tab-btn');
const settingsPanel = document.getElementById('achroma-settings');
const layoutModal = document.getElementById('achroma-layout-modal');
const layoutConfirm = document.getElementById('layout-confirm');
const layoutClassic = document.getElementById('layout-classic');
const layoutCompact = document.getElementById('layout-compact');
const toastEl = document.getElementById('achroma-toast');
const backBtn = document.getElementById('f0-nav-back-btn');
const forwardBtn = document.getElementById('f0-nav-forward-btn');
const reloadBtn = document.getElementById('f0-nav-reload-btn');
const focusBtn = document.getElementById('f0-focus-btn');
const sidebarToggle = document.getElementById('f0-sidebar-toggle-btn');
const navCollapse = document.getElementById('f0-sidebar-nav-collapse-btn');
const addShortcutBtn = document.getElementById('f0-add-shortcut-btn');

const NAV_TARGETS = {
  Games: 'https://www.crazygames.com',
  Roblox: 'https://www.roblox.com',
  Music: 'https://music.youtube.com',
  Movies: 'https://www.youtube.com',
  AI: 'https://duckduckgo.com/?q=DuckDuckGo+AI+Chat&ia=chat',
  Chat: 'https://discord.com/app',
  Linkgen: 'https://github.com/TheDeveloper-ai/Achroma'
};

const NOT_IN_BUILD = {
  vms: 'Achroma VMs run in Achroma Cloud. They are not part of this build.',
  shop: 'The Achroma Shop is not part of this build.',
  plus: 'Achroma Plus is sold on achroma.app — it is not part of this build.',
  sync: 'Cloud sync needs an Achroma account. It is not part of this build.',
  linkgen: 'Linkgen is an Achroma Cloud service and is not part of this build.'
};

const DEFAULT_SHORTCUTS = [
  { label: 'YouTube', url: 'https://www.youtube.com' },
  { label: 'Discord', url: 'https://discord.com/app' },
  { label: 'Google', url: 'https://www.google.com' },
  { label: 'Spotify', url: 'https://open.spotify.com' },
  { label: 'Instagram', url: 'https://www.instagram.com' }
];

const prefs = Object.assign(
  { layout: 'classic', wisp: WISP_DEFAULT, homeUrl: HOME_DEFAULT, search: SEARCH_DEFAULT },
  readJson(PREF_KEY, {})
);

let controller = null;
let transport = null;
let scramjetState = 'idle';
let scramjetError = '';
const tabs = [];
let activeTabId = null;
let pendingUrl = null;
let toastTimer = null;

/* ---------------- helpers ---------------- */

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked — preferences simply do not persist */
  }
}

function savePrefs() {
  writeJson(PREF_KEY, prefs);
}

function toast(message, ms = 4200) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add('is-visible'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
    setTimeout(() => {
      toastEl.hidden = true;
    }, 260);
  }, ms);
}

function normalizeInput(raw) {
  const value = (raw || '').trim();
  if (!value) return null;
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(value)) return value;
  const looksLikeHost = /^[\w-]+(\.[\w-]+)+(\/|$|:\d+)/.test(value) || value === 'localhost';
  if (looksLikeHost) return `https://${value}`;
  if (!/\s/.test(value) && value.includes('.') && !value.includes('/')) return `https://${value}`;
  return prefs.search + encodeURIComponent(value);
}

function prettyUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.host.replace(/^www\./, '') + (parsed.pathname === '/' ? '' : parsed.pathname);
  } catch {
    return url;
  }
}

/* ---------------- scramjet ---------------- */

function setScramjetState(state, message = '') {
  scramjetState = state;
  scramjetError = message;
  const sw = document.getElementById('achroma-sw-state');
  const ctrl = document.getElementById('achroma-controller-state');
  const wisp = document.getElementById('achroma-wisp-state');
  const transportEl = document.getElementById('achroma-transport-state');
  const latency = document.getElementById('achroma-status-latency');
  if (ctrl) {
    ctrl.textContent = state === 'ready' ? 'ready' : state === 'error' ? 'failed' : 'starting…';
    ctrl.className = state === 'ready' ? 'is-ok' : state === 'error' ? 'is-bad' : '';
  }
  if (wisp) {
    wisp.textContent = prefs.wisp;
    wisp.className = '';
  }
  if (transportEl) transportEl.textContent = 'libcurl + Wisp';
  if (sw) {
    sw.textContent = 'serviceWorker' in navigator ? (state === 'error' ? 'not active' : 'registered') : 'unsupported';
    sw.className = state === 'error' ? 'is-bad' : state === 'ready' ? 'is-ok' : '';
  }
  if (latency) latency.textContent = state === 'ready' ? 'proxy ready' : state === 'error' ? 'proxy offline' : 'connecting…';
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    throw new Error('This browser does not support service workers, so Scramjet cannot proxy pages.');
  }
  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  if (navigator.serviceWorker.controller) return navigator.serviceWorker.controller;

  await new Promise((resolve) => {
    const done = () => {
      navigator.serviceWorker.removeEventListener('controllerchange', done);
      resolve();
    };
    navigator.serviceWorker.addEventListener('controllerchange', done, { once: true });
    setTimeout(done, 8000);
  });

  return navigator.serviceWorker.controller || registration.active || registration.waiting;
}

async function bootScramjet() {
  setScramjetState('starting');
  try {
    if (!window.$scramjet) throw new Error('Scramjet runtime failed to load (/scramjet/scramjet.js).');
    if (!window.$scramjetController) throw new Error('Scramjet controller failed to load (/controller/controller.api.js).');

    const sw = await registerServiceWorker();
    if (!sw) throw new Error('No active service worker for the Scramjet controller.');

    transport = new LibcurlClient({ wisp: prefs.wisp });
    controller = new window.$scramjetController.Controller({
      serviceworker: sw,
      transport,
      scramjetConfig: window.$scramjet.defaultConfigDev || window.$scramjet.defaultConfig
    });
    await controller.wait();
    setScramjetState('ready');
    if (pendingUrl) {
      const url = pendingUrl;
      pendingUrl = null;
      navigate(url);
    }
  } catch (err) {
    setScramjetState('error', err && err.message ? err.message : String(err));
    console.error('[Achroma] Scramjet failed to start:', err);
  }
}

/* ---------------- tabs ---------------- */

function makeTab(url = null, title = null) {
  return {
    id: 't' + Math.random().toString(36).slice(2, 9),
    url,
    title: title || (url ? prettyUrl(url) : 'New Tab'),
    iframe: null,
    frame: null,
    timer: null
  };
}

function activeTab() {
  return tabs.find((t) => t.id === activeTabId) || null;
}

function persistTabs() {
  writeJson(
    TABS_KEY,
    tabs.map((t) => ({ url: t.url, title: t.title }))
  );
}

function ensureFrame(tab) {
  if (!controller) throw new Error('Scramjet is not ready yet.');
  if (tab.frame) return tab.frame;
  const iframe = document.createElement('iframe');
  iframe.className = 'achroma-tab-frame';
  iframe.setAttribute('title', 'Achroma tab');
  iframe.setAttribute(
    'allow',
    'fullscreen; autoplay; clipboard-read; clipboard-write; camera; microphone; display-capture; gamepad'
  );
  iframe.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;display:none;background:#fff;';
  view.appendChild(iframe);
  tab.iframe = iframe;
  tab.frame = controller.createFrame(iframe);
  return tab.frame;
}

function showStatus(title, message, retry) {
  statusTitle.textContent = title;
  statusMsg.textContent = message;
  statusRetry.hidden = !retry;
  statusRetry.onclick = retry || null;
  statusCard.hidden = false;
}

function hideStatus() {
  statusCard.hidden = true;
}

function renderTabs() {
  tabList.innerHTML = '';
  tabs.forEach((tab) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cn24' + (tab.id === activeTabId ? ' is-active' : '');
    btn.dataset.tab = tab.id;
    btn.innerHTML =
      '<svg class="cn25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (tab.url
        ? '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18z"></path>'
        : '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"></path><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>') +
      '</svg><span class="cn26"></span>' +
      '<span class="cn27" role="button" aria-label="Close tab"><svg class="cn28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></span>';
    btn.querySelector('.cn26').textContent = tab.title;
    btn.addEventListener('click', (event) => {
      if (event.target.closest('.cn27')) {
        event.stopPropagation();
        closeTab(tab.id);
        return;
      }
      activateTab(tab.id);
    });
    tabList.appendChild(btn);
  });
}

function activateTab(id) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) return;
  activeTabId = id;
  tabs.forEach((t) => {
    if (t.iframe) t.iframe.style.display = t.id === id && t.url ? 'block' : 'none';
  });
  const showingPage = Boolean(tab.url);
  home.classList.toggle('is-hidden', showingPage);
  view.hidden = !showingPage;
  urlInput.value = tab.url || '';
  document.getElementById('achroma-status-version').textContent = tab.url ? prettyUrl(tab.url) : 'v1';
  renderTabs();
  persistTabs();
  hideStatus();
}

function newTab(url = null) {
  const tab = makeTab(url);
  tabs.push(tab);
  activateTab(tab.id);
  if (url) navigate(url);
  else setTimeout(() => urlInput.focus(), 60);
  return tab;
}

function closeTab(id) {
  const index = tabs.findIndex((t) => t.id === id);
  if (index === -1) return;
  const tab = tabs[index];
  clearTimeout(tab.timer);
  if (tab.iframe) tab.iframe.remove();
  tabs.splice(index, 1);
  if (!tabs.length) {
    newTab();
    return;
  }
  if (activeTabId === id) activateTab(tabs[Math.max(0, index - 1)].id);
  else persistTabs();
}

function navigate(input) {
  const tab = activeTab() || newTab();
  const url = normalizeInput(input);
  if (!url) return;

  tab.url = url;
  tab.title = prettyUrl(url);
  if (tab.id === activeTabId) {
    home.classList.add('is-hidden');
    view.hidden = false;
    urlInput.value = url;
    renderTabs();
    hideStatus();
  }
  persistTabs();

  if (!controller) {
    pendingUrl = url;
    showStatus(
      'Starting Scramjet',
      scramjetError || 'Preparing the proxy and service worker, then this page will load.',
      () => {
        hideStatus();
        bootScramjet();
      }
    );
    return;
  }

  let frame;
  try {
    frame = ensureFrame(tab);
  } catch (err) {
    showStatus('Scramjet unavailable', err.message, () => navigate(url));
    return;
  }

  if (tab.iframe) tab.iframe.style.display = tab.id === activeTabId ? 'block' : 'none';

  clearTimeout(tab.timer);
  tab.timer = setTimeout(() => {
    if (!tab.iframe || tab.iframe.style.display === 'none') return;
    showStatus(
      'This page did not load',
      'Scramjet could not reach ' + url + '. The Wisp proxy (' + prefs.wisp + ') may be unreachable from here.',
      () => navigate(url)
    );
  }, 15000);

  tab.iframe.onload = () => {
    clearTimeout(tab.timer);
    hideStatus();
  };

  try {
    frame.go(url);
  } catch (err) {
    showStatus('Navigation failed', err.message, () => navigate(url));
  }
}

function goHome() {
  const tab = activeTab();
  if (!tab) return;
  tab.url = null;
  tab.title = 'New Tab';
  if (tab.iframe) tab.iframe.style.display = 'none';
  view.hidden = true;
  home.classList.remove('is-hidden');
  urlInput.value = '';
  document.getElementById('achroma-status-version').textContent = 'v1';
  renderTabs();
  persistTabs();
  hideStatus();
}

/* ---------------- shortcuts ---------------- */

function shortcutIcon(label) {
  const found = document.querySelector('#f0-sidebar-shortcuts [aria-label="' + label + '"] img');
  if (found) return found.getAttribute('src');
  return (
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>'
    )
  );
}

function savedShortcuts() {
  const stored = readJson(SHORTCUTS_KEY, null);
  return Array.isArray(stored) ? stored : [];
}

function renderShortcuts() {
  const rail = document.getElementById('f0-sidebar-shortcuts');
  if (!rail) return;
  const custom = savedShortcuts();
  rail.querySelectorAll('[data-custom-shortcut]').forEach((el) => el.remove());
  custom.forEach((item) => {
    const el = document.createElement('div');
    el.dataset.customShortcut = item.label;
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', item.label);
    el.title = item.label;
    el.innerHTML = '<img alt="' + item.label + '" src="' + shortcutIcon(item.label) + '">';
    el.style.fontSize = '11px';
    el.style.fontWeight = '600';
    el.style.color = 'rgba(255,255,255,0.75)';
    el.textContent = item.label.slice(0, 1).toUpperCase();
    el.addEventListener('click', () => navigate(item.url));
    rail.insertBefore(el, addShortcutBtn);
  });
}

function addShortcut() {
  const raw = window.prompt('Add a shortcut — enter a name and a URL, separated by a comma:', 'Example, example.com');
  if (!raw) return;
  const [namePart, urlPart] = raw.split(',');
  const label = (namePart || '').trim();
  const url = normalizeInput((urlPart || '').trim());
  if (!label || !url) {
    toast('Shortcut needs a name and a URL, e.g. "Example, example.com".');
    return;
  }
  const custom = savedShortcuts();
  custom.push({ label, url });
  writeJson(SHORTCUTS_KEY, custom);
  renderShortcuts();
  toast('Added shortcut "' + label + '".');
}

/* ---------------- layout ---------------- */

function applyLayout(layout, announce = false) {
  prefs.layout = layout === 'compact' ? 'compact' : 'classic';
  root.classList.toggle('layout-compact', prefs.layout === 'compact');
  root.classList.toggle('layout-classic', prefs.layout === 'classic');
  layoutClassic.setAttribute('aria-checked', String(prefs.layout === 'classic'));
  layoutCompact.setAttribute('aria-checked', String(prefs.layout === 'compact'));
  document.querySelectorAll('.achroma-layout-row [data-layout]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.layout === prefs.layout);
  });
  savePrefs();
  if (announce) toast(prefs.layout === 'compact' ? 'Compact layout applied.' : 'Classic layout applied.');
}

function openLayoutPicker() {
  layoutModal.hidden = false;
  applyLayout(prefs.layout);
}

function closeLayoutPicker() {
  layoutModal.hidden = true;
}

/* ---------------- settings ---------------- */

function openSettings() {
  settingsPanel.hidden = false;
  document.getElementById('achroma-home-input').value = prefs.homeUrl;
  document.getElementById('achroma-search-input').value = prefs.search;
  document.getElementById('achroma-wisp-input').value = prefs.wisp;
  setScramjetState(scramjetState, scramjetError);
}

function closeSettings() {
  settingsPanel.hidden = true;
}

function bindSettings() {
  document.getElementById('achroma-settings-close').addEventListener('click', closeSettings);
  document.getElementById('achroma-open-layout').addEventListener('click', openLayoutPicker);
  document.querySelectorAll('.achroma-layout-row [data-layout]').forEach((btn) => {
    btn.addEventListener('click', () => applyLayout(btn.dataset.layout, true));
  });

  const commit = (id, key, transform) => {
    const el = document.getElementById(id);
    el.addEventListener('change', () => {
      const value = transform ? transform(el.value) : el.value.trim();
      if (!value) return;
      prefs[key] = value;
      savePrefs();
      if (key === 'wisp') bootScramjet();
      toast('Saved.');
    });
  };

  commit('achroma-home-input', 'homeUrl', (v) => normalizeInput(v));
  commit('achroma-search-input', 'search', (v) => (v.includes('%s') ? v.replace('%s', '') : v));
  commit('achroma-wisp-input', 'wisp', (v) => {
    const value = v.trim();
    if (!value) return null;
    const withScheme = /^wss?:\/\//.test(value) ? value : 'wss://' + value;
    return withScheme.endsWith('/') ? withScheme : withScheme + '/';
  });

  document.getElementById('achroma-clear-tabs').addEventListener('click', () => {
    writeJson(TABS_KEY, []);
    writeJson(SHORTCUTS_KEY, []);
    tabs.slice().forEach((t) => {
      if (t.iframe) t.iframe.remove();
    });
    tabs.length = 0;
    renderShortcuts();
    newTab();
    toast('Tabs and shortcuts reset.');
  });
}

/* ---------------- chrome wiring ---------------- */

function bindChrome() {
  urlInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      navigate(urlInput.value);
      urlInput.blur();
    } else if (event.key === 'Escape') {
      urlInput.value = (activeTab() && activeTab().url) || '';
      urlInput.blur();
    }
  });
  urlInput.addEventListener('focus', () => urlInput.select());

  const homeSearch = document.querySelector('#achroma-home .cn93');
  if (homeSearch) {
    homeSearch.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        navigate(homeSearch.value);
        homeSearch.value = '';
      }
    });
  }

  newTabBtn.addEventListener('click', () => newTab());
  backBtn.addEventListener('click', () => {
    const tab = activeTab();
    if (tab && tab.frame) tab.frame.back();
  });
  forwardBtn.addEventListener('click', () => {
    const tab = activeTab();
    if (tab && tab.frame) tab.frame.forward();
  });
  reloadBtn.addEventListener('click', () => {
    const tab = activeTab();
    if (tab && tab.frame && tab.url) tab.frame.reload();
  });

  focusBtn.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch (err) {
      toast('Fullscreen was blocked: ' + err.message);
    }
  });

  sidebarToggle.addEventListener('click', () => {
    const collapsed = root.classList.toggle('sidebar-collapsed');
    root.classList.remove('sidebar-open');
    if (!collapsed) root.classList.add('sidebar-open');
    sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    sidebarToggle.setAttribute('aria-label', collapsed ? 'Open sidebar' : 'Collapse sidebar');
  });

  navCollapse.addEventListener('click', () => {
    const collapsed = root.classList.toggle('nav-collapsed');
    navCollapse.setAttribute('aria-expanded', String(!collapsed));
    document.getElementById('f0-sidebar-nav-collapse-label').textContent = collapsed ? 'Expand' : 'Collapse';
  });

  // Shortcut rail
  document.querySelectorAll('#f0-sidebar-shortcuts [aria-label]').forEach((el) => {
    const label = el.getAttribute('aria-label');
    const preset = DEFAULT_SHORTCUTS.find((s) => s.label === label);
    if (!preset) return;
    el.addEventListener('click', () => navigate(preset.url));
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') navigate(preset.url);
    });
  });
  addShortcutBtn.addEventListener('click', addShortcut);

  // Sidebar nav
  document.querySelectorAll('#f0-sidebar-nav-grid [aria-label]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const label = btn.getAttribute('aria-label');
      if (label === 'Settings') {
        openSettings();
        return;
      }
      if (label === 'Shop' || label === 'VMs' || label === 'Linkgen') {
        toast(NOT_IN_BUILD[label.toLowerCase()] || label + ' is not part of this build.');
        return;
      }
      const target = NAV_TARGETS[label];
      if (target) navigate(target);
    });
  });

  // Home category chips
  document.querySelectorAll('#achroma-chips [data-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.target;
      if (NOT_IN_BUILD[target]) {
        toast(NOT_IN_BUILD[target]);
        return;
      }
      const map = { games: 'Games', music: 'Music', movies: 'Movies', ai: 'AI', chat: 'Chat' };
      const dest = NAV_TARGETS[map[target]];
      if (dest) navigate(dest);
    });
  });

  // Layout picker
  layoutClassic.addEventListener('click', () => applyLayout('classic'));
  layoutCompact.addEventListener('click', () => applyLayout('compact'));
  layoutConfirm.addEventListener('click', () => {
    applyLayout(prefs.layout, true);
    closeLayoutPicker();
  });
  layoutModal.addEventListener('click', (event) => {
    if (event.target === layoutModal) closeLayoutPicker();
  });

  document.querySelectorAll('#achroma-topbar .cn83, #achroma-topbar .cn86').forEach((btn) => {
    btn.addEventListener('click', () => {
      toast(btn.classList.contains('cn83') ? NOT_IN_BUILD.plus : NOT_IN_BUILD.sync);
    });
  });

  document.addEventListener('keydown', (event) => {
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      urlInput.focus();
    } else if (mod && event.key.toLowerCase() === 't') {
      event.preventDefault();
      newTab();
    } else if (mod && event.key.toLowerCase() === 'w') {
      event.preventDefault();
      if (activeTabId) closeTab(activeTabId);
    } else if (event.key === 'Escape') {
      closeSettings();
      closeLayoutPicker();
    } else if (event.altKey && event.key === 'ArrowLeft') {
      const tab = activeTab();
      if (tab && tab.frame) tab.frame.back();
    } else if (event.altKey && event.key === 'ArrowRight') {
      const tab = activeTab();
      if (tab && tab.frame) tab.frame.forward();
    }
  });
}

/* ---------------- ambient dot field ---------------- */

function animateDots() {
  const canvas = document.getElementById('f0-dots');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dots = [];
  let w = 0;
  let h = 0;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    w = canvas.width = Math.max(1, Math.floor(rect.width || window.innerWidth));
    h = canvas.height = Math.max(1, Math.floor(rect.height || window.innerHeight));
  };
  resize();
  window.addEventListener('resize', resize);

  const count = Math.min(90, Math.round((w * h) / 26000));
  for (let i = 0; i < count; i++) {
    dots.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.6 + Math.random() * 1.5,
      vx: (Math.random() - 0.5) * 0.16,
      vy: (Math.random() - 0.5) * 0.16,
      a: 0.12 + Math.random() * 0.4
    });
  }

  const tick = () => {
    ctx.clearRect(0, 0, w, h);
    for (const dot of dots) {
      dot.x += dot.vx;
      dot.y += dot.vy;
      if (dot.x < 0 || dot.x > w) dot.vx *= -1;
      if (dot.y < 0 || dot.y > h) dot.vy *= -1;
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,255,255,' + dot.a + ')';
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------------- boot ---------------- */

function restoreTabs() {
  const saved = readJson(TABS_KEY, []);
  if (Array.isArray(saved) && saved.length) {
    saved.slice(0, 12).forEach((item) => {
      tabs.push(makeTab(item && item.url ? item.url : null));
    });
    activeTabId = tabs[0].id;
    renderTabs();
    const first = tabs[0];
    if (first.url) {
      // Navigation waits for the controller; queue it once Scramjet is ready.
      pendingUrl = first.url;
      home.classList.add('is-hidden');
      view.hidden = false;
      urlInput.value = first.url;
    }
  } else {
    tabs.push(makeTab());
    activeTabId = tabs[0].id;
    renderTabs();
  }
}

function staggerWordmark() {
  const paths = document.querySelectorAll('#achroma-home .mask-path');
  paths.forEach((path, index) => {
    path.style.animationDelay = Math.min(700, index * 3) + 'ms';
  });
}

function init() {
  applyLayout(prefs.layout);
  staggerWordmark();
  restoreTabs();
  renderShortcuts();
  bindChrome();
  bindSettings();
  setScramjetState('idle');
  animateDots();
  bootScramjet();
  const version = document.getElementById('achroma-status-build');
  if (version) version.textContent = 'cgOS build';
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
