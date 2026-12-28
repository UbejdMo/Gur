/**
 * Keeps a copy of the web game in the browser, so it opens without a connection, or with a bad one:
 * games against bots need nothing more. The app starts this once it runs (src/offlineCopy.ts).
 *
 * With a connection nothing changes: the newest version always comes first, from the network. The
 * copy is used when the network fails, or has not answered in PATIENCE_MS.
 *
 * Only the game's own files are kept, never anything about a player. The browser looks for a newer
 * one of these by itself. To switch it off for good, put a file here that only calls
 * `self.registration.unregister()`, rather than taking this one away.
 */
const KEPT = 'gurik-1';
const PATIENCE_MS = 4_000;
/** More than the whole game has: past this, pictures of older versions go, the oldest first. */
const MOST_FILES = 300;

/** The game's own address (https://…/Gur/). Every screen is that one page. */
const game = () => self.registration.scope;
const scriptsOf = (html) =>
  [...html.matchAll(/<script src="([^"]+)"/g)].map(([, address]) => new URL(address, game()).href);

/** Keeps this version of the game: the page once its code is kept too, so the copy is always whole. */
async function keep(cache, answer) {
  const html = await answer.text();
  const scripts = scriptsOf(html);
  // Not the game: the page of a Wi-Fi that wants you to sign in first, say.
  if (scripts.length === 0) return;
  for (const script of scripts) if (!(await cache.match(script))) await cache.add(script);
  await cache.put(game(), new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  const files = await cache.keys();
  const old = files.filter((file) => file.url.includes('/_expo/static/js/') && !scripts.includes(file.url));
  const pictures = files.filter((file) => file.url.includes('/assets/'));
  await Promise.all(
    [...old, ...pictures.slice(0, Math.max(0, pictures.length - MOST_FILES))].map((file) => cache.delete(file)),
  );
}

/** A screen is opened or reloaded: the newest version, or the copy when that does not come. */
async function open(event) {
  const cache = await caches.open(KEPT);
  const asked = fetch(event.request);
  event.waitUntil(asked.then((answer) => keep(cache, answer.clone())).catch(() => undefined));
  const kept = await cache.match(game());
  if (!kept) return asked;
  return Promise.race([
    asked.then((answer) => (answer.status >= 500 ? kept : answer)).catch(() => kept),
    new Promise((resolve) => setTimeout(() => resolve(kept), PATIENCE_MS)),
  ]);
}

/** The game's code and pictures. What is in one never changes (its name does), so the copy is as good. */
async function file(event) {
  const cache = await caches.open(KEPT);
  const kept = await cache.match(event.request);
  if (kept) return kept;
  const answer = await fetch(event.request);
  if (answer.status === 200) event.waitUntil(cache.put(event.request, answer.clone()).catch(() => undefined));
  return answer;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      await keep(await caches.open(KEPT), await fetch(game()));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('gurik-') && name !== KEPT) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(game())) return;
  const { pathname } = new URL(request.url);
  if (request.mode === 'navigate') {
    // The privacy policy and the terms are pages of their own.
    if (!pathname.endsWith('.html')) event.respondWith(open(event));
  } else if (/\/(_expo\/static|assets)\//.test(pathname) && !request.headers.has('range')) {
    event.respondWith(file(event));
  }
});
