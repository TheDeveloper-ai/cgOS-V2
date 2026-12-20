/* ------------------------------------------------------------------
   cgOS App Store — app.js
   Store UI + installation logic. Talks to the cgOS shell through
   window.parent.cgosStore when embedded; falls back to localStorage
   in standalone preview. Never fakes a successful install.
------------------------------------------------------------------- */

(function () {
  'use strict';

  /* ---------- catalog (read-only) ---------- */

  var CATALOG = Array.isArray(window.CGOS_CATALOG) ? window.CGOS_CATALOG : [];
  var BY_ID = (window.CGOS_CATALOG_BY_ID && typeof window.CGOS_CATALOG_BY_ID === 'object')
    ? window.CGOS_CATALOG_BY_ID : {};
  var CATEGORIES = Array.isArray(window.CGOS_CATEGORIES) ? window.CGOS_CATEGORIES : [];

  /* ---------- small utilities ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function fmtCount(n) {
    n = Number(n) || 0;
    if (n >= 1000) {
      var k = n / 1000;
      return (k >= 100 ? Math.round(k) : Math.round(k * 10) / 10) + 'k';
    }
    return String(n);
  }

  /* ---------- parent install API ---------- */

  var remote = null;
  try {
    if (window.parent && window.parent !== window && window.parent.cgosStore) {
      remote = window.parent.cgosStore;
    }
  } catch (err) { remote = null; }

  var LS_IDS = 'cgos_installed_v1';
  var LS_VERS = 'cgos_installed_versions_v1';

  function lsIds() {
    try {
      var v = JSON.parse(localStorage.getItem(LS_IDS) || '[]');
      if (!Array.isArray(v)) return [];
      return v.filter(function (x) { return typeof x === 'string'; });
    } catch (err) { return []; }
  }

  function lsWriteIds(ids) {
    try { localStorage.setItem(LS_IDS, JSON.stringify(ids)); } catch (err) { /* private mode */ }
  }

  function lsVers() {
    try {
      var v = JSON.parse(localStorage.getItem(LS_VERS) || '{}');
      return (v && typeof v === 'object') ? v : {};
    } catch (err) { return {}; }
  }

  function lsWriteVers(v) {
    try { localStorage.setItem(LS_VERS, JSON.stringify(v)); } catch (err) { /* private mode */ }
  }

  function listInstalled() {
    if (remote) {
      try {
        var r = remote.list();
        if (Array.isArray(r)) {
          return r.filter(function (x) { return typeof x === 'string'; });
        }
      } catch (err) { /* fall through */ }
    }
    return lsIds();
  }

  function isInstalled(id) {
    if (remote) {
      try {
        var r = remote.isInstalled(id);
        if (typeof r === 'boolean') return r;
      } catch (err) { /* fall through */ }
      return listInstalled().indexOf(id) > -1;
    }
    return lsIds().indexOf(id) > -1;
  }

  function installedVersion(id) {
    if (remote) {
      try {
        var r = remote.version(id);
        if (typeof r === 'string' && r) return r;
      } catch (err) { /* fall through */ }
      return null;
    }
    var v = lsVers()[id];
    return typeof v === 'string' && v ? v : null;
  }

  function normalizeResult(r, failReason) {
    if (r && typeof r === 'object' && typeof r.ok === 'boolean') {
      return { ok: r.ok, reason: r.reason };
    }
    if (r === true) return { ok: true };
    return { ok: false, reason: failReason };
  }

  /* Runs the real install through the parent API. In standalone preview
     falls back to localStorage. Never reports success unless it happened. */
  async function runInstall(id) {
    if (remote) {
      try {
        var raw = (typeof remote.install === 'function') ? remote.install(id) : null;
        if (raw && typeof raw.then === 'function') raw = await raw;
        return normalizeResult(raw, 'cgOS did not confirm the installation.');
      } catch (err) {
        return { ok: false, reason: 'Install failed (' + ((err && err.message) || 'system error') + ').' };
      }
    }
    var ids = lsIds();
    if (ids.indexOf(id) === -1) { ids.push(id); lsWriteIds(ids); }
    var vers = lsVers();
    vers[id] = BY_ID[id] ? BY_ID[id].version : '1.0.0';
    lsWriteVers(vers);
    return { ok: true, id: id };
  }

  async function runUninstall(id) {
    if (remote) {
      try {
        var raw = (typeof remote.uninstall === 'function') ? remote.uninstall(id) : null;
        if (raw && typeof raw.then === 'function') raw = await raw;
        return normalizeResult(raw, 'cgOS did not confirm the uninstall.');
      } catch (err) {
        return { ok: false, reason: 'Uninstall failed (' + ((err && err.message) || 'system error') + ').' };
      }
    }
    var ids = lsIds();
    var i = ids.indexOf(id);
    if (i > -1) { ids.splice(i, 1); lsWriteIds(ids); }
    var vers = lsVers();
    delete vers[id];
    lsWriteVers(vers);
    return { ok: true };
  }

  function launchApp(id) {
    if (remote) {
      try {
        if (typeof remote.launch === 'function') {
          var r = remote.launch(id);
          if (r && typeof r === 'object' && r.ok === false) {
            toast('Could not launch: ' + (r.reason || 'unknown reason'), 'error');
          }
          return;
        }
        toast('This app has no launch support in this cgOS build.', 'warn');
        return;
      } catch (err) {
        toast('Could not launch the app (' + ((err && err.message) || 'system error') + ').', 'error');
        return;
      }
    }
    toast('Launch is only available inside cgOS.', 'warn');
  }

  /* ---------- version comparison ---------- */

  function cmpVersion(a, b) {
    if (!a || !b) return 0;
    var pa = String(a).split('.');
    var pb = String(b).split('.');
    var n = Math.max(pa.length, pb.length);
    for (var i = 0; i < n; i++) {
      var x = parseInt(pa[i], 10) || 0;
      var y = parseInt(pb[i], 10) || 0;
      if (x !== y) return x > y ? 1 : -1;
    }
    return 0;
  }

  function hasUpdate(app) {
    if (!app || app.kind === 'soon') return false;
    if (!isInstalled(app.id)) return false;
    var v = installedVersion(app.id);
    if (!v) return false;
    return cmpVersion(app.version, v) > 0;
  }

  /* ---------- state ---------- */

  var els = {};
  var state = {
    view: 'discover',   // discover | categories | category | installed | updates | detail | search
    id: null,
    category: null,
    query: '',
    back: null
  };
  var installing = {};          // id -> true while an install is in flight
  var heroTimer = null;
  var heroIndex = 0;
  var heroPaused = false;

  /* ---------- shared render helpers ---------- */

  function starsHtml(rating) {
    rating = Number(rating) || 0;
    if (rating <= 0) return '<span class="rating-num">Not yet rated</span>';
    var pct = Math.max(0, Math.min(100, (rating / 5) * 100));
    return '<span class="stars" role="img" aria-label="' + rating + ' out of 5 stars">' +
      '<span class="stars-bg" aria-hidden="true">★★★★★</span>' +
      '<span class="stars-fill" aria-hidden="true" style="width:' + pct.toFixed(1) + '%">★★★★★</span>' +
      '</span>';
  }

  function ratingHtml(app) {
    if (!app.rating || !app.reviews) return starsHtml(app.rating);
    return starsHtml(app.rating) +
      ' <span class="rating-num">' + app.rating.toFixed(1) + '</span>' +
      ' <span class="rating-num">· ' + fmtCount(app.reviews) + ' ratings</span>';
  }

  function kindBadge(kind) {
    if (kind === 'native') return '<span class="badge badge-native">cgOS app</span>';
    if (kind === 'web') return '<span class="badge badge-web">Opens in Achroma</span>';
    return '<span class="badge badge-soon">Coming soon</span>';
  }

  function isSystemApp(app) {
    // Only the apps cgOS itself depends on are protected; other native apps
    // (cgChess, Assistant, Chat, Camera…) can be uninstalled and reinstalled.
    return !!app && ['achroma', 'settings', 'appstore'].indexOf(app.id) !== -1;
  }

  /* The inline install-state control used on cards and rows. */
  function controlHtml(app) {
    if (!app) return '';
    if (app.kind === 'soon') return '<span class="badge badge-soon">Coming soon</span>';
    if (installing[app.id]) return '<button class="btn installing" disabled>Installing…</button>';
    if (isInstalled(app.id)) {
      if (hasUpdate(app)) {
        return '<button class="btn btn-update" data-action="install" data-id="' + esc(app.id) + '">Update</button>';
      }
      return '<button class="btn btn-open" data-action="open" data-id="' + esc(app.id) + '">Open</button>';
    }
    return '<button class="btn btn-get" data-action="install" data-id="' + esc(app.id) + '">Get</button>';
  }

  function iconImg(app, cls) {
    return '<img class="' + cls + '" src="' + esc(app.icon) + '" alt="" loading="lazy" draggable="false" />';
  }

  /* Compact card used inside horizontal rows. */
  function cardMini(app) {
    return '<div class="card" role="button" tabindex="0" data-action="detail" data-id="' + esc(app.id) + '">' +
      iconImg(app, 'card-icon') +
      '<div class="card-name">' + esc(app.name) + '</div>' +
      '<div class="card-meta">' + starsHtml(app.rating) + '</div>' +
      '<div class="card-cat">' + esc(app.category) + '</div>' +
      controlHtml(app) +
      '</div>';
  }

  /* Wide row used in lists (category, search, installed, updates). */
  function rowCard(app, extraMetaHtml) {
    var meta = starsHtml(app.rating) +
      ' <span class="rating-num">' + (app.rating ? app.rating.toFixed(1) : '—') + '</span>' +
      ' <span class="detail-dot">·</span> <span>' + esc(app.category) + '</span>' +
      ' <span class="detail-dot">·</span> <span>' + esc(app.size) + '</span>' +
      (extraMetaHtml || '');
    return '<div class="row-card" role="button" tabindex="0" data-action="detail" data-id="' + esc(app.id) + '">' +
      iconImg(app, 'row-card-icon') +
      '<div class="row-card-body">' +
        '<div class="row-card-name">' + esc(app.name) + ' ' + kindBadge(app.kind) + '</div>' +
        '<div class="row-card-tag">' + esc(app.tagline) + '</div>' +
        '<div class="row-card-meta">' + meta + '</div>' +
      '</div>' +
      '<div class="row-card-actions">' + controlHtml(app) + '</div>' +
      '</div>';
  }

  function rowSection(title, apps, category) {
    if (!apps || !apps.length) return '';
    var seeAll = category
      ? '<button class="row-see-all" data-action="nav" data-view="category" data-category="' + esc(category) + '">See all</button>'
      : '';
    return '<section class="row" aria-label="' + esc(title) + '">' +
      '<div class="row-head"><h2 class="row-title">' + esc(title) + '</h2>' + seeAll + '</div>' +
      '<div class="row-scroll">' + apps.map(cardMini).join('') + '</div>' +
      '</section>';
  }

  function emptyStateHtml(glyph, title, sub) {
    return '<div class="empty-state">' +
      '<div class="empty-glyph" aria-hidden="true">' + glyph + '</div>' +
      '<div class="empty-title">' + esc(title) + '</div>' +
      '<div class="empty-sub">' + esc(sub) + '</div>' +
      '</div>';
  }

  function catalogMissingHtml() {
    return '<div class="page">' +
      emptyStateHtml('⚠', 'Catalog unavailable',
        'The app catalog could not be loaded. Reopen the App Store from cgOS and try again.') +
      '</div>';
  }

  function appsInCategory(cat) {
    return CATALOG.filter(function (a) { return a.category === cat; });
  }

  function catColor(cat) {
    for (var i = 0; i < CATALOG.length; i++) {
      if (CATALOG[i].category === cat && CATALOG[i].color) return CATALOG[i].color;
    }
    return '#6d5efc';
  }

  /* ---------- views ---------- */

  function viewDiscover() {
    var featured = CATALOG.filter(function (a) { return a.featured; });
    if (!featured.length) {
      featured = CATALOG.slice(0, 3);
    }
    heroIndex = 0;

    var slides = featured.map(function (app, i) {
      return '<div class="hero-slide' + (i === 0 ? ' active' : '') + '" role="button" tabindex="0" ' +
        'data-action="detail" data-id="' + esc(app.id) + '" ' +
        'aria-label="Open details for ' + esc(app.name) + '" ' +
        'style="--hero-glow:' + esc(app.color) + '59">' +
        '<div class="hero-bg" aria-hidden="true"></div>' +
        iconImg(app, 'hero-icon') +
        '<div class="hero-info">' +
          '<div class="hero-badge">' + kindBadge(app.kind) + '</div>' +
          '<h1 class="hero-name">' + esc(app.name) + '</h1>' +
          '<p class="hero-tagline">' + esc(app.tagline) + '</p>' +
          '<div class="hero-meta">' + ratingHtml(app) + ' <span class="detail-dot">·</span> <span>' + esc(app.category) + '</span></div>' +
        '</div>' +
        '<div class="hero-cta">' + controlHtml(app) + '</div>' +
        '</div>';
    }).join('');

    var dots = featured.map(function (app, i) {
      return '<button class="hero-dot' + (i === 0 ? ' active' : '') + '" data-action="hero-dot" ' +
        'data-index="' + i + '" aria-label="Show ' + esc(app.name) + '"></button>';
    }).join('');

    var featuredRow = CATALOG.filter(function (a) { return a.featured; }).slice(0, 12);
    var soon = CATALOG.filter(function (a) { return a.kind === 'soon'; }).slice(0, 5);
    var fresh = CATALOG.filter(function (a) {
      return a.kind !== 'soon' && !a.featured && (Number(a.rating) || 0) >= 4.6;
    }).slice(0, 7);

    var catCounts = CATEGORIES.map(function (c) {
      return { cat: c, n: appsInCategory(c).length };
    }).filter(function (x) { return x.n > 0; })
      .sort(function (a, b) { return b.n - a.n; });

    var html = '<div class="page">' +
      '<section class="hero" id="hero" aria-label="Featured apps">' +
        '<div class="hero-slides">' + slides + '</div>' +
        '<div class="hero-dots">' + dots + '</div>' +
      '</section>' +
      rowSection('Featured', featuredRow.length ? featuredRow : CATALOG.slice(0, 8));

    for (var i = 0; i < Math.min(4, catCounts.length); i++) {
      var c = catCounts[i].cat;
      html += rowSection(c, appsInCategory(c).slice(0, 10), c);
    }

    html += rowSection('New & noteworthy', soon.concat(fresh));
    html += '</div>';
    return html;
  }

  function viewCategories() {
    var tiles = CATEGORIES.map(function (c) {
      var n = appsInCategory(c).length;
      return '<button class="cat-tile" data-action="nav" data-view="category" data-category="' + esc(c) + '" ' +
        'style="--cat-glow:' + esc(catColor(c)) + '4d">' +
        '<span>' + esc(c) + '</span><span class="cat-count">' + n + '</span>' +
        '</button>';
    }).join('');
    return '<div class="page">' +
      '<h1 class="page-title">Categories</h1>' +
      '<p class="page-sub">Browse every corner of the cgOS catalog.</p>' +
      '<div class="cat-grid">' + tiles + '</div>' +
      '</div>';
  }

  function viewCategory() {
    var cat = state.category || '';
    var apps = appsInCategory(cat);
    return '<div class="page">' +
      '<button class="back-btn" data-action="back">‹ Back</button>' +
      '<h1 class="page-title">' + esc(cat) + '</h1>' +
      '<p class="page-sub">' + apps.length + ' ' + (apps.length === 1 ? 'app' : 'apps') + ' in this category.</p>' +
      '<div class="list">' + apps.map(function (a) { return rowCard(a); }).join('') + '</div>' +
      '</div>';
  }

  function viewInstalled() {
    var ids = listInstalled();
    var rows = [];
    for (var i = 0; i < ids.length; i++) {
      var app = BY_ID[ids[i]];
      if (!app) continue;
      var sys = isSystemApp(app);
      var uninstallBtn = sys
        ? '<button class="btn btn-danger" disabled title="System app — part of cgOS and cannot be removed.">Uninstall</button>'
        : '<button class="btn btn-danger" data-action="uninstall" data-id="' + esc(app.id) + '">Uninstall</button>';
      var extra = ' <span class="detail-dot">·</span> <span>v' + esc(installedVersion(app.id) || app.version) + '</span>';
      if (hasUpdate(app)) extra += ' <span class="detail-dot">·</span> <span style="color:var(--ok)">Update available</span>';
      rows.push(
        '<div class="row-card" role="button" tabindex="0" data-action="detail" data-id="' + esc(app.id) + '">' +
        iconImg(app, 'row-card-icon') +
        '<div class="row-card-body">' +
          '<div class="row-card-name">' + esc(app.name) + ' ' + kindBadge(app.kind) + '</div>' +
          '<div class="row-card-tag">' + esc(app.tagline) + '</div>' +
          '<div class="row-card-meta">' + extra + '</div>' +
        '</div>' +
        '<div class="row-card-actions">' +
          controlHtml(app) +
          uninstallBtn +
        '</div>' +
        '</div>'
      );
    }

    if (!rows.length) {
      return '<div class="page">' +
        '<h1 class="page-title">Installed</h1>' +
        emptyStateHtml('⬇', 'Nothing installed yet',
          remote ? 'Apps you install from the store will appear here.' :
            'Standalone preview — nothing is installed in this browser yet. Apps you install here are saved locally only.') +
        '</div>';
    }

    return '<div class="page">' +
      '<h1 class="page-title">Installed</h1>' +
      '<p class="page-sub">' + rows.length + ' ' + (rows.length === 1 ? 'app' : 'apps') +
      (remote ? '' : ' — standalone preview, stored in this browser.') + '</p>' +
      '<div class="list">' + rows.join('') + '</div>' +
      '</div>';
  }

  function viewUpdates() {
    var ids = listInstalled();
    var updates = [];
    for (var i = 0; i < ids.length; i++) {
      var app = BY_ID[ids[i]];
      if (app && hasUpdate(app)) updates.push(app);
    }

    if (!updates.length) {
      return '<div class="page">' +
        '<h1 class="page-title">Updates</h1>' +
        emptyStateHtml('✓', 'Everything is up to date',
          'All of your installed apps are running the latest version available in the catalog.') +
        '<div class="updates-hint">Updates appear here whenever a catalog version is newer than the version installed on your system.</div>' +
        '</div>';
    }

    var rows = updates.map(function (app) {
      var cur = installedVersion(app.id) || '—';
      return '<div class="row-card" role="button" tabindex="0" data-action="detail" data-id="' + esc(app.id) + '">' +
        iconImg(app, 'row-card-icon') +
        '<div class="row-card-body">' +
          '<div class="row-card-name">' + esc(app.name) + ' ' + kindBadge(app.kind) + '</div>' +
          '<div class="row-card-tag">' + esc(app.tagline) + '</div>' +
          '<div class="row-card-meta"><span>v' + esc(cur) + '</span> <span class="detail-dot">→</span> ' +
            '<span style="color:var(--ok)">v' + esc(app.version) + '</span></div>' +
        '</div>' +
        '<div class="row-card-actions"><button class="btn btn-update" data-action="install" data-id="' + esc(app.id) + '">Update</button></div>' +
        '</div>';
    }).join('');

    return '<div class="page">' +
      '<h1 class="page-title">Updates</h1>' +
      '<p class="page-sub">' + updates.length + ' ' + (updates.length === 1 ? 'update' : 'updates') + ' available.</p>' +
      '<div class="list">' + rows + '</div>' +
      '</div>';
  }

  function viewSearch() {
    var q = (state.query || '').toLowerCase();
    var results = CATALOG.filter(function (a) {
      return (a.name + ' ' + a.tagline + ' ' + a.category).toLowerCase().indexOf(q) > -1;
    });

    if (!results.length) {
      return '<div class="page">' +
        '<h1 class="page-title">Results</h1>' +
        emptyStateHtml('⌕', 'No results for “' + esc(state.query) + '”',
          'Try a different name, category or keyword.') +
        '</div>';
    }

    return '<div class="page">' +
      '<h1 class="page-title">Results</h1>' +
      '<p class="page-sub">' + results.length + ' ' + (results.length === 1 ? 'match' : 'matches') + ' for “' + esc(state.query) + '”.</p>' +
      '<div class="list">' + results.map(function (a) { return rowCard(a); }).join('') + '</div>' +
      '</div>';
  }

  function shotHtml(s, app) {
    return '<figure class="shot">' +
      '<div class="shot-frame" style="background:linear-gradient(160deg, ' + esc(s.from) + ', ' + esc(s.to) + ')">' +
        '<div class="shot-notch" aria-hidden="true"></div>' +
        '<div class="shot-glyph" aria-hidden="true">' + esc((app && app.name) ? app.name.charAt(0) : '◆') + '</div>' +
        '<div class="shot-title">' + esc(s.title) + '</div>' +
        '<div class="shot-bar" aria-hidden="true"></div>' +
      '</div>' +
      '<figcaption class="shot-caption">Concept preview</figcaption>' +
      '</figure>';
  }

  function viewDetail() {
    var app = BY_ID[state.id];
    if (!app) {
      return '<div class="page">' +
        '<button class="back-btn" data-action="back">‹ Back</button>' +
        emptyStateHtml('⚠', 'App not found', 'This app is not in the catalog.') +
        '</div>';
    }

    var installed = app.kind !== 'soon' && isInstalled(app.id);
    var updating = installed && hasUpdate(app);

    /* action area */
    var actions = '';
    var note = '';
    if (app.kind === 'soon') {
      actions = '<span class="badge badge-soon" style="font-size:12.5px;padding:8px 16px">Coming soon</span>';
      note = 'Announced for a future cgOS release.';
    } else {
      if (installing[app.id]) {
        actions = '<button class="btn installing" disabled>Installing…</button>';
      } else if (updating) {
        actions = '<button class="btn btn-update" data-action="install" data-id="' + esc(app.id) + '">Update</button>';
      } else if (installed) {
        actions = '<button class="btn btn-open" data-action="open" data-id="' + esc(app.id) + '">Open</button>';
      } else {
        actions = '<button class="btn btn-get" data-action="install" data-id="' + esc(app.id) + '">Get</button>';
      }
      if (isSystemApp(app)) {
        actions += '<button class="btn btn-danger" disabled title="System app — part of cgOS and cannot be removed.">Uninstall</button>';
        note = 'System app — part of cgOS and cannot be removed.';
      } else if (installed) {
        actions += '<button class="btn btn-danger" data-action="uninstall" data-id="' + esc(app.id) + '">Uninstall</button>';
        note = app.kind === 'web'
          ? 'Uninstalling removes it from your launcher and Quick Launch.'
          : 'Uninstalling removes it from your launcher; reinstall it any time from the store.';
      } else if (app.kind === 'web') {
        note = 'Opens in Achroma once installed.';
      }
    }

    var whatsNew;
    if (app.kind === 'soon') {
      whatsNew = 'This app has not shipped yet. Features are still being designed and the release date is not announced.';
    } else {
      whatsNew = 'Version ' + esc(app.version) + ' brings ' + esc(app.tagline.toLowerCase()) +
        '. This release includes performance improvements, a refreshed cgOS V2 interface and tighter integration with the rest of the system.';
    }

    var shots = (app.screens || []).map(function (s) { return shotHtml(s, app); }).join('');

    return '<div class="page">' +
      '<button class="back-btn" data-action="back">‹ Back</button>' +

      '<section class="detail-band" style="--app-glow:' + esc(app.color) + '59">' +
        '<div class="detail-band-bg" aria-hidden="true"></div>' +
        iconImg(app, 'detail-icon') +
        '<div class="detail-band-body">' +
          '<div class="detail-name">' + esc(app.name) + '</div>' +
          '<div class="detail-dev">' + esc(app.developer) + '</div>' +
          '<div class="detail-meta">' + kindBadge(app.kind) + '</div>' +
          '<div class="detail-meta">' + ratingHtml(app) +
            ' <span class="detail-dot">·</span> <span>' + esc(app.size) + '</span>' +
            ' <span class="detail-dot">·</span> <span>v' + esc(app.version) + '</span>' +
            ' <span class="detail-dot">·</span> <span>' + esc(app.category) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="detail-actions">' + actions +
          (note ? '<div class="action-note">' + esc(note) + '</div>' : '') +
        '</div>' +
      '</section>' +

      '<section class="detail-section">' +
        '<h2 class="detail-section-title">About</h2>' +
        '<p class="detail-desc">' + esc(app.description) + '</p>' +
      '</section>' +

      (shots ? (
        '<section class="detail-section">' +
        '<h2 class="detail-section-title">Preview</h2>' +
        '<div class="shot-gallery">' + shots + '</div>' +
        '<p class="gallery-note">Stylised concept artwork — not actual screenshots.</p>' +
        '</section>'
      ) : '') +

      '<section class="detail-section">' +
        '<h2 class="detail-section-title">What\u2019s new</h2>' +
        '<div class="whats-new">' +
          '<span class="whats-new-version">v' + esc(app.version) + '</span>' +
          '<p>' + esc(whatsNew) + '</p>' +
        '</div>' +
      '</section>' +

      '<section class="detail-section">' +
        '<h2 class="detail-section-title">Information</h2>' +
        '<div class="info-grid">' +
          '<div class="info-cell"><div class="info-label">Developer</div><div class="info-value">' + esc(app.developer) + '</div></div>' +
          '<div class="info-cell"><div class="info-label">Size</div><div class="info-value">' + esc(app.size) + '</div></div>' +
          '<div class="info-cell"><div class="info-label">Version</div><div class="info-value">' + esc(app.version) + '</div></div>' +
          '<div class="info-cell"><div class="info-label">Category</div><div class="info-value">' + esc(app.category) + '</div></div>' +
          '<div class="info-cell"><div class="info-label">Type</div><div class="info-value">' +
            (app.kind === 'native' ? 'cgOS app' : app.kind === 'web' ? 'Web app (Achroma)' : 'Announced') + '</div></div>' +
        '</div>' +
      '</section>' +
      '</div>';
  }

  /* ---------- hero rotation ---------- */

  function heroNodes() {
    return {
      slides: els.view.querySelectorAll('#hero .hero-slide'),
      dots: els.view.querySelectorAll('#hero .hero-dot')
    };
  }

  function setHero(i) {
    var n = heroNodes();
    if (!n.slides.length) return;
    heroIndex = ((i % n.slides.length) + n.slides.length) % n.slides.length;
    for (var s = 0; s < n.slides.length; s++) {
      n.slides[s].classList.toggle('active', s === heroIndex);
      n.slides[s].setAttribute('aria-hidden', s === heroIndex ? 'false' : 'true');
    }
    for (var d = 0; d < n.dots.length; d++) {
      n.dots[d].classList.toggle('active', d === heroIndex);
    }
  }

  function startHero() {
    stopHero();
    var n = heroNodes();
    if (n.slides.length < 2) return;
    heroTimer = setInterval(function () {
      if (!heroPaused && document.hasFocus && !document.hasFocus()) return;
      if (heroPaused) return;
      setHero(heroIndex + 1);
    }, 7000);
  }

  function stopHero() {
    if (heroTimer) { clearInterval(heroTimer); heroTimer = null; }
  }

  /* ---------- rendering ---------- */

  function updateNav() {
    var items = document.querySelectorAll('#nav .nav-item');
    for (var i = 0; i < items.length; i++) {
      var v = items[i].getAttribute('data-view');
      var active = v === state.view || (state.view === 'category' && v === 'categories');
      items[i].classList.toggle('active', active);
      if (active) items[i].setAttribute('aria-current', 'page');
      else items[i].removeAttribute('aria-current');
    }
  }

  function render() {
    stopHero();
    if (!CATALOG.length) {
      els.view.innerHTML = catalogMissingHtml();
      updateNav();
      return;
    }
    var html;
    switch (state.view) {
      case 'categories': html = viewCategories(); break;
      case 'category': html = viewCategory(); break;
      case 'installed': html = viewInstalled(); break;
      case 'updates': html = viewUpdates(); break;
      case 'detail': html = viewDetail(); break;
      case 'search': html = viewSearch(); break;
      default: html = viewDiscover();
    }
    els.view.innerHTML = html;
    els.view.scrollTop = 0;
    updateNav();
    if (state.view === 'discover') startHero();
  }

  /* ---------- toasts ---------- */

  function toast(msg, type) {
    if (!els.toasts) return;
    var t = document.createElement('div');
    t.className = 'toast toast-' + (type || 'info');
    t.textContent = msg;
    els.toasts.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('show'); });
    setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 350);
    }, 3800);
  }

  /* ---------- install / uninstall flows ---------- */

  async function installApp(id) {
    var app = BY_ID[id];
    if (!app || app.kind === 'soon' || installing[id]) return;
    installing[id] = true;
    markInstalling(id);
    var wasInstalled = isInstalled(id);
    var started = Date.now();
    var res = wasInstalled ? await runUpdate(id) : await runInstall(id);
    var elapsed = Date.now() - started;
    if (elapsed < 750) await sleep(750 - elapsed); // short, real progress state
    delete installing[id];
    if (res && res.ok) {
      toast(wasInstalled
        ? app.name + ' updated to v' + app.version + '.'
        : app.name + ' installed.', 'ok');
    } else {
      toast((wasInstalled ? 'Could not update ' : 'Could not install ') + app.name +
        ': ' + ((res && res.reason) || 'unknown reason'), 'error');
    }
    render();
  }

  /* Update flow: try a direct install first (shells that support it update the
     stored version). If the system rejects re-installs ("Already installed"),
     fall back to a real uninstall + reinstall cycle — never faking success.
     System apps that cannot be uninstalled surface the real reason instead. */
  async function runUpdate(id) {
    var res = await runInstall(id);
    if (res && res.ok) return res;
    if (res && /already installed/i.test(res.reason || '')) {
      var un = await runUninstall(id);
      if (un && un.ok) return await runInstall(id);
    }
    return res;
  }

  async function uninstallApp(id) {
    var app = BY_ID[id];
    if (!app) return;
    var res = await runUninstall(id);
    if (res && res.ok) {
      toast(app.name + ' uninstalled.', 'ok');
    } else {
      toast('Could not uninstall ' + app.name + ': ' + ((res && res.reason) || 'unknown reason'), 'error');
    }
    render();
  }

  function markInstalling(id) {
    var buttons = document.querySelectorAll('button[data-action="install"][data-id="' + id + '"]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.add('installing');
      buttons[i].disabled = true;
      buttons[i].textContent = 'Installing…';
    }
  }

  /* ---------- navigation ---------- */

  function snapshotBack() {
    state.back = { view: state.view, id: state.id, category: state.category };
  }

  function goBack() {
    var b = state.back || { view: 'discover', id: null, category: null };
    state.view = b.view === 'detail' ? 'discover' : b.view;
    state.id = b.id;
    state.category = b.category;
    state.back = null;
    render();
  }

  function clearSearchInput() {
    state.query = '';
    if (els.search) els.search.value = '';
  }

  function onAction(el) {
    var action = el.getAttribute('data-action');
    var id = el.getAttribute('data-id');

    switch (action) {
      case 'nav': {
        var v = el.getAttribute('data-view');
        clearSearchInput();
        if (v === 'category') {
          if (state.view !== 'category') snapshotBack();
          state.category = el.getAttribute('data-category');
          state.view = 'category';
        } else {
          state.view = v;
          state.id = null;
          state.category = null;
          state.back = null;
        }
        render();
        break;
      }
      case 'detail': {
        if (!id || !BY_ID[id]) return;
        if (state.view !== 'detail') snapshotBack();
        state.id = id;
        state.view = 'detail';
        render();
        break;
      }
      case 'back':
        goBack();
        break;
      case 'open':
        if (id && BY_ID[id]) launchApp(id);
        break;
      case 'install':
        installApp(id);
        break;
      case 'uninstall':
        uninstallApp(id);
        break;
      case 'hero-dot': {
        var idx = parseInt(el.getAttribute('data-index'), 10);
        if (!isNaN(idx)) setHero(idx);
        break;
      }
    }
  }

  /* ---------- events ---------- */

  function bindEvents() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var el = t.closest('[data-action]');
      if (!el) return;
      onAction(el);
    });

    /* keyboard activation for role=button cards / hero slides */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var t = e.target;
      if (!t || !t.matches || t.tagName === 'BUTTON' || t.tagName === 'INPUT') return;
      if (t.matches('[data-action]')) {
        e.preventDefault();
        onAction(t);
      }
    });

    if (els.search) {
      els.search.addEventListener('input', function () {
        var q = this.value.trim();
        if (q) {
          if (state.view !== 'search') snapshotBack();
          state.query = q;
          state.view = 'search';
          render();
        } else if (state.view === 'search') {
          clearSearchInput();
          goBack();
        }
      });
      els.search.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && state.view === 'search') {
          clearSearchInput();
          goBack();
          this.blur();
        }
      });
    }

    /* pause hero rotation while the pointer is over it */
    els.view.addEventListener('pointerover', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('.hero')) heroPaused = true;
    });
    els.view.addEventListener('pointerout', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('.hero')) heroPaused = false;
    });
  }

  /* ---------- init ---------- */

  function init() {
    els.view = document.getElementById('view');
    els.toasts = document.getElementById('toasts');
    els.search = document.getElementById('search-input');
    els.mode = document.getElementById('mode-note');
    if (!els.view || !els.toasts) return;

    if (els.mode) {
      els.mode.textContent = remote
        ? 'Connected to cgOS — installs persist with your system.'
        : 'Standalone preview — installs are saved in this browser only.';
    }

    bindEvents();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
