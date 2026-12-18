// Install-as-app support: when the game is served from a web address (not opened as a file, and
// not the one-file page), a service worker keeps a copy of every game file so it starts with no
// connection. The worker itself (sw.js) is written at build time with the list of files to keep.

declare const __RTN_SINGLE__: boolean;

export function registerOffline(): void {
  if (!import.meta.env.PROD || __RTN_SINGLE__) return;
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Not allowed here (a sandboxed frame, private mode): the game still runs online.
    });
  });
}
