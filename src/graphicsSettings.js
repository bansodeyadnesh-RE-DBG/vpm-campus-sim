const STORAGE_GRAPHICS_KEY = 'vpm_campus_graphics_v1';

export function getDefaultGraphicsConfig(isMobile, deviceDpr = 1) {
  const safeDpr = Math.max(1, Number(deviceDpr) || 1);
  if (isMobile) {
    return {
      preset: 'default',
      resolutionScale: Number(Math.min(safeDpr, 1.55).toFixed(2)),
      shadowMode: 'off',
      shadowRate: 'static',
      pointLightsMode: 'balanced',
      brightness: 1.0,
      glowIntensity: 1.0,
      foliageDensity: 1.0,
      viewDistance: 1.0,
      cloudDetail: 2,
      autoFpsGuard: true,
      bloomEnabled: false,
    };
  }
  return {
    preset: 'default',
    resolutionScale: Number(Math.min(safeDpr, 1.35).toFixed(2)),
    shadowMode: '1024',
    shadowRate: 'throttled',
    pointLightsMode: 'balanced',
    brightness: 1.0,
    glowIntensity: 1.0,
    foliageDensity: 1.0,
    viewDistance: 1.0,
    cloudDetail: 2,
    autoFpsGuard: true,
    bloomEnabled: true,
  };
}

export function getPresetGraphicsConfig(presetName, isMobile, deviceDpr = 1) {
  const safeDpr = Math.max(1, Number(deviceDpr) || 1);
  if (presetName === 'default') return getDefaultGraphicsConfig(isMobile, deviceDpr);
  if (presetName === 'low') {
    return {
      preset: 'low',
      resolutionScale: 0.85,
      shadowMode: 'off',
      shadowRate: 'static',
      pointLightsMode: 'minimal',
      brightness: 1.05,
      glowIntensity: 0.7,
      foliageDensity: 0.4,
      viewDistance: 0.6,
      cloudDetail: 1,
      autoFpsGuard: true,
      bloomEnabled: false,
    };
  }
  if (presetName === 'balanced') {
    return {
      preset: 'balanced',
      resolutionScale: 1.15,
      shadowMode: '512',
      shadowRate: 'static',
      pointLightsMode: 'balanced',
      brightness: 1.0,
      glowIntensity: 1.0,
      foliageDensity: 0.75,
      viewDistance: 0.9,
      cloudDetail: 2,
      autoFpsGuard: true,
      bloomEnabled: false,
    };
  }
  if (presetName === 'high') {
    const highScale = isMobile
      ? Number(Math.min(Math.max(safeDpr, 1.75), 2.0).toFixed(2))
      : Number(Math.min(Math.max(safeDpr, 1.25), 1.5).toFixed(2));
    return {
      preset: 'high',
      resolutionScale: highScale,
      shadowMode: '1024',
      shadowRate: 'static',
      pointLightsMode: 'full',
      brightness: 1.03,
      glowIntensity: 1.1,
      foliageDensity: 1.0,
      viewDistance: 1.15,
      cloudDetail: 3,
      autoFpsGuard: false,
      bloomEnabled: !isMobile,
    };
  }
  if (presetName === 'ultra') {
    return {
      preset: 'ultra',
      resolutionScale: isMobile ? 2.0 : 1.75,
      shadowMode: '2048',
      shadowRate: 'smooth',
      pointLightsMode: 'full',
      brightness: 1.08,
      glowIntensity: 1.35,
      foliageDensity: 1.0,
      viewDistance: 1.3,
      cloudDetail: 4,
      autoFpsGuard: false,
      bloomEnabled: !isMobile,
    };
  }
  return getDefaultGraphicsConfig(isMobile, deviceDpr);
}

function clamp(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function loadSavedGraphicsConfig(isMobile, deviceDpr = 1) {
  const defaults = getDefaultGraphicsConfig(isMobile, deviceDpr);
  try {
    const raw = window.localStorage.getItem(STORAGE_GRAPHICS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    // Automatically adopt updated defaults for users who haven't customized their preset
    if (parsed.preset === 'default') return defaults;

    const validShadowModes = ['off', '512', '1024', '2048'];
    const validShadowRates = ['static', 'throttled', 'smooth'];
    const validLights = ['minimal', 'balanced', 'full'];

    return {
      preset: typeof parsed.preset === 'string' ? parsed.preset : defaults.preset,
      resolutionScale: clamp(parsed.resolutionScale, 0.6, 2.0, defaults.resolutionScale),
      shadowMode: validShadowModes.includes(parsed.shadowMode) ? parsed.shadowMode : defaults.shadowMode,
      shadowRate: validShadowRates.includes(parsed.shadowRate) ? parsed.shadowRate : defaults.shadowRate,
      pointLightsMode: validLights.includes(parsed.pointLightsMode) ? parsed.pointLightsMode : defaults.pointLightsMode,
      brightness: clamp(parsed.brightness, 0.6, 1.8, defaults.brightness),
      glowIntensity: clamp(parsed.glowIntensity, 0.4, 1.8, defaults.glowIntensity),
      foliageDensity: clamp(parsed.foliageDensity, 0.25, 1.0, defaults.foliageDensity),
      viewDistance: clamp(parsed.viewDistance, 0.4, 1.3, defaults.viewDistance),
      cloudDetail: Math.round(clamp(parsed.cloudDetail, 1, 4, defaults.cloudDetail)),
      autoFpsGuard: parsed.autoFpsGuard === undefined ? defaults.autoFpsGuard : Boolean(parsed.autoFpsGuard),
      bloomEnabled: parsed.bloomEnabled === undefined ? defaults.bloomEnabled : Boolean(parsed.bloomEnabled),
    };
  } catch {
    return defaults;
  }
}

function saveGraphicsConfig(cfg) {
  try {
    window.localStorage.setItem(STORAGE_GRAPHICS_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage errors in restricted webviews
  }
}

/**
 * Wires the Pause Menu Graphics Settings controls, live readouts, presets, and persistence.
 */
export function createGraphicsSettingsController({ isMobile, deviceDpr, onApply }) {
  let config = loadSavedGraphicsConfig(isMobile, deviceDpr);

  const presetBtns = document.querySelectorAll('[data-gfx-preset]');
  const resInput = document.getElementById('gfxResolutionInput');
  const resVal = document.getElementById('gfxResolutionVal');
  const shadowModeSel = document.getElementById('gfxShadowMode');
  const shadowRateSel = document.getElementById('gfxShadowRate');
  const lightsModeSel = document.getElementById('gfxLightsMode');
  const brightnessInput = document.getElementById('gfxBrightnessInput');
  const brightnessVal = document.getElementById('gfxBrightnessVal');
  const glowInput = document.getElementById('gfxGlowInput');
  const glowVal = document.getElementById('gfxGlowVal');
  const foliageInput = document.getElementById('gfxFoliageInput');
  const foliageVal = document.getElementById('gfxFoliageVal');
  const viewDistInput = document.getElementById('gfxViewDistInput');
  const viewDistVal = document.getElementById('gfxViewDistVal');
  const cloudInput = document.getElementById('gfxCloudInput');
  const cloudVal = document.getElementById('gfxCloudVal');
  const autoFpsChk = document.getElementById('gfxAutoFps');
  const bloomChk = document.getElementById('gfxBloomEnabled');
  const resetBtn = document.getElementById('gfxResetBtn');

  function syncDomFromConfig() {
    if (resInput) resInput.value = String(config.resolutionScale);
    if (resVal) resVal.textContent = `${config.resolutionScale.toFixed(2)}x`;
    if (shadowModeSel) shadowModeSel.value = config.shadowMode;
    if (shadowRateSel) {
      shadowRateSel.value = config.shadowRate;
      shadowRateSel.disabled = config.shadowMode === 'off';
    }
    if (lightsModeSel) lightsModeSel.value = config.pointLightsMode;
    if (brightnessInput) brightnessInput.value = String(config.brightness);
    if (brightnessVal) brightnessVal.textContent = `${Math.round(config.brightness * 100)}%`;
    if (glowInput) glowInput.value = String(config.glowIntensity);
    if (glowVal) glowVal.textContent = `${Math.round(config.glowIntensity * 100)}%`;
    if (foliageInput) foliageInput.value = String(Math.round(config.foliageDensity * 100));
    if (foliageVal) foliageVal.textContent = `${Math.round(config.foliageDensity * 100)}%`;
    if (viewDistInput) viewDistInput.value = String(Math.round(config.viewDistance * 100));
    if (viewDistVal) viewDistVal.textContent = `${Math.round(config.viewDistance * 100)}%`;
    if (cloudInput) cloudInput.value = String(config.cloudDetail);
    if (cloudVal) {
      const labels = ['Off/Minimal', 'Low', 'Medium', 'High'];
      cloudVal.textContent = labels[Math.max(0, Math.min(3, config.cloudDetail - 1))];
    }
    if (autoFpsChk) autoFpsChk.checked = Boolean(config.autoFpsGuard);
    if (bloomChk) bloomChk.checked = Boolean(config.bloomEnabled);
    presetBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.gfxPreset === config.preset);
    });
  }

  function commit(markCustom = false) {
    if (markCustom) config.preset = 'custom';
    saveGraphicsConfig(config);
    syncDomFromConfig();
    onApply(config);
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      config = getPresetGraphicsConfig(btn.dataset.gfxPreset, isMobile, deviceDpr);
      commit(false);
    });
  });

  resInput?.addEventListener('input', () => {
    config.resolutionScale = Number(resInput.value);
    commit(true);
  });
  shadowModeSel?.addEventListener('change', () => {
    config.shadowMode = shadowModeSel.value;
    commit(true);
  });
  shadowRateSel?.addEventListener('change', () => {
    config.shadowRate = shadowRateSel.value;
    commit(true);
  });
  lightsModeSel?.addEventListener('change', () => {
    config.pointLightsMode = lightsModeSel.value;
    commit(true);
  });
  brightnessInput?.addEventListener('input', () => {
    config.brightness = Number(brightnessInput.value);
    commit(true);
  });
  glowInput?.addEventListener('input', () => {
    config.glowIntensity = Number(glowInput.value);
    commit(true);
  });
  foliageInput?.addEventListener('input', () => {
    config.foliageDensity = Number(foliageInput.value) / 100;
    commit(true);
  });
  viewDistInput?.addEventListener('input', () => {
    config.viewDistance = Number(viewDistInput.value) / 100;
    commit(true);
  });
  cloudInput?.addEventListener('input', () => {
    config.cloudDetail = Number(cloudInput.value);
    commit(true);
  });
  autoFpsChk?.addEventListener('change', () => {
    config.autoFpsGuard = Boolean(autoFpsChk.checked);
    commit(true);
  });
  bloomChk?.addEventListener('change', () => {
    config.bloomEnabled = Boolean(bloomChk.checked);
    commit(true);
  });

  resetBtn?.addEventListener('click', () => {
    config = getDefaultGraphicsConfig(isMobile, deviceDpr);
    commit(false);
  });

  syncDomFromConfig();

  return {
    getConfig: () => config,
    applyCurrent: () => onApply(config),
    resetToDefault: () => {
      config = getDefaultGraphicsConfig(isMobile, deviceDpr);
      commit(false);
    },
    setExternalPatch: (patch = {}) => {
      config = { ...config, ...patch };
      syncDomFromConfig();
    },
  };
}
