import * as THREE from 'three';
import { createAvatar, applyAvatarSeed } from './avatar.js';

/**
 * Lightweight rotatable 3D avatar preview turntable for the Avatar Creator modal.
 * Lazily boots a WebGL renderer ONLY while the modal is open and disposes cleanly on close
 * so zero extra GPU context/memory stays active during campus gameplay.
 */
export function createAvatarPreview(canvasEl, fallbackEl = null) {
  let renderer = null;
  let scene = null;
  let camera = null;
  let previewAvatar = null;
  let rafId = 0;
  let yaw = 0.35;
  let pitch = 0.08;
  let zoomMode = 'body'; // 'body' | 'face'
  let camY = 1.1;
  let camZ = 3.2;
  let lookY = 1.02;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let lastInteractionAt = 0;
  let activeConfig = null;
  let activeSeed = 'Student';
  let active = false;

  const CAM_TARGETS = {
    body: { y: 1.18, z: 4.05, lookY: 1.02 },
    face: { y: 1.78, z: 1.44, lookY: 1.66 },
  };

  function resize() {
    if (!renderer || !canvasEl || !camera) return;
    const rect = canvasEl.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width || 280));
    const h = Math.max(140, Math.round(rect.height || 300));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function renderFrame() {
    if (!active || !renderer || !scene || !camera) return;
    rafId = requestAnimationFrame(renderFrame);

    const now = performance.now();
    if (!dragging && now - lastInteractionAt > 1800) {
      yaw += 0.008;
    }

    const t = now * 0.001;
    const baseTgt = CAM_TARGETS[zoomMode] || CAM_TARGETS.body;
    const zBoost = zoomMode === 'body' && camera.aspect < 0.85 ? 0.35 : 0;
    const tgtZ = baseTgt.z + zBoost;
    camY += (baseTgt.y - camY) * 0.14;
    camZ += (tgtZ - camZ) * 0.14;
    lookY += (baseTgt.lookY - lookY) * 0.14;

    if (previewAvatar) {
      previewAvatar.rotation.y = yaw;
      previewAvatar.position.y = Math.sin(t * 2.2) * 0.012;
      if (previewAvatar.userData?.head) {
        previewAvatar.userData.head.rotation.y = Math.sin(t * 1.1) * 0.06;
      }
    }

    camera.position.set(0, camY + pitch * 0.75, camZ);
    camera.lookAt(0, lookY + pitch * 0.25, 0);
    renderer.render(scene, camera);
  }

  function ensureStarted() {
    if (active) return true;
    if (!canvasEl) return false;

    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
    } catch {
      renderer = null;
      if (fallbackEl) fallbackEl.style.display = 'flex';
      return false;
    }

    if (fallbackEl) fallbackEl.style.display = 'none';

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
    camera.position.set(0, CAM_TARGETS.body.y, CAM_TARGETS.body.z);

    // Warm 3-point studio lighting so hair highlights, face details & backpack contours pop!
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.95);
    const key = new THREE.DirectionalLight(0xfff4e0, 1.55);
    key.position.set(2.4, 3.8, 3.2);
    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    rim.position.set(-2.5, 2.5, -2.6);
    const fill = new THREE.DirectionalLight(0xfde68a, 0.45);
    fill.position.set(-2.2, 1.4, 2.2);
    scene.add(hemi, key, rim, fill);

    // Sleek circular studio pedestal disc
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.74, 0.08, 32),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.55,
        metalness: 0.35,
      })
    );
    base.position.y = -0.04;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.014, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(base, ring);

    previewAvatar = createAvatar({
      seed: activeSeed,
      shirtColor: activeConfig?.topColor || '#2563eb',
      gender: activeConfig?.gender || 'male',
      avatarConfig: activeConfig,
      castShadow: false,
    });
    scene.add(previewAvatar);

    active = true;
    resize();
    renderFrame();
    return true;
  }

  function stop() {
    active = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (scene) {
      scene.traverse((obj) => {
        obj.geometry?.dispose?.();
        if (obj.material && !obj.material.userData?.shared) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
          else obj.material.dispose?.();
        }
      });
    }
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
    scene = null;
    camera = null;
    previewAvatar = null;
  }

  function onPointerDown(e) {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    lastInteractionAt = performance.now();
    canvasEl?.setPointerCapture?.(e.pointerId);
    canvasEl?.classList.add('is-dragging');
  }

  function onPointerMove(e) {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    yaw += dx * 0.013;
    pitch = Math.max(-0.22, Math.min(0.42, pitch + dy * 0.006));
    lastInteractionAt = performance.now();
  }

  function onPointerUp(e) {
    dragging = false;
    lastInteractionAt = performance.now();
    canvasEl?.releasePointerCapture?.(e.pointerId);
    canvasEl?.classList.remove('is-dragging');
  }

  canvasEl?.addEventListener('pointerdown', onPointerDown);
  canvasEl?.addEventListener('pointermove', onPointerMove);
  canvasEl?.addEventListener('pointerup', onPointerUp);
  canvasEl?.addEventListener('pointercancel', onPointerUp);

  return {
    open(config, seed = 'Student') {
      activeConfig = config;
      activeSeed = seed;
      ensureStarted();
      if (previewAvatar && activeConfig) {
        applyAvatarSeed(previewAvatar, activeSeed, activeConfig.topColor, activeConfig.gender, activeConfig);
      }
      resize();
    },
    update(config, seed = activeSeed) {
      activeConfig = config;
      activeSeed = seed;
      if (previewAvatar && activeConfig) {
        applyAvatarSeed(previewAvatar, activeSeed, activeConfig.topColor, activeConfig.gender, activeConfig);
      }
    },
    setZoomMode(mode) {
      zoomMode = mode === 'face' ? 'face' : 'body';
    },
    getZoomMode: () => zoomMode,
    setAngle(newYaw) {
      yaw = newYaw;
      lastInteractionAt = performance.now();
    },
    resize,
    close: stop,
  };
}
