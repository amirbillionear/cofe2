const VIDEO_CACHE_NAME = 'berrybell-videos-v1';

const memoryBlobUrls = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

type Listener = (url: string, blobUrl: string) => void;
const listeners = new Set<Listener>();

let preloadQueue: string[] = [];
let activeDownloads = 0;
let queueRunning = false;

function getMaxConcurrency(): number {
  if (typeof navigator === 'undefined') return 1;
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const conn = nav.connection;
  if (conn?.saveData) return 1;
  if (conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
    return 1;
  }
  const isMobile =
    window.matchMedia?.('(pointer: coarse)').matches ||
    window.innerWidth < 768;
  return isMobile ? 1 : 2;
}

function shouldSkipBackgroundPreload(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
  };
  return Boolean(nav.connection?.saveData);
}

function notify(url: string, blobUrl: string) {
  listeners.forEach((fn) => fn(url, blobUrl));
}

export function subscribeMediaCache(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getMemoryCachedUrl(url: string): string | null {
  return memoryBlobUrls.get(url) ?? null;
}

async function openVideoCache(): Promise<Cache | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    return await window.caches.open(VIDEO_CACHE_NAME);
  } catch {
    return null;
  }
}

function toMp4BlobUrl(blob: Blob): string {
  const typed =
    blob.type === 'video/mp4' ? blob : new Blob([blob], { type: 'video/mp4' });
  return URL.createObjectURL(typed);
}

export async function resolveCachedVideo(url: string): Promise<string | null> {
  const existing = memoryBlobUrls.get(url);
  if (existing) return existing;

  const inflight = inFlightRequests.get(url);
  if (inflight) return inflight;

  const task = (async (): Promise<string | null> => {
    try {
      const cache = await openVideoCache();
      if (cache) {
        const cachedResp = await cache.match(url);
        if (cachedResp) {
          const blob = await cachedResp.blob();
          const blobUrl = toMp4BlobUrl(blob);
          memoryBlobUrls.set(url, blobUrl);
          notify(url, blobUrl);
          return blobUrl;
        }
      }

      const response = await fetch(url, {
        mode: 'cors',
        credentials: 'omit',
      });
      if (!response.ok) return null;

      if (cache) {
        try {
          await cache.put(url, response.clone());
        } catch {
          // Ignore quota exceeded on constrained devices
        }
      }

      const blob = await response.blob();
      const blobUrl = toMp4BlobUrl(blob);
      memoryBlobUrls.set(url, blobUrl);
      notify(url, blobUrl);
      return blobUrl;
    } catch {
      return null;
    } finally {
      inFlightRequests.delete(url);
    }
  })();

  inFlightRequests.set(url, task);
  return task;
}

/**
 * Hydrates any already-persisted videos from CacheStorage into Blob URLs
 * without hitting the network.
 */
export async function hydratePersistedVideos(urls: string[]): Promise<void> {
  const cache = await openVideoCache();
  if (!cache) return;

  await Promise.all(
    urls.map(async (url) => {
      if (memoryBlobUrls.has(url)) return;
      try {
        const match = await cache.match(url);
        if (match) {
          const blob = await match.blob();
          const blobUrl = toMp4BlobUrl(blob);
          memoryBlobUrls.set(url, blobUrl);
          notify(url, blobUrl);
        }
      } catch {
        // Ignore individual cache read errors
      }
    })
  );
}

function pumpQueue() {
  if (!queueRunning) return;
  const maxConc = getMaxConcurrency();

  while (activeDownloads < maxConc && preloadQueue.length > 0) {
    const nextUrl = preloadQueue.shift()!;
    if (memoryBlobUrls.has(nextUrl)) continue;

    activeDownloads += 1;
    resolveCachedVideo(nextUrl).finally(() => {
      activeDownloads -= 1;
      pumpQueue();
    });
  }

  if (preloadQueue.length === 0 && activeDownloads === 0) {
    queueRunning = false;
  }
}

export function startVideoPreloadQueue(urls: string[]): void {
  if (shouldSkipBackgroundPreload()) return;

  for (const url of urls) {
    if (!memoryBlobUrls.has(url) && !preloadQueue.includes(url)) {
      preloadQueue.push(url);
    }
  }
  if (!queueRunning && preloadQueue.length > 0) {
    queueRunning = true;
    pumpQueue();
  }
}

export function prioritizeVideoUrls(urls: string[]): void {
  if (shouldSkipBackgroundPreload()) return;
  // Move priority URLs to front of queue
  const filtered = preloadQueue.filter((u) => !urls.includes(u));
  const pending = urls.filter((u) => !memoryBlobUrls.has(u));
  preloadQueue = [...pending, ...filtered];
  if (!queueRunning && preloadQueue.length > 0) {
    queueRunning = true;
    pumpQueue();
  }
}
