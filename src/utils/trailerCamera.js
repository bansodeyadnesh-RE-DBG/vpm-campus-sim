import * as THREE from 'three';

/**
 * Real VPM Jnanadweepa Campus cinematic shots — press F7 / F8 in-game to record
 * and replace with custom coordinates straight from your running simulator.
 * `targets` supports:
 *   - Array of [x, y, z] points (smoothly interpolated lookAt curve)
 *   - Single [x, y, z] point (fixed focal point for orbit/reveal shots)
 *   - Omitted / null (auto-looks smoothly forward along the flight path)
 */
export const DEFAULT_SHOTS = [
  {
    name: 'Gate 1 Reveal',
    duration: 8,
    fov: 48,
    ease: true,
    positions: [
      [-108, 9.5, 22],
      [-92, 7.2, 29],
      [-68, 6.4, 39],
      [-46, 5.8, 49],
    ],
    targets: [
      [-82, 3.2, 33],
      [-58, 3.5, 43],
      [-36, 4.2, 58],
      [-28, 4.6, 68],
    ],
  },
  {
    name: 'BRIMS Portal & Fountain Orbit',
    duration: 7,
    fov: 45,
    ease: true,
    positions: [
      [-56, 8.5, 42],
      [-42, 6.5, 34],
      [-22, 8.0, 44],
    ],
    targets: [-34, 4.5, 62],
  },
  {
    name: 'Polytechnic Courtyard & Basketball Court',
    duration: 8,
    fov: 48,
    ease: true,
    positions: [
      [-6, 12.0, -24],
      [18, 13.5, -18],
      [40, 12.0, -11],
      [50, 9.5, 6],
    ],
    targets: [
      [16, 2.0, 4],
      [34, 2.0, 8],
      [37, 2.2, 12],
      [32, 3.0, 20],
    ],
  },
  {
    name: 'G-1 Turf & Creeper Pergola Glide',
    duration: 9,
    fov: 50,
    ease: false, // Linear speed is best for mid-motion match cuts
    positions: [
      [54, 7.5, 26],
      [78, 6.8, 18],
      [118, 9.5, -4],
      [138.6, 2.6, -24],
      [138.6, 2.6, -66],
    ],
    targets: [
      [96, 3.0, 17],
      [108, 3.5, 14],
      [128, 2.5, -26],
      [138.6, 2.0, -56],
      [138.6, 2.0, -94],
    ],
  },
  {
    name: 'North Jungle Loop & G-2 Aerial',
    duration: 8,
    fov: 48,
    ease: true,
    positions: [
      [132, 6.5, -112],
      [124, 5.2, -142],
      [88, 6.0, -150],
      [50, 8.5, -140],
    ],
    targets: [
      [114, 2.5, -78],
      [92, 2.5, -126],
      [76, 3.0, -120],
      [68, 4.0, -108],
    ],
  },
];

const smoothstep = (t) => t * t * (3 - 2 * t);
const round2 = (n) => Math.round(n * 100) / 100;

export function createTrailerCamera(camera, options = {}) {
  const {
    shots = DEFAULT_SHOTS,
    hudSelectors = [],
    autoHideHudOnPlay = true,
    loop = false,
    onStart = null,
    onStop = null,
    onHudToggle = null,
    keys = {
      togglePlay: 'F9',
      toggleHud: 'F10',
      nextShot: 'F6',
      recordPoint: 'F7',
      exportPoints: 'F8',
    },
  } = options;

  let active = false;
  let hudHidden = false;
  let shotIndex = 0;
  let elapsed = 0;

  let posCurve = null;
  let targetCurve = null;
  let fixedTarget = null;
  let activeShot = null;
  let savedCameraState = null;

  const recordedPositions = [];
  const recordedTargets = [];
  const tmpPos = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  // Injects a non-destructive CSS rule for clean HUD toggling
  const styleEl = document.createElement('style');
  styleEl.id = 'trailer-hud-toggle-style';
  if (hudSelectors.length > 0) {
    styleEl.textContent = `body.trailer-hud-hidden ${hudSelectors.join(', body.trailer-hud-hidden ')} { display: none !important; }`;
  } else {
    styleEl.textContent = `body.trailer-hud-hidden > *:not(canvas):not([data-trailer-keep]):not(script):not(style) { opacity: 0 !important; pointer-events: none !important; }`;
  }
  document.head.appendChild(styleEl);

  function setHudHidden(hidden) {
    hudHidden = Boolean(hidden);
    document.body.classList.toggle('trailer-hud-hidden', hudHidden);
    onHudToggle?.(hudHidden);
    console.log(`[TrailerCam] HUD ${hudHidden ? 'HIDDEN' : 'VISIBLE'}`);
  }

  function buildCurves(shot) {
    const posVecs = shot.positions.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    if (posVecs.length < 2) {
      throw new Error(`[TrailerCam] Shot "${shot.name}" needs at least 2 positions.`);
    }
    posCurve = new THREE.CatmullRomCurve3(posVecs, false, 'centripetal', 0.5);
    targetCurve = null;
    fixedTarget = null;

    if (Array.isArray(shot.targets) && shot.targets.length > 0) {
      if (typeof shot.targets[0] === 'number') {
        fixedTarget = new THREE.Vector3(...shot.targets);
      } else if (shot.targets.length >= 2) {
        const targetVecs = shot.targets.map(([x, y, z]) => new THREE.Vector3(x, y, z));
        targetCurve = new THREE.CatmullRomCurve3(targetVecs, false, 'centripetal', 0.5);
      } else {
        fixedTarget = new THREE.Vector3(...shot.targets[0]);
      }
    }
  }

  function start(index = shotIndex) {
    if (!shots.length) return;
    shotIndex = ((index % shots.length) + shots.length) % shots.length;
    activeShot = shots[shotIndex];
    buildCurves(activeShot);

    if (!active) {
      savedCameraState = {
        position: camera.position.clone(),
        quaternion: camera.quaternion.clone(),
        fov: camera.fov,
      };
    }

    if (activeShot.fov && activeShot.fov !== camera.fov) {
      camera.fov = activeShot.fov;
      camera.updateProjectionMatrix();
    }

    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    elapsed = 0;
    active = true;
    if (autoHideHudOnPlay) setHudHidden(true);
    onStart?.(activeShot);
    console.log(`[TrailerCam] Playing shot ${shotIndex + 1}/${shots.length}: "${activeShot.name}"`);
  }

  function stop(restoreCamera = true) {
    if (!active) return;
    active = false;

    if (restoreCamera && savedCameraState) {
      camera.position.copy(savedCameraState.position);
      camera.quaternion.copy(savedCameraState.quaternion);
      if (camera.fov !== savedCameraState.fov) {
        camera.fov = savedCameraState.fov;
        camera.updateProjectionMatrix();
      }
    }

    if (autoHideHudOnPlay) setHudHidden(false);
    onStop?.(activeShot);
    console.log('[TrailerCam] Stopped.');
  }

  function update(deltaSeconds) {
    if (!active || !posCurve || !activeShot) return false;

    // Clamp frame delta so OBS hiccups never cause camera jumps
    const dt = Math.min(deltaSeconds, 0.05);
    elapsed += dt;

    let rawT = elapsed / activeShot.duration;
    if (rawT >= 1) {
      if (loop) {
        elapsed = 0;
        rawT = 0;
      } else {
        rawT = 1;
      }
    }

    const u = activeShot.ease ? smoothstep(rawT) : rawT;
    posCurve.getPointAt(u, tmpPos);
    camera.position.copy(tmpPos);

    if (targetCurve) {
      targetCurve.getPointAt(u, tmpTarget);
      camera.lookAt(tmpTarget);
    } else if (fixedTarget) {
      camera.lookAt(fixedTarget);
    } else {
      posCurve.getTangentAt(u, tmpDir);
      tmpTarget.copy(tmpPos).addScaledVector(tmpDir, 10);
      camera.lookAt(tmpTarget);
    }

    if (!loop && rawT >= 1) {
      stop(false); // Hold final frame cleanly for OBS trim
    }
    return true;
  }

  function recordCurrentPose() {
    camera.getWorldDirection(tmpDir);
    const pos = [round2(camera.position.x), round2(camera.position.y), round2(camera.position.z)];
    const target = [
      round2(camera.position.x + tmpDir.x * 15),
      round2(camera.position.y + tmpDir.y * 15),
      round2(camera.position.z + tmpDir.z * 15),
    ];
    recordedPositions.push(pos);
    recordedTargets.push(target);
    console.log(`[TrailerCam] Waypoint #${recordedPositions.length}`, { pos, target });
  }

  function exportRecordedShot() {
    const snippet = JSON.stringify(
      {
        name: 'Custom Campus Shot',
        duration: 8,
        fov: 48,
        ease: true,
        positions: recordedPositions,
        targets: recordedTargets,
      },
      null,
      2
    );
    console.log('[TrailerCam] Copy into DEFAULT_SHOTS:\n' + snippet);
    navigator.clipboard?.writeText(snippet).catch(() => {});
    recordedPositions.length = 0;
    recordedTargets.length = 0;
  }

  function onKeyDown(e) {
    if (e.repeat) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.code === keys.togglePlay) {
      e.preventDefault();
      active ? stop(true) : start(shotIndex);
    } else if (e.code === keys.toggleHud) {
      e.preventDefault();
      setHudHidden(!hudHidden);
    } else if (e.code === keys.nextShot) {
      e.preventDefault();
      shotIndex = (shotIndex + 1) % shots.length;
      console.log(`[TrailerCam] Selected shot ${shotIndex + 1}/${shots.length}: "${shots[shotIndex].name}"`);
      if (active) start(shotIndex);
    } else if (e.code === keys.recordPoint) {
      e.preventDefault();
      recordCurrentPose();
    } else if (e.code === keys.exportPoints) {
      e.preventDefault();
      exportRecordedShot();
    }
  }

  window.addEventListener('keydown', onKeyDown);

  return {
    start,
    stop,
    update,
    setHudHidden,
    isHudHidden: () => hudHidden,
    isActive: () => active,
    getShotIndex: () => shotIndex,
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      styleEl.remove();
    },
  };
}
