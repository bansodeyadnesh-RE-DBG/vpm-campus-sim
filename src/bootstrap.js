import { bootstrapLocalAssets } from './assetCache.js';

window.__VPM_CAMPUS_BOOTSTRAP_ACTIVE = true;

const modalEl = document.getElementById('assetLoaderModal');
const titleEl = document.getElementById('assetLoaderTitle');
const statusEl = document.getElementById('assetLoaderStatus');
const errorBoxEl = document.getElementById('assetLoaderError');
const barEl = document.getElementById('assetLoaderBar');
const pctEl = document.getElementById('assetLoaderPct');
const skipBtnEl = document.getElementById('assetLoaderSkipBtn');
const errorActionsEl = document.getElementById('assetLoaderErrorActions');
const retryBtnEl = document.getElementById('assetLoaderRetryBtn');
const reloadBtnEl = document.getElementById('assetLoaderReloadBtn');

let appStarted = false;
let overlayDismissed = false;
let lastProgressPct = 0;
const abortController = new AbortController();

function hideOverlay() {
  if (!modalEl || overlayDismissed) return;
  overlayDismissed = true;
  modalEl.classList.add('fade-out');
  modalEl.setAttribute('aria-hidden', 'true');
  setTimeout(() => {
    modalEl.classList.add('hidden');
  }, 280);
}

function clearErrorUI() {
  modalEl?.classList.remove('is-error');
  if (errorBoxEl) {
    errorBoxEl.textContent = '';
    errorBoxEl.style.display = 'none';
  }
  if (errorActionsEl) errorActionsEl.style.display = 'none';
  if (skipBtnEl) skipBtnEl.style.display = '';
}

function showErrorUI(err) {
  overlayDismissed = false;
  if (modalEl) {
    modalEl.classList.remove('hidden', 'fade-out');
    modalEl.classList.add('is-error');
    modalEl.setAttribute('aria-hidden', 'false');
  }
  if (titleEl) titleEl.textContent = 'Could Not Start Campus';
  if (barEl) barEl.style.width = `${Math.max(12, Math.min(95, lastProgressPct))}%`;
  if (pctEl) pctEl.textContent = 'Error';
  if (statusEl) statusEl.textContent = 'Graphics initialization or module load failed.';
  const msg = String(err?.message || err || 'Unknown error');
  const isWebgl = /webgl|context|gpu|shader/i.test(msg);
  if (errorBoxEl) {
    errorBoxEl.style.display = 'block';
    errorBoxEl.textContent = isWebgl
      ? `${msg}\n\nTip: Enable Hardware Acceleration in your browser settings, close heavy tabs, or try updating your graphics driver.`
      : msg;
  }
  if (skipBtnEl) skipBtnEl.style.display = 'none';
  if (errorActionsEl) errorActionsEl.style.display = 'flex';
}

function updateUI(state = {}) {
  if (overlayDismissed) return;
  const pct = Math.max(0, Math.min(100, Math.round((state.progress ?? 0) * 100)));
  lastProgressPct = pct;
  if (barEl) barEl.style.width = `${pct}%`;
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (statusEl && state.label) statusEl.textContent = state.label;
  if (titleEl) {
    if (state.phase === 'downloading') {
      titleEl.textContent = 'Downloading Campus Assets';
    } else if (state.phase === 'hydrating') {
      titleEl.textContent = state.fromCache ? 'Launching from Device Cache' : 'Preparing Local Texture Pack';
    } else if (state.phase === 'warning') {
      titleEl.textContent = 'Cache Incomplete — Opening Live';
    } else if (state.phase === 'ready') {
      titleEl.textContent = state.fromCache ? 'Loaded from Local Cache' : 'Ready to Explore';
    }
  }
}

async function startCampusApp() {
  if (appStarted) return;
  appStarted = true;
  clearErrorUI();
  if (titleEl && !overlayDismissed) titleEl.textContent = 'Starting 3D Campus...';
  try {
    await import('./main.js');
    window.__VPM_CAMPUS_BOOTSTRAP_ACTIVE = false;
    hideOverlay();
  } catch (err) {
    console.error('Failed to start VPM Campus Simulator:', err);
    appStarted = false;
    window.__VPM_CAMPUS_BOOTSTRAP_ACTIVE = false;
    showErrorUI(err);
  }
}

skipBtnEl?.addEventListener('click', () => {
  abortController.abort();
  hideOverlay();
  startCampusApp();
});

retryBtnEl?.addEventListener('click', () => {
  startCampusApp();
});

reloadBtnEl?.addEventListener('click', () => {
  window.location.reload();
});

(async () => {
  try {
    const result = await bootstrapLocalAssets({
      onStatus: updateUI,
      signal: abortController.signal,
    });
    if (!overlayDismissed && result?.mode !== 'skipped') {
      const pauseMs = result?.mode === 'downloaded' ? 420 : 120;
      await new Promise((resolve) => setTimeout(resolve, pauseMs));
    }
  } catch (err) {
    console.warn('Asset cache bootstrap skipped:', err);
  }
  await startCampusApp();
})();
