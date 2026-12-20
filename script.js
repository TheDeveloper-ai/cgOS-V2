var _SYSTEM_PATHS = ["C:/Windows/System32/kernel32.dll", "/var/www/html/cgos/", "https://cgos.local/api/v1/auth"];
var _devBuildVer = "3.0.1";

var APPS = {
    'achroma': {
        title: 'Achroma',
        desc: 'Private Web Browser',
        path: 'script/Apps/Achroma/index.html',
        icon: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='%230b0b0d' stroke='%23333' stroke-width='2'/><path d='M32 14 46 50h-7.5l-2.7-7.5h-7.6L25.5 50H18Zm0 12.5-2.4 9h4.8Z' fill='%23fff'/></svg>",
        pinned: true
    },
    'chatroom': {
        title: 'Global Chat',
        desc: 'Live Community Rooms',
        path: 'script/Apps/Chatroom/index.html',
        icon: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='%235865F2'/><path d='M44.5 21.3a22.5 22.5 0 0 0-5.6-1.7c-.2.4-.5 1-.7 1.4a20.8 20.8 0 0 0-6.4 0c-.2-.5-.5-1-.7-1.4a22.4 22.4 0 0 0-5.6 1.7C21.9 26.6 21 31.8 21.4 36.9a22.7 22.7 0 0 0 6.8 3.5c.5-.8 1-1.6 1.4-2.4-.8-.3-1.5-.6-2.2-1 .2-.1.4-.3.5-.4 4.3 2 9 2 13.2 0 .2.1.4.3.5.4-.7.4-1.4.8-2.2 1 .4.8.9 1.7 1.4 2.4a22.6 22.6 0 0 0 6.8-3.5c.5-5.9-.9-11-3.1-15.6zM28.2 33.8c-1.3 0-2.4-1.2-2.4-2.7s1.1-2.7 2.4-2.7c1.4 0 2.5 1.2 2.4 2.7 0 1.5-1.1 2.7-2.4 2.7zm7.6 0c-1.3 0-2.4-1.2-2.4-2.7s1.1-2.7 2.4-2.7c1.4 0 2.5 1.2 2.4 2.7 0 1.5-1.1 2.7-2.4 2.7z' fill='%23fff'/></svg>",
        pinned: true
    },
    'camera': {
        title: 'Camera',
        desc: 'Photos, Videos & Filters',
        path: 'script/Apps/Camera/index.html',
        icon: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='%2316181d' stroke='%23333' stroke-width='2'/><rect x='14' y='21' width='36' height='25' rx='6' fill='none' stroke='%23fff' stroke-width='3'/><path d='M24 21l2.5-5h11L40 21' fill='none' stroke='%23fff' stroke-width='3' stroke-linejoin='round'/><circle cx='32' cy='33.5' r='7.5' fill='none' stroke='%23f2b705' stroke-width='3'/><circle cx='43' cy='27' r='2' fill='%23fff'/></svg>",
        pinned: true
    },
    'cameraroll': {
        title: 'Camera Roll',
        desc: 'Saved Photos & Clips',
        path: 'script/Apps/CameraRoll/index.html',
        icon: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='%2314151a' stroke='%23333' stroke-width='2'/><rect x='14' y='17' width='36' height='30' rx='5' fill='%23222630' stroke='%23fff' stroke-width='2.5'/><circle cx='24' cy='26' r='3.5' fill='%23f2b705'/><path d='M16 42l10-10 7 7 6-5 9 8' fill='none' stroke='%23fff' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/></svg>",
        pinned: true
    },
    'settings': {
        title: 'Settings',
        desc: 'System Preferences',
        path: '',
        icon: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='%23141417' stroke='%23333' stroke-width='2'/><path d='M32 24a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 12a4 4 0 1 1 0-8 4 4 0 0 1 0 8Z' fill='%23fff'/><path d='M45.6 35.6a13.7 13.7 0 0 0 0-7.2l3.1-2.3-3-5.2-3.6 1.5a13.9 13.9 0 0 0-6.2-3.6L35 15h-6l-.9 3.8a13.9 13.9 0 0 0-6.2 3.6L18.3 21l-3 5.2 3.1 2.3a13.7 13.7 0 0 0 0 7.2L15.3 38l3 5.2 3.6-1.5a13.9 13.9 0 0 0 6.2 3.6L29 49h6l.9-3.8a13.9 13.9 0 0 0 6.2-3.6l3.6 1.5 3-5.2-3.1-2.3Z' fill='none' stroke='%23fff' stroke-width='2.4' stroke-linejoin='round'/></svg>",
        pinned: false,
        internal: true
    }
};

/* ------------------------------------------------------------------
   App Store bridge + installation system
   The catalog (script/app-catalog.js) is the single source of truth for
   store listings. Installing registers an app with the shell registry,
   Quick Launch, the app drawer and the desktop launcher, and persists in
   localStorage so installed apps survive a refresh.
------------------------------------------------------------------- */

function catalogEntry(id) {
    return (window.CGOS_CATALOG_BY_ID && window.CGOS_CATALOG_BY_ID[id]) || null;
}

function catalogIcon(id, fallback) {
    var entry = catalogEntry(id);
    return entry ? entry.icon : fallback;
}

APPS['assistant'] = {
    title: 'Assistant',
    desc: 'AI companion',
    path: 'script/Apps/Assistant/index.html',
    icon: catalogIcon('assistant'),
    pinned: true
};
APPS['chess'] = {
    title: 'cgChess',
    desc: 'Cinematic chess',
    path: 'script/Apps/Chess/index.html',
    icon: catalogIcon('chess'),
    pinned: true
};
APPS['appstore'] = {
    title: 'App Store',
    desc: 'Discover apps',
    path: 'script/Apps/AppStore/index.html',
    icon: catalogIcon('appstore'),
    pinned: true
};
APPS['movies'] = {
    title: 'Movies',
    desc: 'Cinejoy streaming',
    webUrl: 'https://cinejoy.pk',
    path: 'script/Apps/Achroma/index.html',
    icon: catalogIcon('movies'),
    pinned: true
};
APPS['music'] = {
    title: 'Music',
    desc: 'Music streaming',
    webUrl: 'https://music.youtube.com',
    path: 'script/Apps/Achroma/index.html',
    icon: catalogIcon('music'),
    pinned: true
};

var INSTALLED_KEY = 'cgos_installed_v1';
var INSTALLED_VERSIONS_KEY = 'cgos_installed_versions_v1';
var CORE_APP_IDS = ['achroma', 'settings', 'appstore'];

function defaultInstalledIds() {
    var ids = [];
    var catalog = window.CGOS_CATALOG || [];
    for (var i = 0; i < catalog.length; i++) {
        var entry = catalog[i];
        if (entry.kind === 'native' || entry.id === 'movies' || entry.id === 'music') ids.push(entry.id);
    }
    return ids;
}

function loadInstalledIds() {
    var ids = null;
    try {
        ids = JSON.parse(localStorage.getItem(INSTALLED_KEY) || 'null');
    } catch (err) {
        ids = null;
    }
    if (!Array.isArray(ids)) ids = defaultInstalledIds();
    ids = ids.filter(function (id) { return Boolean(catalogEntry(id)); });
    for (var i = 0; i < CORE_APP_IDS.length; i++) {
        if (ids.indexOf(CORE_APP_IDS[i]) === -1) ids.push(CORE_APP_IDS[i]);
    }
    return ids;
}

var installedIds = loadInstalledIds();

var installedVersions = {};
try {
    installedVersions = JSON.parse(localStorage.getItem(INSTALLED_VERSIONS_KEY) || '{}') || {};
} catch (err) {
    installedVersions = {};
}

function persistInstalled() {
    localStorage.setItem(INSTALLED_KEY, JSON.stringify(installedIds));
    localStorage.setItem(INSTALLED_VERSIONS_KEY, JSON.stringify(installedVersions));
}

function isAppInstalled(id) {
    return installedIds.indexOf(id) !== -1;
}

function shellAppId(id) {
    var entry = catalogEntry(id);
    return entry && entry.kind === 'native' ? entry.nativeId : id;
}

function registerInstalledApps() {
    for (var i = 0; i < installedIds.length; i++) {
        var id = installedIds[i];
        var entry = catalogEntry(id);
        if (!entry) continue;
        if (entry.kind === 'native') {
            if (APPS[entry.nativeId]) APPS[entry.nativeId].storeId = id;
            continue;
        }
        if (entry.kind === 'web' && !APPS[id]) {
            APPS[id] = {
                title: entry.name,
                desc: entry.tagline,
                webUrl: entry.url,
                path: 'script/Apps/Achroma/index.html',
                icon: entry.icon,
                pinned: false,
                storeId: id
            };
        }
    }
    for (var j = 0; j < installedIds.length; j++) {
        var entry2 = catalogEntry(installedIds[j]);
        if (entry2 && !installedVersions[installedIds[j]]) installedVersions[installedIds[j]] = entry2.version;
    }
}

function installStoreApp(id) {
    var entry = catalogEntry(id);
    if (!entry) return { ok: false, reason: 'That app is not in the catalog.' };
    if (entry.kind === 'soon') return { ok: false, reason: 'This app is coming soon and cannot be installed yet.' };
    if (isAppInstalled(id)) return { ok: false, reason: 'Already installed.' };

    installedIds.push(id);
    installedVersions[id] = entry.version;
    registerInstalledApps();
    persistInstalled();
    renderUI();
    showNotification(entry.name + ' installed', 'Find it in Quick Launch, the app drawer or the App Store.');
    return { ok: true, id: id };
}

function removeDesktopApp(id) {
    var changed = false;
    for (var i = desktopLayout.length - 1; i >= 0; i--) {
        var item = desktopLayout[i];
        if (item.type === 'app' && item.id === id) {
            desktopLayout.splice(i, 1);
            changed = true;
        } else if (item.type === 'folder' && Array.isArray(item.apps)) {
            var before = item.apps.length;
            item.apps = item.apps.filter(function (a) { return a !== id; });
            if (item.apps.length !== before) changed = true;
            if (item.apps.length === 0) {
                desktopLayout.splice(i, 1);
            }
        }
    }
    if (changed) {
        localStorage.setItem('cgos_desktop_v1', JSON.stringify(desktopLayout));
        loadDesktop();
    }
}

function uninstallStoreApp(id) {
    var entry = catalogEntry(id);
    if (!entry) return { ok: false, reason: 'That app is not in the catalog.' };
    if (CORE_APP_IDS.indexOf(id) !== -1) {
        return { ok: false, reason: entry.name + ' is a system app and cannot be removed.' };
    }
    if (!isAppInstalled(id)) return { ok: false, reason: 'That app is not installed.' };

    installedIds = installedIds.filter(function (installed) { return installed !== id; });
    delete installedVersions[id];
    var appId = shellAppId(id);
    if (APPS[appId]) APPS[appId].pinned = false;
    if (entry.kind === 'web') delete APPS[appId];
    syncPins();
    var win = document.getElementById('win-' + appId);
    if (win) win.remove();
    if (activeWindowId === appId) activeWindowId = null;
    removeDesktopApp(appId);
    persistInstalled();
    renderUI();
    showNotification(entry.name + ' removed', 'You can reinstall it any time from the App Store.');
    return { ok: true, id: id };
}

function launchStoreApp(id) {
    var entry = catalogEntry(id);
    if (!entry) return { ok: false, reason: 'That app is not in the catalog.' };
    if (entry.kind === 'soon') return { ok: false, reason: 'This app is not available yet.' };
    if (!isAppInstalled(id)) return { ok: false, reason: 'Install the app first.' };
    toggleApp(shellAppId(id));
    return { ok: true, id: id };
}

window.cgosStore = {
    catalog: window.CGOS_CATALOG || [],
    list: function () { return installedIds.slice(); },
    isInstalled: function (id) { return isAppInstalled(id); },
    install: function (id) { return installStoreApp(id); },
    uninstall: function (id) { return uninstallStoreApp(id); },
    launch: function (id) { return launchStoreApp(id); },
    version: function (id) { return installedVersions[id] || null; }
};

registerInstalledApps();

var savedPins = localStorage.getItem('cgos_pins_v1');
if(savedPins) {
    let p = JSON.parse(savedPins);
    for(let k in p) {
        if(APPS[k]) APPS[k].pinned = p[k];
    }
}

function syncPins() {
    let obj = {};
    for(let k in APPS) obj[k] = APPS[k].pinned;
    localStorage.setItem('cgos_pins_v1', JSON.stringify(obj));
}

var wallpaperRegistry = {
    "cgOSPulse": {id: "cgOSPulse", name: "cgOS Pulse", type: "animated", locked: false},
    "Default": {id: "Default", name: "Desktop Lines", url: "Videos/Desktop.mp4", locked: false},
    "BlackHole": {id: "BlackHole", name: "Black Hole", url: "Videos/BlackHole.mp4", locked: false},
    "33A56": {id: "hunt_trait", name: "Hunt Showdown", url: "Videos/33A56.mp4", locked: true},
    "45E33": {id: "45E33", name: "45E33", url: "Videos/45E33.mp4", locked: false},
    "55cgOS": {id: "55cgOS", name: "cgOS 55", url: "Videos/55Cine.PNG", locked: false},
    "92Med": {id: "92Med", name: "92 Med", url: "Videos/92Med.MOV", locked: false},
    "99Med": {id: "99Med", name: "99 Med", url: "Videos/99Med.mp4", locked: false},
    "Brother": {id: "Brother", name: "Brother", url: "Videos/Brother.mp4", locked: false},
    "F-1": {id: "F-1", name: "F-1 Formula", url: "Videos/F-1.mp4", locked: false},
    "Hunt": {id: "Hunt", name: "Hunt Showdown 2", url: "Videos/Hunt.mp4", locked: false},
    "Minecraft01": {id: "Minecraft01", name: "Minecraft 01", url: "Videos/Minecraft01.mp4", locked: false},
    "Minecraft02": {id: "Minecraft02", name: "Minecraft 02", url: "Videos/Minecraft02.mp4", locked: false},
    "Minecraft03": {id: "Minecraft03", name: "Minecraft 03", url: "Videos/Minecraft03.mp4", locked: false},
    "Monkey": {id: "Monkey", name: "Monkey", url: "Videos/Monkey.mp4", locked: false},
    "Supra": {id: "Supra", name: "Supra Drift", url: "Videos/Supra.PNG", locked: false},
    "CozyFox": {id: "CozyFox", name: "Cozy Fox", url: "Videos/CozyFox.mp4", locked: false},
    "RainyCity": {id: "RainyCity", name: "Rainy City", url: "Videos/RainyCity.mp4", locked: false},
    "Gojo": {id: "Gojo", name: "Gojo", url: "Videos/Gojo.mp4", locked: false},
    "Todo": {id: "Todo", name: "Todo", url: "Videos/Todo.mp4", locked: false},
    "Yuta": {id: "Yuta", name: "Yuta", url: "Videos/Yuta.mp4", locked: false}
};

var sysConfig = JSON.parse(localStorage.getItem('cgos_sys_config')) || {};
if(sysConfig.optBg === undefined) sysConfig.optBg = false;
if(sysConfig.shortBoot === undefined) sysConfig.shortBoot = false;
if(sysConfig.wpLoop === undefined) sysConfig.wpLoop = true;
if(sysConfig.idleLock === undefined) sysConfig.idleLock = false; 
if(sysConfig.redirectConfirm === undefined) sysConfig.redirectConfirm = false; 
if(!sysConfig.panicKey) sysConfig.panicKey = '`';
if(!sysConfig.homeWallpaper || !wallpaperRegistry[sysConfig.homeWallpaper]) sysConfig.homeWallpaper = 'Default';
if(!sysConfig.lockWallpaper || sysConfig.lockWallpaper === 'green' || !wallpaperRegistry[sysConfig.lockWallpaper]) sysConfig.lockWallpaper = 'cgOSPulse';
if(!sysConfig.cloak) sysConfig.cloak = 'none';

window.updateSysSetting = function(key, value) {
    sysConfig[key] = value;
    localStorage.setItem('cgos_sys_config', JSON.stringify(sysConfig));
    if(key === 'optBg') applySystemSettings();
    if(key === 'wpLoop') updateWallpaperLoop();
};

var cloaks = {
    none: {title: "cgOS", icon: ""},
    google: {title: "Google", icon: "https://www.google.com/favicon.ico"},
    drive: {title: "My Drive - Google Drive", icon: "https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_32dp.png"},
    canvas: {title: "Dashboard", icon: "https://du11hjcvx0uqb.cloudfront.net/br/dist/images/favicon-e10d657a73.ico"},
    classroom: {title: "Classes", icon: "https://ssl.gstatic.com/classroom/favicon.png"}
};

window.updateCloak = function(key) {
    sysConfig.cloak = key;
    localStorage.setItem('cgos_sys_config', JSON.stringify(sysConfig));
    applyCloak();
};

function applyCloak() {
    var k = sysConfig.cloak || 'none';
    var sel = cloaks[k];
    var icons = document.querySelectorAll("link[rel*='icon']");
    for(var i=0; i<icons.length; i++) icons[i].remove();
    
    if(sel && k !== 'none') {
        document.title = sel.title;
        let n = document.createElement('link');
        n.type = 'image/x-icon';
        n.rel = 'shortcut icon';
        n.href = sel.icon;
        document.getElementsByTagName('head')[0].appendChild(n);
    } else {
        document.title = "cgOS";
    }
}
setInterval(applyCloak, 2000);

var isDesktopActive = false;
var bootActive = true;
var enterCount = 0;
var highestZ = 500;
var activeWindowId = null;
var isMediaPlaying = false;
var isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
var activeCtxId = null;

if(isMobile) {
    var mobWarn = document.getElementById('mobile-warning');
    if(mobWarn && mobWarn.showModal) mobWarn.showModal();
    else if(mobWarn) mobWarn.style.display = 'flex';
    
    var lastTap = 0;
    document.addEventListener('touchstart', function(e) {
        let t = new Date().getTime();
        let tl = t - lastTap;
        if(tl < 500 && tl > 0) {
            if(mobWarn && mobWarn.close) mobWarn.close();
            else if(mobWarn) mobWarn.style.display = 'none';
        }
        lastTap = t;
    });
}

async function loadDynamicResources() {
    renderUI();
    initWallpapers();
    setupAppContextMenu();
}

window.onbeforeunload = function(e) {
    if(sysConfig.redirectConfirm) {
        let msg = "Are you sure you want to leave? This helps block GoGuardian redirects.";
        e.returnValue = msg;
        return msg;
    }
};

document.addEventListener("DOMContentLoaded", function() {
    applyCloak();
    loadDynamicResources();
    updateClock();
    initBatteryMonitor();
    document.getElementById('boot-layer').style.display = 'block';
    loadDesktop();
    updateSidebarData();
    initLockScreenInteraction();
});

function renderUI() {
    let dock = document.getElementById('dock-container');
    let dHTML = '<div class="dock-item" onclick="toggleStartMenu()"><img src="https://missionsupport.archden.org/wp-content/uploads/2022/02/windows11-icon.png"></div><div class="dock-sep"></div><div class="dock-item" onclick="toggleAppDrawer()"><svg width="24" height="24" viewBox="0 0 24 24" fill="#aaa"><path d="M4 4h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4zM4 10h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4zM4 16h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4z"/></svg></div><div class="dock-sep"></div>';
    
    let pGrid = document.getElementById('pinned-grid');
    let pHTML = '';
    
    for(let id in APPS) {
        if(APPS[id].pinned && isAppInstalled(id)) {
            dHTML += '<div class="dock-item" data-id="'+id+'" onmousedown="DragSystem.start(event,this,\'dock\',\''+id+'\')" onclick="toggleApp(\''+id+'\')" oncontextmenu="openDockCtx(event, \''+id+'\')"><img src="'+APPS[id].icon+'"></div>';
            pHTML += '<div class="pinned-item" onclick="toggleApp(\''+id+'\')"><img src="'+APPS[id].icon+'"><span>'+APPS[id].title+'</span></div>';
        }
    }
    
    dock.innerHTML = dHTML;
    pGrid.innerHTML = pHTML;
    populateDrawer();
    renderQuickLaunch();
}

function renderQuickLaunch() {
    let list = document.getElementById('quick-launch-list');
    if(!list) return;
    let html = '';
    for(let i = 0; i < installedIds.length; i++) {
        let id = shellAppId(installedIds[i]);
        let a = APPS[id];
        if(!a) continue;
        html += '<div class="sidebar__card" role="button" tabindex="0" onclick="toggleApp(\'' + id + '\')">'
            + '<img class="sidebar__icon" src="' + a.icon + '" alt="' + a.title + ' icon">'
            + '<div class="sidebar__info"><strong>' + a.title + '</strong></div>'
            + '</div>';
    }
    list.innerHTML = html;
}

function openDockCtx(e, id) {
    e.preventDefault(); e.stopPropagation();
    hideAllCtx();
    activeCtxId = id;
    let m = document.getElementById('dock-ctx-menu');
    if(m) {
        m.style.display = 'block';
        m.style.left = e.pageX + 'px';
        m.style.top = e.pageY + 'px';
    }
}

function openDrawerCtx(e, id) {
    e.preventDefault(); 
  e.stopPropagation();
    hideAllCtx();
    activeCtxId = id;
    let m = document.getElementById('drawer-ctx-menu');
    if(m) {
        m.style.display = 'block';
        m.style.left = e.pageX + 'px';
        m.style.top = e.pageY + 'px';
    }
}

document.getElementById('ctx-pin-app').onclick = function() {
    if(activeCtxId && APPS[activeCtxId]) {
        APPS[activeCtxId].pinned = true;
        syncPins();
        renderUI();
    }
    hideAllCtx();
}

document.getElementById('ctx-unpin-app').onclick = function() {
    if(activeCtxId && APPS[activeCtxId]) {
        APPS[activeCtxId].pinned = false;
        syncPins();
        renderUI();
    }
    hideAllCtx();
}

function hideAllCtx() {
    let menus = ['app-context-menu','desktop-context-menu','drawer-ctx-menu','dock-ctx-menu'];
    for(let i=0; i<menus.length; i++) {
        let m = document.getElementById(menus[i]);
        if(m) m.style.display = 'none';
    }
}
document.addEventListener('click', hideAllCtx);

document.addEventListener('keydown', function(e) {
    if(bootActive && e.key === 'Enter' && document.getElementById('boot-layer').style.display !== 'none') {
        enterCount++;
        if(enterCount >= 2) skipBootSequence();
        setTimeout(function(){ enterCount = 0; }, 500);
    }
    if(e.key && sysConfig.panicKey && e.key.toLowerCase() === sysConfig.panicKey.toLowerCase()) {
        window.location.href = "https://google.com";
    }
});

function startBootSequence() {
    let cb = document.getElementById('boot-content');
    let bv = document.getElementById('boot-video');
    cb.style.display = 'none';
    bv.style.display = 'block';
    bv.muted = false;
    bv.volume = 1.0;
    
    if(sysConfig.shortBoot) {
        bv.src = "Videos/QuickBoot.mp4";
        bv.load();
    }
    
    let p = bv.play();
    if(p !== undefined) {
        p.catch(function() {
            bv.muted = true;
            bv.play();
        });
    }
    bv.onended = function() {
        if(bootActive) skipBootSequence();
    };
}

function skipBootSequence() {
    if(!bootActive) return;
    bootActive = false;
    let lay = document.getElementById('boot-layer');
    let bv = document.getElementById('boot-video');
    if(bv) bv.pause();
    
    if(lay) {
        lay.style.opacity = '0';
        document.getElementById('lock-screen').classList.add('active');
        lockArmedAt = Date.now();
        
        let lv = document.getElementById('lock-video');
        if(lv.style.display !== 'none') {
            lv.play().catch(function(e) {});
        }
        
        setTimeout(function() { lay.style.display = 'none'; }, 600);
        updateClock();
    }
}

function showNotification(title, msg) {
    let c = document.getElementById('toast-container');
    let t = document.createElement('div');
    t.className = 'toast-notification';
    t.innerHTML = '<div class="toast-header"><div class="toast-app-info"><div class="toast-icon"><i class="fas fa-bell"></i></div><span>System</span></div><i class="fas fa-times toast-close"></i></div><div class="toast-title">' + title + '</div><div class="toast-body">' + msg + '</div>';
    c.appendChild(t);
    
    setTimeout(function(){ t.classList.add('show'); }, 100);
    t.onclick = function() {
        t.classList.remove('show');
        setTimeout(function(){ t.remove(); }, 400);
    };
    setTimeout(t.onclick, 6000);
}

var welcomeShown = false;
var isUnlocking = false;
var lockArmedAt = 0;

window.unlockSystem = function() {
    let scr = document.getElementById('lock-screen');
    if(!scr || isUnlocking || !scr.classList.contains('active')) return;
    // Ignore the input that dismissed the boot sequence so skipping boot never unlocks too.
    if(Date.now() - lockArmedAt < 550) return;
    isUnlocking = true;
    scr.classList.add('unlocking');

    setTimeout(function() {
        scr.classList.add('slide-up');
        isDesktopActive = true;
        let lv = document.getElementById('lock-video');
        if(lv) lv.pause();

        if(!sysConfig.optBg) {
            let bV = document.getElementById('bg-video');
            if(bV && bV.style.display !== 'none') bV.play().catch(function(e){});
        }
        if(!welcomeShown) {
            showNotification("Welcome To cgOS V2", "Assistant, cgChess and the App Store are ready — swipe up any time to lock again.");
            welcomeShown = true;
        }
    }, 420);

    setTimeout(function() {
        scr.classList.remove('active', 'unlocking', 'slide-up');
        isUnlocking = false;
    }, 1500);

    resetIdle();
};

function initLockScreenInteraction() {
    let scr = document.getElementById('lock-screen');
    if(!scr) return;
    let unlockBtn = document.getElementById('unlock-btn');
    if(unlockBtn) {
        unlockBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            unlockSystem();
        });
    }

    scr.addEventListener('click', function(e) {
        if(e.target.closest('.lock-bottom')) return;
        unlockSystem();
    });

    document.addEventListener('keydown', function(e) {
        if(!scr.classList.contains('active') || isUnlocking) return;
        if(e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') {
            e.preventDefault();
            unlockSystem();
        }
    });

    scr.addEventListener('wheel', function(e) {
        if(e.deltaY < -6) unlockSystem();
    }, { passive: true });

    let dragStartY = null;
    scr.addEventListener('pointerdown', function(e) {
        // A tap on the unlock button is handled by its own click handler.
        if(e.target.closest('#unlock-btn')) return;
        dragStartY = e.clientY;
    });
    scr.addEventListener('pointerup', function(e) {
        if(dragStartY !== null && dragStartY - e.clientY > 48) unlockSystem();
        dragStartY = null;
    });
    scr.addEventListener('pointercancel', function() { dragStartY = null; });
}

var activeAnimatedCanvases = { lock: false, bg: false };
var animatedWpState = {
    initialized: false,
    mouseX: 0.5,
    mouseY: 0.5,
    t: 0,
    particles: []
};

function ensureAnimatedWpInit() {
    if(animatedWpState.initialized) return;
    animatedWpState.initialized = true;
    for(let i = 0; i < 65; i++) {
        animatedWpState.particles.push({
            x: Math.random(),
            y: Math.random(),
            vx: (Math.random() - 0.5) * 0.00035,
            vy: -0.0002 - Math.random() * 0.00055,
            r: 0.9 + Math.random() * 1.9,
            a: 0.2 + Math.random() * 0.55
        });
    }
    window.addEventListener('mousemove', function(e) {
        if(window.innerWidth > 0 && window.innerHeight > 0) {
            animatedWpState.mouseX = e.clientX / window.innerWidth;
            animatedWpState.mouseY = e.clientY / window.innerHeight;
        }
    });
    function renderAnimatedFrame() {
        animatedWpState.t += 0.012;
        let lockScr = document.getElementById('lock-screen');
        let lockActive = lockScr && lockScr.classList.contains('active');
        if(activeAnimatedCanvases.lock && lockActive) {
            drawCgOSPulseFrame(document.getElementById('lock-fx'));
        }
        if(activeAnimatedCanvases.bg && isDesktopActive && !sysConfig.optBg) {
            drawCgOSPulseFrame(document.getElementById('bg-fx'));
        }
        requestAnimationFrame(renderAnimatedFrame);
    }
    requestAnimationFrame(renderAnimatedFrame);
}

function drawCgOSPulseFrame(cvs) {
    if(!cvs) return;
    let w = window.innerWidth || 1280;
    let h = window.innerHeight || 720;
    if(cvs.width !== w || cvs.height !== h) {
        cvs.width = w;
        cvs.height = h;
    }
    let ctx = cvs.getContext('2d');
    let t = animatedWpState.t;
    let px = (animatedWpState.mouseX - 0.5) * 32;
    let py = (animatedWpState.mouseY - 0.5) * 20;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    let bgGrad = ctx.createRadialGradient(w * 0.5 + px, h * 0.45 + py, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bgGrad.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
    bgGrad.addColorStop(0.45, 'rgba(18, 18, 18, 0.35)');
    bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle breathing monochrome aura behind lockscreen clock
    let pulse = 0.5 + 0.5 * Math.sin(t * 1.4);
    let aura = ctx.createRadialGradient(w * 0.5 + px * 0.5, h * 0.5 + py * 0.5, 10, w * 0.5, h * 0.5, Math.min(w, h) * (0.32 + pulse * 0.06));
    aura.addColorStop(0, 'rgba(255, 255, 255, ' + (0.075 + pulse * 0.04) + ')');
    aura.addColorStop(0.55, 'rgba(255, 255, 255, 0.02)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Perspective horizon grid at the bottom
    let horizonY = h * 0.58;
    let vanishX = w * 0.5 + px * 0.7;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizonY, w, h - horizonY);
    ctx.clip();

    let gridLines = 16;
    ctx.lineWidth = 1;
    for(let i = -gridLines; i <= gridLines; i++) {
        let ratio = i / gridLines;
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.09 - Math.abs(ratio) * 0.06) + ')';
        ctx.beginPath();
        ctx.moveTo(vanishX + ratio * 60, horizonY);
        ctx.lineTo(vanishX + ratio * w * 1.15, h + 10);
        ctx.stroke();
    }

    let rows = 10;
    let scroll = (t * 0.45) % 1;
    for(let r = 0; r < rows; r++) {
        let p = (r + scroll) / rows;
        let depth = Math.pow(p, 2.2);
        let y = horizonY + depth * (h - horizonY);
        ctx.strokeStyle = 'rgba(255, 255, 255, ' + (depth * 0.13) + ')';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }
    ctx.restore();

    // Horizon glow line
    let hGrad = ctx.createLinearGradient(0, horizonY, w, horizonY);
    hGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.22)');
    hGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = hGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();

    // Concentric orbital cgOS rings centered behind lock UI
    let cx = w * 0.5 + px * 0.35;
    let cy = h * 0.5 + py * 0.35;
    let baseR = Math.min(w, h) * 0.25;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.18);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([14, 10, 4, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(-t * 0.32);
    ctx.setLineDash([40, 24]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 1.18, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    for(let k = 0; k < 3; k++) {
        let ang = t * 0.55 + (k * Math.PI * 2) / 3;
        let ox = Math.cos(ang) * (baseR * 1.18);
        let oy = Math.sin(ang) * (baseR * 1.18);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(ox, oy, 2.3, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();

    // Floating luminous particles & constellation lines
    let pts = animatedWpState.particles;
    for(let i = 0; i < pts.length; i++) {
        let p = pts[i];
        p.x += p.vx;
        p.y += p.vy;
        if(p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        if(p.x < -0.02) p.x = 1.02;
        if(p.x > 1.02) p.x = -0.02;

        let sx = p.x * w + px * (p.r * 0.25);
        let sy = p.y * h + py * (p.r * 0.25);
        ctx.fillStyle = 'rgba(255, 255, 255, ' + p.a + ')';
        ctx.beginPath();
        ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
        ctx.fill();

        for(let j = i + 1; j < pts.length; j++) {
            let q = pts[j];
            let qx = q.x * w + px * (q.r * 0.25);
            let qy = q.y * h + py * (q.r * 0.25);
            let dx = sx - qx;
            let dy = sy - qy;
            let distSq = dx * dx + dy * dy;
            if(distSq < 15000) {
                let alpha = (1 - distSq / 15000) * 0.12;
                ctx.strokeStyle = 'rgba(255, 255, 255, ' + alpha + ')';
                ctx.lineWidth = 0.8;
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(qx, qy);
                ctx.stroke();
            }
        }
    }

    // Subtle cinematic scan sweep
    let scanY = ((t * 95) % (h + 180)) - 90;
    let scanGrad = ctx.createLinearGradient(0, scanY - 60, 0, scanY + 60);
    scanGrad.addColorStop(0, 'rgba(255,255,255,0)');
    scanGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.035)');
    scanGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = scanGrad;
    ctx.fillRect(0, scanY - 60, w, 120);
}

function applyWallpaperEntry(entry, isBg) {
    if(!entry) return;
    let vidEl = document.getElementById(isBg ? 'bg-video' : 'lock-video');
    let imgEl = document.getElementById(isBg ? 'bg-img' : 'lock-img');
    let fxEl = document.getElementById(isBg ? 'bg-fx' : 'lock-fx');

    if(entry.type === 'animated') {
        if(vidEl) { vidEl.style.display = 'none'; vidEl.pause(); }
        if(imgEl) { imgEl.style.display = 'none'; }
        if(fxEl) { fxEl.style.display = 'block'; }
        if(isBg) activeAnimatedCanvases.bg = true;
        else activeAnimatedCanvases.lock = true;
        ensureAnimatedWpInit();
        drawCgOSPulseFrame(fxEl);
        return;
    }

    if(fxEl) fxEl.style.display = 'none';
    if(isBg) activeAnimatedCanvases.bg = false;
    else activeAnimatedCanvases.lock = false;
    applyMediaToElements(entry.url, vidEl, imgEl, isBg);
}

function applyMediaToElements(url, vidEl, imgEl, isBg) {
    if(!url) return;
    let isImg = url.match(/\.(png|jpg|jpeg|gif)$/i);
    if(isImg) {
        vidEl.style.display = 'none';
        vidEl.pause();
        imgEl.style.display = 'block';
        imgEl.src = url;
    } else {
        imgEl.style.display = 'none';
        vidEl.style.display = 'block';
        vidEl.src = url;
        vidEl.load();
        if(isBg && isDesktopActive && !sysConfig.optBg) vidEl.play().catch(function(e){});
        if(!isBg && document.getElementById('lock-screen').classList.contains('active')) vidEl.play().catch(function(e){});
    }
}

function initWallpapers() {
    let homeEntry = wallpaperRegistry[sysConfig.homeWallpaper] || wallpaperRegistry['Default'];
    let lockEntry = wallpaperRegistry[sysConfig.lockWallpaper] || wallpaperRegistry['cgOSPulse'];

    applyWallpaperEntry(homeEntry, true);
    applyWallpaperEntry(lockEntry, false);

    updateWallpaperLoop();
    let wChk = document.getElementById('wp-loop-chk');
    if(wChk) wChk.checked = sysConfig.wpLoop;
}

function updateWallpaperLoop() {
    let bV = document.getElementById('bg-video');
    let lV = document.getElementById('lock-video');
    if(bV) bV.loop = sysConfig.wpLoop;
    if(lV) lV.loop = sysConfig.wpLoop;
    if(!sysConfig.optBg && isDesktopActive && bV && bV.paused && bV.style.display !== 'none') {
        bV.play().catch(function(e){});
    }
}

function updateClock() {
    let n = new Date();
    let mShort = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    let mLong = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    let dLong = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    
    let hrs = n.getHours().toString().padStart(2, '0');
    let min = n.getMinutes().toString().padStart(2, '0');
    let sec = n.getSeconds().toString().padStart(2, '0');
    let dNum = n.getDate().toString().padStart(2, '0');
    let yr = n.getFullYear();
    let timeStr = hrs + ':' + min + ':' + sec;
    let dateStr = dNum + ' ' + mShort[n.getMonth()] + ' ' + yr;

    // Lock screen reads like an iOS lock screen: 12-hour clock, day + date line above it.
    let h12 = n.getHours() % 12;
    if(h12 === 0) h12 = 12;
    let lockTimeStr = h12 + ':' + min;
    let lockDayStr = dLong[n.getDay()] + ', ' + mLong[n.getMonth()] + ' ' + n.getDate();
    
    let lDat = document.getElementById('lock-date');
    let lTim = document.getElementById('lock-time');
    let lDay = document.getElementById('lock-date-full');
    let hTim = document.getElementById('hud-time');
    let hDat = document.getElementById('hud-date');
    
    if(lTim) lTim.innerText = lockTimeStr;
    if(lDat) lDat.innerText = dateStr;
    if(lDay) lDay.innerText = lockDayStr;
    if(hTim) hTim.innerText = timeStr;
    if(hDat) hDat.innerText = dateStr;
}
setInterval(updateClock, 1000);

function updateBatteryUI(battery) {
    let prefixes = ['hud', 'lock'];
    for(let i = 0; i < prefixes.length; i++) {
        let p = prefixes[i];
        let pctEl = document.getElementById(p + '-battery-pct');
        let iconEl = document.getElementById(p + '-battery-icon');
        let wrapEl = document.getElementById(p + '-battery');
        if(!pctEl || !iconEl || !wrapEl) continue;

        if(!battery) {
            pctEl.innerText = 'AC';
            iconEl.className = 'fas fa-plug';
            wrapEl.classList.remove('charging');
            continue;
        }

        let pct = Math.round(battery.level * 100);
        pctEl.innerText = pct + '%';

        if(battery.charging) {
            wrapEl.classList.add('charging');
            iconEl.className = 'fas fa-bolt';
        } else {
            wrapEl.classList.remove('charging');
            if(pct >= 88) iconEl.className = 'fas fa-battery-full';
            else if(pct >= 63) iconEl.className = 'fas fa-battery-three-quarters';
            else if(pct >= 38) iconEl.className = 'fas fa-battery-half';
            else if(pct >= 13) iconEl.className = 'fas fa-battery-quarter';
            else iconEl.className = 'fas fa-battery-empty';
        }
    }
}

function initBatteryMonitor() {
    if(typeof navigator !== 'undefined' && typeof navigator.getBattery === 'function') {
        navigator.getBattery().then(function(battery) {
            updateBatteryUI(battery);
            battery.addEventListener('levelchange', function() { updateBatteryUI(battery); });
            battery.addEventListener('chargingchange', function() { updateBatteryUI(battery); });
        }).catch(function() {
            updateBatteryUI(null);
        });
    } else {
        updateBatteryUI(null);
    }
}

var idleTime = 0;
function resetIdle() { idleTime = 0; }
document.addEventListener('mousemove', resetIdle);
document.addEventListener('keypress', resetIdle);

setInterval(function() {
    idleTime++;
    let scr = document.getElementById('lock-screen');
    if(sysConfig.idleLock && idleTime >= 180 && !scr.classList.contains('active') && !bootActive) {
        if(isMediaPlaying) {
            idleTime = 0; 
        } else {
            isDesktopActive = false;
            isUnlocking = false;
            scr.classList.remove('slide-up', 'unlocking');
            scr.classList.add('active');
            lockArmedAt = Date.now();
            document.getElementById('bg-video').pause();
            let lv = document.getElementById('lock-video');
            if(lv.style.display !== 'none') lv.play().catch(function(e){});
        }
    }
}, 1000);

function updateSidebarData() {}

function populateDrawer() {
    let g = document.getElementById('drawer-grid');
    g.innerHTML = '';
    for(let key in APPS) {
        if(!isAppInstalled(key)) continue;
        let a = APPS[key];
        let d = document.createElement('div');
        d.className = 'drawer-item';
        d.dataset.id = key;
        d.innerHTML = '<img src="' + a.icon + '" style="pointer-events:none;"><span>' + a.title + '</span>';
        
        d.onmousedown = function(e) { DragSystem.start(e, this, 'drawer', this.dataset.id); };
        d.onclick = function(e) {
            if(!DragSystem.isDragMove) {
                toggleApp(this.dataset.id);
                toggleAppDrawer();
            }
        };
        d.oncontextmenu = function(e) { openDrawerCtx(e, this.dataset.id); }
        g.appendChild(d);
    }
}

function filterDrawer(val) {
    let items = document.querySelectorAll('.drawer-item');
    let q = val.toLowerCase();
    for(let i=0; i<items.length; i++) {
        let txt = items[i].innerText.toLowerCase();
        if(txt.includes(q)) items[i].style.display = 'flex';
        else items[i].style.display = 'none';
    }
}

function toggleAppDrawer() {
    let d = document.getElementById('app-drawer');
    if(d.classList.contains('open')) {
        d.classList.remove('open');
        setTimeout(function(){ d.style.display='none'; }, 300);
    } else {
        d.style.display = 'block';
        setTimeout(function(){ d.classList.add('open'); }, 10);
    }
}

function sendAchromaNavigate(url) {
    let frame = document.getElementById('frame-achroma');
    if(!frame || !frame.contentWindow) return false;
    frame.contentWindow.postMessage({ type: 'cgos:navigate', url: url }, window.location.origin);
    return true;
}

function setWindowTitle(id, title) {
    let win = document.getElementById('win-' + id);
    if(!win) return;
    let label = win.querySelector('.win-title');
    if(label) label.textContent = title;
}

function openWebDestination(id) {
    let a = APPS[id];
    if(!a || !a.webUrl) return;
    let existing = document.getElementById('win-achroma');

    if(existing) {
        existing.classList.remove('minimized');
        existing.classList.add('active');
        existing.style.zIndex = ++highestZ;
        activeWindowId = 'achroma';
        startImmersiveMode(existing);
        setWindowTitle('achroma', a.title);
        sendAchromaNavigate(a.webUrl);
        return;
    }

    openWindow('achroma');
    setWindowTitle('achroma', a.title);
    let frame = document.getElementById('frame-achroma');
    if(!frame) return;
    let send = function() { sendAchromaNavigate(a.webUrl); };
    frame.addEventListener('load', function() { setTimeout(send, 180); }, { once: true });
    setTimeout(send, 1400);
    setTimeout(send, 3200);
}

function toggleApp(id) {
    let appDef = APPS[id];
    if(!appDef) return;
    if(appDef.webUrl) {
        openWebDestination(id);
        return;
    }
    if(!isAppInstalled(id)) {
        showNotification('Not installed', appDef.title + ' is not installed. Open the App Store to add it.');
        return;
    }
    let w = document.getElementById('win-' + id);
    if(w) {
        if(w.classList.contains('minimized')) {
            w.classList.remove('minimized');
            w.classList.add('active');
            w.style.zIndex = ++highestZ;
            activeWindowId = id;
            startImmersiveMode(w);
        } else if(activeWindowId === id) {
            minimizeWindow(id);
        } else {
            w.style.zIndex = ++highestZ;
            activeWindowId = id;
            startImmersiveMode(w);
        }
    } else {
        openWindow(id);
    }
}

var SETTINGS_APP_CSS = [
    "body{background:#000;color:#fff;font-family:'Rajdhani',sans-serif;padding:25px;margin:0;outline:none}",
    "*{outline:none;-webkit-tap-highlight-color:transparent}",
    ".config__main-header{color:#fff;border-bottom:2px solid #333;padding-bottom:10px;font-weight:700;font-family:'Orbitron',sans-serif;letter-spacing:1px;margin:0 0 18px}",
    ".config__category{color:#fff;font-weight:bold;margin:24px 0 10px;display:flex;align-items:center;gap:8px;font-size:14px;letter-spacing:.06em;text-transform:uppercase}",
    ".config__card{background:#111;border:1px solid #333;padding:15px;border-radius:10px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;transition:.2s}",
    ".config__card--clickable{cursor:pointer}",
    ".config__card--clickable:hover{background:#1a1a1a;border-color:#555;transform:translateX(5px)}",
    ".config__info{display:flex;gap:15px;align-items:center}",
    ".config__icon{color:#888;font-size:1.5rem;width:30px;text-align:center}",
    ".config__text{display:flex;flex-direction:column}",
    ".config__text strong{color:#fff;font-size:15px}",
    ".config__text small{color:#888;font-size:13px}",
    ".config__select{background:#222;color:#fff;border:1px solid #444;padding:8px;border-radius:6px;font-family:inherit}",
    ".config__input-sm{width:40px;height:30px;color:#fff;background:#222;border:1px solid #555;text-align:center;font-size:1.2rem;font-weight:bold;border-radius:4px}",
    ".switch{position:relative;display:inline-block;width:40px;height:20px}",
    ".switch input{opacity:0;width:0;height:0}",
    ".slider{position:absolute;cursor:pointer;inset:0;background-color:#444;transition:.3s;border-radius:34px}",
    ".slider:before{position:absolute;content:'';height:14px;width:14px;left:3px;bottom:3px;background-color:#fff;transition:.3s;border-radius:50%}",
    "input:checked + .slider{background-color:#fff}",
    "input:checked + .slider:before{transform:translateX(20px);background-color:#000}",
    ".modal__backdrop{display:none;position:fixed;inset:0;background:rgba(0,0,0,.8);z-index:999;align-items:center;justify-content:center;backdrop-filter:blur(10px)}",
    ".faq-box{background:#111;border:1px solid #333;border-radius:16px;padding:30px;width:500px;max-width:90%;font-family:'Rajdhani',sans-serif;color:#fff}",
    ".faq-header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #333;padding-bottom:15px;margin-bottom:20px}",
    ".faq-header h2{font-family:'Orbitron',sans-serif;letter-spacing:1px;font-size:20px;margin:0}",
    ".faq-item{margin-bottom:20px}",
    ".faq-item h3{font-size:16px;color:#fff;margin:0 0 5px}",
    ".faq-item p{font-size:13px;color:#aaa;line-height:1.5;margin:0}",
    ".faq-close{cursor:pointer;font-size:1.5rem;color:#fff}"
].join('\n');

var SETTINGS_APP_JS = [
    "var prefs = (window.parent && window.parent.sysConfig) || {};",
    "function chk(id, v){ var el = document.getElementById(id); if(el) el.checked = !!v; }",
    "chk('chk-bg', prefs.optBg); chk('chk-boot', prefs.shortBoot); chk('chk-idle', prefs.idleLock); chk('chk-redir', prefs.redirectConfirm);",
    "var cs = document.getElementById('cloak-select'); if(cs) cs.value = prefs.cloak || 'none';",
    "var pi = document.getElementById('panic-input'); if(pi) pi.value = prefs.panicKey || '';",
    "function toggleFaq(){ var d = document.getElementById('faq-modal'); if(!d) return; d.style.display = (d.style.display === 'flex') ? 'none' : 'flex'; }",
    "window.toggleFaq = toggleFaq;",
    "var fc = document.querySelector('.faq-close'); if(fc) fc.onclick = toggleFaq;"
].join('\n');

function renderSettingsApp(id) {
    let frame = document.getElementById('frame-' + id);
    let tpl = document.getElementById('code-settings');
    if(!frame || !tpl) return;
    frame.srcdoc = '<!DOCTYPE html><html><head><meta charset="utf-8">' +
        '<link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@700&family=Rajdhani:wght@400;600;700&display=swap" rel="stylesheet">' +
        '<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">' +
        '<style>' + SETTINGS_APP_CSS + '</style></head><body>' + tpl.innerHTML +
        '<script>' + SETTINGS_APP_JS + '<\/script></body></html>';
}

function openWindow(id) {
    let appDef = APPS[id];
    if(appDef && appDef.webUrl) {
        openWebDestination(id);
        return;
    }
    if(!isAppInstalled(id)) return;
    let m = document.getElementById('start-menu');
    if(m) {
        m.classList.remove('open');
        setTimeout(function(){ m.style.display='none'; }, 300);
    }
    
    let layer = document.getElementById('windows-layer');
    let win = document.getElementById('win-' + id);
    
    if(!win) {
        let dat = APPS[id] || {title: 'APP', path: 'about:blank'};
        win = document.createElement('div');
        win.id = 'win-' + id;
        win.className = 'window active';
        win.style.zIndex = ++highestZ;
        
        let iframeStr = dat.internal
            ? '<iframe id="frame-' + id + '" title="' + dat.title + '"></iframe>'
            : '<iframe id="frame-' + id + '" title="' + dat.title + '" src="' + dat.path + '" allowfullscreen allow="display-capture; autoplay; fullscreen; gamepad; microphone; camera; clipboard-read; clipboard-write"></iframe>';
        
        win.innerHTML = '<div class="win-header" onmousedown="DragSystem.startWinDrag(event, \'' + id + '\')" ondblclick="toggleWinMax(\'' + id + '\')">' +
            '<div class="win-title">' + dat.title + '</div>' +
            '<div class="win-controls">' +
                '<div class="win-btn btn-min" role="button" tabindex="0" title="Minimize" aria-label="Minimize" onclick="minimizeWindow(\'' + id + '\')"></div>' +
                '<div class="win-btn btn-max" role="button" tabindex="0" title="Maximize or restore" aria-label="Maximize or restore" onclick="toggleWinMax(\'' + id + '\')"></div>' +
                '<div class="win-btn btn-close" role="button" tabindex="0" title="Close" aria-label="Close" onclick="closeWindow(\'' + id + '\')"></div>' +
            '</div></div>' +
            '<div class="win-body">' + iframeStr + '</div>';
        
        layer.appendChild(win);
        
        if(dat.internal && id === 'settings') renderSettingsApp(id);
    } else {
        win.classList.remove('minimized');
        win.classList.add('active');
        win.style.zIndex = ++highestZ;
    }
    
    activeWindowId = id;
    startImmersiveMode(win);
}

function closeWindow(id) {
    let w = document.getElementById('win-' + id);
    if(w) w.remove();
    if(activeWindowId === id) activeWindowId = null;
    endImmersiveMode();
}

function minimizeWindow(id) {
    let w = document.getElementById('win-' + id);
    if(w) {
        w.classList.add('minimized');
        w.classList.remove('active');
        if(activeWindowId === id) activeWindowId = null;
    }
    endImmersiveMode();
}

function startImmersiveMode(win) {
    let dock = document.getElementById('dock-container');
    if(win && win.classList.contains('floating')) dock.classList.remove('dock-hidden');
    else dock.classList.add('dock-hidden');
    win.classList.remove('header-visible');
}

function endImmersiveMode() {
    let aw = document.querySelectorAll('.window.active:not(.minimized)');
    if(aw.length === 0) {
        document.getElementById('dock-container').classList.remove('dock-hidden');
        activeWindowId = null;
    } else {
        let t = aw[aw.length - 1];
        activeWindowId = t.id.replace('win-', '');
        t.style.zIndex = ++highestZ;
        startImmersiveMode(t);
    }
}

var dockTimer;
var dEl = document.getElementById('dock-container');
document.getElementById('bottom-trigger').addEventListener('mouseenter', function() {
    dEl.classList.remove('dock-hidden');
    clearTimeout(dockTimer);
});
dEl.addEventListener('mouseleave', function() {
    let aw = document.querySelectorAll('.window.active:not(.minimized)');
    if(aw.length > 0) {
        dockTimer = setTimeout(function() { dEl.classList.add('dock-hidden'); }, 1000);
    }
});
dEl.addEventListener('mouseenter', function() { clearTimeout(dockTimer); });

document.getElementById('top-trigger').addEventListener('mouseenter', function() {
    if(activeWindowId) {
        let w = document.getElementById('win-' + activeWindowId);
        if(w && !w.classList.contains('minimized')) w.classList.add('header-visible');
    }
});

document.addEventListener('mouseover', function(e) {
    if(e.target.closest('.win-header')) {
        if(activeWindowId) {
            let w = document.getElementById('win-' + activeWindowId);
            if(w) w.classList.add('header-visible');
        }
    } else if(activeWindowId && !e.target.closest('#top-trigger')) {
        let w = document.getElementById('win-' + activeWindowId);
        if(w) w.classList.remove('header-visible');
    }
});

var desktopLayout = JSON.parse(localStorage.getItem('cgos_desktop_v1')) || [];

function saveDesktop() {
    localStorage.setItem('cgos_desktop_v1', JSON.stringify(desktopLayout));
    loadDesktop();
}

function loadDesktop() {
    let c = document.getElementById('desktop-area');
    let ex = document.querySelectorAll('.desktop-app');
    for(let j=0; j<ex.length; j++) ex[j].remove();
    
    desktopLayout.forEach(function(item, idx) {
        let d = document.createElement('div');
        d.className = 'desktop-app';
        d.style.left = item.x + 'px';
        d.style.top = item.y + 'px';
        d.setAttribute('data-idx', idx);
        
        if(item.type === 'folder') {
            let gHTML = '<div class="d-folder-grid">';
            let mx = item.apps.slice(0, 4);
            mx.forEach(function(a) {
                if(APPS[a]) gHTML += '<img src="' + APPS[a].icon + '">';
            });
            gHTML += '</div>';
            if(!item.hideName) gHTML += '<div class="d-label">' + (item.customName || 'Folder') + '</div>';
            
            d.innerHTML = gHTML;
            d.onclick = function(ev) {
                if(DragSystem.isDragMove) return;
                ev.stopPropagation();
                if(!this.classList.contains('expanded-folder')) {
                    closeAllFolders();
                    expandFolder(this, item, idx);
                }
            };
        } else {
            let a = APPS[item.id];
            if(a) {
                let iSrc = item.customIcon || a.icon;
                let lbl = item.customName || a.title;
                let h = '<img src="' + iSrc + '" class="d-icon">';
                if(!item.hideName) h += '<div class="d-label">' + lbl + '</div>';
                d.innerHTML = h;
                d.ondblclick = function(ev) { ev.stopPropagation(); toggleApp(item.id); };
            }
        }
        
        d.onmousedown = function(ev) {
            ev.stopPropagation();
            if(ev.button === 0) DragSystem.start(ev, d, 'desktop', idx);
        };
        
        d.oncontextmenu = function(ev) {
            ev.preventDefault(); ev.stopPropagation();
            hideAllCtx();
            let m = document.getElementById('app-context-menu');
            if(m) {
                m.style.display = 'block';
                m.style.left = ev.pageX + 'px';
                m.style.top = ev.pageY + 'px';
                m.setAttribute('data-target-idx', idx);
            }
        };
        
        c.appendChild(d);
    });
}

function expandFolder(el, dat, idx) {
    el.classList.add('expanded-folder');
    
    let h = '<div class="folder-header">' + (dat.customName || 'Folder') + ' <i class="fas fa-times" onclick="closeAllFolders(event)"></i></div>';
    h += '<div class="folder-grid-expanded">';
    for(let k=0; k<dat.apps.length; k++) {
        let aId = dat.apps[k];
        let info = APPS[aId];
        if(info) {
            h += '<div class="f-app" onclick="event.stopPropagation(); toggleApp(\'' + aId + '\')"><img src="' + info.icon + '"><span>' + info.title + '</span></div>';
        }
    }
    h += '</div>';
    el.innerHTML = h;
    
    setTimeout(function() {
        let rect = el.getBoundingClientRect();
        let sibs = document.querySelectorAll('.desktop-app:not(.expanded-folder)');
        for(let s=0; s<sibs.length; s++) {
            let sib = sibs[s];
            let sr = sib.getBoundingClientRect();
            if(!(rect.right < sr.left || rect.left > sr.right || rect.bottom < sr.top || rect.top > sr.bottom)) {
                let push = (rect.bottom - sr.top) + 20;
                sib.style.transform = 'translateY(' + push + 'px)';
                sib.setAttribute('data-pushed', 'true');
            }
        }
    }, 50);
}

function closeAllFolders(ev) {
    if(ev) ev.stopPropagation();
    let op = document.querySelectorAll('.expanded-folder');
    if(op.length === 0) return;
    
    for(let i=0; i<op.length; i++) op[i].classList.remove('expanded-folder');
    
    let push = document.querySelectorAll('.desktop-app[data-pushed="true"]');
    for(let j=0; j<push.length; j++) {
        push[j].style.transform = '';
        push[j].removeAttribute('data-pushed');
    }
    setTimeout(loadDesktop, 250);
}

function setupAppContextMenu() {
    let m = document.getElementById('app-context-menu');
    if(!m) return;
    m.innerHTML = `
        <li class="ctx-item" id="ctx-rename" role="menuitem" tabindex="0"><i class="fas fa-edit fa-fw" aria-hidden="true"></i> Rename</li>
        <li class="ctx-item" id="ctx-hidename" role="menuitem" tabindex="0"><i class="fas fa-eye-slash fa-fw" aria-hidden="true"></i> Toggle Name</li>
        <li class="ctx-item" id="ctx-changeicon" role="menuitem" tabindex="0"><i class="fas fa-image fa-fw" aria-hidden="true"></i> Change Icon</li>
        <li class="ctx-separator" role="separator"></li>
        <li class="ctx-item" id="ctx-delete" role="menuitem" tabindex="0"><i class="fas fa-trash fa-fw" style="color:#aaa;" aria-hidden="true"></i> Remove</li>
    `;
    
    document.getElementById('ctx-rename').onclick = function() {
        let i = m.getAttribute('data-target-idx');
        let nm = prompt("Enter new name:", desktopLayout[i].customName || "");
        if(nm !== null) {
            desktopLayout[i].customName = nm.trim() === "" ? "App" : nm;
            saveDesktop();
        }
        m.style.display = 'none';
    };
    
    document.getElementById('ctx-hidename').onclick = function() {
        let i = m.getAttribute('data-target-idx');
        desktopLayout[i].hideName = !desktopLayout[i].hideName;
        saveDesktop();
        m.style.display = 'none';
    };
    
    document.getElementById('ctx-changeicon').onclick = function() {
        let i = m.getAttribute('data-target-idx');
        let url = prompt("Enter image URL for custom icon:");
        if(url) {
            desktopLayout[i].customIcon = url;
            saveDesktop();
        }
        m.style.display = 'none';
    };
    
    document.getElementById('ctx-delete').onclick = function() {
        let i = m.getAttribute('data-target-idx');
        desktopLayout.splice(i, 1);
        saveDesktop();
        m.style.display = 'none';
    };
}

document.addEventListener('contextmenu', function(e) {
    let ids = ['desktop-area', 'windows-layer', 'bg-video', 'bg-img', 'snow-fx', 'right-sidebar'];
    if(ids.includes(e.target.id) || e.target.tagName === 'BODY' || e.target.closest('#right-sidebar')) {
        e.preventDefault();
        hideAllCtx();
        let m = document.getElementById('desktop-context-menu');
        if(m) {
            m.style.display = 'block';
            let x = e.pageX, y = e.pageY;
            if(x + 200 > window.innerWidth) x = window.innerWidth - 200;
            if(y + 100 > window.innerHeight) y = window.innerHeight - 100;
            m.style.left = x + 'px';
            m.style.top = y + 'px';
        }
    }
});

var WIN_MIN_W = 380, WIN_MIN_H = 260;

function addResizeHandles(win) {
    if(win.querySelector('.win-resize')) return;
    ['n','s','e','w','ne','nw','se','sw'].forEach(function(dir) {
        let handle = document.createElement('div');
        handle.className = 'win-resize';
        handle.dataset.dir = dir;
        handle.addEventListener('pointerdown', function(ev) { startWindowResize(ev, win, dir); });
        win.appendChild(handle);
    });
}

function startWindowResize(ev, win, dir) {
    if(ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    let start = {
        x: ev.clientX, y: ev.clientY,
        left: win.offsetLeft, top: win.offsetTop,
        width: win.offsetWidth, height: win.offsetHeight
    };
    win.classList.add('resizing');

    function onMove(e) {
        let dx = e.clientX - start.x;
        let dy = e.clientY - start.y;
        let left = start.left, top = start.top, width = start.width, height = start.height;

        if(dir.indexOf('e') > -1) width = Math.max(WIN_MIN_W, start.width + dx);
        if(dir.indexOf('s') > -1) height = Math.max(WIN_MIN_H, start.height + dy);
        if(dir.indexOf('w') > -1) {
            width = Math.max(WIN_MIN_W, start.width - dx);
            left = start.left + (start.width - width);
        }
        if(dir.indexOf('n') > -1) {
            height = Math.max(WIN_MIN_H, start.height - dy);
            top = start.top + (start.height - height);
        }

        win.style.left = Math.max(0, left) + 'px';
        win.style.top = Math.max(0, top) + 'px';
        win.style.width = width + 'px';
        win.style.height = height + 'px';
    }

    function onUp() {
        win.classList.remove('resizing');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
}

function setWinFloating(id, on) {
    let win = document.getElementById('win-' + id);
    if(!win) return;
    if(on === win.classList.contains('floating')) return;

    if(on) {
        let vw = window.innerWidth, vh = window.innerHeight;
        let width = Math.max(WIN_MIN_W, Math.min(1200, Math.round(vw * 0.84)));
        let height = Math.max(WIN_MIN_H, Math.min(860, Math.round(vh * 0.84)));
        win.classList.add('floating');
        win.style.left = Math.round((vw - width) / 2) + 'px';
        win.style.top = Math.round((vh - height) / 2) + 'px';
        win.style.width = width + 'px';
        win.style.height = height + 'px';
        addResizeHandles(win);
        document.getElementById('dock-container').classList.remove('dock-hidden');
    } else {
        win.classList.remove('floating', 'dragging', 'resizing');
        win.style.left = win.style.top = win.style.width = win.style.height = '';
        win.querySelectorAll('.win-resize').forEach(function(h) { h.remove(); });
        startImmersiveMode(win);
    }
}

window.toggleWinMax = function(id) {
    let win = document.getElementById('win-' + id);
    if(!win) return;
    setWinFloating(id, !win.classList.contains('floating'));
};

var DragSystem = {
    dragging: false, startPos: {x:0,y:0}, sourceType: null, sourceEl: null,
    idx: null, appId: null, winId: null, winOrigin: null, winWasMax: false,
    proxy: document.getElementById('drag-proxy'),
    pImg: document.getElementById('proxy-img'), badge: document.getElementById('folder-badge'),
    
    init: function() {
        window.addEventListener('mousemove', e => this.move(e));
        window.addEventListener('mouseup', e => this.end(e));
    },
    
    start: function(e, el, type, id) {
        this.startPos = {x: e.clientX, y: e.clientY};
        this.sourceType = type; this.sourceEl = el; this.isDragMove = false;
        if(type === 'drawer' || type === 'dock') this.appId = id;
        else if(type === 'desktop') { this.idx = id; this.sourceEl.style.opacity = '0.5'; }
    },
    
    startWinDrag: function(e, id) {
        if(e.button !== 0 || (e.target.closest && e.target.closest('.win-btn'))) return;
        let win = document.getElementById('win-' + id);
        if(!win) return;
        this.startPos = {x: e.clientX, y: e.clientY};
        this.sourceType = 'window';
        this.sourceEl = win;
        this.winId = id;
        this.isDragMove = false;
        this.dragging = false;
        this.winWasMax = !win.classList.contains('floating');
        this.winOrigin = {x: win.offsetLeft, y: win.offsetTop, w: win.offsetWidth, h: win.offsetHeight};
    },

    dragWindow: function(e) {
        let win = this.sourceEl;
        if(!win) return;

        if(this.winWasMax) {
            let rect = win.getBoundingClientRect();
            let ratio = rect.width ? (e.clientX - rect.left) / rect.width : 0.5;
            let width = Math.round(Math.min(1200, Math.max(WIN_MIN_W, window.innerWidth * 0.84)));
            let height = Math.round(Math.min(860, Math.max(WIN_MIN_H, window.innerHeight * 0.84)));
            setWinFloating(this.winId, true);
            let left = Math.max(0, Math.min(Math.round(e.clientX - width * ratio), window.innerWidth - width));
            let top = Math.max(0, Math.min(Math.round(e.clientY - 20), window.innerHeight - 60));
            win.style.left = left + 'px';
            win.style.top = top + 'px';
            win.style.width = width + 'px';
            win.style.height = height + 'px';
            this.winOrigin = {x: left, y: top, w: width, h: height};
            this.winWasMax = false;
            this.startPos = {x: e.clientX, y: e.clientY};
        }

        let nx = this.winOrigin.x + (e.clientX - this.startPos.x);
        let ny = this.winOrigin.y + (e.clientY - this.startPos.y);
        nx = Math.max(-this.winOrigin.w + 120, Math.min(nx, window.innerWidth - 120));
        ny = Math.max(0, Math.min(ny, window.innerHeight - 44));
        win.style.left = nx + 'px';
        win.style.top = ny + 'px';
        win.classList.add('dragging');
    },
    
    move: function(e) {
        if(!this.sourceEl) return;
        let dx = Math.abs(e.clientX - this.startPos.x);
        let dy = Math.abs(e.clientY - this.startPos.y);
        
        if(dx > 3 || dy > 3) {
            this.dragging = true; this.isDragMove = true;

            if(this.sourceType === 'window') {
                this.dragWindow(e);
                return;
            }

            if(this.sourceType === 'desktop' || this.sourceType === 'drawer' || this.sourceType === 'dock') {
                if(this.sourceType === 'drawer') toggleAppDrawer();
                this.proxy.style.display = 'block';
                this.proxy.style.left = (e.clientX - 25) + 'px';
                this.proxy.style.top = (e.clientY - 25) + 'px';
                
                if(this.sourceType === 'drawer' || this.sourceType === 'dock') {
                    if(APPS[this.appId]) this.pImg.src = APPS[this.appId].icon;
                } else {
                    let itm = desktopLayout[this.idx];
                    if(itm.type === 'app') {
                        if(APPS[itm.id]) this.pImg.src = APPS[itm.id].icon;
                    } else {
                        this.pImg.src = '';
                        this.badge.style.display = 'flex';
                        this.badge.innerText = itm.apps.length;
                    }
                }
            }
        }
    },
    
    end: function(e) {
        if(!this.sourceEl) return;

        if(this.sourceType === 'window') {
            this.sourceEl.classList.remove('dragging');
            this.reset();
            return;
        }

        if(!this.isDragMove && this.sourceType === 'desktop') { this.reset(); return; }
        if(!this.dragging) { this.reset(); return; }
        
        if(this.sourceType === 'desktop' || this.sourceType === 'drawer' || this.sourceType === 'dock') {
            let nx = Math.round((e.clientX - 40) / 90) * 90;
            let ny = Math.round((e.clientY - 40) / 100) * 100;
            
            if(e.clientY > window.innerHeight - 80) {
                if(this.sourceType === 'desktop') desktopLayout.splice(this.idx, 1);
            } else {
                let tIdx = -1;
                let aAll = document.querySelectorAll('.desktop-app');
                for(let i=0; i<aAll.length; i++) {
                    if(aAll[i] !== this.sourceEl) {
                        let r = aAll[i].getBoundingClientRect();
                        if(e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) tIdx = aAll[i].dataset.idx;
                    }
                }
                
                if(tIdx > -1) {
                    let targ = desktopLayout[tIdx];
                    let drp = (this.sourceType === 'drawer' || this.sourceType === 'dock') ? [this.appId] : (desktopLayout[this.idx].type === 'app' ? [desktopLayout[this.idx].id] : desktopLayout[this.idx].apps);
                    
                    if(targ.type === 'app') {
                        targ.type = 'folder';
                        targ.apps = [targ.id].concat(drp);
                        delete targ.id;
                    } else {
                        targ.apps.push.apply(targ.apps, drp);
                    }
                    if(this.sourceType === 'desktop') desktopLayout.splice(this.idx, 1);
                } else {
                    if(this.sourceType === 'drawer' || this.sourceType === 'dock') {
                        desktopLayout.push({type: 'app', id: this.appId, x: nx, y: ny});
                    } else {
                        desktopLayout[this.idx].x = nx;
                        desktopLayout[this.idx].y = ny;
                    }
                }
            }
            saveDesktop();
        }
        this.reset();
    },
    
    reset: function() {
        this.dragging = false;
        this.isDragMove = false;
        if(this.sourceEl) this.sourceEl.style.opacity = '1';
        this.sourceEl = null;
        this.winWasMax = false;
        this.proxy.style.display = 'none';
        this.badge.style.display = 'none';
    }
};
DragSystem.init();

window.toggleDesktopSize = function(l) {
    if(l) document.getElementById('desktop-area').classList.add('desktop-large-mode');
    else document.getElementById('desktop-area').classList.remove('desktop-large-mode');
    document.getElementById('desktop-context-menu').style.display = 'none';
};

var unlockedWallpapers = JSON.parse(localStorage.getItem('cgos_unlocked_wp')) || ['default'];
window.wpMode = 'both';

function setWallpaper(k, noti=false) {
    let d = wallpaperRegistry[k];
    if(!d) return;
    
    if(noti && d.locked && !unlockedWallpapers.includes(d.id)) {
        unlockedWallpapers.push(d.id);
        localStorage.setItem('cgos_unlocked_wp', JSON.stringify(unlockedWallpapers));
        alert("Wallpaper: [ " + d.name + " ] Unlocked.");
    }
    
    if(window.wpMode === 'home' || window.wpMode === 'both') {
        applyWallpaperEntry(d, true);
        updateSysSetting('homeWallpaper', k);
    }
    
    if(window.wpMode === 'lock' || window.wpMode === 'both') {
        applyWallpaperEntry(d, false);
        updateSysSetting('lockWallpaper', k);
    }
    
    updateWallpaperLoop();
    openWallpaperMenu();
}

function openWallpaperMenu() {
    let m = document.getElementById('wallpaper-menu');
    let gu = document.getElementById('wp-grid-unlocked');
    let gl = document.getElementById('wp-grid-locked');
    if(!m) return;
    
    if(m.showModal) m.showModal();
    else m.style.display = 'flex';
    m.classList.add('open');
    
    gu.innerHTML = '';
    gl.innerHTML = '';
    
    for(let k in wallpaperRegistry) {
        let d = wallpaperRegistry[k];
        let ul = !d.locked || unlockedWallpapers.includes(d.id);
        let c = document.createElement('div');
        c.className = "wp-card " + (ul ? "" : "wp-locked");
        
        if(ul) {
            let mHtml = "";
            if(d.type === 'animated') mHtml = '<div class="wp-card-animated"></div>';
            else if(d.url && d.url.match(/\.(png|jpg|jpeg|gif)$/i)) mHtml = '<img src="' + d.url + '" alt="wp">';
            else mHtml = '<video src="' + d.url + '" preload="auto" playsinline muted loop onmouseover="this.play()" onmouseout="this.pause()"></video>';
            
            c.innerHTML = mHtml + '<div class="wp-info">' + d.name + '</div>';
            c.setAttribute('data-key', k);
            c.onclick = function() {
                setWallpaper(this.getAttribute('data-key'));
                let crds = document.querySelectorAll('.wp-card');
                for(let j=0; j<crds.length; j++) crds[j].classList.remove('active-wp');
                this.classList.add('active-wp');
            };
            gu.appendChild(c);
        } else {
            c.innerHTML = '<div class="wp-info"><i class="fas fa-lock"></i></div>';
            gl.appendChild(c);
        }
    }
    
    let chk = document.getElementById('wp-loop-chk');
    if(chk) {
        chk.checked = sysConfig.wpLoop;
        chk.onchange = e => updateSysSetting('wpLoop', e.target.checked);
    }
}

var sInp = document.getElementById('start-search-input');
if(sInp) {
    sInp.addEventListener('keydown', function(e) {
        if(e.key === 'Enter') {
            let q = this.value.trim();
            if(wallpaperRegistry[q]) {
                setWallpaper(q, true);
                this.value = "";
                this.blur();
            }
        }
    });
}

function toggleStartMenu() {
    let sm = document.getElementById('start-menu');
    if(sm.classList.contains('open')) {
        sm.classList.remove('open');
        setTimeout(function(){ sm.style.display='none'; }, 300);
    } else {
        sm.style.display = 'flex';
        setTimeout(function(){ sm.classList.add('open'); }, 10);
    }
}

document.addEventListener('click', function(e) {
    let sm = document.getElementById('start-menu');
    if(sm && !sm.contains(e.target) && !e.target.closest('.dock-item')) {
        sm.classList.remove('open');
        setTimeout(function(){ sm.style.display='none'; }, 300);
    }
});

var cvsSnow = document.getElementById('snow-fx');
if(cvsSnow) {
    var ctxSnow = cvsSnow.getContext('2d');
    var sW = window.innerWidth, sH = window.innerHeight;
    cvsSnow.width = sW; cvsSnow.height = sH;
    
    var flakes = [];
    for(var f=0; f<30; f++) flakes.push({x: Math.random()*sW, y: Math.random()*sH, r: Math.random()*2, s: Math.random()+0.5});
    
    function drawSnow() {
        if(isDesktopActive) {
            ctxSnow.clearRect(0, 0, sW, sH);
            ctxSnow.fillStyle = "rgba(255,255,255,0.3)";
            for(let i=0; i<flakes.length; i++) {
                let fl = flakes[i];
                ctxSnow.beginPath();
                ctxSnow.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
                ctxSnow.fill();
                fl.y += fl.s;
                if(fl.y > sH) fl.y = 0;
            }
        }
        requestAnimationFrame(drawSnow);
    }
    drawSnow();
}



var aMedia = null;
var nHide;
var cNoti = document.getElementById('cgos-noti');

function showNoti() {
    if(!cNoti) return;
    cNoti.classList.add('active'); cNoti.classList.remove('minimized');
    let rb = document.getElementById('restore-btn');
    if(rb) rb.classList.remove('visible');
    resetNH();
}

function hideNoti() {
    if(!cNoti) return;
    cNoti.classList.remove('active'); cNoti.classList.remove('minimized');
    let rb = document.getElementById('restore-btn');
    if(rb) rb.classList.remove('visible');
    clearTimeout(nHide);
}

function resetNH() {
    clearTimeout(nHide);
    if(cNoti && cNoti.classList.contains('active') && !cNoti.classList.contains('minimized')) {
        nHide = setTimeout(function() {
            cNoti.classList.add('minimized');
            setTimeout(function(){ let rb = document.getElementById('restore-btn'); if(rb) rb.classList.add('visible'); }, 300);
        }, 5000);
    }
}

if(cNoti) {
    cNoti.addEventListener('mouseenter', function(){ clearTimeout(nHide); });
    cNoti.addEventListener('mouseleave', resetNH);
    let mn = document.getElementById('minimize-noti-btn');
    if(mn) mn.onclick = function() {
        cNoti.classList.add('minimized');
        setTimeout(function(){ let rb = document.getElementById('restore-btn'); if(rb) rb.classList.add('visible'); }, 300);
    };
    let rbtn = document.getElementById('restore-btn');
    if(rbtn) rbtn.onclick = function() {
        this.classList.remove('visible');
        cNoti.classList.remove('minimized');
        resetNH();
    };
    let clbtn = document.getElementById('close-noti-btn');
    if(clbtn) clbtn.onclick = function() {
        if(aMedia) aMedia.pause();
        hideNoti();
    };
}

setInterval(function() {
    let fnd = null;
    let md = document.querySelectorAll('audio, video');
    for(let i=0; i<md.length; i++) {
        let m = md[i];
        if(!m.paused && !m.muted && m.volume > 0 && !['bg-video', 'lock-video', 'boot-video'].includes(m.id)) fnd = m;
    }
    
    let ifr = document.querySelectorAll('iframe');
    for(let j=0; j<ifr.length; j++) {
        try {
            let idc = ifr[j].contentDocument || ifr[j].contentWindow.document;
            if(idc) {
                let imd = idc.querySelectorAll('audio, video');
                for(let k=0; k<imd.length; k++) {
                    if(!imd[k].paused && !imd[k].muted && imd[k].volume > 0) fnd = imd[k];
                }
            }
        } catch(e) {}
    }
    
    isMediaPlaying = !!fnd;
    if(fnd !== aMedia) {
        if(fnd) { aMedia = fnd; setupM(); showNoti(); }
        else { aMedia = null; hideNoti(); }
    }
    
    if(aMedia) {
        let ct = document.getElementById('current-time');
        if(ct) ct.textContent = fmtT(aMedia.currentTime);
        if(isFinite(aMedia.duration) && aMedia.duration > 0) {
            let pf = document.getElementById('progress-fill');
            if(pf) pf.style.width = ((aMedia.currentTime / aMedia.duration) * 100) + "%";
            let tt = document.getElementById('total-time');
            if(tt) tt.textContent = fmtT(aMedia.duration);
        }
    }
}, 1000);

function setupM() {
    if(!aMedia) return;
    let nt = document.getElementById('noti-title');
    if(nt) nt.innerText = aMedia.title || "Web Media Playing";
    
    let pp = document.getElementById('play-pause');
    if(pp) pp.onclick = function() { aMedia.paused ? aMedia.play() : aMedia.pause(); resetNH(); };
    
    aMedia.addEventListener('play', function() {
        let iPl = document.getElementById('icon-play');
        let iPa = document.getElementById('icon-pause');
        if(iPl) iPl.classList.add('hidden-svg');
        if(iPa) iPa.classList.add('visible-svg');
        showNoti();
    });
    
    aMedia.addEventListener('pause', function() {
        let iPl = document.getElementById('icon-play');
        let iPa = document.getElementById('icon-pause');
        if(iPl) { iPl.classList.remove('hidden-svg'); iPl.classList.add('visible-svg'); }
        if(iPa) { iPa.classList.remove('visible-svg'); iPa.classList.add('hidden-svg'); }
    });
    
    let sb = document.getElementById('skip-back');
    if(sb) sb.onclick = function() { if(isFinite(aMedia.currentTime)) aMedia.currentTime = Math.max(0, aMedia.currentTime - 15); resetNH(); };
    
    let sf = document.getElementById('skip-forward');
    if(sf) sf.onclick = function() { if(isFinite(aMedia.duration) && aMedia.duration > 0) aMedia.currentTime = Math.min(aMedia.duration, aMedia.currentTime + 15); resetNH(); };
    
    let pha = document.getElementById('progress-hit-area');
    if(pha) pha.onclick = function(e) {
        if(isFinite(aMedia.duration) && aMedia.duration > 0) {
            let r = this.getBoundingClientRect();
            let p = (e.clientX - r.left) / r.width;
            aMedia.currentTime = p * aMedia.duration;
        }
        resetNH();
    };
}

function fmtT(s) {
    if(isNaN(s) || !isFinite(s)) return "0:00";
    let m = Math.floor(s / 60);
    let se = Math.floor(s % 60);
    return m + ":" + se.toString().padStart(2, '0');
}

function drawFV() {
    requestAnimationFrame(drawFV);
    let cv = document.getElementById('visualizer');
    if(!cv) return;
    let cx = cv.getContext('2d');
    
    cv.width = cv.parentElement.clientWidth;
    cv.height = 14;
    
    let bL = 32;
    cx.clearRect(0, 0, cv.width, cv.height);
    let bW = (cv.width / bL) * 2;
    let xP = 0;
    
    for(let i=0; i<bL; i++) {
        let bH = aMedia && !aMedia.paused ? (Math.random() * cv.height) : 2;
        cx.fillStyle = "#fff";
        cx.beginPath();
        cx.roundRect(xP, cv.height - bH, bW - 1.5, bH, 2);
        cx.fill();
        xP += bW;
    }
}
drawFV();

var fLT = performance.now();
var fFr = 0;
var fLC = 0;

function chkFps() {
    let nw = performance.now();
    fFr++;
    if(nw - fLT >= 1000) {
        let cFps = fFr;
        let fv = document.getElementById('fps-val');
        if(fv) fv.innerText = cFps;

        if(cFps <= 20) {
            fLC++;
            if(fLC >= 5 && !sysConfig.optBg) {
                sysConfig.optBg = true;
                localStorage.setItem('cgos_sys_config', JSON.stringify(sysConfig));
                let bv = document.getElementById('bg-video');
                let lv = document.getElementById('lock-video');
                if(bv) bv.pause();
                if(lv) lv.pause();
                showNotification("System Optimized", "Low FPS detected. Backgrounds paused.");
            }
        } else {
            fLC = 0;
        }
        
        fFr = 0;
        fLT = nw;
    }
    requestAnimationFrame(chkFps);
}
requestAnimationFrame(chkFps);
