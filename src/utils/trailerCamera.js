import * as THREE from 'three';

const CAMPUS_CENTER = { x: 22.5, z: 5 };

/**
 * Curated VPM Jnanadweepa Campus cinematic trailer sequences (18 shots).
 * All coordinates are measured directly from live scene landmarks & visually audited.
 *   - F5: Play Full Trailer Reel (chains all sequences smoothly back-to-back)
 *   - F6: Cycle to next shot
 *   - F7 / F8: Record & export custom waypoints to clipboard
 *   - F9: Start / Stop selected shot (holds final frame cleanly for OBS trim)
 *   - F10: Toggle all HUD visibility anytime
 */
export const DEFAULT_SHOTS = [
  {
    name: 'Gate 1 Reveal',
    duration: 8,
    fov: 48,
    ease: true,
    positions: [
      [-114, 10.5, 19],
      [-98, 7.6, 26],
      [-76, 6.2, 35],
      [-52, 5.4, 46],
    ],
    targets: [
      [-86, 3.2, 31],
      [-62, 3.5, 42],
      [-36, 4.0, 56],
      [-30, 4.6, 64],
    ],
  },
  {
    name: 'Gate 1 Botanical Garden',
    duration: 7,
    fov: 48,
    ease: true,
    positions: [
      [-91, 5.2, 47],
      [-84, 3.8, 52],
      [-76, 3.6, 58],
      [-69, 4.6, 64],
    ],
    targets: [
      [-80, 1.2, 56],
      [-78, 1.0, 57],
      [-74, 1.4, 62],
      [-66, 2.0, 72],
    ],
  },
  {
    name: 'Gate 2 Tunnel Walkthrough',
    duration: 8,
    fov: 52,
    ease: true,
    positions: [
      [-116, 2.8, 71.5],
      [-104, 2.4, 76.5],
      [-94, 2.3, 80.7],
      [-87.2, 2.32, 83.6],
    ],
    targets: [
      [-98, 2.3, 79.0],
      [-88, 2.1, 83.2],
      [-76, 2.2, 88.2],
      [-62, 2.8, 94.0],
    ],
  },
  {
    name: 'BRIMS Portal & Fountain Orbit',
    duration: 8,
    fov: 46,
    ease: true,
    positions: [
      [-53, 6.4, 44],
      [-48, 5.2, 35],
      [-38, 5.6, 33],
      [-28, 6.8, 39],
    ],
    targets: [
      [-32, 3.6, 58],
      [-30, 3.8, 60],
      [-28, 4.2, 62],
      [-26, 4.4, 63],
    ],
  },
  {
    name: 'Stationery & Print Shop',
    duration: 7,
    fov: 46,
    ease: true,
    positions: [
      [33.22, 3.3, 81.94],
      [29.68, 2.5, 80.57],
      [26.89, 2.05, 79.48],
      [25.02, 1.92, 78.76],
    ],
    targets: [22.04, 1.78, 77.6],
  },
  {
    name: 'Campus Cafe Patio → Interior',
    duration: 8,
    fov: 54,
    ease: true,
    positions: [
      [34.2, 2.35, 146.5],
      [31.4, 2.2, 151.2],
      [29.0, 2.05, 155.4],
      [27.6, 1.95, 158.6],
      [27.4, 1.92, 160.2],
    ],
    targets: [
      [26.2, 2.6, 159.5],
      [25.8, 2.1, 162.0],
      [24.8, 1.8, 164.2],
      [24.4, 1.68, 164.2],
      [24.6, 1.65, 164.4],
    ],
  },
  {
    name: 'Central Courtyard Plaza Glide',
    duration: 7,
    fov: 50,
    ease: true,
    positions: [
      [32, 7.2, 134],
      [42, 6.2, 114],
      [50, 5.6, 94],
      [58, 5.2, 76],
    ],
    targets: [
      [46, 2.0, 110],
      [52, 2.2, 92],
      [64, 2.6, 78],
      [76, 2.6, 75],
    ],
  },
  {
    name: 'Campus Canteen Patio → Dining Hall',
    duration: 8,
    fov: 56,
    ease: true,
    positions: [
      [51.5, 4.4, 65.8],
      [60.0, 2.3, 69.2],
      [68.8, 1.98, 72.7],
      [77.0, 1.96, 75.8],
      [83.2, 1.96, 78.8],
    ],
    targets: [
      [74, 2.4, 74.5],
      [78, 2.1, 76.2],
      [89, 1.9, 75.6],
      [89.4, 1.9, 80.7],
      [87.3, 1.9, 86.3],
    ],
  },
  {
    name: 'Polytechnic Courtyard & Basketball Court',
    duration: 8,
    fov: 48,
    ease: true,
    positions: [
      [50, 9.5, 13],
      [44, 10.8, 22],
      [30, 11.2, 18],
      [15, 9.5, 11],
    ],
    targets: [
      [36, 2.5, 5],
      [35, 3.0, 2],
      [32, 3.2, -6],
      [30, 4.2, -14],
    ],
  },
  {
    name: 'Polytechnic → BRIMS Potted Driveway',
    duration: 8,
    fov: 50,
    ease: true,
    positions: [
      [-4.8, 3.0, -21.8],
      [-9.2, 2.55, -13.0],
      [-13.8, 2.4, -3.8],
      [-17.8, 2.75, 4.4],
    ],
    targets: [
      [-9.0, 1.1, -13.0],
      [-13.2, 1.1, -4.5],
      [-17.5, 1.2, 3.5],
      [-20.5, 1.7, 13.0],
    ],
  },
  {
    name: 'Polytechnic 2nd Floor Balcony Sweep',
    duration: 7,
    fov: 50,
    ease: true,
    positions: [
      [49.9, 8.6, -9.0],
      [39.9, 8.6, -13.0],
      [29.9, 8.6, -17.0],
    ],
    targets: [
      [42, 3.0, 12],
      [38, 2.8, 12],
      [37, 2.8, 10],
    ],
  },
  {
    name: 'Polytechnic Foyer & Computer Lab',
    duration: 7,
    fov: 54,
    ease: true,
    positions: [
      [34.8, 1.92, -20.5],
      [33.2, 1.92, -23.4],
      [30.8, 1.88, -26.8],
      [26.5, 1.85, -29.2],
    ],
    targets: [
      [31.0, 1.7, -26.0],
      [27.5, 1.6, -29.0],
      [23.5, 1.5, -31.5],
      [19.5, 1.45, -33.2],
    ],
  },
  {
    name: 'G-1 Premier League Turf & Tent Reveal',
    duration: 8,
    fov: 50,
    ease: true,
    positions: [
      [52, 5.2, 34],
      [60, 4.4, 23],
      [68, 3.5, 16],
      [75, 2.8, 17],
    ],
    targets: [
      [84, 3.2, 20],
      [92, 3.2, 18],
      [102, 2.8, 17],
      [114, 2.4, 17],
    ],
  },
  {
    name: 'Open Ground & Sintex Tank Pan',
    duration: 7,
    fov: 50,
    ease: true,
    positions: [
      [86, 4.2, -14],
      [106, 3.8, -22],
      [121, 3.2, -31],
      [124, 3.0, -41],
    ],
    targets: [
      [122, 1.8, -28],
      [126, 2.0, -34],
      [118, 2.4, -58],
      [115.5, 2.6, -74],
    ],
  },
  {
    name: 'G-2 Football Turf Reveal',
    duration: 7,
    fov: 52,
    ease: true,
    positions: [
      [107.0, 6.2, -44.0],
      [112.5, 5.4, -52.0],
      [115.5, 4.0, -61.0],
      [115.5, 2.8, -74.0],
    ],
    targets: [
      [115.5, 1.6, -74.0],
      [115.5, 1.5, -80.0],
      [115.5, 1.5, -86.0],
      [115.5, 1.7, -94.0],
    ],
  },
  {
    name: 'Creekside Creeper Pergola Glide',
    duration: 9,
    fov: 52,
    ease: false,
    positions: [
      [138.6, 1.62, 28],
      [138.6, 1.62, -2],
      [138.6, 1.62, -34],
      [138.6, 1.62, -66],
      [138.6, 1.62, -94],
    ],
    targets: [
      [138.6, 1.65, 6],
      [138.8, 1.65, -24],
      [139.0, 1.65, -56],
      [138.8, 1.65, -88],
      [137.0, 1.75, -116],
    ],
  },
  {
    name: 'North Jungle Loop Glide',
    duration: 8,
    fov: 50,
    ease: true,
    positions: [
      [135.5, 3.2, -124],
      [124.0, 2.6, -144],
      [96.0, 2.5, -150],
      [68.0, 2.6, -150],
      [40.0, 3.6, -142],
    ],
    targets: [
      [118.0, 2.0, -140],
      [96.0, 2.2, -144],
      [74.0, 2.4, -138],
      [56.0, 2.6, -130],
      [48.0, 3.2, -112],
    ],
  },
  {
    name: 'Full Campus Hero Zoom-Out Finale',
    duration: 11,
    fov: 54,
    ease: true,
    clearFog: true,
    positions: [
      [28, 16, 4],
      [50, 36, 16],
      [82, 82, 42],
      [118, 155, 76],
      [148, 245, 114],
    ],
    targets: [
      [34, 4, 10],
      [28, 2, 8],
      [CAMPUS_CENTER.x, 0, CAMPUS_CENTER.z],
      [CAMPUS_CENTER.x, 0, CAMPUS_CENTER.z],
      [CAMPUS_CENTER.x, 0, CAMPUS_CENTER.z],
    ],
  },
];

const smoothstep = (t) => t * t * (3 - 2 * t);
const round2 = (n) => Math.round(n * 100) / 100;

export function createTrailerCamera(camera, options = {}) {
  const {
    shots = DEFAULT_SHOTS,
    scene = null,
    hudSelectors = [],
    autoHideHudOnPlay = true,
    loop = false,
    onStart = null,
    onStop = null,
    onHudToggle = null,
    keys = {
      playAll: 'F5',
      togglePlay: 'F9',
      toggleHud: 'F10',
      nextShot: 'F6',
      recordPoint: 'F7',
      exportPoints: 'F8',
    },
  } = options;

  let active = false;
  let reelMode = false;
  let hudHidden = false;
  let shotIndex = 0;
  let elapsed = 0;

  let posCurve = null;
  let targetCurve = null;
  let fixedTarget = null;
  let activeShot = null;
  let savedCameraState = null;
  let savedRenderState = null;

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

  function restoreShotRenderState() {
    if (!savedRenderState) return;

    camera.far = savedRenderState.cameraFar;
    camera.updateProjectionMatrix();
    if (scene) {
      scene.fog = savedRenderState.fog;
      if (savedRenderState.fog) {
        if (savedRenderState.fogNear !== undefined) {
          savedRenderState.fog.near = savedRenderState.fogNear;
        }
        if (savedRenderState.fogFar !== undefined) {
          savedRenderState.fog.far = savedRenderState.fogFar;
        }
        if (savedRenderState.fogDensity !== undefined) {
          savedRenderState.fog.density = savedRenderState.fogDensity;
        }
      }
    }
    savedRenderState = null;
  }

  function prepareShotRenderState(shot) {
    if (!shot.clearFog) return;

    const fog = scene?.fog ?? null;
    savedRenderState = {
      cameraFar: camera.far,
      fog,
      fogNear: fog?.near,
      fogFar: fog?.far,
      fogDensity: fog?.density,
    };
    camera.far = Math.max(camera.far, 2000);
    camera.updateProjectionMatrix();
    if (fog) {
      if (typeof fog.density === 'number') {
        fog.density *= 0.25;
      } else if (typeof fog.far === 'number') {
        fog.far *= 4;
      }
    }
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

  function start(index = shotIndex, { reel = false } = {}) {
    if (!shots.length) return;
    if (active) restoreShotRenderState();
    reelMode = reel;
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
    prepareShotRenderState(activeShot);

    elapsed = 0;
    active = true;
    if (autoHideHudOnPlay) setHudHidden(true);
    onStart?.(activeShot);
    console.log(`[TrailerCam] Playing shot ${shotIndex + 1}/${shots.length}: "${activeShot.name}"`);
  }

  function stop(restoreCamera = true) {
    if (!active) return;
    active = false;
    reelMode = false;

    if (restoreCamera && savedCameraState) {
      camera.position.copy(savedCameraState.position);
      camera.quaternion.copy(savedCameraState.quaternion);
      if (camera.fov !== savedCameraState.fov) {
        camera.fov = savedCameraState.fov;
        camera.updateProjectionMatrix();
      }
    }
    restoreShotRenderState();

    if (autoHideHudOnPlay) setHudHidden(false);
    onStop?.(activeShot);
    console.log('[TrailerCam] Stopped.');
  }

  function applyAtNormalizedT(rawT) {
    const clamped = Math.max(0, Math.min(1, rawT));
    const u = activeShot.ease ? smoothstep(clamped) : clamped;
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
  }

  function update(deltaSeconds) {
    if (!active || !posCurve || !activeShot) return false;

    // Clamp frame delta so OBS hiccups never cause camera jumps
    const dt = Math.min(deltaSeconds, 0.05);
    elapsed += dt;

    let rawT = elapsed / activeShot.duration;
    if (rawT >= 1) {
      if (reelMode && shots.length > 1) {
        if (shotIndex < shots.length - 1) {
          start(shotIndex + 1, { reel: true });
          applyAtNormalizedT(0);
          return true;
        }
        rawT = 1;
      } else if (loop) {
        elapsed = 0;
        rawT = 0;
      } else {
        rawT = 1;
      }
    }

    applyAtNormalizedT(rawT);

    if (!loop && rawT >= 1) {
      stop(false); // Hold final frame cleanly for OBS trim
    }
    return true;
  }

  function previewAt(index, rawT) {
    if (!shots.length) return null;
    start(index, { reel: false });
    elapsed = Math.max(0, Math.min(1, rawT)) * activeShot.duration;
    applyAtNormalizedT(rawT);
    return activeShot.name;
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

    if (e.code === keys.playAll) {
      e.preventDefault();
      active && reelMode ? stop(true) : start(0, { reel: true });
    } else if (e.code === keys.togglePlay) {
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
    previewAt,
    setHudHidden,
    getShots: () => shots,
    isHudHidden: () => hudHidden,
    isActive: () => active,
    getShotIndex: () => shotIndex,
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      styleEl.remove();
    },
  };
}
