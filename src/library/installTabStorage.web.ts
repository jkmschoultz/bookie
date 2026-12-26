import { OTHER_TAB, TabStorage } from './tabStorage';

/**
 * Puts TabStorage in the place of expo-sqlite's worker. Import this before anything that opens a database or reads
 * saved settings. If expo-sqlite's worker is ever named differently, it's left alone and only one tab can open Bookie.
 */
const NAME = 'bookie-storage';
/** How long to wait for another tab. One the browser has frozen can't answer. */
const LOCK_FOR_MS = 10_000;

function lock(): Promise<() => void> {
  return new Promise((resolve, reject) => {
    const giveUp = new AbortController();
    const timer = setTimeout(() => giveUp.abort(), LOCK_FOR_MS);
    navigator.locks
      .request(NAME, { signal: giveUp.signal }, () => {
        clearTimeout(timer);
        return new Promise<void>((release) => resolve(release));
      })
      .catch(() => {
        clearTimeout(timer);
        reject(new Error(OTHER_TAB));
      });
  });
}

if (typeof window !== 'undefined' && window.Worker && navigator.locks && typeof BroadcastChannel !== 'undefined') {
  const RealWorker = window.Worker;
  const channel = new BroadcastChannel(NAME);
  const isLibraryWorker = (url: string | URL) => /\/worker-[0-9a-f]+\.js|expo-sqlite\/web\/worker/.test(decodeURIComponent(String(url)));

  window.Worker = new Proxy(RealWorker, {
    construct(target, [url, options]: [string | URL, WorkerOptions?]) {
      if (!isLibraryWorker(url)) return new target(url, options);
      const storage = new TabStorage({
        createWorker: () => new target(url, options),
        lock,
        askForStorage: () => channel.postMessage('wanted'),
        hidden: () => document.visibilityState === 'hidden',
      });
      channel.addEventListener('message', () => storage.giveWhenIdle());
      document.addEventListener('visibilitychange', () => storage.onHidden());
      return storage;
    },
  });
}
