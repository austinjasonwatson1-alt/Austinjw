import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync } from 'node:fs';

// RTN_SINGLE=1 (the one-file page build) keeps everything in a single script, the 3D scene included,
// and leaves out the offline worker (a page opened as a file can't use one).
const single = !!process.env.RTN_SINGLE;
// RTN_PAGE picks the page to build: index.html (the kicker) or running-back.html.
const page = process.env.RTN_PAGE ?? 'index.html';

/** Writes sw.js: caches every built file on install, then serves from the cache, refreshing it online. */
function offlineWorker(): Plugin {
  return {
    name: 'rtn-offline-worker',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = ['./', ...Object.keys(bundle).map((f) => `./${f}`), ...readdirSync('public').map((f) => `./${f}`)];
      const version = Object.keys(bundle).sort().join('|');
      let hash = 0;
      for (let i = 0; i < version.length; i++) hash = (hash * 31 + version.charCodeAt(i)) | 0;
      const source = `// Generated at build time by vite.config.ts. Keeps the whole game for offline play.
const CACHE = 'rtn-${(hash >>> 0).toString(36)}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('rtn-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // The page itself: try the network for updates, fall back to the kept copy.
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return r; }).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; })));
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), ...(single ? [] : [offlineWorker()])],
  define: { __RTN_SINGLE__: JSON.stringify(single) },
  server: { open: true },
  build: {
    chunkSizeWarningLimit: 900,
    copyPublicDir: !single,
    rollupOptions: { input: page, output: single ? { inlineDynamicImports: true } : {} },
  },
});
