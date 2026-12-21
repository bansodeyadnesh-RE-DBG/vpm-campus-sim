const FILTERS = {
  none: { label: 'Natural', css: 'none' },
  warm: { label: 'Warm Film', css: 'contrast(1.06) saturate(1.18) sepia(0.18)' },
  golden: { label: 'Golden Cinema', css: 'contrast(1.12) saturate(1.28) brightness(1.03) sepia(0.24)' },
  noir: { label: 'Moody Noir', css: 'grayscale(0.95) contrast(1.28) brightness(0.96)' },
  vibrant: { label: 'Vibrant', css: 'contrast(1.08) saturate(1.42)' },
  dream: { label: 'Soft Dream', css: 'contrast(0.94) brightness(1.07) saturate(1.12)' },
};

/**
 * Upgrades Free Cam (V) into a full Photo Mode with FOV slider, color filters,
 * cinematic vignette / soft DoF overlay, and one-click PNG download.
 */
export function createPhotoMode({ camera, renderer, audio, onToast }) {
  const barEl = document.getElementById('photoModeBar');
  const fovSlider = document.getElementById('photoFovInput');
  const fovVal = document.getElementById('photoFovVal');
  const filterSel = document.getElementById('photoFilterSelect');
  const dofChk = document.getElementById('photoDofToggle');
  const captureBtn = document.getElementById('photoCaptureBtn');
  const vignetteEl = document.getElementById('photoVignetteOverlay');
  const flashEl = document.getElementById('photoFlash');

  const defaultFov = camera.fov;
  let active = false;
  let filterKey = 'none';
  let dofEnabled = false;

  function applyVisuals() {
    const canvas = renderer.domElement;
    if (!active) {
      canvas.style.filter = 'none';
      vignetteEl?.classList.remove('visible');
      barEl?.classList.remove('visible');
      return;
    }
    const f = FILTERS[filterKey] || FILTERS.none;
    canvas.style.filter = f.css;
    vignetteEl?.classList.toggle('visible', dofEnabled);
    barEl?.classList.add('visible');
    document.body.classList.add('photo-mode');
  }

  function setActive(next) {
    active = Boolean(next);
    if (!active) {
      document.body.classList.remove('photo-mode');
      camera.fov = defaultFov;
      camera.updateProjectionMatrix();
      if (fovSlider) fovSlider.value = String(Math.round(defaultFov));
      if (fovVal) fovVal.textContent = `${Math.round(defaultFov)}°`;
    }
    applyVisuals();
  }

  function capturePng(renderNow) {
    audio?.playShutter?.();
    if (flashEl) {
      flashEl.classList.add('flash');
      setTimeout(() => flashEl.classList.remove('flash'), 180);
    }

    // Re-render right before reading canvas pixels (preserveDrawingBuffer isn't needed same-tick!)
    renderNow?.();
    const src = renderer.domElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    const f = FILTERS[filterKey] || FILTERS.none;
    ctx.filter = f.css;
    ctx.drawImage(src, 0, 0);
    ctx.filter = 'none';

    if (dofEnabled) {
      const cx = out.width / 2;
      const cy = out.height / 2;
      const grad = ctx.createRadialGradient(
        cx,
        cy,
        Math.min(out.width, out.height) * 0.34,
        cx,
        cy,
        Math.max(out.width, out.height) * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(2,6,23,0.52)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, out.width, out.height);
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const link = document.createElement('a');
    link.download = `vpm-campus-${stamp}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
    onToast?.('📸 Saved Photo Mode screenshot!');
  }

  fovSlider?.addEventListener('input', () => {
    const v = Number(fovSlider.value);
    camera.fov = Math.max(28, Math.min(85, v));
    camera.updateProjectionMatrix();
    if (fovVal) fovVal.textContent = `${Math.round(camera.fov)}°`;
  });

  filterSel?.addEventListener('change', () => {
    filterKey = filterSel.value;
    applyVisuals();
  });

  dofChk?.addEventListener('change', () => {
    dofEnabled = Boolean(dofChk.checked);
    applyVisuals();
  });

  return {
    setActive,
    isActive: () => active,
    bindCapture: (renderNow) => {
      captureBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        capturePng(renderNow);
      });
    },
  };
}
