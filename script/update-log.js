/* cgOS Update Log — the releases shown in the Update Log panel. */
window.CGOS_UPDATES = [
    {
        version: '4.0.0',
        date: '2026-12-20',
        items: [
            { tag: 'new', text: 'Assistant arrives: a cinematic AI chat app with streaming replies, saved conversations, new-conversation and clear controls. Requests run through a secure backend — the API key never reaches the browser.' },
            { tag: 'new', text: 'cgChess returns: a premium board, 100+ AI opponents across five tiers, real Stockfish play, cgChess ratings, match history, clocks and private multiplayer lobbies with share codes.' },
            { tag: 'new', text: 'App Store: a native catalog with featured apps, categories, search, detail pages, real installation and uninstall, updates, and installed apps that survive a refresh.' },
            { tag: 'changed', text: 'Achroma is now a focused entertainment and AI browser with just Movies, Music and Assistant, and no proxy/status chrome.' },
            { tag: 'changed', text: 'Quick Launch lists every installed app as an icon and name, and web apps open through Achroma.' },
            { tag: 'fix', text: 'AI is now called Assistant everywhere: Quick Launch, launcher, window title, App Store and Achroma.' }
        ]
    },
    {
        version: '3.0.1',
        date: '2026-12-20',
        items: [
            { tag: 'fix', text: 'The header font no longer loads from a third-party font host that blocks cross-origin requests; the shell now uses the bundled Orbitron font.' }
        ]
    },
    {
        version: '3.0.0',
        date: '2026-12-20',
        items: [
            { tag: 'new', text: 'Cinematic lock screen: oversized clock, day line, glass date and battery pills, swipe up, click or Enter to unlock, and a responsive layout.' },
            { tag: 'new', text: 'Achroma replaces the old browser app, with tabs, URL bar, shortcuts, layout picker and settings.' },
            { tag: 'changed', text: 'Browsing runs on the Scramjet engine with the libcurl transport and the Wisp proxy.' },
            { tag: 'changed', text: 'Quick Launch lists every installed app instead of a fixed set, and Search EDU has been removed.' },
            { tag: 'fix', text: 'Windows drag, resize and maximise again, and the Settings app is reachable from the launcher.' }
        ]
    },
    {
        version: '2.4.0',
        date: '2026-12-19',
        items: [
            { tag: 'changed', text: 'Default social share metadata added for the desktop.' }
        ]
    },
    {
        version: '2.3.0',
        date: '2026-12-14',
        items: [
            { tag: 'new', text: 'Global Chat app with real-time channels, usernames and an online member list.' },
            { tag: 'changed', text: 'Search EDU bundled the cgEDU app locally instead of loading it in an iframe.' }
        ]
    },
    {
        version: '2.2.0',
        date: '2026-12-13',
        items: [
            { tag: 'new', text: 'Wallpaper engine with PNG, MOV and MP4 support for the desktop and the lock screen.' },
            { tag: 'changed', text: 'Cine-OS was rebranded to cgOS.' }
        ]
    }
];

var UPDATE_TAG_LABELS = { new: 'New', changed: 'Changed', fix: 'Fix' };

function formatUpdateDate(iso) {
    let d = new Date(iso + 'T12:00:00');
    if(isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function renderUpdateLog() {
    let body = document.getElementById('update-log-body');
    if(!body) return;
    let html = '';
    for(let i = 0; i < window.CGOS_UPDATES.length; i++) {
        let rel = window.CGOS_UPDATES[i];
        html += '<section class="update-release' + (i === 0 ? ' update-release--latest' : '') + '">'
            + '<header class="update-release__head">'
            + '<span class="update-release__version">v' + rel.version + '</span>'
            + '<span class="update-release__date">' + formatUpdateDate(rel.date) + '</span>'
            + (i === 0 ? '<span class="update-release__badge">Latest</span>' : '')
            + '</header>';
        for(let j = 0; j < rel.items.length; j++) {
            let it = rel.items[j];
            html += '<div class="update-item">'
                + '<span class="update-item__tag update-item__tag--' + it.tag + '">' + (UPDATE_TAG_LABELS[it.tag] || it.tag) + '</span>'
                + '<p>' + it.text + '</p>'
                + '</div>';
        }
        html += '</section>';
    }
    body.innerHTML = html;
}

window.openUpdateLog = function() {
    renderUpdateLog();
    let u = document.getElementById('update-modal');
    if(!u) return;
    u.style.display = '';
    if(u.showModal) {
        if(!u.open) u.showModal();
    } else {
        u.style.display = 'flex';
    }
};

document.addEventListener('DOMContentLoaded', function() {
    let meta = document.getElementById('update-log-meta');
    let latest = window.CGOS_UPDATES[0];
    if(meta && latest) meta.textContent = 'v' + latest.version + ' · ' + formatUpdateDate(latest.date);
});
