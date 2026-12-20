import { bootstrapLocalAssets } from './assetCache.js';

window.__VPM_CAMPUS_BOOTSTRAP_ACTIVE = true;

const modalEl = document.getElementById('assetLoaderModal');
const titleEl = document.getElementById('assetLoaderTitle');
const statusEl = document.getElementById('assetLoaderStatus');
const barEl = document.getElementById('assetLoaderBar');
const pctEl = document.getElementById('assetLoaderPct');
const skipBtnEl = document.getElementById('assetLoaderSkipBtn');

let appStarted = false;
let overlayDismissed = false;

function hideOverlay() {
  if (!modalEl || overlayDismissed) return;
  overlayDismissed = true;
  modalEl.classList.add('fade-out');
  modalEl.setAttribute('aria-hidden', 'true');
  setTimeout(() => {
    modalEl.classList.add('hidden');
  }, 280);
}

function updateUI(state = {}) {
  if (overlayDismissed) return;
  const pct = Math.max(0, Math.min(100, Math.round((state.progress ?? 0) * 100)));
  if (barEl) barEl.style.width = `${pct}%`;
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (statusEl && state.label) statusEl.textContent = state.label;
  if (titleEl) {
    if (state.phase === 'downloading') {
      titleEl.textContent = 'Downloading Campus Assets';
    } else if (state.phase === 'hydrating') {
      titleEl.textContent = state.fromCache ? 'Launching from Device Cache' : 'Preparing Local Texture Pack';
    } else if (state.phase === 'ready') {
      titleEl.textContent = state.fromCache ? 'Loaded from Local Cache' : 'Ready to Explore';
    }
  }
}

async function startCampusApp() {
  if (appStarted) return;
  appStarted = true;
  try {
    await import('./main.js');
    window.__VPM_CAMPUS_BOOTSTRAP_ACTIVE = false;
    hideOverlay();
  } catch (err) {
    console.error('Failed to start VPM Campus Simulator:', err);
    appStarted = false;
    if (modalEl) {
      modalEl.classList.remove('hidden', 'fade-out');
      modalEl.setAttribute('aria-hidden', 'false');
      overlayDismissed = false;
    }
    if (titleEl) titleEl.textContent = 'Startup Failed';
    if (statusEl) {
      statusEl.textContent = `Could not load app module: ${err?.message || 'Check connection and reload.'}`;
    }
    if (skipBtnEl) skipBtnEl.style.display = 'none';
    const warnEl = document.getElementById('mpBootWarning');
    if (warnEl) {
      warnEl.style.display = 'block';
      warnEl.textContent = `Startup error: ${err?.message || 'Failed to load campus engine.'}`;
    }
  }
}

if (skipBtnEl) {
  skipBtnEl.addEventListener('click', () => {
    hideOverlay();
    startCampusApp();
  });
}

(async () => {
  try {
    const result = await bootstrapLocalAssets({ onStatus: updateUI });
    if (!overlayDismissed) {
      const pauseMs = result?.mode === 'downloaded' ? 420 : 120;
      await new Promise((resolve) => setTimeout(resolve, pauseMs));
    }
  } catch (err) {
    console.warn('Asset cache bootstrap skipped:', err);
  }
  await startCampusApp();
})();
