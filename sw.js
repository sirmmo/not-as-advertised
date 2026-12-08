// Service worker: makes Not As Advertised installable and playable offline.
//
// The page, its code (the engine and its UI), the game folder, the fonts and the icons are kept when
// the worker installs, and fetched from the network first afterwards, so a new deploy shows up on
// the next load (and the copy is used when offline); images, fonts and wasm are served from the
// cache. Only caches whose names start with this game's prefix are ever deleted. Non-GET requests
// and other sites are never touched (the game calls none). The Pages workflow stamps __BUILD__ with
// the commit; the Wavedash and itch.io builds have no service worker.

const BUILD = '__BUILD__';            // replaced with the commit id when deploying
const PREFIX = 'not-as-advertised-';
const CACHE = `${PREFIX}${BUILD}`;
const SRC = ['engine/app.js', 'engine/i18n.js', 'engine/kinds/doors.js', 'engine/kinds/grid.js', 'engine/kinds/merge.js', 'engine/kinds/quiz.js', 'engine/load.js', 'engine/patterns.js', 'engine/rng.js', 'engine/schema.js', 'engine/settings.js', 'engine/toml.js', 'engine/ui/achievements.js', 'engine/ui/dom.js', 'engine/ui/encounterview.js', 'engine/ui/gridview.js', 'engine/ui/logicviews.js', 'engine/ui/shell.js', 'engine/ui/sound.js', 'main.js', 'platform/install.js', 'platform/wavedash.js'].map((f) => `src/${f}`);
const GAME = ['apps/cluckberry.toml', 'apps/exactly.toml', 'apps/plumette.toml', 'apps/sparklo.toml', 'apps/sumfun.toml', 'apps/throneheim.toml', 'art/apps.svg', 'art/dangers.svg', 'art/hero.svg', 'art/items.svg', 'art/mascots.svg', 'art/monster.svg', 'bestiary.toml', 'chapters.toml', 'game.toml', 'hero.toml', 'i18n/en.toml', 'i18n/it.toml', 'items.toml', 'kinds.toml', 'levels/doors.toml', 'levels/draw.toml', 'levels/flood.toml', 'levels/merge.toml', 'levels/pins.toml', 'levels/quiz.toml', 'settings.toml'].map((f) => `game/${f}`);
const ACHIEVEMENTS = ['infinite-loop', 'all-kinds', 'better-than-promised', 'checked-out', 'clock-was-lying', 'did-the-math', 'exactly-as-promised', 'failed-on-purpose', 'field-guide', 'fine-print', 'found-real-x', 'honest-streak', 'installed', 'naturalist', 'no-gems', 'not-ashamed', 'unchecked'].map((a) => `icons/achievements/${a}.png`);
const CORE = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'achievements.json',
  'fonts/fredoka-500.woff2', 'fonts/fredoka-700.woff2', 'fonts/bangers.woff2',
  'vendor/openachievements/openachievements.js', 'vendor/openachievements/openachievements.wasm',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  ...SRC, ...GAME, ...ACHIEVEMENTS,
];
const STATIC = /\.(png|woff2?|wasm)$/;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

const inScope = (url) => {
  const scope = new URL(self.registration.scope);
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || !inScope(url)) return;
  event.respondWith(STATIC.test(url.pathname) ? cacheFirst(req) : networkFirst(req));
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  return hit || refresh(req);
}

async function networkFirst(req) {
  try {
    return await refresh(req);
  } catch (err) {
    const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    throw err;
  }
}

async function refresh(req) {
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}
