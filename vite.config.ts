import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Writes dist/sw.js with a list of every built file, so the game works offline. */
function serviceWorker(): Plugin {
  let out = '';
  return {
    name: 'service-worker',
    apply: 'build',
    configResolved(c) { out = join(c.root, c.build.outDir); },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('.'))
        .map((f) => relative(out, join(f.parentPath, f.name)))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
      const version = hash.digest('hex').slice(0, 10);
      // A new version waits until the page, on its start screen, asks it to take over (see device.ts).
      writeFileSync(join(out, 'sw.js'), `const CACHE = 'skylog-${version}';
const FILES = ${JSON.stringify(['./', ...files.map((f) => `./${f}`)])};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k.startsWith('skylog-') && k !== CACHE).map((k) => caches.delete(k)))));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) =>
    (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true, ignoreVary: true })) ?? fetch(e.request)));
});
`);
    },
  };
}

export default defineConfig({ base: './', server: { port: 5173, host: true }, preview: { host: true }, plugins: [serviceWorker()] });
