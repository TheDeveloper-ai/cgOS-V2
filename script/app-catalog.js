/* ------------------------------------------------------------------
   cgOS application catalog
   One shared source of truth for the App Store, the shell registry and
   the installation system. Loaded by index.html and by the App Store
   iframe, so both always see the same catalog.

   kind:
     native  -> a real cgOS application (nativeId points at the shell app)
     web     -> a website that opens through Achroma (url)
     soon    -> announced, not available yet (no install button)
------------------------------------------------------------------- */

(function () {
  'use strict';

  function icon(glyph, bg, fg) {
    var svg =
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>" +
      "<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>" +
      "<stop offset='0' stop-color='" + bg + "'/>" +
      "<stop offset='1' stop-color='" + shade(bg, -22) + "'/>" +
      '</linearGradient></defs>' +
      "<rect width='64' height='64' rx='15' fill='url(#g)'/>" +
      "<rect x='0.75' y='0.75' width='62.5' height='62.5' rx='14.25' fill='none' stroke='rgba(255,255,255,.22)'/>" +
      "<text x='32' y='33' text-anchor='middle' dominant-baseline='central' " +
      "font-family='Segoe UI,Helvetica,Arial,sans-serif' font-size='30' font-weight='700' fill='" + (fg || '#ffffff') + "'>" +
      glyph +
      '</text></svg>';
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  function shade(hex, percent) {
    var n = parseInt(hex.replace('#', ''), 16);
    var amt = Math.round(2.55 * percent);
    var r = Math.max(0, Math.min(255, (n >> 16) + amt));
    var g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
    var b = Math.max(0, Math.min(255, (n & 0xff) + amt));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  var CATEGORIES = [
    'Productivity',
    'Entertainment',
    'Music',
    'Movies',
    'Education',
    'AI',
    'Games',
    'Utilities',
    'Creativity',
    'Communication',
    'Personalization'
  ];

  /* id, name, tagline, category, glyph, colour, rating, reviews, size */
  var NATIVE = [
    ['assistant', 'Assistant', 'Your on-device AI companion', 'AI', 'A', '#6d5efc', 4.9, 12840, '12 MB'],
    ['chess', 'cgChess', 'Cinematic chess with 100+ bots', 'Games', '♞', '#c8a24a', 4.8, 20411, '48 MB'],
    ['settings', 'Settings', 'System preferences and stealth', 'Utilities', '⚙', '#3b3f46', 4.6, 9032, '6 MB'],
    ['achroma', 'Achroma', 'Private browser powered by Scramjet', 'Utilities', '◈', '#111318', 4.7, 15420, '34 MB'],
    ['chatroom', 'Global Chat', 'Live community rooms', 'Communication', '✉', '#5865F2', 4.5, 7310, '9 MB'],
    ['camera', 'Camera', 'Photos, video and filters', 'Creativity', '◎', '#f2b705', 4.4, 5120, '7 MB'],
    ['cameraroll', 'Camera Roll', 'Saved photos and clips', 'Creativity', '▣', '#2a2f3a', 4.3, 3320, '5 MB'],
    ['appstore', 'App Store', 'Discover and install cgOS apps', 'Utilities', '⌘', '#0a84ff', 4.9, 22014, '11 MB']
  ];

  /* id, name, tagline, category, url, glyph, colour, rating, reviews, size */
  var WEB = [
    ['movies', 'Movies', 'Stream movies on Cinejoy', 'Movies', 'https://cinejoy.pk', '▶', '#e50914', 4.6, 31200, '2 MB'],
    ['music', 'Music', 'Music, playlists and radio', 'Music', 'https://music.youtube.com', '♫', '#ff0033', 4.7, 42800, '2 MB'],
    ['youtube', 'YouTube', 'The world\'s video library', 'Entertainment', 'https://www.youtube.com', '▶', '#ff0000', 4.8, 99000, '2 MB'],
    ['netflix', 'Netflix', 'Series and films on demand', 'Movies', 'https://www.netflix.com', 'N', '#b81d24', 4.7, 88000, '2 MB'],
    ['primevideo', 'Prime Video', 'Films and series included with Prime', 'Movies', 'https://www.primevideo.com', 'P', '#00a8e1', 4.5, 41200, '2 MB'],
    ['disneyplus', 'Disney+', 'Disney, Pixar, Marvel and Star Wars', 'Movies', 'https://www.disneyplus.com', 'D', '#113ccf', 4.6, 38900, '2 MB'],
    ['hulu', 'Hulu', 'TV and films streaming', 'Movies', 'https://www.hulu.com', 'H', '#1ce783', 4.4, 25100, '2 MB'],
    ['crunchyroll', 'Crunchyroll', 'Anime streaming', 'Movies', 'https://www.crunchyroll.com', 'C', '#f47521', 4.6, 30600, '2 MB'],
    ['twitch', 'Twitch', 'Live streams and gaming', 'Entertainment', 'https://www.twitch.tv', 'T', '#9146ff', 4.5, 47700, '2 MB'],
    ['plex', 'Plex', 'Your media, everywhere', 'Movies', 'https://app.plex.tv', 'P', '#e5a00d', 4.4, 18400, '2 MB'],
    ['imdb', 'IMDb', 'Film ratings and reviews', 'Movies', 'https://www.imdb.com', 'I', '#f5c518', 4.6, 52300, '2 MB'],
    ['letterboxd', 'Letterboxd', 'A social network for film lovers', 'Movies', 'https://letterboxd.com', 'L', '#00e054', 4.7, 14500, '2 MB'],
    ['spotify', 'Spotify', 'Music and podcasts', 'Music', 'https://open.spotify.com', 'S', '#1db954', 4.8, 76500, '2 MB'],
    ['soundcloud', 'SoundCloud', 'Independent music and audio', 'Music', 'https://soundcloud.com', 'S', '#ff5500', 4.4, 29300, '2 MB'],
    ['bandcamp', 'Bandcamp', 'Support artists directly', 'Music', 'https://bandcamp.com', 'B', '#629aa9', 4.6, 9800, '2 MB'],
    ['deezer', 'Deezer', 'Streaming music and radio', 'Music', 'https://www.deezer.com', 'D', '#a238ff', 4.3, 12600, '2 MB'],
    ['audius', 'Audius', 'Community owned music streaming', 'Music', 'https://audius.co', 'A', '#cc0fe0', 4.2, 4200, '2 MB'],
    ['chatgpt', 'ChatGPT', 'OpenAI conversational assistant', 'AI', 'https://chatgpt.com', 'G', '#10a37f', 4.8, 61200, '2 MB'],
    ['claude', 'Claude', 'Anthropic AI assistant', 'AI', 'https://claude.ai', 'C', '#d97757', 4.7, 22400, '2 MB'],
    ['gemini', 'Gemini', 'Google AI assistant', 'AI', 'https://gemini.google.com', 'G', '#4285f4', 4.5, 31500, '2 MB'],
    ['perplexity', 'Perplexity', 'Answer engine with sources', 'AI', 'https://www.perplexity.ai', 'P', '#20808d', 4.6, 18900, '2 MB'],
    ['huggingface', 'Hugging Face', 'Open models and AI demos', 'AI', 'https://huggingface.co', 'H', '#ffd21e', 4.6, 8700, '2 MB'],
    ['characterai', 'Character.AI', 'Chat with AI characters', 'AI', 'https://character.ai', 'C', '#4b4bff', 4.3, 26100, '2 MB'],
    ['chesscom', 'Chess.com', 'Play chess online', 'Games', 'https://www.chess.com', '♟', '#7fa650', 4.7, 44100, '2 MB'],
    ['lichess', 'Lichess', 'Free and open source chess', 'Games', 'https://lichess.org', '♞', '#161512', 4.8, 20300, '2 MB'],
    ['itchio', 'itch.io', 'Indie games and experiments', 'Games', 'https://itch.io', 'i', '#fa5c5c', 4.6, 13200, '2 MB'],
    ['crazygames', 'CrazyGames', 'Browser games', 'Games', 'https://www.crazygames.com', 'C', '#ff6b00', 4.4, 27800, '2 MB'],
    ['roblox', 'Roblox', 'Play and create together', 'Games', 'https://www.roblox.com', 'R', '#e2231a', 4.5, 51200, '2 MB'],
    ['coolmath', 'Coolmath Games', 'Puzzle and logic games', 'Games', 'https://www.coolmathgames.com', 'C', '#00a0e3', 4.2, 16300, '2 MB'],
    ['krunker', 'Krunker', 'Fast browser FPS', 'Games', 'https://krunker.io', 'K', '#ffae00', 4.1, 9100, '2 MB'],
    ['geoguessr', 'GeoGuessr', 'Guess the place from a photo', 'Games', 'https://www.geoguessr.com', 'G', '#3aa757', 4.5, 7700, '2 MB'],
    ['notion', 'Notion', 'Docs, wikis and databases', 'Productivity', 'https://www.notion.so', 'N', '#111111', 4.7, 24800, '2 MB'],
    ['trello', 'Trello', 'Boards for everything', 'Productivity', 'https://trello.com', 'T', '#0079bf', 4.5, 19300, '2 MB'],
    ['todoist', 'Todoist', 'Tasks and reminders', 'Productivity', 'https://todoist.com', '✓', '#db4035', 4.6, 11200, '2 MB'],
    ['gdocs', 'Google Docs', 'Collaborative documents', 'Productivity', 'https://docs.google.com', 'D', '#4285f4', 4.6, 34100, '2 MB'],
    ['gdrive', 'Google Drive', 'Cloud files', 'Productivity', 'https://drive.google.com', '△', '#34a853', 4.5, 29800, '2 MB'],
    ['gkeep', 'Google Keep', 'Quick notes and lists', 'Productivity', 'https://keep.google.com', 'K', '#fbbc04', 4.4, 12600, '2 MB'],
    ['miro', 'Miro', 'Visual whiteboard', 'Productivity', 'https://miro.com', 'M', '#ffd02f', 4.6, 8300, '2 MB'],
    ['excalidraw', 'Excalidraw', 'Hand drawn diagrams', 'Productivity', 'https://excalidraw.com', 'E', '#6965db', 4.7, 6400, '2 MB'],
    ['airtable', 'Airtable', 'Spreadsheet databases', 'Productivity', 'https://airtable.com', 'A', '#fcb400', 4.5, 9100, '2 MB'],
    ['linear', 'Linear', 'Issue tracking for teams', 'Productivity', 'https://linear.app', 'L', '#5e6ad2', 4.7, 5100, '2 MB'],
    ['khan', 'Khan Academy', 'Free lessons for everyone', 'Education', 'https://www.khanacademy.org', 'K', '#14bf96', 4.7, 21300, '2 MB'],
    ['duolingo', 'Duolingo', 'Learn a language', 'Education', 'https://www.duolingo.com', 'D', '#58cc02', 4.6, 48200, '2 MB'],
    ['coursera', 'Coursera', 'University courses online', 'Education', 'https://www.coursera.org', 'C', '#0056d2', 4.5, 16700, '2 MB'],
    ['brilliant', 'Brilliant', 'Learn maths and science', 'Education', 'https://brilliant.org', 'B', '#3d3d3d', 4.6, 8100, '2 MB'],
    ['desmos', 'Desmos', 'Graphing calculator', 'Education', 'https://www.desmos.com/calculator', 'D', '#2f7c31', 4.7, 7200, '2 MB'],
    ['wolfram', 'Wolfram Alpha', 'Computational answers', 'Education', 'https://www.wolframalpha.com', 'W', '#dd1100', 4.6, 10300, '2 MB'],
    ['wikipedia', 'Wikipedia', 'The free encyclopedia', 'Education', 'https://www.wikipedia.org', 'W', '#333333', 4.8, 58200, '2 MB'],
    ['figma', 'Figma', 'Interface design in the browser', 'Creativity', 'https://www.figma.com', 'F', '#f24e1e', 4.8, 26400, '2 MB'],
    ['canva', 'Canva', 'Design anything', 'Creativity', 'https://www.canva.com', 'C', '#00c4cc', 4.6, 39100, '2 MB'],
    ['photopea', 'Photopea', 'Photo editing in the browser', 'Creativity', 'https://www.photopea.com', 'P', '#18a497', 4.7, 14100, '2 MB'],
    ['pixlr', 'Pixlr', 'Quick photo editor', 'Creativity', 'https://pixlr.com', 'P', '#0a0a0a', 4.3, 9200, '2 MB'],
    ['removebg', 'Remove.bg', 'Remove image backgrounds', 'Creativity', 'https://www.remove.bg', 'R', '#54616e', 4.4, 11800, '2 MB'],
    ['unsplash', 'Unsplash', 'Free high resolution photos', 'Creativity', 'https://unsplash.com', 'U', '#111111', 4.7, 17400, '2 MB'],
    ['pexels', 'Pexels', 'Free stock photos and video', 'Creativity', 'https://www.pexels.com', 'P', '#05a081', 4.6, 12100, '2 MB'],
    ['spline', 'Spline', '3D design for the web', 'Creativity', 'https://spline.design', 'S', '#ff4d8d', 4.4, 3600, '2 MB'],
    ['discord', 'Discord', 'Voice, video and text chat', 'Communication', 'https://discord.com/app', 'D', '#5865F2', 4.7, 62300, '2 MB'],
    ['slack', 'Slack', 'Team messaging', 'Communication', 'https://app.slack.com', 'S', '#4a154b', 4.4, 18700, '2 MB'],
    ['whatsapp', 'WhatsApp Web', 'Messages and calls', 'Communication', 'https://web.whatsapp.com', 'W', '#25d366', 4.5, 54100, '2 MB'],
    ['telegram', 'Telegram Web', 'Fast secure messaging', 'Communication', 'https://web.telegram.org', 'T', '#26a5e4', 4.6, 28700, '2 MB'],
    ['zoom', 'Zoom', 'Video meetings', 'Communication', 'https://zoom.us', 'Z', '#2d8cff', 4.3, 21400, '2 MB'],
    ['gmail', 'Gmail', 'Email by Google', 'Communication', 'https://mail.google.com', 'M', '#ea4335', 4.6, 67800, '2 MB'],
    ['outlook', 'Outlook', 'Mail and calendar', 'Communication', 'https://outlook.live.com', 'O', '#0078d4', 4.4, 32800, '2 MB'],
    ['reddit', 'Reddit', 'Communities and discussion', 'Entertainment', 'https://www.reddit.com', 'R', '#ff4500', 4.6, 59100, '2 MB'],
    ['x', 'X', 'What\'s happening now', 'Entertainment', 'https://x.com', 'X', '#000000', 4.1, 71200, '2 MB'],
    ['instagram', 'Instagram', 'Photos, reels and stories', 'Entertainment', 'https://www.instagram.com', 'I', '#e1306c', 4.4, 80300, '2 MB'],
    ['tiktok', 'TikTok', 'Short form video', 'Entertainment', 'https://www.tiktok.com', 'T', '#010101', 4.5, 92700, '2 MB'],
    ['pinterest', 'Pinterest', 'Visual ideas and inspiration', 'Entertainment', 'https://www.pinterest.com', 'P', '#e60023', 4.5, 36500, '2 MB'],
    ['tumblr', 'Tumblr', 'Blogs and fandoms', 'Entertainment', 'https://www.tumblr.com', 'T', '#36465d', 4.1, 8700, '2 MB'],
    ['speedtest', 'Speedtest', 'Measure your connection', 'Utilities', 'https://www.speedtest.net', 'S', '#141526', 4.5, 24100, '2 MB'],
    ['weather', 'Weather', 'Forecasts and radar', 'Utilities', 'https://weather.com', '☀', '#1a73e8', 4.4, 19300, '2 MB'],
    ['translate', 'Google Translate', 'Translate between languages', 'Utilities', 'https://translate.google.com', '文', '#4285f4', 4.6, 41800, '2 MB'],
    ['protonmail', 'Proton Mail', 'Encrypted email', 'Utilities', 'https://mail.proton.me', 'P', '#6d4aff', 4.6, 9300, '2 MB'],
    ['wallhaven', 'Wallhaven', 'Wallpaper library', 'Personalization', 'https://wallhaven.cc', 'W', '#1c1c1e', 4.5, 7600, '2 MB'],
    ['unsplashwp', 'Unsplash Wallpapers', 'Cinematic wallpapers', 'Personalization', 'https://unsplash.com/wallpapers', 'U', '#0f0f10', 4.6, 6100, '2 MB'],
    ['gfonts', 'Google Fonts', 'Typography for your designs', 'Personalization', 'https://fonts.google.com', 'F', '#f4b400', 4.7, 5400, '2 MB']
  ];

  /* id, name, tagline, category, glyph, colour */
  var SOON = [
    ['cgnotes', 'cgNotes', 'Native notes with markdown', 'Productivity', 'N', '#5b8def'],
    ['cgmail', 'cgMail', 'A cgOS native mail client', 'Communication', 'M', '#ef5b5b'],
    ['cgcalendar', 'cgCalendar', 'Your schedule inside cgOS', 'Productivity', 'C', '#4caf78'],
    ['cgphotos', 'cgPhotos', 'Native photo library', 'Creativity', 'P', '#b06df0'],
    ['cgdrive', 'cgDrive', 'Files stored with your account', 'Productivity', 'D', '#3f8cff'],
    ['cgmaps', 'cgMaps', 'Native maps and routes', 'Utilities', 'M', '#2fa58a'],
    ['cgterminal', 'cgTerminal', 'A real shell for cgOS', 'Utilities', '>', '#22262d'],
    ['cgstudio', 'cgStudio', 'Video editing suite', 'Creativity', 'S', '#f0679b'],
    ['cgweather', 'cgWeather', 'Live native weather widgets', 'Utilities', '☁', '#5aa9e6'],
    ['cgmusicstudio', 'cgMusic Studio', 'Make music in the browser', 'Music', '♬', '#8e6bf0'],
    ['cgvideo', 'cgVideo', 'Your personal cinema', 'Movies', '▷', '#e0533d'],
    ['cgarcade', 'cgArcade', 'Native arcade collection', 'Games', '◉', '#f0a500'],
    ['cgtranslate', 'cgTranslate', 'Offline translation', 'Utilities', '文', '#3fbf9f'],
    ['cgpasswords', 'cgPasswords', 'Encrypted credential vault', 'Utilities', '⚿', '#6b7280'],
    ['cgfiles', 'cgFiles', 'Browse local cgOS storage', 'Utilities', '▤', '#4b5563'],
    ['cgfocus', 'cgFocus', 'Deep work timer and stats', 'Productivity', '◐', '#7c5cff'],
    ['cghabits', 'cgHabits', 'Build daily routines', 'Productivity', '✓', '#2ea36f'],
    ['cgrecipes', 'cgRecipes', 'Cook with what you have', 'Education', 'R', '#e07b39'],
    ['cgfitness', 'cgFitness', 'Workouts and progress', 'Education', 'F', '#e04848'],
    ['cgwallet', 'cgWallet', 'Local spending tracker', 'Utilities', '$', '#2f9e62']
  ];

  function screenshots(entry) {
    var hues = {
      AI: ['#6d5efc', '#221f4d'],
      Games: ['#c8a24a', '#26200f'],
      Utilities: ['#0a84ff', '#0c1a2b'],
      Communication: ['#5865F2', '#171a35'],
      Creativity: ['#f2b705', '#2a2105'],
      Movies: ['#e50914', '#26070a'],
      Music: ['#ff0033', '#2b0710'],
      Entertainment: ['#8b5cf6', '#1d1230'],
      Productivity: ['#22c55e', '#0c2417'],
      Education: ['#14bf96', '#08251f'],
      Personalization: ['#94a3b8', '#141820']
    };
    var pair = hues[entry.category] || ['#64748b', '#111827'];
    return [
      { title: entry.name + ' — Home', from: pair[0], to: pair[1] },
      { title: entry.name + ' — Library', from: pair[1], to: pair[0] },
      { title: entry.name + ' — Details', from: shade(pair[0], -18), to: shade(pair[1], 14) }
    ];
  }

  var byId = {};
  var catalog = [];

  function add(entry) {
    byId[entry.id] = entry;
    catalog.push(entry);
    return entry;
  }

  NATIVE.forEach(function (row) {
    var entry = add({
      id: row[0],
      name: row[1],
      tagline: row[2],
      description: row[2] + '. A native cgOS application, installed with the system and ready to launch from Quick Launch, the app drawer or the desktop.',
      category: row[3],
      kind: 'native',
      nativeId: row[0],
      icon: icon(row[4], row[5]),
      color: row[5],
      rating: row[6],
      reviews: row[7],
      size: row[8],
      developer: 'cgOS',
      version: '2.0.0',
      featured: ['assistant', 'chess', 'settings'].indexOf(row[0]) > -1,
      screens: []
    });
    entry.screens = screenshots(entry);
  });

  WEB.forEach(function (row) {
    var entry = add({
      id: row[0],
      name: row[1],
      tagline: row[2],
      description: row[2] + '. A web application that opens inside Achroma, cgOS\u2019s private Scramjet browser. Sign in on the site itself to use your account.',
      category: row[3],
      kind: 'web',
      url: row[4],
      icon: icon(row[5], row[6]),
      color: row[6],
      rating: row[7],
      reviews: row[8],
      size: row[9],
      developer: row[1] + ' (web)',
      version: '1.0.0',
      featured: ['movies', 'music'].indexOf(row[0]) > -1,
      screens: []
    });
    entry.screens = screenshots(entry);
  });

  SOON.forEach(function (row) {
    var entry = add({
      id: row[0],
      name: row[1],
      tagline: row[2],
      description: row[2] + '. This application is announced for a future cgOS release. It is not installable yet.',
      category: row[3],
      kind: 'soon',
      icon: icon(row[4], row[5]),
      color: row[5],
      rating: 0,
      reviews: 0,
      size: '—',
      developer: 'cgOS',
      version: '0.0.0',
      featured: false,
      screens: []
    });
    entry.screens = screenshots(entry);
  });

  window.CGOS_CATALOG = catalog;
  window.CGOS_CATALOG_BY_ID = byId;
  window.CGOS_CATEGORIES = CATEGORIES;
})();
