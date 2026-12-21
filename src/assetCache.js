import {
  hydrateTexturePack,
  getTexturePackStats,
  clearTexturePack,
} from './textureCache.js';

const CACHE_PREFIX = 'vpm-campus-assets-';
const STORAGE_VERSION_KEY = 'vpm_campus_asset_version';
const STORAGE_BYTES_KEY = 'vpm_campus_asset_bytes';

function safeStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted webviews
  }
}

function safeStorageRemove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function formatBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function isCacheStorageSupported() {
  return typeof window !== 'undefined' && 'caches' in window;
}

export async function registerServiceWorker(cacheName) {
  if (!import.meta.env?.PROD || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    if (cacheName && reg.active) {
      reg.active.postMessage({ type: 'PRUNE_OLD_CACHES', keepCacheName: cacheName });
    }
    return reg;
  } catch {
    return null;
  }
}

async function fetchManifestFresh(signal) {
  if (!import.meta.env?.PROD) return null;
  try {
    const res = await fetch('/asset-manifest.json', { cache: 'no-store', signal });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.assets) || !data.version) return null;
    return data;
  } catch {
    return null;
  }
}

async function downloadAssetIntoCache(cache, asset, onChunk, signal) {
  const res = await fetch(asset.url, { cache: 'default', signal });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${asset.url}`);
  }

  if (!res.body || typeof res.body.getReader !== 'function') {
    const blob = await res.blob();
    if (cache) await cache.put(asset.url, new Response(blob, { headers: res.headers }));
    const sz = blob.size || asset.bytes || 0;
    onChunk(sz);
    return sz;
  }

  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      onChunk(value.byteLength);
    }
  }

  if (cache) {
    const contentType = res.headers.get('content-type') || 'application/octet-stream';
    const headers = new Headers();
    headers.set('Content-Type', contentType);
    const fullBlob = new Blob(chunks, { type: contentType });
    await cache.put(asset.url, new Response(fullBlob, { status: 200, headers }));
  }

  return loaded || asset.bytes || 0;
}

/**
 * Checks whether ALL build assets are stored locally.
 * Downloads missing assets in parallel with byte-true progress and AbortController support.
 * Refuses to mark a version cached if any fetch fails (preventing broken-cache poisoning).
 */
export async function bootstrapLocalAssets({ onStatus, signal } = {}) {
  const emit = (state) => {
    if (typeof onStatus === 'function') onStatus(state);
  };

  if (!import.meta.env?.PROD) {
    emit({ phase: 'dev', progress: 0.5, label: 'Loading textures from local cache...' });
    await hydrateTexturePack('dev');
    emit({ phase: 'ready', progress: 1, label: 'Ready', fromCache: true });
    return { mode: 'dev', version: 'dev', fromCache: true };
  }

  emit({ phase: 'checking', progress: 0.02, label: 'Checking local campus cache...' });
  const manifest = await fetchManifestFresh(signal);
  if (signal?.aborted) {
    return { mode: 'skipped', version: null, fromCache: false };
  }

  if (!manifest) {
    const fallbackVersion = safeStorageGet(STORAGE_VERSION_KEY) || 'offline';
    await hydrateTexturePack(fallbackVersion);
    emit({ phase: 'ready', progress: 1, label: 'Loaded from offline cache', fromCache: true });
    return { mode: 'offline', version: fallbackVersion, fromCache: true };
  }

  const cacheName = `${CACHE_PREFIX}${manifest.version}`;
  const storedVersion = safeStorageGet(STORAGE_VERSION_KEY);
  let alreadyCached = false;

  // Strictly verify every manifest URL exists in Cache Storage
  if (isCacheStorageSupported() && storedVersion === manifest.version) {
    const cache = await caches.open(cacheName);
    const matches = await Promise.all(manifest.assets.map((a) => cache.match(a.url)));
    alreadyCached = matches.length === manifest.assets.length && matches.every(Boolean);
  }

  if (alreadyCached) {
    emit({
      phase: 'hydrating',
      progress: 0.9,
      label: 'Loaded from device storage · Restoring textures...',
      fromCache: true,
    });
    const texStats = await hydrateTexturePack(manifest.version);
    registerServiceWorker(cacheName);
    emit({
      phase: 'ready',
      progress: 1,
      label: texStats.hit
        ? `Ready from device cache (${texStats.count} textures)`
        : 'Ready from device cache',
      fromCache: true,
      version: manifest.version,
    });
    return { mode: 'cached', version: manifest.version, fromCache: true };
  }

  const cache = isCacheStorageSupported() ? await caches.open(cacheName) : null;
  const previousCaches = isCacheStorageSupported()
    ? (await caches.keys()).filter((n) => n.startsWith(CACHE_PREFIX) && n !== cacheName)
    : [];

  // Reuse already-cached immutable chunks & avoid re-fetching entries already present in active cache
  const assetsToFetch = [];
  let downloadedBytes = 0;
  const totalBytes = Math.max(
    1,
    manifest.assets.reduce((acc, a) => acc + (a.bytes || 0), 0)
  );

  for (const asset of manifest.assets) {
    let reused = false;
    if (cache) {
      const alreadyHere = await cache.match(asset.url);
      if (alreadyHere) {
        downloadedBytes += asset.bytes || 0;
        reused = true;
      } else if (asset.url.startsWith('/assets/')) {
        for (const oldName of previousCaches) {
          const oldCache = await caches.open(oldName);
          const oldMatch = await oldCache.match(asset.url);
          if (oldMatch) {
            await cache.put(asset.url, oldMatch);
            downloadedBytes += asset.bytes || 0;
            reused = true;
            break;
          }
        }
      }
    }
    if (!reused) assetsToFetch.push(asset);
  }

  const emitDownloadProgress = (verb = 'Downloading assets') => {
    const pct = Math.min(1, downloadedBytes / totalBytes);
    emit({
      phase: 'downloading',
      progress: pct,
      downloadedBytes,
      totalBytes,
      label: `${verb} · ${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)}`,
      fromCache: false,
    });
  };

  emitDownloadProgress('Downloading campus assets');

  // Parallel download pool (concurrency 4) — fast startup without overwhelming free server
  let cursor = 0;
  const concurrency = Math.min(4, Math.max(1, assetsToFetch.length));
  const failures = [];

  async function worker() {
    while (cursor < assetsToFetch.length) {
      if (signal?.aborted) return;
      const asset = assetsToFetch[cursor++];
      try {
        await downloadAssetIntoCache(
          cache,
          asset,
          (chunkBytes) => {
            downloadedBytes = Math.min(totalBytes, downloadedBytes + chunkBytes);
            emitDownloadProgress('Downloading assets');
          },
          signal
        );
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) return;
        failures.push(err?.message || asset.url);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (signal?.aborted) {
    return { mode: 'skipped', version: null, fromCache: false };
  }

  if (failures.length > 0) {
    // Do NOT poison localStorage version when one or more assets failed (e.g., Render 502 cold start)
    emit({
      phase: 'warning',
      progress: Math.min(0.99, downloadedBytes / totalBytes),
      label: `Offline cache incomplete (${failures.length} failed). Launching live...`,
      fromCache: false,
    });
    await hydrateTexturePack(manifest.version);
    return { mode: 'partial', version: null, fromCache: false, failures };
  }

  emit({
    phase: 'hydrating',
    progress: 1,
    downloadedBytes: totalBytes,
    totalBytes,
    label: 'Preparing local texture pack & offline engine...',
    fromCache: false,
  });

  await hydrateTexturePack(manifest.version);
  safeStorageSet(STORAGE_VERSION_KEY, manifest.version);
  safeStorageSet(STORAGE_BYTES_KEY, String(totalBytes));

  await registerServiceWorker(cacheName);
  if (isCacheStorageSupported()) {
    await Promise.all(previousCaches.map((oldName) => caches.delete(oldName)));
  }

  emit({
    phase: 'ready',
    progress: 1,
    downloadedBytes: totalBytes,
    totalBytes,
    label: 'Assets saved locally! Future visits launch instantly.',
    fromCache: false,
    version: manifest.version,
  });

  return { mode: 'downloaded', version: manifest.version, fromCache: false, totalBytes };
}

export async function getLocalCacheSummary() {
  const version = safeStorageGet(STORAGE_VERSION_KEY);
  const storedBytes = Number(safeStorageGet(STORAGE_BYTES_KEY)) || 0;
  const texStats = await getTexturePackStats();
  let cacheEntries = 0;

  if (isCacheStorageSupported()) {
    const names = (await caches.keys()).filter((n) => n.startsWith(CACHE_PREFIX));
    for (const name of names) {
      const c = await caches.open(name);
      const keys = await c.keys();
      cacheEntries += keys.length;
    }
  }

  const totalBytes = storedBytes + texStats.bytes;
  if (!import.meta.env?.PROD) {
    return {
      isCached: texStats.count > 0,
      text:
        texStats.count > 0
          ? `Dev mode · ${texStats.count} textures cached (${formatBytes(texStats.bytes)})`
          : 'Dev mode · Textures bake automatically on first load',
      totalBytes: texStats.bytes,
    };
  }

  if (!version && texStats.count === 0) {
    return { isCached: false, text: 'Not cached locally yet', totalBytes: 0 };
  }

  return {
    isCached: true,
    version,
    cacheEntries,
    texCount: texStats.count,
    totalBytes,
    text: `Cached v${version || '1'} · ${formatBytes(totalBytes)} (${cacheEntries} files, ${texStats.count} textures)`,
  };
}

export async function clearAllLocalAssets() {
  safeStorageRemove(STORAGE_VERSION_KEY);
  safeStorageRemove(STORAGE_BYTES_KEY);
  await clearTexturePack();

  if (isCacheStorageSupported()) {
    const names = (await caches.keys()).filter((n) => n.startsWith(CACHE_PREFIX));
    await Promise.all(names.map((n) => caches.delete(n)));
  }

  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (reg?.active) {
      reg.active.postMessage({ type: 'CLEAR_CACHE' });
    }
  }
}
