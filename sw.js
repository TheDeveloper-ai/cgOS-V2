/*
 * Scramjet service worker for cgOS.
 *
 * Served from the origin root so its scope covers "/" — the Scramjet
 * controller routes proxied traffic through "/~/sj/<controller>/<frame>/…",
 * which is outside the scope of a worker registered from an app folder.
 * Only requests Scramjet claims (its own prefix) are intercepted.
 */
importScripts('/controller/controller.sw.js');

addEventListener('fetch', (event) => {
  if (self.$scramjetController.shouldRoute(event)) {
    event.respondWith(self.$scramjetController.route(event));
  }
});
