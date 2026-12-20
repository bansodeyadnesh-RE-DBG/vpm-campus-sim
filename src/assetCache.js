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

async function fetchManifestFresh() {
  if (!import.meta.env?.PROD) return null;
  try {
    const res = await fetch('/asset-manifest.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.assets) || !data.version) return null;
    return data;
  } catch {
    return null;
  }
}

async function downloadAssetIntoCache(cache, asset, onChunk) {
  const res = await fetch(asset.url, { cache: 'default' });
  if (!res.ok) return asset.bytes || 0;

  if (!res.body || typeof res.body.getReader !== 'function') {
    const blob = await res.blob();
    if (cache) await cache.put(asset.url, new Response(blob, { headers: res.headers }));
    onChunk(blob.size || asset.bytes || 0);
    return blob.size || asset.bytes || 0;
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
 * Checks whether the current build assets are already stored locally.
 * On first visit (or after a new deployment), downloads & caches all app bundles + data once.
 * On return visits, hydrates locally baked PNG textures from IndexedDB and launches immediately.
 */
export async function bootstrapLocalAssets({ onStatus } = {}) {
  const emit = (state) => {
    if (typeof onStatus === 'function') onStatus(state);
  };

  if (!import.meta.env?.PROD) {
    emit({ phase: 'dev', progress: 0.5, label: 'Loading textures from local cache...' });
    await hydrateTexturePack('dev');
    emit({ phase: 'ready', progress: 1, label: 'Ready', fromCache: true });
    return { mode: 'dev', version: 'dev', fromCache: true };
  }

  emit({ phase: 'checking', progress: 0.06, label: 'Checking local campus cache...' });
  const manifest = await fetchManifestFresh();
  if (!manifest) {
    const fallbackVersion = safeStorageGet(STORAGE_VERSION_KEY) || 'offline';
    await hydrateTexturePack(fallbackVersion);
    emit({ phase: 'ready', progress: 1, label: 'Loaded from offline cache', fromCache: true });
    return { mode: 'offline', version: fallbackVersion, fromCache: true };
  }

  const cacheName = `${CACHE_PREFIX}${manifest.version}`;
  const storedVersion = safeStorageGet(STORAGE_VERSION_KEY);
  let alreadyCached = false;

  if (isCacheStorageSupported() && storedVersion === manifest.version) {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    alreadyCached = keys.length >= Math.max(1, manifest.assets.length - 1);
  }

  if (alreadyCached) {
    emit({
      phase: 'hydrating',
      progress: 0.65,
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

  // First-time visit or new app version: stream & store assets locally once
  const cache = isCacheStorageSupported() ? await caches.open(cacheName) : null;
  const totalBytes = Math.max(1, manifest.totalBytes || 1);
  let downloadedBytes = 0;

  // Preserve untouched immutable assets from older caches so updates only download changed chunks!
  const previousCaches = isCacheStorageSupported()
    ? (await caches.keys()).filter((n) => n.startsWith(CACHE_PREFIX) && n !== cacheName)
    : [];

  emit({
    phase: 'downloading',
    progress: 0.08,
    downloadedBytes: 0,
    totalBytes,
    label: `Downloading campus assets (${formatBytes(totalBytes)})...`,
    fromCache: false,
  });

  for (const asset of manifest.assets) {
    let reused = false;
    if (cache && asset.url.startsWith('/assets/')) {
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

    if (!reused) {
      await downloadAssetIntoCache(cache, asset, (chunkBytes) => {
        downloadedBytes = Math.min(totalBytes, downloadedBytes + chunkBytes);
        const pct = 0.08 + 0.72 * Math.min(1, downloadedBytes / totalBytes);
        emit({
          phase: 'downloading',
          progress: pct,
          downloadedBytes,
          totalBytes,
          label: `Downloading assets · ${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)}`,
          fromCache: false,
        });
      });
    } else {
      const pct = 0.08 + 0.72 * Math.min(1, downloadedBytes / totalBytes);
      emit({
        phase: 'downloading',
        progress: pct,
        downloadedBytes,
        totalBytes,
        label: `Reusing cached engine · ${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)}`,
        fromCache: false,
      });
    }
  }

  emit({
    phase: 'hydrating',
    progress: 0.88,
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
