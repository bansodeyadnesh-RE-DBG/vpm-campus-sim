const DB_NAME = 'vpm-campus-textures-v1';
const STORE_NAME = 'textures';
const META_KEY = '__meta__';

const hydratedImages = new Map();
const pendingCanvases = new Map();
const createdObjectUrls = [];
let activeVersion = 'dev';
let dbPromise = null;
let persistTimer = null;

function hasIndexedDB() {
  return typeof indexedDB !== 'undefined';
}

function openDb() {
  if (!hasIndexedDB()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function idbGet(db, key) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbPut(db, key, value) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function idbClear(db) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function idbGetAllEntries(db) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const entries = [];
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve(entries);
          return;
        }
        entries.push({ key: cursor.key, value: cursor.value });
        cursor.continue();
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function decodeBlobToImage(blob) {
  return new Promise((resolve) => {
    if (!blob || typeof Image === 'undefined' || typeof URL === 'undefined') {
      resolve(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    createdObjectUrls.push(url);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function setTextureCacheVersion(version) {
  activeVersion = String(version || 'dev');
}

export function getHydratedTextureImage(key) {
  if (!key) return null;
  return hydratedImages.get(key) || null;
}

export function queueCanvasTextureForCache(key, canvas) {
  if (!key || !canvas || hydratedImages.has(key) || pendingCanvases.has(key)) return;
  if (typeof canvas.toBlob !== 'function') return;
  pendingCanvases.set(key, canvas);
  schedulePersistFlush();
}

function schedulePersistFlush() {
  if (persistTimer !== null) return;
  const delay = typeof window !== 'undefined' ? 2400 : 50;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => {
        flushPendingTexturesToCache();
      }, { timeout: 4000 });
    } else {
      flushPendingTexturesToCache();
    }
  }, delay);
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob || null), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

export async function flushPendingTexturesToCache() {
  if (pendingCanvases.size === 0) return { saved: 0, bytes: 0 };
  const db = await openDb();
  if (!db) return { saved: 0, bytes: 0 };

  const entries = Array.from(pendingCanvases.entries());
  pendingCanvases.clear();

  let saved = 0;
  let totalBytes = 0;

  for (const [key, canvas] of entries) {
    // Lossless PNG preserves exact normal-map vectors & sharp architectural edges
    const blob = await canvasToPngBlob(canvas);
    if (!blob) continue;
    const ok = await idbPut(db, key, blob);
    if (ok) {
      saved += 1;
      totalBytes += blob.size;
    }
    // Yield generously between PNG encodes so first-visit movement stays smooth
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      await new Promise((r) => window.requestIdleCallback(r, { timeout: 180 }));
    } else {
      await new Promise((r) => setTimeout(r, 48));
    }
  }

  const prevMeta = (await idbGet(db, META_KEY)) || { count: 0, bytes: 0 };
  const newMeta = {
    version: activeVersion,
    count: (prevMeta.version === activeVersion ? prevMeta.count : 0) + saved,
    bytes: (prevMeta.version === activeVersion ? prevMeta.bytes : 0) + totalBytes,
    updatedAt: Date.now(),
  };
  await idbPut(db, META_KEY, newMeta);
  return { saved, bytes: totalBytes };
}

/**
 * Loads all locally baked PNG textures from IndexedDB into decoded HTMLImageElements
 * so subsequent visits skip CPU canvas drawing entirely.
 */
export async function hydrateTexturePack(expectedVersion) {
  setTextureCacheVersion(expectedVersion);
  const db = await openDb();
  if (!db) return { hit: false, count: 0, bytes: 0 };

  const meta = await idbGet(db, META_KEY);
  if (!meta || meta.version !== expectedVersion) {
    // Version changed — wipe stale textures cleanly so updated visuals re-bake once
    await idbClear(db);
    return { hit: false, count: 0, bytes: 0 };
  }

  const all = await idbGetAllEntries(db);
  const blobs = all.filter((e) => e.key !== META_KEY && e.value instanceof Blob);
  let decodedCount = 0;
  let totalBytes = 0;

  await Promise.all(
    blobs.map(async ({ key, value }) => {
      const img = await decodeBlobToImage(value);
      if (img) {
        hydratedImages.set(String(key), img);
        decodedCount += 1;
        totalBytes += value.size;
      }
    })
  );

  return { hit: decodedCount > 0, count: decodedCount, bytes: totalBytes };
}

export async function getTexturePackStats() {
  const db = await openDb();
  if (!db) return { version: null, count: 0, bytes: 0 };
  const meta = await idbGet(db, META_KEY);
  if (!meta) return { version: null, count: 0, bytes: 0 };
  return {
    version: meta.version || null,
    count: Number(meta.count) || 0,
    bytes: Number(meta.bytes) || 0,
  };
}

export async function clearTexturePack() {
  hydratedImages.clear();
  pendingCanvases.clear();
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  while (createdObjectUrls.length > 0) {
    try {
      URL.revokeObjectURL(createdObjectUrls.pop());
    } catch {
      // ignore
    }
  }
  const db = await openDb();
  if (!db) return;
  await idbClear(db);
}
