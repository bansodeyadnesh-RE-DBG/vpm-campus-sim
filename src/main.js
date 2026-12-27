import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPostProcessingPipeline } from './postProcessing.js';
import { createSurroundingArchitectureSystem } from './surroundingArchitecture.js';
import { createPuddlesSystem } from './puddlesAndWetness.js';
import { createOuterRoadTraffic } from './campusTraffic.js';
import { createWeatherSystem } from './weatherSystem.js';
import { createAudioEngine } from './audio.js';
import {
  FACADE_PALETTES,
  BUILDING_OVERRIDES,
  DELETE_BUILDING_IDS,
  LANDMARK_OVERRIDES,
  BOUNDARY_CONFIG,
  TIME_PRESETS,
} from './campusConfig.js';
import {
  createFacadeTextures,
  createPolytechnicFacadeTextures,
  createRoofTexture,
  createGroundTexture,
  createTurfTexture,
  createSportsTurfTexture,
  createWaterTexture,
  createWaterNormalTexture,
  createRoadTexture,
  createFootpathTexture,
  createBoundaryWallTexture,
  createRoadPBRMaps,
  createFootpathPBRMaps,
  createBoundaryWallPBRMaps,
  createGroundPBRMaps,
  createTurfPBRMaps,
  createRoofPBRMaps,
  createFacadePBRMaps,
  createLabelSprite,
  createPlayerNametag,
  setTextureAnisotropy,
} from './textures.js';
import { batchGroupMeshes } from './meshBatcher.js';
import {
  createBrimsFountain,
  createBrimsEntrance,
  createGate1,
  createGate2,
  createPolytechnicFrontage,
  createScooter,
} from './landmarks.js';
import { createCanteenAndCafe, createCoffeeCupMesh } from './bistroLandmarks.js';
import { createStationeryShop } from './stationeryShop.js';
import { createPolytechnicInteriorSystem } from './polytechnicInterior.js';
import { createAvatar, applyAvatarSeed, setAvatarSeatedPose } from './avatar.js';
import { createMultiplayerManager } from './multiplayer.js';
import { createMiniGamesManager } from './miniGames.js';
import { createMobileControls } from './mobileControls.js';
import { createGraphicsSettingsController, loadSavedGraphicsConfig } from './graphicsSettings.js';
import { createMinimapSystem } from './minimap.js';
import { createCampusPathfinder } from './pathfinding.js';
import { createQuestManager } from './quests.js';
import { createPhotoMode } from './photoMode.js';
import { createFirstPersonHands } from './firstPersonHands.js';
import { createCourtyardPlaza, createCreekHorizonPolish } from './environmentPolish.js';
import { createDeepRiverMaterial, buildShorelineEmbankment } from './riverWater.js';
import { createGate1RightGarden } from './gardenPolish.js';
import { createPolyCourtyardReplica } from './polyCourtyardReplica.js';
import { createSportsComplexReplica } from './sportsComplexReplica.js';
import { createTrailerCamera } from './utils/trailerCamera.js';
import {
  getLocalCacheSummary,
  clearAllLocalAssets,
} from './assetCache.js';
import { flushPendingTexturesToCache } from './textureCache.js';

// Campus center (Jnanadweepa, Thane West)
const ORIGIN = { lat: 19.1897, lon: 72.9805 };
const METERS_PER_DEG_LAT = 110540;
const METERS_PER_DEG_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const ROAD_CLIP_RADIUS = 380;
const BAY_WIDTH = 3.2;
const FLOOR_HEIGHT = 3.5;

function lonLatToMeters(lon, lat) {
  return {
    x: (lon - ORIGIN.lon) * METERS_PER_DEG_LON,
    y: (lat - ORIGIN.lat) * METERS_PER_DEG_LAT,
  };
}

function createRng(seed = 2026) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function isGate2Named(props, id) {
  if (LANDMARK_OVERRIDES.gate2OsmId && id === LANDMARK_OVERRIDES.gate2OsmId) {
    return true;
  }
  const combined = `${props.name || ''} ${props.alt_name || ''} ${props['name:en'] || ''}`.trim();
  return /gate\s*([-–—#]|no\.?)?\s*2\b/i.test(combined);
}

// --- Scene, Camera, Renderer ---
const scene = new THREE.Scene();
const linearFog = new THREE.Fog(0xdbeafe, 240, 720);
const nightFogExp2 = new THREE.FogExp2(0x05080f, 0.0155);
scene.fog = linearFog;
let skylineLightsMatRef = null;

const camera = new THREE.PerspectiveCamera(
  55,
  window.innerWidth / window.innerHeight,
  0.65,
  1250
);
camera.position.set(140, 140, 180);

const DEBUG_MODE =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('debug');
if (typeof document !== 'undefined') {
  document.body.classList.toggle('debug-mode', DEBUG_MODE);
}

const audio = createAudioEngine();

const isMobileDevice =
  typeof window !== 'undefined' &&
  (Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));

function createSafeWebGLRenderer() {
  const attempts = [
    { antialias: true, powerPreference: 'high-performance', stencil: false, alpha: false },
    { antialias: false, powerPreference: 'default', stencil: false, alpha: false },
    {
      antialias: false,
      powerPreference: 'default',
      stencil: false,
      alpha: false,
      failIfMajorPerformanceCaveat: false,
    },
  ];
  let lastErr = null;
  for (const opts of attempts) {
    try {
      return new THREE.WebGLRenderer(opts);
    } catch (err) {
      lastErr = err;
      console.warn('WebGLRenderer attempt failed:', opts, err);
    }
  }
  throw new Error(
    `Error creating WebGL context: ${lastErr?.message || 'WebGL is unavailable on this browser or GPU.'}`
  );
}

let activeGraphics = loadSavedGraphicsConfig(isMobileDevice, window.devicePixelRatio || 1);
const renderer = createSafeWebGLRenderer();
let postPipeline = null;
let surroundingArchSystem = null;
let puddlesSystem = null;
let trafficSystem = null;
let weatherSystem = null;
const surroundingBuildingSpecs = [];
const maxDeviceAniso = renderer.capabilities.getMaxAnisotropy?.() || 4;
let currentAnisotropy = Math.min(
  activeGraphics.preset === 'high' || activeGraphics.preset === 'ultra'
    ? 8
    : activeGraphics.preset === 'low'
      ? 2
      : 4,
  maxDeviceAniso
);
setTextureAnisotropy(currentAnisotropy);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(activeGraphics.resolutionScale);
renderer.shadowMap.enabled = activeGraphics.shadowMode !== 'off';
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enableRotate = false;
controls.maxPolarAngle = 1.65;
controls.minDistance = 4;
controls.maxDistance = 420;
let cameraUnderStructure = false;
let exteriorCameraDistance = 12;
let paused = false;
let gameHasFocus = false;
let modalOpen = true;
let suppressPauseOnUnlock = false;
let mobileControls = null;
let pendingMouseDeltaX = 0;
let pendingMouseDeltaY = 0;
let firstPersonMode = false;
let fpYaw = 0;
let fpPitch = 0;
let fpLookDeltaX = 0;
let fpLookDeltaY = 0;
let fpCamBob = { camY: 0, camRoll: 0, camPitch: 0 };
const fpDirScratch = new THREE.Vector3();
const fpRightScratch = new THREE.Vector3();
const fpHands = createFirstPersonHands({
  fov: camera.fov,
  aspect: window.innerWidth / Math.max(1, window.innerHeight),
});
const fpToggleEl = document.getElementById('settingFirstPerson');
const pauseMenuEl = document.getElementById('pauseMenu');
const pauseStatusEl = document.getElementById('pauseStatus');
const resumeButtonEl = document.getElementById('resumeButton');
const editAvatarButtonEl = document.getElementById('editAvatarButton');
const cacheStatusTextEl = document.getElementById('cacheStatusText');
const cacheRedownloadBtnEl = document.getElementById('cacheRedownloadBtn');
const cacheClearBtnEl = document.getElementById('cacheClearBtn');

async function refreshCacheStatusUI() {
  if (!cacheStatusTextEl) return;
  try {
    const summary = await getLocalCacheSummary();
    cacheStatusTextEl.textContent = summary.text;
  } catch {
    cacheStatusTextEl.textContent = 'Local cache unavailable';
  }
}

cacheClearBtnEl?.addEventListener('click', async () => {
  cacheClearBtnEl.disabled = true;
  if (cacheRedownloadBtnEl) cacheRedownloadBtnEl.disabled = true;
  if (cacheStatusTextEl) cacheStatusTextEl.textContent = 'Clearing local cache...';
  try {
    await clearAllLocalAssets();
  } finally {
    cacheClearBtnEl.disabled = false;
    if (cacheRedownloadBtnEl) cacheRedownloadBtnEl.disabled = false;
    await refreshCacheStatusUI();
  }
});

cacheRedownloadBtnEl?.addEventListener('click', async () => {
  cacheRedownloadBtnEl.disabled = true;
  if (cacheClearBtnEl) cacheClearBtnEl.disabled = true;
  if (cacheStatusTextEl) cacheStatusTextEl.textContent = 'Clearing cache & reloading...';
  try {
    await clearAllLocalAssets();
  } finally {
    window.location.reload();
  }
});

function clearMovementKeys() {
  for (const code of Object.keys(keys)) keys[code] = false;
}

function releasePointerWithoutPause() {
  if (document.pointerLockElement === renderer.domElement) {
    suppressPauseOnUnlock = true;
    document.exitPointerLock();
  }
}

function requestMouseCapture() {
  if (modalOpen) return;
  gameHasFocus = true;
  try {
    const request = renderer.domElement.requestPointerLock();
    if (request && typeof request.catch === 'function') {
      request.catch((error) => {
        console.warn('Pointer lock request failed:', error);
        pauseStatusEl.textContent = 'Mouse capture failed. Click Resume to retry.';
      });
    }
  } catch (error) {
    console.warn('Pointer lock request failed:', error);
    pauseStatusEl.textContent = 'Mouse capture failed. Click Resume to retry.';
  }
}

function pauseGame() {
  if (paused || modalOpen) return;
  paused = true;
  clearMovementKeys();
  mobileControls?.reset();
  pendingMouseDeltaX = 0;
  pendingMouseDeltaY = 0;
  document.body.classList.remove('playing');
  pauseMenuEl.classList.add('visible');
  pauseMenuEl.setAttribute('aria-hidden', 'false');
  pauseStatusEl.textContent = isMobileDevice
    ? 'Adjust graphics or tap Resume to continue.'
    : 'Click Resume to capture the mouse and continue.';
  refreshCacheStatusUI();
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  }
}

function resumeGame() {
  paused = false;
  pauseMenuEl.classList.remove('visible');
  pauseMenuEl.setAttribute('aria-hidden', 'true');
  if (!isMobileDevice) requestMouseCapture();
}

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.pointerType && event.pointerType !== 'mouse') return;
  if (modalOpen) return;
  if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
    document.activeElement.blur();
  }
  if (!paused && document.pointerLockElement !== renderer.domElement) {
    requestMouseCapture();
  }
});

document.addEventListener('mousemove', (event) => {
  if (paused || document.pointerLockElement !== renderer.domElement) return;
  pendingMouseDeltaX += event.movementX || 0;
  pendingMouseDeltaY += event.movementY || 0;
});

renderer.domElement.addEventListener(
  'wheel',
  (event) => {
    if (paused) return;
    event.preventDefault();
    adjustCameraDistance(Math.exp(event.deltaY * 0.001));
  },
  { passive: false }
);

document.addEventListener('pointerlockchange', () => {
  const isLocked = document.pointerLockElement === renderer.domElement;
  controls.enabled = !isLocked && !firstPersonMode;
  document.body.classList.toggle('playing', isLocked);
  if (isLocked) {
    paused = false;
    pauseMenuEl.classList.remove('visible');
    pauseMenuEl.setAttribute('aria-hidden', 'true');
    pauseStatusEl.textContent = 'Mouse captured.';
    pendingMouseDeltaX = 0;
    pendingMouseDeltaY = 0;
  } else {
    pendingMouseDeltaX = 0;
    pendingMouseDeltaY = 0;
    const shouldSuppress = suppressPauseOnUnlock;
    suppressPauseOnUnlock = false;
    if (!shouldSuppress && gameHasFocus && !paused && !modalOpen && !multiplayer.isChatFocused()) {
      pauseGame();
    }
  }
});

document.addEventListener('pointerlockerror', () => {
  pauseStatusEl.textContent = 'Mouse capture failed. Click Resume to retry.';
});

resumeButtonEl.addEventListener('click', resumeGame);

// --- Atmospheric Sky Dome & IBL Environment ---
const skyUniforms = {
  topColor: { value: new THREE.Color(0x1d4ed8) },
  midColor: { value: new THREE.Color(0x60a5fa) },
  horizonColor: { value: new THREE.Color(0xfff0d4) },
  sunDir: { value: new THREE.Vector3(230, 145, 130).normalize() },
  sunHaloColor: { value: new THREE.Color(0xffd7a3) },
  sunHaloPower: { value: 14.0 },
  sunDiscSize: { value: 0.9985 },
  sunDiscColor: { value: new THREE.Color(0xfff9eb) },
  cloudColor: { value: new THREE.Color(0xfff7ed) },
  cloudOpacity: { value: 0.34 },
  starIntensity: { value: 0.0 },
  uCloudSteps: { value: activeGraphics.cloudDetail },
  time: { value: 0.0 },
};

const skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1100, 40, 28),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunHaloColor;
        uniform float sunHaloPower;
        uniform float sunDiscSize;
        uniform vec3 sunDiscColor;
        uniform vec3 cloudColor;
        uniform float cloudOpacity;
        uniform float starIntensity;
        uniform float uCloudSteps;
        uniform float time;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            if (float(i) >= uCloudSteps) break;
            v += a * noise2(p);
            p = p * 2.05 + vec2(13.1, 7.7);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);

          vec3 lowSky = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          vec3 col = mix(lowSky, topColor, pow(smoothstep(0.14, 0.96, h), 0.78));

          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          float halo = pow(sunDot, sunHaloPower);
          float horizonBand = sunDot * sunDot * max(0.0, 1.0 - h * 3.2);
          col += sunHaloColor * (halo * 0.68 + horizonBand * 0.24);

          float horizonMask = smoothstep(-0.04, 0.06, dir.y);
          float disc = smoothstep(sunDiscSize, sunDiscSize + 0.0009, sunDot) * horizonMask;
          col = mix(col, sunDiscColor, disc);

          if (dir.y > 0.02 && cloudOpacity > 0.01) {
            vec2 cloudUv = dir.xz / (dir.y + 0.22) * 1.15 + vec2(time * 0.0055, time * 0.0022);
            float n = fbm(cloudUv);
            float c = smoothstep(0.46, 0.82, n);
            if (c > 0.005) {
              float cloudRim = smoothstep(0.46, 0.72, n) * (1.0 - smoothstep(0.68, 0.92, n));
              float cloudFade = smoothstep(0.02, 0.22, dir.y);
              vec3 cloudBase = mix(midColor * 0.82, cloudColor, 0.68);
              vec3 tintedCloud = mix(cloudBase, sunHaloColor, clamp(halo * 0.52 + cloudRim * 0.34 + horizonBand * 0.3, 0.0, 0.85));
              col = mix(col, tintedCloud, c * cloudOpacity * cloudFade);
            }
          }

          if (starIntensity > 0.005 && dir.y > 0.04) {
            vec3 cell = floor(dir * 260.0);
            float starRand = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            float twinkle = 0.68 + 0.32 * sin(time * 2.2 + starRand * 40.0);
            float star = step(0.9966, starRand) * twinkle * smoothstep(0.04, 0.26, dir.y);
            col += vec3(0.92, 0.96, 1.0) * star * starIntensity * 1.35;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
scene.add(skyMesh);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
const envSkyUniforms = {
  topColor: { value: new THREE.Color() },
  midColor: { value: new THREE.Color() },
  horizonColor: { value: new THREE.Color() },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  sunHaloColor: { value: new THREE.Color() },
  sunHaloPower: { value: 14.0 },
};
const envScene = new THREE.Scene();
envScene.add(
  new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: envSkyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunHaloColor;
        uniform float sunHaloPower;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 lowSky = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          vec3 col = mix(lowSky, topColor, pow(smoothstep(0.14, 0.96, h), 0.78));
          float halo = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), sunHaloPower);
          col += sunHaloColor * halo * 0.65;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  )
);
const presetEnvMaps = [];
function getPresetEnvMap(idx) {
  if (!presetEnvMaps[idx]) {
    try {
      const p = TIME_PRESETS[idx];
      envSkyUniforms.topColor.value.setHex(p.skyTop);
      envSkyUniforms.midColor.value.setHex(p.skyMid);
      envSkyUniforms.horizonColor.value.setHex(p.skyHorizon);
      envSkyUniforms.sunDir.value.set(...p.sunPos).normalize();
      envSkyUniforms.sunHaloColor.value.setHex(p.sunHaloColor);
      envSkyUniforms.sunHaloPower.value = p.sunHaloPower;
      presetEnvMaps[idx] = pmremGenerator.fromScene(envScene, 0.04).texture;
    } catch (error) {
      console.warn('Environment reflection generation skipped:', error);
      presetEnvMaps[idx] = null;
    }
  }
  return presetEnvMaps[idx];
}

// --- Lighting ---
const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x5c6958, 0.85);
scene.add(hemiLight);

const initialShadowSize = activeGraphics.shadowMode === 'off' ? 1024 : Number(activeGraphics.shadowMode);
const sun = new THREE.DirectionalLight(0xffe8c2, 1.6);
sun.position.set(230, 145, 130);
sun.castShadow = activeGraphics.shadowMode !== 'off';
sun.shadow.mapSize.set(initialShadowSize, initialShadowSize);
sun.shadow.bias = -0.00035;
sun.shadow.normalBias = 0.045;
sun.shadow.radius = 2.6;
sun.shadow.camera.near = 25;
sun.shadow.camera.far = 760;
sun.shadow.camera.left = -215;
sun.shadow.camera.right = 215;
sun.shadow.camera.top = 215;
sun.shadow.camera.bottom = -215;
scene.add(sun);

const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.28);
fillLight.position.set(-230, 140, -130);
scene.add(fillLight);

// --- Base Textured Ground (PBR Normal + Roughness) ---
const groundPBR = createGroundPBRMaps();
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(2000, 2000),
  new THREE.MeshStandardMaterial({
    map: createGroundTexture(),
    normalMap: groundPBR.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: groundPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// --- Cached Architectural Materials (Paired PBR Normal + Glossy Glass Roughness) ---
const paletteNames = Object.keys(FACADE_PALETTES);
const defaultPaletteNames = paletteNames.filter((key) => key !== 'vpmPolytechnic');
const facadeMaterials = {};
const wallMatList = [];
const stdFacadePBR = createFacadePBRMaps(false);
const polyFacadePBR = createFacadePBRMaps(true);
const roofPBR = createRoofPBRMaps();

for (const key of paletteNames) {
  const pal = FACADE_PALETTES[key];
  const isPoly = key === 'vpmPolytechnic';
  const { map, emissiveMap } = isPoly
    ? createPolytechnicFacadeTextures(pal)
    : createFacadeTextures(pal);
  const fPBR = isPoly ? polyFacadePBR : stdFacadePBR;
  const wallMat = new THREE.MeshStandardMaterial({
    map,
    normalMap: fPBR.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: fPBR.roughnessMap,
    emissive: new THREE.Color(0xffe9be),
    emissiveMap,
    emissiveIntensity: 0.0,
    roughness: 1.0,
    metalness: 0.14,
    envMapIntensity: 0.9,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: createRoofTexture(pal.roof),
    normalMap: roofPBR.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.92,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.trim),
    roughness: 0.86,
    metalness: 0.02,
  });
  facadeMaterials[key] = { wallMat, roofMat, trimMat };
  wallMatList.push(wallMat);
}

const waterMat = createDeepRiverMaterial();
const turfPBR = createTurfPBRMaps(0.04, 0.04);
const turfMat = new THREE.MeshStandardMaterial({
  map: createTurfTexture(),
  normalMap: turfPBR.normalMap,
  normalScale: new THREE.Vector2(0.45, 0.45),
  roughness: 0.95,
  metalness: 0.0,
});
const sportsTurfPBR = createTurfPBRMaps(0.018, 0.018);
const sportsTurfMat = new THREE.MeshStandardMaterial({
  map: createSportsTurfTexture(),
  normalMap: sportsTurfPBR.normalMap,
  normalScale: new THREE.Vector2(0.5, 0.5),
  roughness: 0.92,
  metalness: 0.0,
});
const roadTex = createRoadTexture();
roadTex.wrapT = THREE.ClampToEdgeWrapping;
const roadPBR = createRoadPBRMaps();
const roadMat = new THREE.MeshStandardMaterial({
  map: roadTex,
  normalMap: roadPBR.normalMap,
  normalScale: new THREE.Vector2(0.2, 0.2),
  roughnessMap: roadPBR.roughnessMap,
  roughness: 1.0,
  metalness: 0.03,
  envMapIntensity: 0.3,
});
const footpathTex = createFootpathTexture();
footpathTex.wrapT = THREE.ClampToEdgeWrapping;
const footpathPBR = createFootpathPBRMaps();
const footpathMat = new THREE.MeshStandardMaterial({
  map: footpathTex,
  normalMap: footpathPBR.normalMap,
  normalScale: new THREE.Vector2(1.05, 1.05),
  roughnessMap: footpathPBR.roughnessMap,
  roughness: 1.0,
  metalness: 0.02,
});
const roadCurbMat = new THREE.MeshStandardMaterial({
  color: 0x9e9e99,
  roughness: 0.92,
});
const footpathCurbMat = new THREE.MeshStandardMaterial({
  color: 0xd6cbb8,
  roughness: 0.88,
});
const lampBulbMat = new THREE.MeshStandardMaterial({
  color: 0xfffbeb,
  emissive: new THREE.Color(0xfde68a),
  emissiveIntensity: 0.1,
  roughness: 0.3,
});
function createGlowHaloMaterial(initialColor = 0xffb347) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(initialColor) },
      uOpacity: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPosition = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;

        vec3 transformedNormal = normal;
        #ifdef USE_INSTANCING
          mat3 m = mat3(instanceMatrix);
          transformedNormal /= vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
          transformedNormal = m * transformedNormal;
        #endif
        vNormal = normalize(normalMatrix * transformedNormal);
        vViewDir = normalize(-mvPosition.xyz);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndotv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float glow = (pow(ndotv, 5.8) * 0.9 + pow(ndotv, 2.4) * 0.32) * uOpacity;
        gl_FragColor = vec4(uColor * glow, glow);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
}
const lampHaloMat = createGlowHaloMaterial(0xffb866);
const sportsHaloMat = createGlowHaloMaterial(0xffc36a);
function createGroundLightPoolTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 224, 170, 0.95)');
  g.addColorStop(0.28, 'rgba(255, 190, 108, 0.58)');
  g.addColorStop(0.62, 'rgba(255, 150, 68, 0.2)');
  g.addColorStop(1.0, 'rgba(255, 120, 40, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const lampPoolTex = createGroundLightPoolTexture();
const lampPoolMat = new THREE.MeshBasicMaterial({
  map: lampPoolTex,
  color: new THREE.Color(0xffb866),
  transparent: true,
  opacity: 0.0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const lampConeMat = new THREE.ShaderMaterial({
  uniforms: {
    uColor: { value: new THREE.Color(0xffb866) },
    uOpacity: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      vUv = uv;
      vec4 mvPos = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        mvPos = instanceMatrix * mvPos;
      #endif
      mvPos = modelViewMatrix * mvPos;
      gl_Position = projectionMatrix * mvPos;
      vec3 n = normal;
      #ifdef USE_INSTANCING
        mat3 m = mat3(instanceMatrix);
        n = m * n;
      #endif
      vNormal = normalize(normalMatrix * n);
      vViewDir = normalize(-mvPos.xyz);
    }
  `,
  fragmentShader: `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      float edge = abs(dot(normalize(vNormal), normalize(vViewDir)));
      float vert = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.88, vUv.y) * (0.28 + 0.72 * vUv.y);
      float a = pow(edge, 1.35) * vert * uOpacity;
      gl_FragColor = vec4(uColor * a, a);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
let lampHaloInst = null;
let lampPoolInst = null;
let lampConeInst = null;
const sanctuaryPoolMeshes = [];
const playerMoonRim = new THREE.PointLight(0x8ab4ff, 0, 7.5, 1.6);
scene.add(playerMoonRim);

// --- Multiplayer Pooled Torch Lighting (Real PBR SpotLights blend cleanly with streetlamps!) ---
function createTorchConeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, 'rgba(255, 245, 214, 0.52)');
  g.addColorStop(0.35, 'rgba(255, 232, 185, 0.22)');
  g.addColorStop(0.8, 'rgba(255, 224, 170, 0.05)');
  g.addColorStop(1.0, 'rgba(255, 220, 160, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const torchBeamConeMat = new THREE.MeshBasicMaterial({
  map: createTorchConeTexture(),
  color: 0xfff1cf,
  transparent: true,
  opacity: 0.0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const torchPoolMat = new THREE.MeshBasicMaterial({
  map: lampPoolTex,
  color: new THREE.Color(0xfff1d4),
  transparent: true,
  opacity: 0.0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const MAX_TORCH_LIGHTS = isMobileDevice ? 2 : 4;
const torchPoolSlots = [];
for (let i = 0; i < MAX_TORCH_LIGHTS; i++) {
  const spot = new THREE.SpotLight(0xfff0d2, 0, 32, Math.PI / 4.2, 0.78, 1.45);
  spot.castShadow = false;
  scene.add(spot);
  scene.add(spot.target);
  const groundPool = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 13.5), torchPoolMat);
  groundPool.rotation.x = -Math.PI / 2;
  groundPool.visible = false;
  scene.add(groundPool);
  torchPoolSlots.push({ spot, groundPool });
}
const torchHoldersScratch = [];
const torchCamDirScratch = new THREE.Vector3();
const torchRayOrigin = new THREE.Vector3();
const torchRayDir = new THREE.Vector3();
let smoothTorchYaw = 0;
let smoothTorchPitch = -0.14;
let torchAimInitialized = false;

function updateTorchLighting(dt, nightFactor, rainIntensity = 0) {
  const darkBoost = Math.max(nightFactor, rainIntensity * 0.45);
  const spotPower = THREE.MathUtils.lerp(18, 96, darkBoost);
  const coneOp = THREE.MathUtils.lerp(0.06, 0.34, darkBoost);
  const poolBaseOp = THREE.MathUtils.lerp(0.04, 0.28, darkBoost);
  torchBeamConeMat.opacity = coneOp;

  torchHoldersScratch.length = 0;
  if (currentHeldItemId === 'torch') {
    // Aim torch smoothly where the player's mouse/camera is looking!
    camera.getWorldDirection(torchCamDirScratch);
    const camYaw = Math.atan2(torchCamDirScratch.x, torchCamDirScratch.z);
    const targetPitch = THREE.MathUtils.clamp(
      Math.asin(THREE.MathUtils.clamp(torchCamDirScratch.y, -0.85, 0.72)),
      -0.58,
      0.44
    );

    if (!torchAimInitialized) {
      smoothTorchYaw = camYaw;
      smoothTorchPitch = targetPitch;
      torchAimInitialized = true;
    } else {
      let dYaw = camYaw - smoothTorchYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const k = 1 - Math.exp(-14 * dt);
      smoothTorchYaw += dYaw * k;
      smoothTorchPitch = THREE.MathUtils.lerp(smoothTorchPitch, targetPitch, k);
    }

    // Rotate avatar body gently if the player sweeps the torch wide past shoulder comfort (~40°)
    if (!paused && !modalOpen && !seatedAt && !freeCamMode) {
      let bodyDiff = smoothTorchYaw - player.rotation.y;
      while (bodyDiff > Math.PI) bodyDiff -= Math.PI * 2;
      while (bodyDiff < -Math.PI) bodyDiff += Math.PI * 2;
      if (!isLocalMoving && Math.abs(bodyDiff) > 0.65) {
        const turnStep = (Math.abs(bodyDiff) - 0.65) * Math.sign(bodyDiff) * (1 - Math.exp(-10 * dt));
        player.rotation.y += turnStep;
        bodyDiff -= turnStep;
      }
      if (emoteTimer <= 0 && player.userData.rightArm) {
        const arm = player.userData.rightArm;
        arm.rotation.order = 'YXZ';
        // Clamp local shoulder twist so arm never clips into torso
        arm.rotation.y = THREE.MathUtils.clamp(bodyDiff, -0.95, 0.95);
        // -PI/2 maps hanging arm (-Y) to horizontal forward (+Z); -pitch tilts up when pitch > 0
        arm.rotation.x = -Math.PI / 2 - smoothTorchPitch;
      }
      const armWorldYaw = player.rotation.y + THREE.MathUtils.clamp(bodyDiff, -0.95, 0.95);
      torchHoldersScratch.push({
        avatar: player,
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        yaw: armWorldYaw,
        pitch: smoothTorchPitch,
        distSq: 0,
      });
    } else {
      if (emoteTimer <= 0 && player.userData.rightArm) {
        const arm = player.userData.rightArm;
        arm.rotation.order = 'YXZ';
        arm.rotation.y = 0;
        arm.rotation.x = -Math.PI / 2 + 0.14;
      }
      torchHoldersScratch.push({
        avatar: player,
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        yaw: player.rotation.y,
        pitch: -0.14,
        distSq: 0,
      });
    }
  } else {
    torchAimInitialized = false;
    if (player.userData.rightArm && player.userData.rightArm.rotation.y !== 0 && emoteTimer <= 0) {
      player.userData.rightArm.rotation.y = 0;
    }
  }

  const remotes = multiplayer?.getRemotePlayers?.();
  if (remotes) {
    for (const rp of remotes.values()) {
      if (rp.heldItem !== 'torch') continue;
      if (rp.avatar?.userData?.rightArm) {
        rp.avatar.userData.rightArm.rotation.order = 'YXZ';
        rp.avatar.userData.rightArm.rotation.y = 0;
        rp.avatar.userData.rightArm.rotation.x = -Math.PI / 2 + 0.14; // natural -8° forward carry
      }
      const dx = rp.avatar.position.x - player.position.x;
      const dz = rp.avatar.position.z - player.position.z;
      torchHoldersScratch.push({
        avatar: rp.avatar,
        x: rp.avatar.position.x,
        y: rp.avatar.position.y,
        z: rp.avatar.position.z,
        yaw: rp.avatar.rotation.y,
        pitch: -0.14,
        distSq: dx * dx + dz * dz,
      });
    }
  }
  if (torchHoldersScratch.length > 1) {
    torchHoldersScratch.sort((a, b) => a.distSq - b.distSq);
  }

  for (let i = 0; i < torchPoolSlots.length; i++) {
    const slot = torchPoolSlots[i];
    const h = torchHoldersScratch[i];
    if (!h) {
      slot.spot.intensity = 0;
      slot.groundPool.visible = false;
      continue;
    }
    const cosP = Math.cos(h.pitch);
    const sinP = Math.sin(h.pitch);
    const sinY = Math.sin(h.yaw);
    const cosY = Math.cos(h.yaw);
    torchRayDir.set(sinY * cosP, sinP, cosY * cosP);

    // Exact world muzzle position slightly right & forward of torso (or camera-aligned in First-Person!)
    const rightX = cosY * (firstPersonMode ? 0.2 : 0.28);
    const rightZ = -sinY * (firstPersonMode ? 0.2 : 0.28);
    if (firstPersonMode && i === 0 && h.avatar === player) {
      const eyeY = h.y + (seatedAt ? 1.22 : 1.62) + fpCamBob.camY;
      torchRayOrigin.set(
        h.x + rightX + torchRayDir.x * 0.42,
        eyeY - 0.14 + torchRayDir.y * 0.42,
        h.z + rightZ + torchRayDir.z * 0.42
      );
    } else {
      torchRayOrigin.set(
        h.x + rightX + torchRayDir.x * 0.62,
        h.y + 1.24 + torchRayDir.y * 0.62,
        h.z + rightZ + torchRayDir.z * 0.62
      );
    }

    slot.spot.position.copy(torchRayOrigin);
    slot.spot.target.position.copy(torchRayOrigin).addScaledVector(torchRayDir, 10.0);
    slot.spot.target.updateMatrixWorld();
    slot.spot.intensity = spotPower;

    // Place subtle ground illumination pool at exact ray-ground intersection (fades when shining upward!)
    if (torchRayDir.y < -0.04) {
      const groundY = h.y + 0.115;
      const tHit = THREE.MathUtils.clamp((groundY - torchRayOrigin.y) / torchRayDir.y, 1.5, 16.0);
      slot.groundPool.position.set(
        torchRayOrigin.x + torchRayDir.x * tHit,
        groundY,
        torchRayOrigin.z + torchRayDir.z * tHit
      );
      const downFade = THREE.MathUtils.clamp((-torchRayDir.y - 0.04) * 3.8, 0, 1);
      torchPoolMat.opacity = poolBaseOp * (0.45 + 0.55 * downFade);
      slot.groundPool.visible = torchPoolMat.opacity > 0.015;
    } else {
      slot.groundPool.visible = false;
    }
  }
}
const foliageGroups = [];
const sportsHaloMeshes = [];
const campusLampLights = [];
const sportsFloodlightMat = new THREE.MeshStandardMaterial({
  color: 0xfff7e6,
  emissive: new THREE.Color(0xffc36a),
  emissiveIntensity: 0.05,
  roughness: 0.35,
});
const sportsFieldLights = [];
const boundaryWallBaseTex = createBoundaryWallTexture();
const boundaryWallPBR = createBoundaryWallPBRMaps();
const boundaryWallMat = new THREE.MeshStandardMaterial({
  map: boundaryWallBaseTex,
  normalMap: boundaryWallPBR.normalMap,
  normalScale: new THREE.Vector2(0.85, 0.85),
  roughnessMap: boundaryWallPBR.roughnessMap,
  roughness: 1.0,
});
const boundaryPillarMat = new THREE.MeshStandardMaterial({ color: 0xcdc4b2, roughness: 0.88 });
const boundaryCapMat = new THREE.MeshStandardMaterial({ color: 0x9c9588, roughness: 0.85 });
const boundaryFenceMat = new THREE.MeshStandardMaterial({
  color: 0x262c34,
  metalness: 0.5,
  roughness: 0.55,
});

// --- Meter-Accurate Architectural UV Generator ---
const ArchitecturalUVGenerator = {
  generateTopUV(geometry, vertices, indexA, indexB, indexC) {
    const scale = 0.07;
    return [
      new THREE.Vector2(vertices[indexA * 3] * scale, vertices[indexA * 3 + 1] * scale),
      new THREE.Vector2(vertices[indexB * 3] * scale, vertices[indexB * 3 + 1] * scale),
      new THREE.Vector2(vertices[indexC * 3] * scale, vertices[indexC * 3 + 1] * scale),
    ];
  },
  generateSideWallUV(geometry, vertices, indexA, indexB, indexC, indexD) {
    const ax = vertices[indexA * 3], ay = vertices[indexA * 3 + 1], az = vertices[indexA * 3 + 2];
    const bx = vertices[indexB * 3], by = vertices[indexB * 3 + 1], bz = vertices[indexB * 3 + 2];
    const cx = vertices[indexC * 3], cy = vertices[indexC * 3 + 1], cz = vertices[indexC * 3 + 2];
    const dx = vertices[indexD * 3], dy = vertices[indexD * 3 + 1], dz = vertices[indexD * 3 + 2];

    let ex = bx - ax, ey = by - ay;
    let len = Math.hypot(ex, ey);
    if (len < 1e-5) {
      ex = cx - ax;
      ey = cy - ay;
      len = Math.hypot(ex, ey) || 1;
    }
    const ux = ex / len, uy = ey / len;
    const projU = (x, y) => ((x - ax) * ux + (y - ay) * uy) / BAY_WIDTH;

    return [
      new THREE.Vector2(projU(ax, ay), az / FLOOR_HEIGHT),
      new THREE.Vector2(projU(bx, by), bz / FLOOR_HEIGHT),
      new THREE.Vector2(projU(cx, cy), cz / FLOOR_HEIGHT),
      new THREE.Vector2(projU(dx, dy), dz / FLOOR_HEIGHT),
    ];
  },
};

// --- Spatial Stores ---
const buildingColliders = [];
const clickableBuildings = [];
const buildingLabelSprites = [];
const buildingFootprints = []; // { id, name, outer, minX, maxX, minZ, maxZ, cx, cz, diag }
let brimsGroundSplitFootprints = null;
const interiorFloorAreas = [];
const computerLabSeats = [];
const waterFootprints = [];
const greenFootprints = [];
const roadSegments = [];
const compoundWallSegments = [];
const circleObstacles = [];
const landmarkClearZones = [];
const teleportPoints = {};
const boundaryWallsGroup = new THREE.Group();
scene.add(boundaryWallsGroup);

function ringToWorldXZ(ring) {
  return ring.map(([lon, lat]) => {
    const m = lonLatToMeters(lon, lat);
    return { x: m.x, z: -m.y };
  });
}

function makeFootprintRecord(rings, meta = {}) {
  const outer = ringToWorldXZ(rings[0]);
  const holes = rings.slice(1).map((ring) => ringToWorldXZ(ring));
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let sx = 0, sz = 0;
  for (const p of outer) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    sx += p.x;
    sz += p.z;
  }
  return {
    ...meta,
    outer,
    holes,
    minX,
    maxX,
    minZ,
    maxZ,
    cx: sx / outer.length,
    cz: sz / outer.length,
    diag: Math.hypot(maxX - minX, maxZ - minZ),
  };
}

function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x, zi = ring[i].z;
    const xj = ring[j].x, zj = ring[j].z;
    const hit =
      (zi > z) !== (zj > z) &&
      x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function distPointToSeg(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function pointInAnyFootprint(x, z, list, pad = 0) {
  for (const fp of list) {
    if (
      x < fp.minX - pad || x > fp.maxX + pad ||
      z < fp.minZ - pad || z > fp.maxZ + pad
    ) continue;
    const inOuter = pointInRing(x, z, fp.outer);
    const inHole = fp.holes && fp.holes.some((hole) => pointInRing(x, z, hole));
    if (inOuter && !inHole) return true;

    if (pad > 0) {
      for (let i = 0; i < fp.outer.length - 1; i++) {
        const a = fp.outer[i], b = fp.outer[i + 1];
        if (distPointToSeg(x, z, a.x, a.z, b.x, b.z) < pad) return true;
      }
      if (fp.holes) {
        for (const hole of fp.holes) {
          for (let i = 0; i < hole.length - 1; i++) {
            const a = hole[i], b = hole[i + 1];
            if (distPointToSeg(x, z, a.x, a.z, b.x, b.z) < pad) return true;
          }
        }
      }
    }
  }
  return false;
}

function isNearAnyRoad(x, z, margin = 3.2) {
  for (const r of roadSegments) {
    if (
      x < Math.min(r.ax, r.bx) - margin - r.width ||
      x > Math.max(r.ax, r.bx) + margin + r.width ||
      z < Math.min(r.az, r.bz) - margin - r.width ||
      z > Math.max(r.az, r.bz) + margin + r.width
    ) continue;
    if (distPointToSeg(x, z, r.ax, r.az, r.bx, r.bz) < r.width * 0.5 + margin) return true;
  }
  return false;
}

function isNearAnyWall(x, z, margin = 2.8) {
  for (const w of compoundWallSegments) {
    if (distPointToSeg(x, z, w.ax, w.az, w.bx, w.bz) < margin) return true;
  }
  return false;
}

function isInsideClearZone(x, z) {
  return landmarkClearZones.some((zObj) => Math.hypot(x - zObj.x, z - zObj.z) < zObj.r);
}

function getSortedOpeningRanges(length, openings) {
  const ranges = [];
  for (const op of openings) {
    const tCenter = 0.5 + ((op.sign ?? 1) * (op.u ?? 0)) / length;
    const halfGap = Math.min((op.width || 0) / (2 * length), 0.48);
    const s = Math.max(0.01, tCenter - halfGap);
    const e = Math.min(0.99, tCenter + halfGap);
    if (e > s + 0.005) ranges.push([s, e]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  return ranges;
}

function registerPolygonCollider(rings, opening = null, heightRange = null) {
  const worldRings = rings.map((ring) => ringToWorldXZ(ring));
  const segments = [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

  for (let ringIndex = 0; ringIndex < worldRings.length; ringIndex++) {
    const ring = worldRings[ringIndex];
    for (let i = 0; i < ring.length - 1; i++) {
      const ax = ring[i].x, az = ring[i].z;
      const bx = ring[i + 1].x, bz = ring[i + 1].z;
      minX = Math.min(minX, ax, bx);
      maxX = Math.max(maxX, ax, bx);
      minZ = Math.min(minZ, az, bz);
      maxZ = Math.max(maxZ, az, bz);

      if (opening && ringIndex === 0 && i === opening.edgeIndex) {
        const len = Math.hypot(bx - ax, bz - az);
        const addEdgeRanges = (openingsList, minY = null, maxY = null) => {
          const ranges = getSortedOpeningRanges(len, openingsList);
          const segs = [];
          let cursor = 0;
          for (const [rs, re] of ranges) {
            if (rs > cursor + 0.002) {
              segs.push({
                ax: ax + (bx - ax) * cursor,
                az: az + (bz - az) * cursor,
                bx: ax + (bx - ax) * rs,
                bz: az + (bz - az) * rs,
              });
            }
            cursor = re;
          }
          if (cursor < 0.998) {
            segs.push({
              ax: ax + (bx - ax) * cursor,
              az: az + (bz - az) * cursor,
              bx,
              bz,
            });
          }
          if (minY != null) {
            buildingColliders.push({
              minX: Math.min(ax, bx),
              maxX: Math.max(ax, bx),
              minZ: Math.min(az, bz),
              maxZ: Math.max(az, bz),
              minY,
              maxY,
              segments: segs,
            });
          } else {
            segments.push(...segs);
          }
        };

        if (opening.balconyOpenings && opening.balconyOpenings.length > 0) {
          // Ground floor collider (main entrance gap at u=0)
          addEdgeRanges([{ u: 0, width: opening.width, sign: 1 }], 0, FLOOR_HEIGHT - 0.15);
          // 1st & 2nd floor balcony wall colliders (with open doorway gaps!)
          const bOps = opening.balconyOpenings.map((d) => ({ ...d, sign: opening.uSign ?? 1 }));
          addEdgeRanges(bOps, FLOOR_HEIGHT, FLOOR_HEIGHT * 2 - 0.15);
          addEdgeRanges(bOps, FLOOR_HEIGHT * 2, FLOOR_HEIGHT * 3 - 0.15);
        } else {
          addEdgeRanges([{ u: 0, width: opening.width, sign: 1 }]);
        }
      } else {
        segments.push({ ax, az, bx, bz });
      }
    }
  }
  const rec = { minX, maxX, minZ, maxZ, segments };
  if (heightRange) {
    rec.minY = heightRange.minY;
    rec.maxY = heightRange.maxY;
  }
  buildingColliders.push(rec);
}

function registerWallSegmentCollider(ax, az, bx, bz, halfThick = 0.3) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;
  const nx = (-dz / len) * halfThick;
  const nz = (dx / len) * halfThick;
  const pts = [
    { x: ax + nx, z: az + nz },
    { x: bx + nx, z: bz + nz },
    { x: bx - nx, z: bz - nz },
    { x: ax - nx, z: az - nz },
  ];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const segments = [];
  for (let i = 0; i < 4; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % 4];
    minX = Math.min(minX, p1.x, p2.x);
    maxX = Math.max(maxX, p1.x, p2.x);
    minZ = Math.min(minZ, p1.z, p2.z);
    maxZ = Math.max(maxZ, p1.z, p2.z);
    segments.push({ ax: p1.x, az: p1.z, bx: p2.x, bz: p2.z });
  }
  buildingColliders.push({ minX, maxX, minZ, maxZ, segments });
}

function registerGroupBoxColliders(group, boxes) {
  group.updateMatrixWorld(true);
  for (const { cx, cz, hw, hd, minY = null, maxY = null } of boxes) {
    const corners = [
      new THREE.Vector3(cx - hw, 0, cz - hd),
      new THREE.Vector3(cx + hw, 0, cz - hd),
      new THREE.Vector3(cx + hw, 0, cz + hd),
      new THREE.Vector3(cx - hw, 0, cz + hd),
    ].map((v) => v.applyMatrix4(group.matrixWorld));

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    const segments = [];
    for (let i = 0; i < 4; i++) {
      const a = corners[i], b = corners[(i + 1) % 4];
      minX = Math.min(minX, a.x, b.x);
      maxX = Math.max(maxX, a.x, b.x);
      minZ = Math.min(minZ, a.z, b.z);
      maxZ = Math.max(maxZ, a.z, b.z);
      segments.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
    }
    buildingColliders.push({ minX, maxX, minZ, maxZ, minY, maxY, segments });
  }
}

function resolveCollisions(pos, radius = 0.65) {
  for (let pass = 0; pass < 4; pass++) {
    for (const b of buildingColliders) {
      if (b.minY != null && (pos.y + 1.55 < b.minY || pos.y > b.maxY)) continue;
      if (
        pos.x + radius < b.minX || pos.x - radius > b.maxX ||
        pos.z + radius < b.minZ || pos.z - radius > b.maxZ
      ) continue;

      for (const s of b.segments) {
        const vx = s.bx - s.ax, vz = s.bz - s.az;
        const lenSq = vx * vx + vz * vz;
        if (lenSq < 1e-6) continue;
        const t = Math.max(
          0,
          Math.min(1, ((pos.x - s.ax) * vx + (pos.z - s.az) * vz) / lenSq)
        );
        const cx = s.ax + t * vx, cz = s.az + t * vz;
        const dx = pos.x - cx, dz = pos.z - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        }
      }
    }

    for (const c of circleObstacles) {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const minD = c.r + radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      }
    }
  }
}

// --- Walkable Expressive Campus Avatar (built in ./avatar.js) ---
const player = createAvatar({ castShadow: !isMobileDevice });
scene.add(player);
fpHands.setAvatarConfig(player.userData.avatarConfig);

// --- Geometry Helpers ---
function getPolygons(geometry) {
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function buildShape(rings) {
  const shape = new THREE.Shape();
  rings[0].forEach(([lon, lat], i) => {
    const { x, y } = lonLatToMeters(lon, lat);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  for (let h = 1; h < rings.length; h++) {
    const hole = new THREE.Path();
    rings[h].forEach(([lon, lat], i) => {
      const { x, y } = lonLatToMeters(lon, lat);
      if (i === 0) hole.moveTo(x, y);
      else hole.lineTo(x, y);
    });
    shape.holes.push(hole);
  }
  return shape;
}

let detectedSportsPitch = null;

function addSportsTurfMarkings(fp) {
  const markMat = new THREE.MeshBasicMaterial({
    color: 0xeef5df,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const points = fp.outer;
  let twiceArea = 0;
  let centroidX = 0;
  let centroidZ = 0;
  let meanX = 0;
  let meanZ = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const cross = p.x * q.z - q.x * p.z;
    twiceArea += cross;
    centroidX += (p.x + q.x) * cross;
    centroidZ += (p.z + q.z) * cross;
    meanX += p.x;
    meanZ += p.z;
  }
  const centerX = Math.abs(twiceArea) > 1e-6 ? centroidX / (3 * twiceArea) : fp.cx;
  const centerZ = Math.abs(twiceArea) > 1e-6 ? centroidZ / (3 * twiceArea) : fp.cz;
  meanX /= points.length;
  meanZ /= points.length;

  let varianceX = 0;
  let varianceZ = 0;
  let covarianceXZ = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dz = p.z - meanZ;
    varianceX += dx * dx;
    varianceZ += dz * dz;
    covarianceXZ += dx * dz;
  }
  const angle = 0.5 * Math.atan2(2 * covarianceXZ, varianceX - varianceZ);
  const axisX = Math.cos(angle);
  const axisZ = Math.sin(angle);
  const sideX = -axisZ;
  const sideZ = axisX;

  let minAlong = Infinity;
  let maxAlong = -Infinity;
  let minSide = Infinity;
  let maxSide = -Infinity;
  for (const p of points) {
    const dx = p.x - centerX;
    const dz = p.z - centerZ;
    const along = dx * axisX + dz * axisZ;
    const side = dx * sideX + dz * sideZ;
    minAlong = Math.min(minAlong, along);
    maxAlong = Math.max(maxAlong, along);
    minSide = Math.min(minSide, side);
    maxSide = Math.max(maxSide, side);
  }

  const aspectRatio = 1.6;
  let pitchLength = Math.min(maxAlong - minAlong - 4, (maxSide - minSide - 4) * aspectRatio);
  let pitchWidth = pitchLength / aspectRatio;
  const insidePitchBoundary = () => {
    const edges = [
      [[-pitchLength / 2, -pitchWidth / 2], [pitchLength / 2, -pitchWidth / 2], pitchLength],
      [[pitchLength / 2, -pitchWidth / 2], [pitchLength / 2, pitchWidth / 2], pitchWidth],
      [[pitchLength / 2, pitchWidth / 2], [-pitchLength / 2, pitchWidth / 2], pitchLength],
      [[-pitchLength / 2, pitchWidth / 2], [-pitchLength / 2, -pitchWidth / 2], pitchWidth],
    ];
    for (const [start, end, edgeLength] of edges) {
      const samples = Math.ceil(edgeLength / 1.25);
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const along = start[0] + (end[0] - start[0]) * t;
        const side = start[1] + (end[1] - start[1]) * t;
        const x = centerX + along * axisX + side * sideX;
        const z = centerZ + along * axisZ + side * sideZ;
        if (!pointInRing(x, z, points)) return false;
      }
    }
    return true;
  };
  while (pitchLength > 16 && !insidePitchBoundary()) {
    pitchLength -= 0.5;
    pitchWidth = pitchLength / aspectRatio;
  }

  const line = 0.38;
  const markings = new THREE.Group();
  markings.position.set(centerX, 0.09, centerZ);
  markings.rotation.y = -angle;
  scene.add(markings);

  const addFlatBox = (w, d, x, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), markMat);
    mesh.position.set(x, 0, z);
    mesh.receiveShadow = true;
    markings.add(mesh);
  };

  addFlatBox(pitchLength, line, 0, -pitchWidth / 2);
  addFlatBox(pitchLength, line, 0, pitchWidth / 2);
  addFlatBox(line, pitchWidth, -pitchLength / 2, 0);
  addFlatBox(line, pitchWidth, pitchLength / 2, 0);
  addFlatBox(pitchLength, line, 0, 0);

  const centerCircle = new THREE.Mesh(
    new THREE.RingGeometry(7.2, 7.65, 48),
    markMat
  );
  centerCircle.rotation.x = -Math.PI / 2;
  markings.add(centerCircle);
  detectedSportsPitch = {
    cx: centerX,
    cz: centerZ,
    angle,
    pitchLength,
    pitchWidth,
    goalWidth: 7.2,
  };
  miniGames?.setPitchInfo(detectedSportsPitch);

  const penaltyWidth = Math.min(24, pitchWidth * 0.58);
  const penaltyDepth = Math.min(18, pitchLength * 0.18);
  for (const endX of [-pitchLength / 2, pitchLength / 2]) {
    const inward = endX < 0 ? 1 : -1;
    const backX = endX + inward * penaltyDepth;

    addFlatBox(line, penaltyWidth, endX, 0);
    addFlatBox(penaltyDepth, line, (endX + backX) / 2, -penaltyWidth / 2);
    addFlatBox(penaltyDepth, line, (endX + backX) / 2, penaltyWidth / 2);
    addFlatBox(line, penaltyWidth, backX, 0);

    const goalWidth = 7.2;
    const goalPostMat = new THREE.MeshStandardMaterial({
      color: 0xf8faf4,
      roughness: 0.5,
    });
    const goalX = endX + inward * 1.8;
    for (const goalZ of [-goalWidth / 2, goalWidth / 2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 10), goalPostMat);
      post.position.set(goalX, 1.1, goalZ);
      post.castShadow = true;
      markings.add(post);
    }
    const crossbar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, goalWidth, 10),
      goalPostMat
    );
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(goalX, 2.15, 0);
    crossbar.castShadow = true;
    markings.add(crossbar);
  }

  const floodlightMastMat = new THREE.MeshStandardMaterial({
    color: 0x3f4b52,
    metalness: 0.62,
    roughness: 0.48,
  });
  const floodlightMastGeometry = new THREE.CylinderGeometry(0.1, 0.17, 11, 8);
  const floodlightFixtureGeometry = new THREE.BoxGeometry(1.25, 0.28, 0.48);
  for (const x of [-pitchLength / 2 + 1.8, pitchLength / 2 - 1.8]) {
    for (const z of [-pitchWidth / 2 + 1.8, pitchWidth / 2 - 1.8]) {
      const mast = new THREE.Mesh(floodlightMastGeometry, floodlightMastMat);
      mast.position.set(x, 5.5, z);
      mast.castShadow = true;
      markings.add(mast);

      const fixture = new THREE.Mesh(floodlightFixtureGeometry, sportsFloodlightMat);
      fixture.position.set(x, 11.1, z);
      markings.add(fixture);

      const floodlightHalo = new THREE.Mesh(
        new THREE.SphereGeometry(2.0, isMobileDevice ? 10 : 14, isMobileDevice ? 8 : 10),
        sportsHaloMat
      );
      floodlightHalo.position.set(x, 11.1, z);
      floodlightHalo.visible = false;
      markings.add(floodlightHalo);
      sportsHaloMeshes.push(floodlightHalo);

      // 2 diagonal hardware PointLights on PC (1 central on mobile); all 4 fixtures & halos still glow!
      if (!isMobileDevice && (x < 0) === (z < 0)) {
        const floodlight = new THREE.PointLight(0xffc36a, 0, 88, 1.6);
        floodlight.position.set(x, 10.8, z);
        markings.add(floodlight);
        sportsFieldLights.push(floodlight);
      }
    }
  }
  if (isMobileDevice) {
    const centralFlood = new THREE.PointLight(0xffc36a, 0, 110, 1.5);
    centralFlood.position.set(0, 11.2, 0);
    markings.add(centralFlood);
    sportsFieldLights.push(centralFlood);
  }
}

function addSportsTurfPerimeter(fp) {
  const points = fp.outer;
  const height = 4;
  const baseY = 0.08;
  const entranceWidth = 3.4;
  const netMat = new THREE.MeshBasicMaterial({
    color: 0x9fe5d4,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xb9f0e3,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x315f43,
    roughness: 0.72,
    metalness: 0.08,
  });
  const postGeometry = new THREE.CylinderGeometry(0.07, 0.09, height, 7);
  const postLocations = new Map();

  const addPost = (x, z) => {
    const key = `${x.toFixed(2)},${z.toFixed(2)}`;
    if (postLocations.has(key)) return;
    postLocations.set(key, true);
    const post = new THREE.Mesh(postGeometry, postMat);
    post.position.set(x, baseY + height / 2, z);
    post.castShadow = true;
    scene.add(post);
  };

  const addNetSegment = (a, b) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.1) return;

    const panelGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array([
      a.x, baseY, a.z,
      b.x, baseY, b.z,
      b.x, baseY + height, b.z,
      a.x, baseY + height, a.z,
    ]);
    panelGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    panelGeometry.setIndex([0, 1, 2, 0, 2, 3]);
    panelGeometry.computeVertexNormals();
    scene.add(new THREE.Mesh(panelGeometry, netMat));

    const divisions = Math.max(1, Math.ceil(length / 1.6));
    const lines = [];
    for (const y of [0.8, 1.6, 2.4, 3.2, height]) {
      lines.push(
        new THREE.Vector3(a.x, baseY + y, a.z),
        new THREE.Vector3(b.x, baseY + y, b.z)
      );
    }
    for (let i = 0; i <= divisions; i++) {
      const t = i / divisions;
      const x = a.x + dx * t;
      const z = a.z + dz * t;
      lines.push(
        new THREE.Vector3(x, baseY, z),
        new THREE.Vector3(x, baseY + height, z)
      );
    }
    const gridGeometry = new THREE.BufferGeometry().setFromPoints(lines);
    scene.add(new THREE.LineSegments(gridGeometry, lineMat));

    const postCount = Math.max(1, Math.ceil(length / 7));
    for (let i = 0; i <= postCount; i++) {
      const t = i / postCount;
      addPost(a.x + dx * t, a.z + dz * t);
    }
    registerWallSegmentCollider(a.x, a.z, b.x, b.z, 0.12);
  };

  let entranceEdgeIndex = 0;
  let longestEdge = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length > longestEdge) {
      longestEdge = length;
      entranceEdgeIndex = i;
    }
  }

  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (i !== entranceEdgeIndex) {
      addNetSegment(a, b);
      continue;
    }

    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const halfGap = Math.min(entranceWidth / (2 * length), 0.45);
    const gapStart = 0.5 - halfGap;
    const gapEnd = 0.5 + halfGap;
    const splitStart = {
      x: a.x + (b.x - a.x) * gapStart,
      z: a.z + (b.z - a.z) * gapStart,
    };
    const splitEnd = {
      x: a.x + (b.x - a.x) * gapEnd,
      z: a.z + (b.z - a.z) * gapEnd,
    };
    addNetSegment(a, splitStart);
    addNetSegment(splitEnd, b);
  }
}

function createHollowBuildingShell(rings, height, wallMat, roofMat, doorway) {
  const shape = buildShape(rings);
  const meshes = [];

  const shellGroup = new THREE.Group();
  const floorGeo = new THREE.ShapeGeometry(shape);
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(
    floorGeo,
    new THREE.MeshStandardMaterial({ color: 0xb8b4aa, roughness: 0.92 })
  );
  floor.position.y = 0.04;
  floor.receiveShadow = true;
  shellGroup.add(floor);

  const roofGeo = new THREE.ShapeGeometry(shape);
  roofGeo.rotateX(-Math.PI / 2);
  const interiorRoofMat = roofMat.clone();
  interiorRoofMat.side = THREE.DoubleSide;
  const roof = new THREE.Mesh(roofGeo, interiorRoofMat);
  roof.position.y = height;
  roof.castShadow = true;
  roof.receiveShadow = true;
  shellGroup.add(roof);

  const worldRings = rings.map((ring) => ringToWorldXZ(ring));
  const wallThickness = 0.32;
  const doorHeight = Math.min(3.3, height - 0.8);

  function addWall(a, b, start, end, bottom, top) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const length = Math.hypot(dx, dz) * (end - start);
    const midT = (start + end) / 2;
    const geometry = new THREE.BoxGeometry(length, top - bottom, wallThickness);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        uv.getX(i) * (length / BAY_WIDTH),
        uv.getY(i) * ((top - bottom) / FLOOR_HEIGHT)
      );
    }
    uv.needsUpdate = true;

    const wall = new THREE.Mesh(geometry, wallMat);
    wall.position.set(
      a.x + dx * midT,
      (bottom + top) / 2,
      a.z + dz * midT
    );
    wall.rotation.y = -Math.atan2(dz, dx);
    wall.castShadow = true;
    wall.receiveShadow = true;
    shellGroup.add(wall);
  }

  for (let ringIndex = 0; ringIndex < worldRings.length; ringIndex++) {
    const ring = worldRings[ringIndex];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1];
      if (doorway && ringIndex === 0 && i === doorway.edgeIndex) {
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        const buildFloorWall = (openingsList, yBottom, yTop, opHeight) => {
          const ranges = getSortedOpeningRanges(length, openingsList);
          let cursor = 0;
          for (const [rs, re] of ranges) {
            if (rs > cursor + 0.002) addWall(a, b, cursor, rs, yBottom, yTop);
            if (yBottom + opHeight < yTop - 0.05) {
              addWall(a, b, rs, re, yBottom + opHeight, yTop);
            }
            cursor = re;
          }
          if (cursor < 0.998) addWall(a, b, cursor, 1, yBottom, yTop);
        };

        if (doorway.balconyOpenings && doorway.balconyOpenings.length > 0 && height > FLOOR_HEIGHT * 1.5) {
          buildFloorWall([{ u: 0, width: doorway.width, sign: 1 }], 0, FLOOR_HEIGHT, doorHeight);
          const bOps = doorway.balconyOpenings.map((d) => ({ ...d, sign: doorway.uSign ?? 1 }));
          buildFloorWall(bOps, FLOOR_HEIGHT, Math.min(height, FLOOR_HEIGHT * 2), 2.75);
          if (height > FLOOR_HEIGHT * 2.1) {
            buildFloorWall(bOps, FLOOR_HEIGHT * 2, height, 2.75);
          }
        } else {
          buildFloorWall([{ u: 0, width: doorway.width, sign: 1 }], 0, height, doorHeight);
        }
      } else {
        addWall(a, b, 0, 1, 0, height);
      }
    }
  }

  batchGroupMeshes(shellGroup);
  for (const child of shellGroup.children) {
    if (child.isMesh) meshes.push(child);
  }
  return meshes;
}

let polytechnicFrontageLighting = null;
let polytechnicInteriorSystem = null;

function findPolytechnicFrontEdge(outer, g1Proj) {
  const outwardAngle = Math.atan2(-g1Proj.nx, -g1Proj.nz);
  const southDirection = { x: Math.cos(outwardAngle), z: -Math.sin(outwardAngle) };
  let bestEdge = null;
  let bestScore = -Infinity;

  for (let i = 0; i < outer.length - 1; i++) {
    const a = outer[i], b = outer[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 16) continue;

    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    let nx = -dz / length, nz = dx / length;
    if (pointInRing(mx + nx * 1.2, mz + nz * 1.2, outer)) {
      nx = -nx;
      nz = -nz;
    }

    const southAlignment = nx * southDirection.x + nz * southDirection.z;
    const score = southAlignment * 60 + length;
    if (southAlignment > 0.5 && score > bestScore) {
      bestScore = score;
      bestEdge = { index: i, mx, mz, nx, nz, length };
    }
  }

  return bestEdge;
}

function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const sharedWaterTankMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
let allRoofsGroup = null;

function addRoofDetails(outerXZ, height, trimMat, hasTanks) {
  if (!allRoofsGroup) allRoofsGroup = new THREE.Group();
  const roofGroup = allRoofsGroup;
  for (let i = 0; i < outerXZ.length - 1; i++) {
    const a = outerXZ[i], b = outerXZ[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1.2) continue;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(len + 0.2, 0.85, 0.35), trimMat);
    wall.position.set((a.x + b.x) / 2, height + 0.38, (a.z + b.z) / 2);
    wall.rotation.y = -Math.atan2(dz, dx);
    wall.castShadow = !isMobileDevice;
    wall.receiveShadow = true;
    roofGroup.add(wall);
  }

  let cx = 0, cz = 0;
  for (const p of outerXZ) { cx += p.x; cz += p.z; }
  cx /= outerXZ.length;
  cz /= outerXZ.length;

  if (pointInRing(cx, cz, outerXZ)) {
    const stairBox = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, 3.6), trimMat);
    stairBox.position.set(cx, height + 1.3, cz);
    stairBox.castShadow = !isMobileDevice;
    roofGroup.add(stairBox);

    if (hasTanks) {
      for (const offset of [-1.2, 1.2]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 10), sharedWaterTankMat);
        tank.position.set(cx + offset, height + 3.3, cz);
        tank.castShadow = !isMobileDevice;
        roofGroup.add(tank);
      }
    }
  }
}

// --- Smooth Level Roads & Roundabout Detection ---
let bestSpawn = { x: 0, z: 0, dist: Infinity };
let detectedRoundabout = null;
const roadJoints = [];
const lampPositions = [];

function createPolylineRibbonGeometry(points, halfWidth, yHeight, tileLength = 3.2, closed = false) {
  if (points.length < 2) return null;

  const n = points.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  const getDir = (a, b) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    return { x: dx / len, z: dz / len, len };
  };

  let cumDist = 0;
  const dirs = [];
  for (let i = 0; i < n - 1; i++) {
    dirs.push(getDir(points[i], points[i + 1]));
  }
  if (closed && n >= 3) {
    dirs.push(getDir(points[n - 1], points[0]));
  }

  for (let i = 0; i < n; i++) {
    if (i > 0) cumDist += dirs[i - 1].len;

    const prevDir = i > 0 ? dirs[i - 1] : closed ? dirs[dirs.length - 1] : dirs[0];
    const nextDir = i < dirs.length ? dirs[i] : closed ? dirs[0] : dirs[dirs.length - 1];

    const nInX = -prevDir.z;
    const nInZ = prevDir.x;
    const nOutX = -nextDir.z;
    const nOutZ = nextDir.x;

    let mx = nInX + nOutX;
    let mz = nInZ + nOutZ;
    const mLen = Math.hypot(mx, mz);
    let scale = 1;
    if (mLen < 1e-4) {
      mx = nOutX;
      mz = nOutZ;
    } else {
      mx /= mLen;
      mz /= mLen;
      const dot = mx * nOutX + mz * nOutZ;
      scale = Math.min(1.45, 1 / Math.max(0.65, dot));
    }

    const p = points[i];
    const offX = mx * halfWidth * scale;
    const offZ = mz * halfWidth * scale;

    // Right (-normal), Left (+normal)
    positions.push(p.x - offX, yHeight, p.z - offZ);
    positions.push(p.x + offX, yHeight, p.z + offZ);

    const u = cumDist / tileLength;
    uvs.push(u, 0, u, 1);
  }

  const segCount = closed ? n : n - 1;
  for (let i = 0; i < segCount; i++) {
    const i0 = i * 2;
    const i1 = ((i + 1) % n) * 2;
    const r0 = i0;
    const l0 = i0 + 1;
    const r1 = i1;
    const l1 = i1 + 1;
    indices.push(r0, l0, r1, l0, l1, r1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildRoadSegmentBoxes(pts, loopClosed, halfW) {
  const boxes = [];
  const limit = loopClosed ? pts.length : pts.length - 1;
  for (let i = 0; i < limit; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    boxes.push({
      minX: Math.min(a.x, b.x) - halfW,
      maxX: Math.max(a.x, b.x) + halfW,
      minZ: Math.min(a.z, b.z) - halfW,
      maxZ: Math.max(a.z, b.z) + halfW,
    });
  }
  return boxes;
}

function ribbonsOverlap(a, b) {
  if (a.maxX < b.minX || b.maxX < a.minX || a.maxZ < b.minZ || b.maxZ < a.minZ) {
    return false;
  }
  for (const sa of a.segBoxes) {
    for (const sb of b.segBoxes) {
      if (sa.maxX >= sb.minX && sb.maxX >= sa.minX && sa.maxZ >= sb.minZ && sb.maxZ >= sa.minZ) {
        return true;
      }
    }
  }
  return false;
}

function assignOverlapSlots(items) {
  const placed = [];
  let maxSlot = 0;
  for (const item of items) {
    const usedSlots = new Set();
    for (const prev of placed) {
      if (ribbonsOverlap(item, prev)) usedSlots.add(prev.slot);
    }
    let slot = 0;
    while (usedSlots.has(slot)) slot += 1;
    item.slot = slot;
    if (slot > maxSlot) maxSlot = slot;
    placed.push(item);
  }
  return maxSlot;
}

let roadsGroupRef = null;
let landscapeGroupRef = null;

function buildRoadsFromFeatures(roadFeatures) {
  const roadItems = [];
  const footpathItems = [];

  for (const { coords, props } of roadFeatures) {
    const isFootpath = ['footway', 'path', 'pedestrian', 'steps'].includes(props.highway);
    const width = isFootpath ? 2.4 : 5.2;

    const first = lonLatToMeters(coords[0][0], coords[0][1]);
    const last = lonLatToMeters(coords[coords.length - 1][0], coords[coords.length - 1][1]);
    const isClosed = coords.length >= 6 && Math.hypot(first.x - last.x, first.y - last.y) < 3.5;
    let isRoundaboutLoop = false;

    const worldPts = coords.map(([lon, lat]) => {
      const m = lonLatToMeters(lon, lat);
      return { x: m.x, z: -m.y };
    });

    if (isClosed || props.junction === 'roundabout') {
      const cx = worldPts.reduce((s, p) => s + p.x, 0) / worldPts.length;
      const cz = worldPts.reduce((s, p) => s + p.z, 0) / worldPts.length;
      const avgR = worldPts.reduce((s, p) => s + Math.hypot(p.x - cx, p.z - cz), 0) / worldPts.length;
      if (avgR >= 4.0 && avgR <= 26 && Math.hypot(cx, cz) < ROAD_CLIP_RADIUS) {
        detectedRoundabout = { cx, cz, avgR, innerR: Math.max(3.6, avgR - width * 0.5) };
        isRoundaboutLoop = true;
      }
    }

    // Deduplicate near-identical points & filter to campus bounds to prevent miter spikes
    const cleanPts = [];
    for (const p of worldPts) {
      if (Math.hypot(p.x, p.z) > ROAD_CLIP_RADIUS + 20) continue;
      const prev = cleanPts[cleanPts.length - 1];
      if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) >= 0.5) {
        cleanPts.push(p);
      }
    }
    if (cleanPts.length < 2) continue;

    const loopClosed =
      isClosed &&
      cleanPts.length >= 4 &&
      Math.hypot(cleanPts[0].x - cleanPts[cleanPts.length - 1].x, cleanPts[0].z - cleanPts[cleanPts.length - 1].z) < 4.0;
    if (loopClosed) cleanPts.pop();

    const segBoxes = buildRoadSegmentBoxes(cleanPts, loopClosed, width * 0.5 + 0.55);
    const minX = Math.min(...segBoxes.map((b) => b.minX));
    const maxX = Math.max(...segBoxes.map((b) => b.maxX));
    const minZ = Math.min(...segBoxes.map((b) => b.minZ));
    const maxZ = Math.max(...segBoxes.map((b) => b.maxZ));

    const item = {
      cleanPts,
      loopClosed,
      isFootpath,
      isRoundaboutLoop,
      width,
      segBoxes,
      minX,
      maxX,
      minZ,
      maxZ,
      slot: 0,
    };
    if (isFootpath) footpathItems.push(item);
    else roadItems.push(item);
  }

  // Greedy overlap coloring gives intersecting ribbons clean 6mm vertical steps (zero Z-fighting!)
  const maxRoadSlot = assignOverlapSlots(roadItems);
  assignOverlapSlots(footpathItems);

  const roadCurbY = 0.052;
  const roadBaseY = 0.068;
  const roadStep = 0.006;
  const maxRoadY = roadBaseY + Math.min(maxRoadSlot, 6) * roadStep;
  const footpathCurbY = Math.max(0.1, maxRoadY + 0.012);
  const footpathBaseY = footpathCurbY + 0.014;
  const footpathStep = 0.006;

  const roadsGroup = new THREE.Group();
  const allItems = [...roadItems, ...footpathItems];
  for (const item of allItems) {
    const { cleanPts, loopClosed, isFootpath, isRoundaboutLoop, width, slot } = item;
    const clampedSlot = Math.min(slot, 6);
    const curbY = isFootpath ? footpathCurbY : roadCurbY;
    const surfaceY = isFootpath
      ? footpathBaseY + clampedSlot * footpathStep
      : roadBaseY + clampedSlot * roadStep;

    const curbGeo = createPolylineRibbonGeometry(
      cleanPts,
      width * 0.5 + (isFootpath ? 0.24 : 0.42),
      curbY,
      3.5,
      loopClosed
    );
    if (curbGeo) {
      const curbMesh = new THREE.Mesh(curbGeo, isFootpath ? footpathCurbMat : roadCurbMat);
      curbMesh.receiveShadow = true;
      roadsGroup.add(curbMesh);
    }

    const ribbonGeo = createPolylineRibbonGeometry(
      cleanPts,
      width * 0.5,
      surfaceY,
      isFootpath ? 2.6 : 4.2,
      loopClosed
    );
    if (ribbonGeo) {
      const ribbonMesh = new THREE.Mesh(ribbonGeo, isFootpath ? footpathMat : roadMat);
      ribbonMesh.receiveShadow = true;
      roadsGroup.add(ribbonMesh);
    }

    let accumLampDist = 0;
    const segLimit = loopClosed ? cleanPts.length : cleanPts.length - 1;
    for (let i = 0; i < segLimit; i++) {
      const a = cleanPts[i];
      const b = cleanPts[(i + 1) % cleanPts.length];
      const midX = (a.x + b.x) / 2;
      const midZ = (a.z + b.z) / 2;
      if (Math.hypot(midX, midZ) > ROAD_CLIP_RADIUS) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.25) continue;

      const d = Math.hypot(midX, midZ);
      if (d < bestSpawn.dist) bestSpawn = { x: midX, z: midZ, dist: d };

      const angle = -Math.atan2(dz, dx);
      accumLampDist += len;
      const lampSpacing = isFootpath ? 28 : 24;
      if (accumLampDist >= lampSpacing) {
        accumLampDist = 0;
        const nx = -dz / len;
        const nz = dx / len;
        lampPositions.push({
          x: midX + nx * (width * 0.5 + 0.95),
          z: midZ + nz * (width * 0.5 + 0.95),
          angle,
        });
      }

      roadSegments.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, len, width, surfaceY, isFootpath, isRoundaboutLoop });
    }
  }
  batchGroupMeshes(roadsGroup, { forceNoCastShadow: true });
  roadsGroupRef = roadsGroup;
  scene.add(roadsGroup);
}

// =========================================================================
// POLYLINE, SHORELINE-PROBING & BOUNDARY WALL ENGINE
// =========================================================================

function raySegmentIntersect2D(px, pz, dx, dz, ax, az, bx, bz) {
  const sx = bx - ax, sz = bz - az;
  const denom = dx * sz - dz * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const qpx = ax - px, qpz = az - pz;
  const t = (qpx * sz - qpz * sx) / denom;
  const u = (qpx * dz - qpz * dx) / denom;
  if (t > 0 && u >= -0.05 && u <= 1.05) {
    return { t, u, x: px + t * dx, z: pz + t * dz };
  }
  return null;
}

function stitchRoadPolyline(seedIdx, minDot = 0.78) {
  const seed = roadSegments[seedIdx];
  const used = new Set([seedIdx]);

  function extendFrom(endX, endZ, dirX, dirZ) {
    const chain = [];
    let cx = endX, cz = endZ, ux = dirX, uz = dirZ;

    for (let step = 0; step < 90; step++) {
      let bestIdx = -1;
      let bestScore = -Infinity;
      let nextPt = null;
      let nextDir = null;

      for (let i = 0; i < roadSegments.length; i++) {
        if (used.has(i) || roadSegments[i].isFootpath || roadSegments[i].isRoundaboutLoop) continue;
        const r = roadSegments[i];
        const rLen = Math.hypot(r.bx - r.ax, r.bz - r.az);
        if (rLen < 0.2) continue;

        const dA = Math.hypot(r.ax - cx, r.az - cz);
        const dB = Math.hypot(r.bx - cx, r.bz - cz);

        if (dA < 2.2) {
          const vx = (r.bx - r.ax) / rLen, vz = (r.bz - r.az) / rLen;
          const dot = vx * ux + vz * uz;
          if (dot > minDot) {
            const score = dot * 12 - dA;
            if (score > bestScore) {
              bestScore = score;
              bestIdx = i;
              nextPt = { x: r.bx, z: r.bz };
              nextDir = { x: vx, z: vz };
            }
          }
        }
        if (dB < 2.2) {
          const vx = (r.ax - r.bx) / rLen, vz = (r.az - r.bz) / rLen;
          const dot = vx * ux + vz * uz;
          if (dot > minDot) {
            const score = dot * 12 - dB;
            if (score > bestScore) {
              bestScore = score;
              bestIdx = i;
              nextPt = { x: r.ax, z: r.az };
              nextDir = { x: vx, z: vz };
            }
          }
        }
      }

      if (bestIdx === -1) break;
      used.add(bestIdx);
      chain.push(nextPt);
      cx = nextPt.x;
      cz = nextPt.z;
      ux = nextDir.x;
      uz = nextDir.z;
    }
    return chain;
  }

  const sLen = Math.hypot(seed.bx - seed.ax, seed.bz - seed.az) || 1;
  const sdx = (seed.bx - seed.ax) / sLen;
  const sdz = (seed.bz - seed.az) / sLen;

  const forwardPts = extendFrom(seed.bx, seed.bz, sdx, sdz);
  const backwardPts = extendFrom(seed.ax, seed.az, -sdx, -sdz).reverse();

  return [
    ...backwardPts,
    { x: seed.ax, z: seed.az },
    { x: seed.bx, z: seed.bz },
    ...forwardPts,
  ];
}

function polylineLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  return len;
}

function offsetPolylineToward(pts, offsetDist, refX, refZ) {
  if (pts.length < 2) return pts;

  let sideVotes = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x;
    const dz = pts[i + 1].z - pts[i].z;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    const lx = -dz / len, lz = dx / len;
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const mz = (pts[i].z + pts[i + 1].z) / 2;
    sideVotes += (refX - mx) * lx + (refZ - mz) * lz >= 0 ? 1 : -1;
  }
  const sideSign = sideVotes >= 0 ? 1 : -1;

  const out = [];
  for (let i = 0; i < pts.length; i++) {
    let nx = 0, nz = 0;
    if (i > 0) {
      const dx = pts[i].x - pts[i - 1].x, dz = pts[i].z - pts[i - 1].z;
      const len = Math.hypot(dx, dz) || 1;
      nx += (-dz / len) * sideSign;
      nz += (dx / len) * sideSign;
    }
    if (i < pts.length - 1) {
      const dx = pts[i + 1].x - pts[i].x, dz = pts[i + 1].z - pts[i].z;
      const len = Math.hypot(dx, dz) || 1;
      nx += (-dz / len) * sideSign;
      nz += (dx / len) * sideSign;
    }
    const nLen = Math.hypot(nx, nz) || 1;
    out.push({
      x: pts[i].x + (nx / nLen) * offsetDist,
      z: pts[i].z + (nz / nLen) * offsetDist,
    });
  }
  return out;
}

function polylineCumLengths(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  }
  return cum;
}

function projectOntoPolyline(px, pz, pts, cum, inwardRefX, inwardRefZ) {
  let bestDistSq = Infinity;
  let best = null;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const vx = b.x - a.x, vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    if (lenSq < 1e-6) continue;
    const len = Math.sqrt(lenSq);
    const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (pz - a.z) * vz) / lenSq));
    const cx = a.x + t * vx, cz = a.z + t * vz;
    const dSq = (px - cx) ** 2 + (pz - cz) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      const tx = vx / len, tz = vz / len;
      let nx = -tz, nz = tx;
      if ((inwardRefX - cx) * nx + (inwardRefZ - cz) * nz < 0) {
        nx = -nx;
        nz = -nz;
      }
      const signedInward = (px - cx) * nx + (pz - cz) * nz;
      best = {
        s: cum[i] + t * len,
        x: cx,
        z: cz,
        tx,
        tz,
        nx,
        nz,
        signedInward,
        dist: Math.sqrt(dSq),
      };
    }
  }
  return best;
}

function samplePolylineAtS(pts, cum, sTarget) {
  const total = cum[cum.length - 1];
  const s = Math.max(0, Math.min(total, sTarget));
  for (let i = 0; i < pts.length - 1; i++) {
    if (s <= cum[i + 1] || i === pts.length - 2) {
      const segLen = Math.max(1e-6, cum[i + 1] - cum[i]);
      const t = (s - cum[i]) / segLen;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
        z: pts[i].z + (pts[i + 1].z - pts[i].z) * t,
      };
    }
  }
  return { ...pts[pts.length - 1] };
}

// Smooth (s, d) -> world (x, z) using a ±14m tangent window so inward rays never jitter
function sampleSmoothFrameAtS(pts, cum, s, inwardRefX, inwardRefZ) {
  const p = samplePolylineAtS(pts, cum, s);
  const pBack = samplePolylineAtS(pts, cum, s - 14);
  const pFwd = samplePolylineAtS(pts, cum, s + 14);
  const dx = pFwd.x - pBack.x;
  const dz = pFwd.z - pBack.z;
  const len = Math.hypot(dx, dz) || 1;
  const tx = dx / len, tz = dz / len;
  let nx = -tz, nz = tx;
  if ((inwardRefX - p.x) * nx + (inwardRefZ - p.z) * nz < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { x: p.x, z: p.z, tx, tz, nx, nz };
}

function sDToWorld(pts, cum, s, d, inwardRefX, inwardRefZ) {
  const f = sampleSmoothFrameAtS(pts, cum, s, inwardRefX, inwardRefZ);
  return { x: f.x + f.nx * d, z: f.z + f.nz * d };
}

function slicePolyline(pts, cum, sStart, sEnd) {
  if (sEnd <= sStart + 0.25) return [];
  const res = [samplePolylineAtS(pts, cum, sStart)];
  for (let i = 1; i < pts.length - 1; i++) {
    if (cum[i] > sStart + 0.1 && cum[i] < sEnd - 0.1) {
      res.push({ ...pts[i] });
    }
  }
  res.push(samplePolylineAtS(pts, cum, sEnd));
  return res;
}

// Douglas-Peucker polyline simplification (preserves exact start & end anchors)
function simplifyPolyline(pts, tolerance = 2.2) {
  if (pts.length <= 2) return pts.slice();
  let maxDist = -1;
  let splitIdx = 0;
  const a = pts[0], b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distPointToSeg(pts[i].x, pts[i].z, a.x, a.z, b.x, b.z);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }
  if (maxDist > tolerance) {
    const left = simplifyPolyline(pts.slice(0, splitIdx + 1), tolerance);
    const right = simplifyPolyline(pts.slice(splitIdx), tolerance);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}

// Fill missing (null) entries in a 1D sample array via linear interpolation
function fillNullSamples(arr, fallback) {
  const out = arr.slice();
  const validIndices = [];
  for (let i = 0; i < out.length; i++) {
    if (out[i] !== null && Number.isFinite(out[i])) validIndices.push(i);
  }
  if (validIndices.length === 0) return out.map(() => fallback);

  for (let i = 0; i < validIndices[0]; i++) out[i] = out[validIndices[0]];
  for (let i = validIndices[validIndices.length - 1] + 1; i < out.length; i++) {
    out[i] = out[validIndices[validIndices.length - 1]];
  }
  for (let k = 0; k < validIndices.length - 1; k++) {
    const i0 = validIndices[k], i1 = validIndices[k + 1];
    const v0 = out[i0], v1 = out[i1];
    for (let i = i0 + 1; i < i1; i++) {
      const t = (i - i0) / (i1 - i0);
      out[i] = v0 + (v1 - v0) * t;
    }
  }
  return out;
}

// Build realistic masonry + pillar + top iron fence compound wall with solid colliders (batched for mobile FPS!)
function buildCompoundWallChain(points, name = 'Boundary Wall') {
  if (!points || points.length < 2) return;
  const wallGroup = new THREE.Group();
  wallGroup.name = name;
  const wallH = BOUNDARY_CONFIG.wallHeight;
  const fenceH = BOUNDARY_CONFIG.fenceHeight;
  const pillarStep = BOUNDARY_CONFIG.pillarSpacing;
  const picketMatrices = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) continue;

    compoundWallSegments.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z });

    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    const angle = -Math.atan2(dz, dx);

    const wallGeo = new THREE.BoxGeometry(len, wallH, 0.38);
    const repeatX = Math.max(1, len / 3.2);
    const uvAttr = wallGeo.attributes.uv;
    for (let u = 0; u < uvAttr.count; u++) {
      uvAttr.setX(u, uvAttr.getX(u) * repeatX);
    }
    const wallMesh = new THREE.Mesh(wallGeo, boundaryWallMat);
    wallMesh.position.set(midX, wallH / 2, midZ);
    wallMesh.rotation.y = angle;
    wallMesh.castShadow = !isMobileDevice;
    wallMesh.receiveShadow = true;
    wallGroup.add(wallMesh);

    const coping = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.14, 0.5), boundaryCapMat);
    coping.position.set(midX, wallH + 0.07, midZ);
    coping.rotation.y = angle;
    coping.castShadow = !isMobileDevice;
    wallGroup.add(coping);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.07), boundaryFenceMat);
    topRail.position.set(midX, wallH + fenceH, midZ);
    topRail.rotation.y = angle;
    wallGroup.add(topRail);

    const midRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), boundaryFenceMat);
    midRail.position.set(midX, wallH + fenceH * 0.5, midZ);
    midRail.rotation.y = angle;
    wallGroup.add(midRail);

    const count = Math.max(1, Math.round(len / pillarStep));
    for (let k = 0; k <= count; k++) {
      if (k === 0 && i > 0) continue;
      const t = k / count;
      const px = a.x + dx * t;
      const pz = a.z + dz * t;

      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, wallH + 0.28, 0.58),
        boundaryPillarMat
      );
      pillar.position.set(px, (wallH + 0.28) / 2, pz);
      pillar.rotation.y = angle;
      pillar.castShadow = !isMobileDevice;
      pillar.receiveShadow = true;
      wallGroup.add(pillar);

      const pCap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.7), boundaryCapMat);
      pCap.position.set(px, wallH + 0.34, pz);
      pCap.rotation.y = angle;
      wallGroup.add(pCap);
    }

    const picketCount = Math.floor(len / 0.65);
    for (let p = 0; p < picketCount; p++) {
      const t = (p + 0.5) / picketCount;
      dummy.position.set(a.x + dx * t, wallH + fenceH / 2 + 0.06, a.z + dz * t);
      dummy.rotation.set(0, angle, 0);
      dummy.updateMatrix();
      picketMatrices.push(dummy.matrix.clone());
    }

    registerWallSegmentCollider(a.x, a.z, b.x, b.z, 0.32);
  }

  batchGroupMeshes(wallGroup, { forceNoCastShadow: isMobileDevice });

  if (picketMatrices.length > 0) {
    const picketInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.04, fenceH, 0.04),
      boundaryFenceMat,
      picketMatrices.length
    );
    picketMatrices.forEach((mat, idx) => picketInst.setMatrixAt(idx, mat));
    wallGroup.add(picketInst);
  }

  boundaryWallsGroup.add(wallGroup);
}

// =========================================================================
// DETECT EXACT GATE 1 DRIVEWAY & OUTER WEST ROAD
// =========================================================================
function detectCampusAxisAndOuterRoad(rb, rawBuildings) {
  const brimsRec = rawBuildings.find((b) => b.id === 'way/352965428');
  const brimsCenter = brimsRec
    ? { x: brimsRec.footprint.cx, z: brimsRec.footprint.cz }
    : { x: rb.cx + 35, z: rb.cz };
  const roughInX = brimsCenter.x - rb.cx;
  const roughInZ = brimsCenter.z - rb.cz;
  const roughLen = Math.hypot(roughInX, roughInZ) || 1;
  const roughOutX = -roughInX / roughLen;
  const roughOutZ = -roughInZ / roughLen;

  let bestDriveway = null;
  let bestSpokeScore = -Infinity;

  for (let i = 0; i < roadSegments.length; i++) {
    const r = roadSegments[i];
    if (r.isFootpath || r.isRoundaboutLoop) continue;

    const dA = Math.hypot(r.ax - rb.cx, r.az - rb.cz);
    const dB = Math.hypot(r.bx - rb.cx, r.bz - rb.cz);
    if (Math.min(dA, dB) > (rb.avgR || 8) + 9) continue;

    const fromA = dA <= dB;
    const dx = fromA ? r.bx - r.ax : r.ax - r.bx;
    const dz = fromA ? r.bz - r.az : r.az - r.bz;
    const len = Math.hypot(dx, dz);
    if (len < 2.0) continue;
    const ux = dx / len, uz = dz / len;

    const outDot = ux * roughOutX + uz * roughOutZ;
    if (outDot < 0.35) continue;

    for (let j = 0; j < roadSegments.length; j++) {
      if (j === i || roadSegments[j].isFootpath || roadSegments[j].isRoundaboutLoop) continue;
      const o = roadSegments[j];
      const odx = o.bx - o.ax, odz = o.bz - o.az;
      const oLen = Math.hypot(odx, odz);
      if (oLen < 1.0) continue;

      const perpDot = Math.abs((odx / oLen) * ux + (odz / oLen) * uz);
      if (perpDot > 0.42) continue;

      const hit = raySegmentIntersect2D(rb.cx, rb.cz, ux, uz, o.ax, o.az, o.bx, o.bz);
      if (!hit || hit.t < 22 || hit.t > 95) continue;

      const stitched = stitchRoadPolyline(j, 0.78);
      const totalLen = polylineLength(stitched);
      if (totalLen < 90) continue;

      const midHitX = (rb.cx + hit.x) / 2;
      const midHitZ = (rb.cz + hit.z) / 2;
      const crossesCanal = pointInAnyFootprint(midHitX, midHitZ, waterFootprints, 6.0);

      const score =
        outDot * 60 +
        (1 - perpDot) * 40 +
        Math.min(200, totalLen) * 0.25 +
        (crossesCanal ? 35 : 0) -
        Math.abs(hit.t - 42) * 0.5;

      if (score > bestSpokeScore) {
        bestSpokeScore = score;
        bestDriveway = {
          inwardX: -ux,
          inwardZ: -uz,
          junction: { x: hit.x, z: hit.z },
          outerRoadPts: stitched,
        };
      }
    }
  }

  if (!bestDriveway) {
    let bestHit = null;
    let bestRoadIdx = -1;
    let bestScore = -Infinity;

    for (let j = 0; j < roadSegments.length; j++) {
      const o = roadSegments[j];
      if (o.isFootpath || o.isRoundaboutLoop) continue;
      const odx = o.bx - o.ax, odz = o.bz - o.az;
      const oLen = Math.hypot(odx, odz);
      if (oLen < 1.0) continue;

      const perpDot = Math.abs((odx / oLen) * roughOutX + (odz / oLen) * roughOutZ);
      if (perpDot > 0.55) continue;

      const hit = raySegmentIntersect2D(rb.cx, rb.cz, roughOutX, roughOutZ, o.ax, o.az, o.bx, o.bz);
      if (!hit || hit.t < 22 || hit.t > 95) continue;

      const stitched = stitchRoadPolyline(j, 0.78);
      const totalLen = polylineLength(stitched);
      const score = totalLen - hit.t * 0.8;
      if (score > bestScore) {
        bestScore = score;
        bestHit = hit;
        bestRoadIdx = j;
      }
    }

    if (bestRoadIdx !== -1 && bestHit) {
      const stitched = stitchRoadPolyline(bestRoadIdx, 0.78);
      const vx = rb.cx - bestHit.x, vz = rb.cz - bestHit.z;
      const vLen = Math.hypot(vx, vz) || 1;
      bestDriveway = {
        inwardX: vx / vLen,
        inwardZ: vz / vLen,
        junction: { x: bestHit.x, z: bestHit.z },
        outerRoadPts: stitched,
      };
    } else {
      const jx = rb.cx + roughOutX * 44;
      const jz = rb.cz + roughOutZ * 44;
      const tx = -roughOutZ, tz = roughOutX;
      bestDriveway = {
        inwardX: -roughOutX,
        inwardZ: -roughOutZ,
        junction: { x: jx, z: jz },
        outerRoadPts: [
          { x: jx - tx * 240, z: jz - tz * 240 },
          { x: jx, z: jz },
          { x: jx + tx * 200, z: jz + tz * 200 },
        ],
      };
    }
  }

  // Orient outerRoadPts strictly LEFT (North) -> RIGHT (South) when facing inward from Gate 1
  const rightX = -bestDriveway.inwardZ;
  const rightZ = bestDriveway.inwardX;
  const pts = bestDriveway.outerRoadPts.slice();
  const endVecX = pts[pts.length - 1].x - pts[0].x;
  const endVecZ = pts[pts.length - 1].z - pts[0].z;
  if (endVecX * rightX + endVecZ * rightZ < 0) {
    pts.reverse();
  }

  function extendEnd(arr, atStart, dist) {
    const a = atStart ? arr[1] : arr[arr.length - 2];
    const b = atStart ? arr[0] : arr[arr.length - 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const ext = { x: b.x + (dx / len) * dist, z: b.z + (dz / len) * dist };
    if (atStart) arr.unshift(ext);
    else arr.push(ext);
  }
  extendEnd(pts, true, 160);
  extendEnd(pts, false, 160);

  const westWallLine = offsetPolylineToward(
    pts,
    BOUNDARY_CONFIG.roadCurbOffset,
    rb.cx,
    rb.cz
  );
  const westCum = polylineCumLengths(westWallLine);
  const g1Proj = projectOntoPolyline(
    bestDriveway.junction.x,
    bestDriveway.junction.z,
    westWallLine,
    westCum,
    rb.cx,
    rb.cz
  );

  return {
    rb,
    inwardX: bestDriveway.inwardX,
    inwardZ: bestDriveway.inwardZ,
    outerRoadPts: pts,
    westWallLine,
    westCum,
    g1Proj,
  };
}

function placeHeroLandmarksAndBoundary(axis, gate2Record) {
  // Clear any previous walls if hot-reloaded
  boundaryWallsGroup.clear();
  compoundWallSegments.length = 0;

  const { rb, inwardX, inwardZ, westWallLine, westCum, g1Proj } = axis;
  const fountainOutAngle = Math.atan2(-inwardX, -inwardZ);

  // 1. BRIMS Fountain + Courtyard Paving
  const fountain = createBrimsFountain(rb.innerR);
  fountain.position.set(rb.cx, 0, rb.cz);
  fountain.rotation.y = fountainOutAngle;
  scene.add(fountain);
  circleObstacles.push({
    x: rb.cx,
    z: rb.cz,
    r: Math.max(3.8, Math.min(7.2, rb.innerR)) + 0.15,
  });
  landmarkClearZones.push({ x: rb.cx, z: rb.cz, r: rb.innerR + 10 });

  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(rb.innerR + 13, rb.innerR + 13, 0.032, 42),
    new THREE.MeshStandardMaterial({ color: 0xb7ac9e, roughness: 0.9 })
  );
  plaza.position.set(rb.cx, 0.026, rb.cz);
  plaza.receiveShadow = true;
  scene.add(plaza);

  teleportPoints.fountain = {
    x: rb.cx - inwardX * (rb.innerR + 6.0),
    z: rb.cz - inwardZ * (rb.innerR + 6.0),
    lookX: rb.cx + inwardX * 16,
    lookZ: rb.cz + inwardZ * 16,
  };

  // 2. BRIMS Main Entrance Portal
  const probeRay = new THREE.Raycaster(
    new THREE.Vector3(rb.cx, 3.0, rb.cz),
    new THREE.Vector3(inwardX, 0, inwardZ)
  );
  const brimsMeshes = clickableBuildings.filter((m) => m.userData.id === 'way/352965428');
  const hits = probeRay.intersectObjects(brimsMeshes.length ? brimsMeshes : clickableBuildings, false);
  const brimsDist =
    hits.length > 0 && hits[0].distance < 45
      ? Math.max(rb.innerR + 6.5, hits[0].distance - 1.4)
      : rb.innerR + 12.5;

  const brimsPos = LANDMARK_OVERRIDES.brimsEntrance || {
    x: rb.cx + inwardX * brimsDist,
    z: rb.cz + inwardZ * brimsDist,
    rotDeg: THREE.MathUtils.radToDeg(fountainOutAngle),
  };
  const brimsFacade = createBrimsEntrance();
  brimsFacade.position.set(brimsPos.x, 0, brimsPos.z);
  brimsFacade.rotation.y = THREE.MathUtils.degToRad(brimsPos.rotDeg);
  scene.add(brimsFacade);
  landmarkClearZones.push({ x: brimsPos.x, z: brimsPos.z, r: 16 });

  // 3. GATE 1 (Exact Spot on Outer West Road)
  const g1OutAngle = Math.atan2(-g1Proj.nx, -g1Proj.nz);
  const gate1Pos = LANDMARK_OVERRIDES.gate1 || {
    x: g1Proj.x,
    z: g1Proj.z,
    rotDeg: THREE.MathUtils.radToDeg(g1OutAngle),
  };

  const gate1Data = createGate1();
  gate1Data.group.position.set(gate1Pos.x, 0, gate1Pos.z);
  gate1Data.group.rotation.y = THREE.MathUtils.degToRad(gate1Pos.rotDeg);
  scene.add(gate1Data.group);
  registerGroupBoxColliders(gate1Data.group, gate1Data.colliderBoxes);
  landmarkClearZones.push({ x: gate1Pos.x, z: gate1Pos.z, r: 18 });

  const g1OutX = Math.sin(THREE.MathUtils.degToRad(gate1Pos.rotDeg));
  const g1OutZ = Math.cos(THREE.MathUtils.degToRad(gate1Pos.rotDeg));
  teleportPoints.gate1 = {
    x: gate1Pos.x + g1OutX * 11.5,
    z: gate1Pos.z + g1OutZ * 11.5,
    lookX: rb.cx,
    lookZ: rb.cz,
  };

  // --- RIGID ORTHONORMAL CAMPUS FRAME (u = East into campus, v = South toward Gate 2) ---
  // Anchored at Gate 1: never curves, never flips, never creates stray X-intersections.
  const O = { x: gate1Pos.x, z: gate1Pos.z };
  const E = { x: -g1OutX, z: -g1OutZ }; // +u = Inward (East)
  const S = { x: -E.z, z: E.x };        // +v = Right/South (toward Gate 2)

  const toUV = (x, z) => ({
    u: (x - O.x) * E.x + (z - O.z) * E.z,
    v: (x - O.x) * S.x + (z - O.z) * S.z,
  });
  const fromUV = (u, v) => ({
    x: O.x + u * E.x + v * S.x,
    z: O.z + u * E.z + v * S.z,
  });
  const isWaterUV = (u, v) => {
    const p = fromUV(u, v);
    return pointInAnyFootprint(p.x, p.z, waterFootprints, 0);
  };

  gate1Data.group.updateMatrixWorld(true);
  const g1LeftOuter = new THREE.Vector3(gate1Data.leftWallX, 0, 0).applyMatrix4(gate1Data.group.matrixWorld);
  const g1RightOuter = new THREE.Vector3(gate1Data.rightWallX, 0, 0).applyMatrix4(gate1Data.group.matrixWorld);
  const g1LeftDrive = new THREE.Vector3(gate1Data.leftDrivewayX, 0, 0).applyMatrix4(gate1Data.group.matrixWorld);
  const g1RightDrive = new THREE.Vector3(gate1Data.rightDrivewayX, 0, 0).applyMatrix4(gate1Data.group.matrixWorld);

  const g1OuterNorth = toUV(g1LeftOuter.x, g1LeftOuter.z).v < toUV(g1RightOuter.x, g1RightOuter.z).v ? g1LeftOuter : g1RightOuter;
  const g1OuterSouth = g1OuterNorth === g1LeftOuter ? g1RightOuter : g1LeftOuter;
  const g1DriveNorth = toUV(g1LeftDrive.x, g1LeftDrive.z).v < toUV(g1RightDrive.x, g1RightDrive.z).v ? g1LeftDrive : g1RightDrive;
  const g1DriveSouth = g1DriveNorth === g1LeftDrive ? g1RightDrive : g1LeftDrive;

  // 4. GATE 2 (Exact Spot Replacing the Corner Building)
  let g2Proj;
  let tunnelRadius = 9.2;
  let tunnelLength = 25.0;
  let sideShedWidth = 5.4;

  if (gate2Record) {
    const fp = gate2Record.footprint;
    g2Proj = projectOntoPolyline(fp.cx, fp.cz, westWallLine, westCum, rb.cx, rb.cz);

    let minT = Infinity, maxT = -Infinity, maxN = -Infinity;
    for (const p of fp.outer) {
      const rx = p.x - g2Proj.x, rz = p.z - g2Proj.z;
      const tVal = rx * g2Proj.tx + rz * g2Proj.tz;
      const nVal = rx * g2Proj.nx + rz * g2Proj.nz;
      if (tVal < minT) minT = tVal;
      if (tVal > maxT) maxT = tVal;
      if (nVal > maxN) maxN = nVal;
    }
    const polyWidth = maxT - minT;
    const polyDepth = Math.max(14, maxN);

    tunnelRadius = Math.max(8.6, Math.min(11.0, polyWidth * 0.48 + 1.2));
    tunnelLength = Math.max(23.0, Math.min(30.0, polyDepth + 6.0));
    sideShedWidth = Math.max(4.8, Math.min(6.4, polyWidth * 0.26));
  } else {
    const fallbackPt = fromUV(0, 52);
    g2Proj = projectOntoPolyline(fallbackPt.x, fallbackPt.z, westWallLine, westCum, rb.cx, rb.cz);
  }

  const g2OutAngle = Math.atan2(-g2Proj.nx, -g2Proj.nz);
  const gate2Pos = LANDMARK_OVERRIDES.gate2 || {
    x: g2Proj.x,
    z: g2Proj.z,
    rotDeg: THREE.MathUtils.radToDeg(g2OutAngle),
  };

  const gate2Data = createGate2({ tunnelRadius, tunnelLength, sideShedWidth });
  gate2System = gate2Data;
  gate2Data.group.position.set(gate2Pos.x, 0, gate2Pos.z);
  gate2Data.group.rotation.y = THREE.MathUtils.degToRad(gate2Pos.rotDeg);
  scene.add(gate2Data.group);
  registerGroupBoxColliders(gate2Data.group, gate2Data.colliderBoxes);
  landmarkClearZones.push({ x: gate2Pos.x, z: gate2Pos.z, r: Math.max(22, tunnelLength * 0.9) });

  const g2OutX = Math.sin(THREE.MathUtils.degToRad(gate2Pos.rotDeg));
  const g2OutZ = Math.cos(THREE.MathUtils.degToRad(gate2Pos.rotDeg));
  teleportPoints.gate2 = {
    x: gate2Pos.x + g2OutX * 14.0,
    z: gate2Pos.z + g2OutZ * 14.0,
    lookX: gate2Pos.x - g2OutX * 18,
    lookZ: gate2Pos.z - g2OutZ * 18,
  };

  gate2Data.group.updateMatrixWorld(true);
  const g2FrontA = new THREE.Vector3(gate2Data.leftWallX, 0, 0).applyMatrix4(gate2Data.group.matrixWorld);
  const g2FrontB = new THREE.Vector3(gate2Data.rightWallX, 0, 0).applyMatrix4(gate2Data.group.matrixWorld);
  const northIsLeft = toUV(g2FrontA.x, g2FrontA.z).v < toUV(g2FrontB.x, g2FrontB.z).v;

  const g2NorthFront = northIsLeft ? g2FrontA : g2FrontB;
  const g2NorthLocalX = northIsLeft ? gate2Data.leftWallX : gate2Data.rightWallX;
  const g2SouthTunnelX = northIsLeft ? gate2Data.tunnelRadius : -gate2Data.tunnelRadius;
  const g2NorthUV = toUV(g2NorthFront.x, g2NorthFront.z);

  // Back-right (south-east) corner of Gate 2 cylinder -> exact start of South Canal Wall
  const g2BackSouth = new THREE.Vector3(
    g2SouthTunnelX,
    0,
    -gate2Data.tunnelLength
  ).applyMatrix4(gate2Data.group.matrixWorld);
  const g2BackSouthUV = toUV(g2BackSouth.x, g2BackSouth.z);

  // --- SHORELINE PROBERS IN RIGID (u, v) ---
  function probeWestCanalInnerU(v) {
    let lastWaterU = null;
    for (let u = 3; u <= 42; u += 0.75) {
      if (isWaterUV(u, v)) {
        lastWaterU = u;
      } else if (lastWaterU !== null && u > lastWaterU + 3.5) {
        break;
      }
    }
    return lastWaterU !== null ? lastWaterU + BOUNDARY_CONFIG.canalInnerClearance : null;
  }

  function probeEastCreekU(v, startU = 75) {
    const maxU = BOUNDARY_CONFIG.maxCreekSearchDepth ?? 340;
    for (let u = startU; u <= maxU; u += 1.25) {
      if (isWaterUV(u, v) && isWaterUV(u + 4.0, v)) {
        return u - BOUNDARY_CONFIG.creekShoreClearance;
      }
    }
    return null;
  }

  // 5. CLASSIFY CAMPUS INTERIOR BUILDINGS (Includes Polytechnic, BRIMS, Canteen & SE Building)
  const brimsFp = buildingFootprints.find((fp) => fp.id === 'way/352965428');
  let vBrimsSouth = g2BackSouthUV.v + 8;
  if (brimsFp) {
    vBrimsSouth = -Infinity;
    for (const p of brimsFp.outer) {
      const uv = toUV(p.x, p.z);
      if (uv.v > vBrimsSouth) vBrimsSouth = uv.v;
    }
  }

  const campusBuildings = [];
  for (const fp of buildingFootprints) {
    const c = toUV(fp.cx, fp.cz);
    const creekU = probeEastCreekU(c.v, 75) ?? 230;
    const isInside =
      c.u > 28 &&
      c.u < creekU + 6 &&
      c.v > -240 &&
      c.v <= Math.max(vBrimsSouth + 14, g2BackSouthUV.v + 12);
    if (isInside) campusBuildings.push(fp);
  }

  // Northmost V strictly past Polytechnic & green field footpath
  let minCampusV = -60;
  for (const fp of campusBuildings) {
    for (const p of fp.outer) {
      const uv = toUV(p.x, p.z);
      if (uv.v < minCampusV) minCampusV = uv.v;
    }
  }
  for (const fp of greenFootprints) {
    const c = toUV(fp.cx, fp.cz);
    if (c.u > 20 && c.u < 240 && c.v > -250 && c.v < g2NorthUV.v) {
      for (const p of fp.outer) {
        const uv = toUV(p.x, p.z);
        if (uv.v < minCampusV) minCampusV = uv.v;
      }
    }
  }
  const vNorth = minCampusV - BOUNDARY_CONFIG.northFootpathClearance;
  const nwOuterCorner = fromUV(0, vNorth);

  // 6. OUTER WEST ROAD WALLS (1 & 2 — Straight along outer road, stops cleanly at Gate 2!)
  buildCompoundWallChain([nwOuterCorner, { x: g1OuterNorth.x, z: g1OuterNorth.z }], 'West Outer North');
  buildCompoundWallChain(
    [{ x: g1OuterSouth.x, z: g1OuterSouth.z }, { x: g2NorthFront.x, z: g2NorthFront.z }],
    'West Outer Gate1->Gate2'
  );

  // 7. INTERNAL CANAL-HIDING WALLS (3 & 4 — Strictly on inner canal bank, u <= 44)
  const canalVList = [];
  for (let v = vNorth; v <= g2NorthUV.v - 1.0; v += 6.0) canalVList.push(v);
  canalVList.push(g2NorthUV.v);

  const rawCanalU = canalVList.map((v) => probeWestCanalInnerU(v));
  const filledCanalU = fillNullSamples(rawCanalU, 23.0);

  const rbUV = toUV(rb.cx, rb.cz);
  const maxRbU = Math.max(18, rbUV.u - (rb.avgR || 8.5) - 3.5);

  // Full-width architectural Gate 1 Bridge Deck (dark road + white dashed lane + BOTH left & right brick footpaths!)
  // Eliminates missing left-side path and hides any water patch poking through the bridge corridor.
  const bridgeEndU = Math.max(12, rbUV.u - (rb.avgR || 8.5) + 1.2);
  const bridgeLen = bridgeEndU + 1.2; // overlaps smoothly past gate apron (u = -1.2) into roundabout
  const bridgeMidU = (bridgeEndU - 1.2) * 0.5;
  const g1NorthV = toUV(g1DriveNorth.x, g1DriveNorth.z).v;
  const g1SouthV = toUV(g1DriveSouth.x, g1DriveSouth.z).v;
  const bridgeCorridorW = Math.max(8.8, Math.abs(g1SouthV - g1NorthV));
  const bridgeMidV = (g1NorthV + g1SouthV) * 0.5;
  const bridgeCenterWorld = fromUV(bridgeMidU, bridgeMidV);
  const bridgeYaw = Math.atan2(E.x, E.z);

  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(bridgeCenterWorld.x, 0, bridgeCenterWorld.z);
  bridgeGroup.rotation.y = bridgeYaw;

  // Solid concrete sub-deck spanning wall-to-wall (+ slight tuck under walls so zero water leaks!)
  const subDeck = new THREE.Mesh(
    new THREE.BoxGeometry(bridgeCorridorW + 0.8, 0.11, bridgeLen),
    new THREE.MeshStandardMaterial({ color: 0xa6adb5, roughness: 0.9 })
  );
  subDeck.position.set(0, 0.052, 0);
  subDeck.receiveShadow = true;
  bridgeGroup.add(subDeck);

  // Crisp wide asphalt road centered along bridge
  const roadW = 4.9;
  const bridgeRoadTex = roadTex.clone();
  bridgeRoadTex.wrapS = THREE.RepeatWrapping;
  bridgeRoadTex.wrapT = THREE.RepeatWrapping;
  bridgeRoadTex.repeat.set(1, Math.max(2, Math.round(bridgeLen / 6)));
  bridgeRoadTex.needsUpdate = true;
  const bridgeRoad = new THREE.Mesh(
    new THREE.BoxGeometry(roadW, 0.04, bridgeLen + 0.2),
    new THREE.MeshStandardMaterial({ map: bridgeRoadTex, color: 0x3b424c, roughness: 0.86 })
  );
  bridgeRoad.position.set(0, 0.115, 0);
  bridgeRoad.receiveShadow = true;
  bridgeGroup.add(bridgeRoad);

  // Subtle white center dashed road markings
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 });
  for (let dz = -bridgeLen * 0.44; dz <= bridgeLen * 0.44; dz += 3.2) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 1.5), dashMat);
    dash.position.set(0, 0.138, dz);
    bridgeGroup.add(dash);
  }
  // Clean edge lane lines
  for (const ex of [-roadW * 0.5 + 0.18, roadW * 0.5 - 0.18]) {
    const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, bridgeLen - 0.4), dashMat);
    edgeLine.position.set(ex, 0.138, 0);
    bridgeGroup.add(edgeLine);
  }

  // Interlocking brick pedestrian footpaths on BOTH LEFT & RIGHT sides + bevelled stone curbs!
  const sideWalkW = Math.max(1.85, (bridgeCorridorW - roadW) * 0.5);
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xd7d3c8, roughness: 0.82 });
  const fpTexLeft = footpathTex.clone();
  fpTexLeft.wrapS = THREE.RepeatWrapping;
  fpTexLeft.wrapT = THREE.RepeatWrapping;
  fpTexLeft.repeat.set(1.5, Math.max(3, Math.round(bridgeLen / 3.4)));
  fpTexLeft.needsUpdate = true;
  const bridgeFootpathMat = new THREE.MeshStandardMaterial({
    map: fpTexLeft,
    roughness: 0.88,
  });
  for (const side of [-1, 1]) {
    const walkX = side * (roadW * 0.5 + sideWalkW * 0.5);
    const walk = new THREE.Mesh(
      new THREE.BoxGeometry(sideWalkW + 0.3, 0.09, bridgeLen + 0.1),
      bridgeFootpathMat
    );
    walk.position.set(walkX, 0.14, 0);
    walk.receiveShadow = true;
    bridgeGroup.add(walk);

    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.13, bridgeLen + 0.1),
      curbMat
    );
    curb.position.set(side * (roadW * 0.5 + 0.1), 0.15, 0);
    curb.receiveShadow = true;
    bridgeGroup.add(curb);
  }
  scene.add(bridgeGroup);

  const safeCanalU = filledCanalU.map((uVal, idx) => {
    const v = canalVList[idx];
    let clamped = Math.min(44.0, uVal);
    if (Math.abs(v - rbUV.v) < 18) clamped = Math.min(clamped, maxRbU);
    for (let guard = 0; guard < 10; guard++) {
      const pt = fromUV(clamped, v);
      if (!pointInAnyFootprint(pt.x, pt.z, campusBuildings, 1.8)) break;
      clamped -= 1.0;
    }
    return Math.max(12.0, clamped);
  });

  function getCanalUAtV(vQuery) {
    for (let i = 0; i < canalVList.length - 1; i++) {
      if (vQuery <= canalVList[i + 1] || i === canalVList.length - 2) {
        const span = Math.max(1e-5, canalVList[i + 1] - canalVList[i]);
        const t = Math.max(0, Math.min(1, (vQuery - canalVList[i]) / span));
        return safeCanalU[i] + (safeCanalU[i + 1] - safeCanalU[i]) * t;
      }
    }
    return safeCanalU[safeCanalU.length - 1];
  }

  const nwCanalJunction = fromUV(getCanalUAtV(vNorth), vNorth);

  // 7a. Internal North Canal Wall
  const vG1DriveNorth = toUV(g1DriveNorth.x, g1DriveNorth.z).v;
  const g1NorthTurn = fromUV(getCanalUAtV(vG1DriveNorth), vG1DriveNorth);
  const intNorthBank = [g1NorthTurn];
  for (let i = canalVList.length - 1; i >= 0; i--) {
    if (canalVList[i] < vG1DriveNorth - 2.0 && canalVList[i] > vNorth + 2.0) {
      intNorthBank.push(fromUV(safeCanalU[i], canalVList[i]));
    }
  }
  intNorthBank.push(nwCanalJunction);
  buildCompoundWallChain(
    [{ x: g1DriveNorth.x, z: g1DriveNorth.z }, ...simplifyPolyline(intNorthBank, 1.5)],
    'Internal Canal North'
  );

  // 7b. Internal South Canal Wall (attaches into Gate 2 north side wall)
  const vG1DriveSouth = toUV(g1DriveSouth.x, g1DriveSouth.z).v;
  const g1SouthTurn = fromUV(getCanalUAtV(vG1DriveSouth), vG1DriveSouth);
  const dCanalAtG2 = Math.min(gate2Data.tunnelLength - 0.5, getCanalUAtV(g2NorthUV.v));
  const g2NorthSideAttach = new THREE.Vector3(
    g2NorthLocalX,
    0,
    -dCanalAtG2
  ).applyMatrix4(gate2Data.group.matrixWorld);

  const intSouthBank = [g1SouthTurn];
  for (let i = 0; i < canalVList.length; i++) {
    if (canalVList[i] > vG1DriveSouth + 2.0 && canalVList[i] < g2NorthUV.v - 2.0) {
      intSouthBank.push(fromUV(safeCanalU[i], canalVList[i]));
    }
  }
  intSouthBank.push({ x: g2NorthSideAttach.x, z: g2NorthSideAttach.z });
  buildCompoundWallChain(
    [{ x: g1DriveSouth.x, z: g1DriveSouth.z }, ...simplifyPolyline(intSouthBank, 1.5)],
    'Internal Canal South'
  );

  // Recessed wet-stone embankment curbs along the West Canal banks so water looks deeply carved!
  const northBankEmbankPts = intNorthBank.map((p) => {
    const uv = toUV(p.x, p.z);
    return fromUV(Math.max(4.0, uv.u - 0.55), uv.v);
  });
  const southBankEmbankPts = intSouthBank.map((p) => {
    const uv = toUV(p.x, p.z);
    return fromUV(Math.max(4.0, uv.u - 0.55), uv.v);
  });
  scene.add(buildShorelineEmbankment(northBankEmbankPts, { height: 0.34, width: 0.9 }));
  scene.add(buildShorelineEmbankment(southBankEmbankPts, { height: 0.34, width: 0.9 }));

  // Lush Botanical Courtyard Garden strictly INSIDE the red box right of Gate 1 (without touching walls or Gate 1!)
  const gardenVMin = vG1DriveSouth + 0.65;
  const gardenVMax = g2NorthUV.v - 0.65;
  let gardenUMax = 19.0;
  for (let probeV = gardenVMin; probeV <= gardenVMax; probeV += 4.0) {
    const canalEdge = getCanalUAtV(probeV) - BOUNDARY_CONFIG.canalInnerClearance - 0.9;
    gardenUMax = Math.min(gardenUMax, canalEdge);
  }
  const garden = createGate1RightGarden({
    uMin: 1.4,
    uMax: Math.max(9.5, gardenUMax),
    vMin: gardenVMin,
    vMax: gardenVMax,
    fromUV,
    eastNormal: E,
    southNormal: S,
    lampPoolMat,
  });
  gate1GardenSystem = garden;
  scene.add(garden.group);
  registerGroupBoxColliders(garden.group, garden.colliders);
  sanctuaryPoolMeshes.push(...garden.poolMeshes);

  // 8. EXTENDED EAST THANE CREEK WALL & NORTH WALL (5 & 6 — Includes Canteen & SE Building!)
  let vSouthEast = Math.max(vBrimsSouth + 4.0, g2BackSouthUV.v + 4.0);
  for (const fp of campusBuildings) {
    const c = toUV(fp.cx, fp.cz);
    if (c.u > 110) {
      for (const p of fp.outer) {
        const uv = toUV(p.x, p.z);
        if (uv.v + 3.0 > vSouthEast) vSouthEast = uv.v + 3.0;
      }
    }
  }

  const eastVList = [];
  for (let v = vNorth; v <= vSouthEast - 2.0; v += 7.0) eastVList.push(v);
  eastVList.push(vSouthEast);

  const rawEastU = eastVList.map((v) => {
    // Always start probing strictly east of any campus building at this v (includes Canteen!)
    let minStartU = 75;
    for (const fp of campusBuildings) {
      for (const p of fp.outer) {
        const uv = toUV(p.x, p.z);
        if (Math.abs(uv.v - v) < 14 && uv.u + 3.5 > minStartU) {
          minStartU = uv.u + 3.5;
        }
      }
    }
    const creekU = probeEastCreekU(v, minStartU);
    return creekU !== null ? Math.max(minStartU, creekU) : null;
  });

  const filledEastU = fillNullSamples(rawEastU, 200.0);
  const smoothEastU = filledEastU.map((u, i) => {
    if (i === 0 || i === filledEastU.length - 1) return u;
    return filledEastU[i - 1] * 0.25 + u * 0.5 + filledEastU[i + 1] * 0.25;
  });

  const eastShorePts = simplifyPolyline(
    eastVList.map((v, i) => fromUV(smoothEastU[i], v)),
    2.4
  );
  const neShoreCorner = eastShorePts[0];
  const seShoreCorner = eastShorePts[eastShorePts.length - 1];

  const northEndPt = { x: Math.max(neShoreCorner.x, 144.2), z: Math.min(neShoreCorner.z, -153) };
  buildCompoundWallChain([nwOuterCorner, nwCanalJunction, northEndPt], 'North Wall');
  // Replace middle opaque East block wall along G-1 / Open Ground / G-2 (-114 < z < 48)
  // with the open panoramic low seawall curb + pergola railing in sportsComplexReplica.js!
  const eastNorthSeg = eastShorePts.filter((p) => p.z <= -114);
  const eastSouthSeg = eastShorePts.filter((p) => p.z >= 48);
  eastSouthAnchorPt = eastSouthSeg[0] || null;
  buildCompoundWallChain(
    [northEndPt, { x: 143.6, z: -130 }, { x: 141.6, z: -112 }],
    'East Thane Creek North'
  );
  if (eastNorthSeg.length >= 2) buildCompoundWallChain(eastNorthSeg, 'East Thane Creek Far North');
  if (eastSouthSeg.length >= 2) buildCompoundWallChain(eastSouthSeg, 'East Thane Creek South');
  if (eastShorePts.length > 0) {
    const midShore = eastShorePts[Math.floor(eastShorePts.length / 2)];
    teleportPoints.creekside = {
      x: 138.4,
      z: -26.0,
      lookX: 168.0,
      lookZ: -26.0,
    };
    const creekPolish = createCreekHorizonPolish({ eastShorePts, eastNormal: E });
    scene.add(creekPolish.group);
    skylineLightsMatRef = creekPolish.skylineLightsMat;
  }

  // 9. SOUTH CANAL WALL (7 — Follows the Exact Blue South Canal Bend From Gate 2 -> SE Corner!)
  const seCornerUV = toUV(seShoreCorner.x, seShoreCorner.z);
  const maxSouthSearch = BOUNDARY_CONFIG.southCanalSearchDepth ?? 115;

  const southUList = [];
  for (let u = g2BackSouthUV.u + 4.0; u <= seCornerUV.u - 4.0; u += 4.5) {
    southUList.push(u);
  }

  const rawSouthV = southUList.map((u) => {
    let vMinClear = g2BackSouthUV.v - 3.0;
    for (const fp of campusBuildings) {
      for (const p of fp.outer) {
        const uv = toUV(p.x, p.z);
        if (Math.abs(uv.u - u) < 12 && uv.v + 2.8 > vMinClear) {
          vMinClear = uv.v + 2.8;
        }
      }
    }

    // March South (+v) until hitting the real blue south canal water (hole-aware!)
    for (let v = vMinClear; v <= vMinClear + maxSouthSearch; v += 0.75) {
      if (isWaterUV(u, v) && isWaterUV(u, v + 2.5)) {
        return Math.max(vMinClear, v - BOUNDARY_CONFIG.creekShoreClearance);
      }
    }
    return null;
  });

  const filledSouthV = fillNullSamples(rawSouthV, seCornerUV.v);
  const smoothSouthV = filledSouthV.map((v, i) => {
    if (i === 0 || i === filledSouthV.length - 1) return v;
    return filledSouthV[i - 1] * 0.25 + v * 0.5 + filledSouthV[i + 1] * 0.25;
  });

  const southWallRaw = [{ x: g2BackSouth.x, z: g2BackSouth.z }];
  for (let i = 0; i < southUList.length; i++) {
    const pt = fromUV(southUList[i], smoothSouthV[i]);
    if (
      !pointInAnyFootprint(pt.x, pt.z, waterFootprints, 0.4) &&
      !pointInAnyFootprint(pt.x, pt.z, campusBuildings, 1.0)
    ) {
      southWallRaw.push(pt);
    }
  }
  southWallRaw.push(seShoreCorner);

  buildCompoundWallChain(simplifyPolyline(southWallRaw, 1.8), 'South Canal Wall');
}

// --- Instanced Campus Greenery & Street Lamps ---
function populateEnvironment() {
  const rng = createRng(191897);
  const shadeTrees = [];
  const palmTrees = [];

  const maxShade = isMobileDevice ? 130 : 150;
  const maxPalms = isMobileDevice ? 35 : 40;
  for (let i = 0; i < 1600 && shadeTrees.length < maxShade; i++) {
    const x = (rng() - 0.5) * 620;
    const z = (rng() - 0.5) * 620;
    if (Math.hypot(x, z) > 330) continue;
    if (isInsideClearZone(x, z)) continue;
    if (isNearAnyWall(x, z, 2.8)) continue;
    if (pointInAnyFootprint(x, z, buildingFootprints, 2.6)) continue;
    if (pointInAnyFootprint(x, z, waterFootprints, 1.5)) continue;
    if (isNearAnyRoad(x, z, 2.6)) continue;
    if (pointInAnyFootprint(x, z, greenFootprints, -6.0)) continue;

    const nearWater = pointInAnyFootprint(x, z, waterFootprints, 12.0);
    const scale = 0.8 + rng() * 0.65;
    if (nearWater && palmTrees.length < maxPalms && rng() < 0.55) {
      palmTrees.push({ x, z, scale, rot: rng() * Math.PI * 2 });
    } else {
      shadeTrees.push({ x, z, scale, rot: rng() * Math.PI * 2 });
    }
  }

  const dummy = new THREE.Object3D();

  if (shadeTrees.length > 0) {
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.35, 3.2, 7),
      new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.95 }),
      shadeTrees.length
    );
    const crown1Inst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(2.3, 1),
      new THREE.MeshStandardMaterial({ color: 0x3b8c3e, roughness: 0.88 }),
      shadeTrees.length
    );
    const crown2Inst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.65, 1),
      new THREE.MeshStandardMaterial({ color: 0x4ea84f, roughness: 0.85 }),
      shadeTrees.length
    );

    trunkInst.castShadow = true;
    crown1Inst.castShadow = true;
    crown1Inst.receiveShadow = true;
    crown2Inst.castShadow = false;

    const shadeColors = [
      new THREE.Color(0x2f7d32),
      new THREE.Color(0x3b8c3e),
      new THREE.Color(0x4b9944),
    ];

    shadeTrees.forEach((t, idx) => {
      dummy.position.set(t.x, 1.6 * t.scale, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x, 4.1 * t.scale, t.z);
      dummy.scale.set(t.scale * 1.05, t.scale * 0.85, t.scale * 1.05);
      dummy.updateMatrix();
      crown1Inst.setMatrixAt(idx, dummy.matrix);
      crown1Inst.setColorAt(idx, shadeColors[idx % shadeColors.length]);

      dummy.position.set(t.x + 0.5 * t.scale, 5.4 * t.scale, t.z - 0.3 * t.scale);
      dummy.scale.set(t.scale * 0.9, t.scale * 0.8, t.scale * 0.9);
      dummy.updateMatrix();
      crown2Inst.setMatrixAt(idx, dummy.matrix);
    });
    scene.add(trunkInst, crown1Inst, crown2Inst);
    foliageGroups.push(
      { mesh: trunkInst, fullCount: shadeTrees.length },
      { mesh: crown1Inst, fullCount: shadeTrees.length },
      { mesh: crown2Inst, fullCount: shadeTrees.length }
    );
  }

  function createPalmCrownGeometry() {
    const parts = [];
    const crownCore = new THREE.SphereGeometry(0.45, 7, 5);
    parts.push(crownCore);

    const buildFrond = (angleY, length, width, droop, lift) => {
      const geo = new THREE.BoxGeometry(width, 0.07, length, 1, 1, 3);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i) + length * 0.5;
        const t = z / length;
        const taper = 1 - t * 0.82;
        pos.setX(i, pos.getX(i) * taper);
        pos.setY(i, pos.getY(i) + lift * t - droop * t * t);
        pos.setZ(i, z);
      }
      geo.computeVertexNormals();
      geo.rotateY(angleY);
      return geo;
    };

    for (let i = 0; i < 7; i++) {
      parts.push(buildFrond((i * Math.PI * 2) / 7, 3.1, 0.52, 1.55, 0.95));
    }
    for (let i = 0; i < 5; i++) {
      parts.push(buildFrond((i * Math.PI * 2) / 5 + 0.35, 2.2, 0.42, 0.75, 1.15));
    }
    return mergeGeometries(parts, false);
  }

  if (palmTrees.length > 0) {
    const palmTrunk = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.28, 7.2, 7),
      new THREE.MeshStandardMaterial({ color: 0x7c6248, roughness: 0.92 }),
      palmTrees.length
    );
    const palmCrown = new THREE.InstancedMesh(
      createPalmCrownGeometry(),
      new THREE.MeshStandardMaterial({ color: 0x3b8f42, roughness: 0.82 }),
      palmTrees.length
    );
    palmTrunk.castShadow = true;
    palmCrown.castShadow = true;
    palmCrown.receiveShadow = true;

    palmTrees.forEach((p, idx) => {
      dummy.position.set(p.x, 3.6 * p.scale, p.z);
      dummy.rotation.set(0.06, p.rot, 0.05);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      palmTrunk.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x + 0.32 * p.scale, 7.1 * p.scale, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      palmCrown.setMatrixAt(idx, dummy.matrix);
    });
    scene.add(palmTrunk, palmCrown);
    foliageGroups.push(
      { mesh: palmTrunk, fullCount: palmTrees.length },
      { mesh: palmCrown, fullCount: palmTrees.length }
    );
  }

  const validLamps = lampPositions.filter(
    (l) =>
      !isInsideClearZone(l.x, l.z) &&
      !isNearAnyWall(l.x, l.z, 1.2) &&
      !pointInAnyFootprint(l.x, l.z, buildingFootprints, 1.2) &&
      !pointInAnyFootprint(l.x, l.z, waterFootprints, 0.5)
  );
  if (validLamps.length > 0) {
    const poleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.08, 0.13, 5.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.5 }),
      validLamps.length
    );
    const bulbInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.26, 10, 10),
      lampBulbMat,
      validLamps.length
    );
    const lampHaloMesh = new THREE.SphereGeometry(
      1.55,
      isMobileDevice ? 10 : 14,
      isMobileDevice ? 8 : 10
    );
    lampHaloInst = new THREE.InstancedMesh(lampHaloMesh, lampHaloMat, validLamps.length);
    lampHaloInst.frustumCulled = false;
    lampHaloInst.visible = false;

    lampPoolInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(17.5, 17.5),
      lampPoolMat,
      validLamps.length
    );
    lampPoolInst.frustumCulled = false;
    lampPoolInst.visible = false;

    lampConeInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.28, 4.9, 5.4, 12, 1, true),
      lampConeMat,
      validLamps.length
    );
    lampConeInst.frustumCulled = false;
    lampConeInst.visible = false;
    poleInst.castShadow = !isMobileDevice;

    validLamps.forEach((l, idx) => {
      dummy.position.set(l.x, 2.7, l.z);
      dummy.rotation.set(0, l.angle, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(l.x, 5.5, l.z);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(idx, dummy.matrix);
      lampHaloInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(l.x, 0.08, l.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      lampPoolInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(l.x, 2.78, l.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      lampConeInst.setMatrixAt(idx, dummy.matrix);
    });
    scene.add(poleInst, bulbInst, lampHaloInst, lampPoolInst, lampConeInst);

    // Register virtual PointLight per streetlamp (capped dynamically by buildDynamicPointLightPool!)
    const lightCount = Math.min(isMobileDevice ? 22 : 40, validLamps.length);
    for (let i = 0; i < lightCount; i++) {
      const lampIndex =
        lightCount === 1
          ? 0
          : Math.round((i * (validLamps.length - 1)) / (lightCount - 1));
      const lamp = validLamps[lampIndex];
      const light = new THREE.PointLight(0xffb35c, 0, 34, 1.4);
      light.position.set(lamp.x, 5.0, lamp.z);
      scene.add(light);
      campusLampLights.push(light);
    }
  }
}

// --- Teleport Helper ---
function teleportTo(point, { force = false } = {}) {
  if (!point) return;
  if (!force && miniGames?.isTeleportBlocked()) {
    showCoffeeToast('🕵️ Teleport is disabled during Hide & Seek!');
    return;
  }
  if (seatedAt) {
    seatedAt = null;
    seatedSeatIndex = -1;
    setAvatarSeatedPose(player, false);
  }
  freeCamMode = false;
  controls.enablePan = false;
  mobileControls?.setFreeCamActive(false);
  player.position.set(point.x, point.y ?? 0, point.z);
  resolveCollisions(player.position, 0.8);

  const dx = point.lookX - player.position.x;
  const dz = point.lookZ - player.position.z;
  const len = Math.hypot(dx, dz) || 1;
  const cameraDistance = point.cameraDistance ?? 12;
  player.rotation.y = Math.atan2(dx, dz);
  cameraUnderStructure = false;

  camera.position.set(
    player.position.x - (dx / len) * cameraDistance,
    player.position.y + (point.cameraHeight ?? 6.0),
    player.position.z - (dz / len) * cameraDistance
  );
  controls.target.set(
    player.position.x,
    player.position.y + (point.targetHeight ?? 2.0),
    player.position.z
  );
  controls.update();
  updateInteriorVisibility();
  updateLightPool(true);
  multiplayer.syncNow();
}

// --- Load Campus GeoJSON ---
async function loadCampus() {
  const res = await fetch('/campus.geojson');
  const data = await res.json();

  const roadFeatures = [];
  const rawBuildings = [];
  const landscapeGroup = new THREE.Group();
  allRoofsGroup = new THREE.Group();

  for (const feature of data.features) {
    const props = feature.properties || {};
    const geom = feature.geometry;
    if (!geom) continue;

    if (props.natural === 'water' || props.waterway) {
      for (const poly of getPolygons(geom)) {
        waterFootprints.push(makeFootprintRecord(poly));
        const geo = new THREE.ShapeGeometry(buildShape(poly));
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, waterMat);
        mesh.position.y = 0.028;
        mesh.receiveShadow = false;
        landscapeGroup.add(mesh);
      }
      continue;
    }

    if (
      props.leisure ||
      ['grass', 'recreation_ground', 'meadow', 'forest'].includes(props.landuse) ||
      ['wood', 'scrub'].includes(props.natural)
    ) {
      for (const poly of getPolygons(geom)) {
        const isSportsTurf = feature.id === 'way/234982542' || /^turf$/i.test((props.name || '').trim());
        // Replace old single turf polygon with G-1 + Open Ground + G-2 replica
        if (isSportsTurf) continue;
        const fp = makeFootprintRecord(poly, { name: props.name || '' });
        greenFootprints.push(fp);
        // Replace flat green basketball court rectangle with our high-detail replica
        if (feature.id === 'way/969607266') continue;
        const geo = new THREE.ShapeGeometry(buildShape(poly));
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, turfMat);
        mesh.position.y = 0.032;
        mesh.receiveShadow = true;
        landscapeGroup.add(mesh);
      }
      continue;
    }

    if (props.highway && geom.type === 'LineString') {
      // Remove the cramped old perimeter footpath hugging the turf & Polytechnic north wall
      // (indices 17..23 of way/1482007593) — replaced by the wide creekside pergola promenade!
      if (feature.id === 'way/1482007593' && geom.coordinates.length >= 26) {
        roadFeatures.push({ coords: geom.coordinates.slice(0, 17), props });
        roadFeatures.push({ coords: geom.coordinates.slice(24), props });
      } else {
        roadFeatures.push({ coords: geom.coordinates, props });
      }
      continue;
    }

    if (props.building) {
      const polys = getPolygons(geom);
      if (polys.length === 0) continue;
      const id = feature.id || props['@id'] || 'unknown';
      rawBuildings.push({
        id,
        props,
        polys,
        name: props.name || 'Unnamed Building',
        footprint: makeFootprintRecord(polys[0], { id, name: props.name || '' }),
      });
    }
  }

  buildRoadsFromFeatures(roadFeatures);
  const rb = detectedRoundabout || { cx: -32, cz: 84, avgR: 8.5, innerR: 5.5 };
  const axis = detectCampusAxisAndOuterRoad(rb, rawBuildings);
  const { westWallLine, westCum, g1Proj } = axis;

  const deletedIds = new Set(DELETE_BUILDING_IDS);
  let gate2Record = rawBuildings.find((b) => isGate2Named(b.props, b.id)) || null;
  let bestGate2S = Infinity;

  for (const b of rawBuildings) {
    if (b.id === 'way/352965428') continue;
    const pr = projectOntoPolyline(b.footprint.cx, b.footprint.cz, westWallLine, westCum, rb.cx, rb.cz);
    const deltaS = pr.s - g1Proj.s;

    // Auto-delete the small building on the left side of the Gate 1 driveway
    if (
      deltaS >= -46 &&
      deltaS <= -3 &&
      pr.signedInward >= 1.0 &&
      pr.signedInward <= 32.0 &&
      b.footprint.diag < 42
    ) {
      deletedIds.add(b.id);
      continue;
    }

    // Auto-detect Gate 2 building on the southwest corner
    if (
      !gate2Record &&
      deltaS >= 18 &&
      deltaS <= 105 &&
      pr.signedInward >= 0.0 &&
      pr.signedInward <= 32.0 &&
      b.footprint.diag < 50 &&
      deltaS < bestGate2S
    ) {
      bestGate2S = deltaS;
      gate2Record = b;
    }
  }

  for (const b of rawBuildings) {
    if (deletedIds.has(b.id)) continue;
    if (gate2Record && b.id === gate2Record.id) continue;
    if (b.id === 'way/354226632' || b.id === 'way/1482007596') {
      for (const poly of b.polys) {
        const label = b.id === 'way/354226632' ? 'Campus Canteen' : 'Campus Cafe';
        buildingFootprints.push(makeFootprintRecord(poly, { id: b.id, name: label }));
      }
      continue;
    }

    const { id, props, polys } = b;
    const isPolytechnic = /polytechnic/i.test(props.name || '');
    const override = BUILDING_OVERRIDES[id] || {};
    const floors = isPolytechnic
      ? 3
      : override.floors ||
        (props['building:levels'] ? parseFloat(props['building:levels']) : null) ||
        (props.height ? Math.max(1, Math.round(parseFloat(props.height) / FLOOR_HEIGHT)) : 4);
    const height = floors * FLOOR_HEIGHT;

    const paletteKey = isPolytechnic
      ? 'vpmPolytechnic'
      : override.palette || defaultPaletteNames[hashString(id) % defaultPaletteNames.length];
    const { wallMat, roofMat, trimMat } = facadeMaterials[paletteKey];
    const displayName = override.name || props.name || 'Unnamed Building';

    for (const poly of polys) {
      const fp = makeFootprintRecord(poly, { id, name: displayName });
      buildingFootprints.push(fp);
      const bestEdge = isPolytechnic ? findPolytechnicFrontEdge(fp.outer, g1Proj) : null;
      let doorway = null;
      if (bestEdge) {
        const frontRotY = Math.atan2(bestEdge.nx, bestEdge.nz);
        const aPt = fp.outer[bestEdge.index];
        const bPt = fp.outer[bestEdge.index + 1];
        const edgeDx = (bPt.x - aPt.x) / (bestEdge.length || 1);
        const edgeDz = (bPt.z - aPt.z) / (bestEdge.length || 1);
        const uSign = edgeDx * Math.cos(frontRotY) + edgeDz * -Math.sin(frontRotY) >= 0 ? 1 : -1;
        const balconyOpenings = [
          { u: -7.0, width: 2.8 },
          { u: 5.4, width: 4.0 },
          { u: 17.5, width: 2.8 },
        ].filter((d) => Math.abs(d.u) + d.width / 2 < bestEdge.length / 2 - 1.6);
        doorway = { edgeIndex: bestEdge.index, width: 3.8, uSign, balconyOpenings };
      }
      let buildingMeshes;
      let center;
      let brimsSplitPolys = null;

      if (id === 'way/352965428' && poly[0] && poly[0].length >= 58 && height > FLOOR_HEIGHT * 2.2) {
        // Carve TWO walkable 2-floor arch passages flanking the BRIMS grand stairs:
        //   - North passage (between ring edges 47..48 and 36..37)
        //   - South passage (between ring edges 52..53 and 24..25)
        // Upper floors (y >= 2 * FLOOR_HEIGHT) remain completely solid overhead bridging the wings!
        const r0 = poly[0];
        const cutH = FLOOR_HEIGHT * 2;
        const northPoly = [[...r0.slice(37, 48), r0[37]]];
        const midPoly = [[...r0.slice(25, 37), ...r0.slice(48, 53), r0[25]]];
        const southPoly = [[...r0.slice(53, 58), ...r0.slice(0, 25), r0[53]]];
        brimsSplitPolys = [northPoly, midPoly, southPoly];

        buildingMeshes = [];
        for (const subPoly of brimsSplitPolys) {
          const subGeo = new THREE.ExtrudeGeometry(buildShape(subPoly), {
            depth: cutH,
            bevelEnabled: false,
            UVGenerator: ArchitecturalUVGenerator,
          });
          subGeo.rotateX(-Math.PI / 2);
          const subMesh = new THREE.Mesh(subGeo, [roofMat, wallMat]);
          subMesh.castShadow = true;
          subMesh.receiveShadow = true;
          buildingMeshes.push(subMesh);
        }

        // Upper solid floors (exact integer multiple of FLOOR_HEIGHT so windows line up cleanly!)
        const upperGeo = new THREE.ExtrudeGeometry(buildShape(poly), {
          depth: height - cutH,
          bevelEnabled: false,
          UVGenerator: ArchitecturalUVGenerator,
        });
        upperGeo.rotateX(-Math.PI / 2);
        const upperMesh = new THREE.Mesh(upperGeo, [roofMat, wallMat]);
        upperMesh.position.y = cutH;
        upperMesh.castShadow = true;
        upperMesh.receiveShadow = true;
        upperGeo.computeBoundingBox();
        center = new THREE.Vector3();
        upperGeo.boundingBox.getCenter(center);
        center.y += cutH;
        buildingMeshes.push(upperMesh);

        // Save split ground-level footprints for smart A* pathfinding shortcuts!
        brimsGroundSplitFootprints = brimsSplitPolys.map((sp, idx) =>
          makeFootprintRecord(sp, { id: `way/352965428#wing${idx}`, name: displayName })
        );

        // Subtle granite threshold floor slab under each carved archway
        const thresholdMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ab, roughness: 0.86 });
        for (const pIdx of [
          [47, 48, 36, 37],
          [52, 53, 24, 25],
        ]) {
          const wPts = pIdx.map((vi) => {
            const m = lonLatToMeters(r0[vi][0], r0[vi][1]);
            return { x: m.x, z: -m.y };
          });
          const pShape = new THREE.Shape();
          pShape.moveTo(wPts[0].x, -wPts[0].z);
          for (let k = 1; k < wPts.length; k++) pShape.lineTo(wPts[k].x, -wPts[k].z);
          pShape.closePath();
          const pGeo = new THREE.ShapeGeometry(pShape);
          pGeo.rotateX(-Math.PI / 2);
          const pMesh = new THREE.Mesh(pGeo, thresholdMat);
          pMesh.position.y = 0.048;
          pMesh.receiveShadow = true;
          scene.add(pMesh);
        }
      } else if (doorway) {
        buildingMeshes = createHollowBuildingShell(poly, height, wallMat, roofMat, doorway);
        center = new THREE.Vector3(fp.cx, height / 2, fp.cz);
      } else {
        const extrudeGeo = new THREE.ExtrudeGeometry(buildShape(poly), {
          depth: height,
          bevelEnabled: false,
          UVGenerator: ArchitecturalUVGenerator,
        });
        extrudeGeo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(extrudeGeo, [roofMat, wallMat]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        extrudeGeo.computeBoundingBox();
        center = new THREE.Vector3();
        extrudeGeo.boundingBox.getCenter(center);
        buildingMeshes = [mesh];
      }

      const buildingUserData = {
        id,
        name: displayName,
        floors,
        height,
        paletteKey,
        center: { x: Math.round(center.x), z: Math.round(center.z) },
      };

      for (const mesh of buildingMeshes) {
        scene.add(mesh);
        if (mesh.isMesh) {
          mesh.userData = buildingUserData;
          clickableBuildings.push(mesh);
        }
      }
      if (brimsSplitPolys) {
        const cutH = FLOOR_HEIGHT * 2;
        for (const subPoly of brimsSplitPolys) {
          registerPolygonCollider(subPoly, null, { minY: 0, maxY: cutH - 0.1 });
        }
        registerPolygonCollider(poly, null, { minY: cutH, maxY: height });
      } else {
        registerPolygonCollider(poly, doorway);
      }
      if (isPolytechnic || id === 'way/352965428') {
        addRoofDetails(fp.outer, height, trimMat, override.hasWaterTanks ?? floors >= 3);
      } else {
        const prWall = projectOntoPolyline(fp.cx, fp.cz, westWallLine, westCum, rb.cx, rb.cz);
        const isOuterCommercial = prWall.signedInward < 0.5 || Math.hypot(fp.cx, fp.cz) > 125;
        surroundingBuildingSpecs.push({
          id,
          outerXZ: fp.outer,
          height,
          floors,
          hasTanks: override.hasWaterTanks ?? floors >= 3,
          isAcademic: /vpm|college|school|institute|vidya|polytechnic|brims|hospitality|management|bandodkar|bedekar/i.test(displayName),
          isOuterCommercial,
          trimHex: FACADE_PALETTES[paletteKey]?.trim,
        });
      }

      if (bestEdge) {
        const {
          group: frontage,
          colliderBoxes,
          localSeats: balconySeats,
          localBalconyFloors,
          updateLighting: updatePolyFrontLighting,
        } = createPolytechnicFrontage(bestEdge.length, height, {
          balconyDoorways: doorway?.balconyOpenings || [],
        });
        polytechnicFrontageLighting = updatePolyFrontLighting;
        frontage.position.set(
          bestEdge.mx + bestEdge.nx * 0.2,
          0,
          bestEdge.mz + bestEdge.nz * 0.2
        );
        frontage.rotation.y = Math.atan2(bestEdge.nx, bestEdge.nz);
        scene.add(frontage);
        frontage.updateMatrixWorld(true);
        registerGroupBoxColliders(frontage, colliderBoxes);

        // Register walkable 1st & 2nd floor balcony deck floors & bench seats in world space
        for (const bf of localBalconyFloors || []) {
          const ring = [
            new THREE.Vector3(bf.minX, 0, bf.minZ),
            new THREE.Vector3(bf.maxX, 0, bf.minZ),
            new THREE.Vector3(bf.maxX, 0, bf.maxZ),
            new THREE.Vector3(bf.minX, 0, bf.maxZ),
          ].map((v) => {
            v.applyMatrix4(frontage.matrixWorld);
            return { x: v.x, z: v.z };
          });
          interiorFloorAreas.push({ outer: ring, height: bf.height });
        }
        for (const ls of balconySeats || []) {
          const wp = new THREE.Vector3(ls.x, ls.y, ls.z).applyMatrix4(frontage.matrixWorld);
          computerLabSeats.push({
            x: wp.x,
            y: ls.y,
            z: wp.z,
            rotation: frontage.rotation.y + (ls.rotation || 0),
            standOffset: ls.standOffset ?? 0.9,
            prompt: ls.prompt,
          });
        }
        const b1Pos = new THREE.Vector3(5.4, 0, 1.35).applyMatrix4(frontage.matrixWorld);
        const b1Look = new THREE.Vector3(5.4, 0, 18.0).applyMatrix4(frontage.matrixWorld);
        teleportPoints.polytechnicBalcony1 = {
          x: b1Pos.x,
          y: FLOOR_HEIGHT,
          z: b1Pos.z,
          lookX: b1Look.x,
          lookZ: b1Look.z,
          cameraDistance: 5.5,
          cameraHeight: 1.95,
        };
        teleportPoints.polytechnicBalcony2 = {
          x: b1Pos.x,
          y: FLOOR_HEIGHT * 2,
          z: b1Pos.z,
          lookX: b1Look.x,
          lookZ: b1Look.z,
          cameraDistance: 5.5,
          cameraHeight: 1.95,
        };

        polytechnicInteriorSystem = createPolytechnicInteriorSystem({
          rings: poly,
          bestEdge,
          buildShape,
          floorHeight: FLOOR_HEIGHT,
          lowPower: isMobileDevice,
        });
        scene.add(polytechnicInteriorSystem.interiorGroup, ...polytechnicInteriorSystem.slabMeshes);
        registerGroupBoxColliders(
          polytechnicInteriorSystem.interiorGroup,
          polytechnicInteriorSystem.colliderBoxes
        );
        computerLabSeats.push(...polytechnicInteriorSystem.seats);
        for (const h of polytechnicInteriorSystem.floorHeights) {
          interiorFloorAreas.push({ outer: fp.outer, height: h });
        }
        Object.assign(teleportPoints, polytechnicInteriorSystem.teleportPoints);
        console.log('[Polytechnic] Mounted full 3-floor interior & facade');
      }

      if (override.name || props.name) {
        const label = createLabelSprite(displayName);
        label.position.set(center.x, height + 5.5, center.z);
        scene.add(label);
        buildingLabelSprites.push(label);
      }
    }
  }

  placeHeroLandmarksAndBoundary(axis, gate2Record);

  bistroSystem = createCanteenAndCafe({ createAvatar, lowPower: isMobileDevice });
  const { cafe, canteen } = bistroSystem;
  scene.add(cafe.group, canteen.group);
  registerGroupBoxColliders(cafe.group, cafe.colliders);
  registerGroupBoxColliders(canteen.group, canteen.colliders);

  const registerBistroClickable = (buildingGroup, meta, labelY) => {
    buildingGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData = meta;
        clickableBuildings.push(child);
      }
    });
    const label = createLabelSprite(meta.name);
    label.position.set(meta.center.x, labelY, meta.center.z);
    scene.add(label);
    buildingLabelSprites.push(label);
  };

  registerBistroClickable(
    cafe.group,
    {
      id: 'way/1482007596',
      name: 'Campus Cafe',
      floors: 1,
      height: 6.2,
      paletteKey: 'cozyBrickBistro',
      center: { x: 26, z: 162 },
    },
    7.8
  );
  registerBistroClickable(
    canteen.group,
    {
      id: 'way/354226632',
      name: 'Campus Canteen',
      floors: 1,
      height: 9.4,
      paletteKey: 'cozyBrickTerracotta',
      center: { x: 76, z: 76 },
    },
    10.8
  );

  landmarkClearZones.push({ x: 25.8, z: 161.9, r: 19 });
  landmarkClearZones.push({ x: 76.0, z: 75.5, r: 27 });
  computerLabSeats.push(...cafe.seats, ...canteen.seats);
  interiorFloorAreas.push(
    { outer: cafe.floorRing, height: 0.14 },
    { outer: canteen.floorRing, height: 0.18 }
  );
  teleportPoints.cafe = cafe.teleportPoint;
  teleportPoints.canteen = canteen.teleportPoint;

  // Compact non-enterable Stationery & Print Shop flush against BRIMS SE wing near (22, 78) facing (35, 79)
  const brimsRec = rawBuildings.find((b) => b.id === 'way/352965428');
  if (brimsRec && brimsRec.polys.length > 0) {
    const brimsOuter = ringToWorldXZ(brimsRec.polys[0][0]);
    let bestShopEdge = null;
    let bestShopDist = Infinity;
    for (let i = 0; i < brimsOuter.length - 1; i++) {
      const a = brimsOuter[i], b = brimsOuter[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 8) continue;
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      const d = Math.hypot(mx - 22.0, mz - 77.6);
      if (d < bestShopDist) {
        bestShopDist = d;
        let nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
        if (pointInRing(mx + nx * 1.0, mz + nz * 1.0, brimsOuter)) {
          nx = -nx;
          nz = -nz;
        }
        bestShopEdge = { mx, mz, nx, nz };
      }
    }
    if (bestShopEdge) {
      stationerySystem = createStationeryShop({
        position: { x: bestShopEdge.mx, z: bestShopEdge.mz },
        rotationY: Math.atan2(bestShopEdge.nx, bestShopEdge.nz),
        createAvatar: (opts = {}) => createAvatar({ ...opts, castShadow: false }),
        lowPower: isMobileDevice,
      });
      scene.add(stationerySystem.group);
      registerGroupBoxColliders(stationerySystem.group, stationerySystem.colliders);
      const shopLabel = createLabelSprite('Stationery & Print Shop');
      shopLabel.position.set(
        bestShopEdge.mx + bestShopEdge.nx * 1.8,
        5.1,
        bestShopEdge.mz + bestShopEdge.nz * 1.8
      );
      scene.add(shopLabel);
      buildingLabelSprites.push(shopLabel);
      landmarkClearZones.push({
        x: stationerySystem.interactPos.x,
        z: stationerySystem.interactPos.z,
        r: 7.5,
      });
      teleportPoints.stationery = stationerySystem.teleportPoint;
    }
  }

  batchGroupMeshes(landscapeGroup, { forceNoCastShadow: true });
  landscapeGroupRef = landscapeGroup;
  scene.add(landscapeGroup);
  batchGroupMeshes(allRoofsGroup, { forceNoCastShadow: isMobileDevice });
  scene.add(allRoofsGroup);
  surroundingArchSystem = createSurroundingArchitectureSystem({
    buildings: surroundingBuildingSpecs,
    floorHeight: FLOOR_HEIGHT,
    pointInRing,
    isMobile: isMobileDevice,
  });
  scene.add(surroundingArchSystem.group);
  trafficSystem = createOuterRoadTraffic({
    outerRoadPts: axis.outerRoadPts,
    isMobile: isMobileDevice,
  });
  scene.add(trafficSystem.group);
  puddlesSystem = createPuddlesSystem({
    roadSegments,
    isPointBlocked: (x, z, r) => pointInAnyFootprint(x, z, buildingFootprints, r),
    isMobile: isMobileDevice,
  });
  scene.add(puddlesSystem.group);
  weatherSystem = createWeatherSystem({
    isMobile: isMobileDevice,
    onToast: showCoffeeToast,
    audio,
  });
  scene.add(weatherSystem.group);

  // Build expanded G-1 Turf Arena, Open Ground, G-2 Turf Arena, Creeper Pergola Promenade & Jungle Grove
  sportsComplexSystem = createSportsComplexReplica({
    createScooter,
    eastSouthAnchor: eastSouthAnchorPt,
  });
  batchGroupMeshes(sportsComplexSystem.group, { forceNoCastShadow: isMobileDevice });
  scene.add(sportsComplexSystem.group);
  registerGroupBoxColliders(sportsComplexSystem.group, sportsComplexSystem.colliders);
  if (Array.isArray(sportsComplexSystem.sewallSegments)) {
    for (const seg of sportsComplexSystem.sewallSegments) {
      compoundWallSegments.push({ ax: seg.ax, az: seg.az, bx: seg.bx, bz: seg.bz });
      buildingColliders.push({
        minX: Math.min(seg.ax, seg.bx) - 0.5,
        maxX: Math.max(seg.ax, seg.bx) + 0.5,
        minZ: Math.min(seg.az, seg.bz) - 0.5,
        maxZ: Math.max(seg.az, seg.bz) + 0.5,
        segments: [{ ax: seg.ax, az: seg.az, bx: seg.bx, bz: seg.bz }],
      });
    }
  }
  sanctuaryPoolMeshes.push(...sportsComplexSystem.poolMeshes);
  landmarkClearZones.push(...sportsComplexSystem.clearZones);
  detectedSportsPitch = sportsComplexSystem.g1PitchInfo;
  miniGames?.setPitchInfo(detectedSportsPitch);
  teleportPoints.turf = { x: 73.5, z: 17.0, lookX: 106.0, lookZ: 17.0 };
  teleportPoints.creekside = { x: 138.4, z: -26.0, lookX: 168.0, lookZ: -26.0 };
  // Push G-1 and G-2 rectangles to mini-map greens so radar reflects the real 2-turf layout
  for (const [gx0, gz0, gx1, gz1, gName] of [
    [81, -5, 131, 39, 'Turf G-1'],
    [99, -96, 132, -52, 'Turf G-2'],
  ]) {
    const outer = [
      { x: gx0, z: gz0 },
      { x: gx1, z: gz0 },
      { x: gx1, z: gz1 },
      { x: gx0, z: gz1 },
      { x: gx0, z: gz0 },
    ];
    greenFootprints.push({ outer, cx: (gx0 + gx1) * 0.5, cz: (gz0 + gz1) * 0.5, name: gName });
  }
  // Register promenade segments for A* smart pathfinding
  for (let i = 0; i < sportsComplexSystem.promenadePts.length - 1; i++) {
    const a = sportsComplexSystem.promenadePts[i];
    const b = sportsComplexSystem.promenadePts[i + 1];
    roadSegments.push({
      ax: a.x,
      az: a.z,
      bx: b.x,
      bz: b.z,
      halfWidth: 1.9,
      minX: Math.min(a.x, b.x) - 2.0,
      maxX: Math.max(a.x, b.x) + 2.0,
      minZ: Math.min(a.z, b.z) - 2.0,
      maxZ: Math.max(a.z, b.z) + 2.0,
    });
  }

  landmarkClearZones.push({ x: 20, z: -5, r: 8 });
  populateEnvironment();
  // Add soft warm sanctuary ground spill pools at Gate 1, Cafe, Canteen & Stationery
  const sanctuarySpots = [];
  if (teleportPoints.gate1) {
    const g1Dx = teleportPoints.gate1.lookX - teleportPoints.gate1.x;
    const g1Dz = teleportPoints.gate1.lookZ - teleportPoints.gate1.z;
    const g1Len = Math.hypot(g1Dx, g1Dz) || 1;
    sanctuarySpots.push({
      x: teleportPoints.gate1.x + (g1Dx / g1Len) * 6.5,
      z: teleportPoints.gate1.z + (g1Dz / g1Len) * 6.5,
      size: 24,
    });
  }
  if (teleportPoints.cafe) sanctuarySpots.push({ x: teleportPoints.cafe.x, z: teleportPoints.cafe.z, size: 28 });
  if (teleportPoints.canteen) sanctuarySpots.push({ x: teleportPoints.canteen.x, z: teleportPoints.canteen.z, size: 34 });
  if (teleportPoints.stationery) sanctuarySpots.push({ x: teleportPoints.stationery.x, z: teleportPoints.stationery.z, size: 20 });
  for (const sp of sanctuarySpots) {
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(sp.size, sp.size), lampPoolMat);
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(sp.x, 0.085, sp.z);
    spill.visible = false;
    scene.add(spill);
    sanctuaryPoolMeshes.push(spill);
  }
  if (teleportPoints.cafe && teleportPoints.canteen) {
    const courtyard = createCourtyardPlaza({
      cafePt: teleportPoints.cafe,
      canteenPt: teleportPoints.canteen,
      lampPoolMat,
      lampBulbMat,
      isPointBlocked: (x, z, r) => pointInAnyFootprint(x, z, buildingFootprints, r),
    });
    scene.add(courtyard.group);
    registerGroupBoxColliders(courtyard.group, courtyard.colliders);
    computerLabSeats.push(...courtyard.seats);
    sanctuaryPoolMeshes.push(...courtyard.poolMeshes);

    // Place the glowing Hide & Seek Lobby Circle right on the open courtyard spot marked in the user screenshot!
    const cdx = teleportPoints.canteen.x - teleportPoints.cafe.x;
    const cdz = teleportPoints.canteen.z - teleportPoints.cafe.z;
    const cdist = Math.hypot(cdx, cdz) || 1;
    const cux = cdx / cdist;
    const cuz = cdz / cdist;
    const cnx = -cuz;
    const cnz = cux;
    const cmx = (teleportPoints.cafe.x + teleportPoints.canteen.x) * 0.5;
    const cmz = (teleportPoints.cafe.z + teleportPoints.canteen.z) * 0.5;
    // Open concrete pocket clear of the central tree island, benches, and both shrub planters!
    miniGames?.setLobbyPosition('hs', cmx + cux * 6.0 - cnx * 1.8, cmz + cuz * 6.0 - cnz * 1.8, 0.095);
  }
  polyCourtyardSystem = createPolyCourtyardReplica({
    createScooter,
    lampPoolMat,
    brimsHeight: (BUILDING_OVERRIDES['way/352965428']?.floors || 4) * FLOOR_HEIGHT,
  });
  polyCourtyardSystem.group.userData.noCameraCollide = true;
  registerGroupBoxColliders(polyCourtyardSystem.group, polyCourtyardSystem.colliders);
  registerGroupBoxColliders(polyCourtyardSystem.courtRoot, polyCourtyardSystem.courtColliders);
  batchGroupMeshes(polyCourtyardSystem.group, { forceNoCastShadow: isMobileDevice });
  scene.add(polyCourtyardSystem.group);
  sanctuaryPoolMeshes.push(...polyCourtyardSystem.poolMeshes);
  applyTimeOfDay(timeIndex, true);
  buildDynamicPointLightPool();
  graphicsController.applyCurrent();
  updateLightPool(true);

  if (teleportPoints.gate1) {
    const jitter = (Math.random() - 0.5) * 4.8;
    const g1dx = teleportPoints.gate1.lookX - teleportPoints.gate1.x;
    const g1dz = teleportPoints.gate1.lookZ - teleportPoints.gate1.z;
    const g1len = Math.hypot(g1dx, g1dz) || 1;
    const perpX = -g1dz / g1len;
    const perpZ = g1dx / g1len;
    teleportTo({
      ...teleportPoints.gate1,
      x: teleportPoints.gate1.x + perpX * jitter,
      z: teleportPoints.gate1.z + perpZ * jitter,
    });
  } else {
    player.position.set(bestSpawn.x, 0, bestSpawn.z);
    snapFollowCamera();
  }
  updateInteriorVisibility();
  updateLightPool(true);
  buildCameraOccluders();

  // Push real campus.geojson data to Mini-Map & Fast-Travel Directory
  const mapRoads = roadFeatures.map((rf) =>
    rf.coords.map(([lon, lat]) => {
      const m = lonLatToMeters(lon, lat);
      return { x: m.x, z: -m.y };
    })
  );
  if (sportsComplexSystem?.promenadePts?.length) {
    mapRoads.push(sportsComplexSystem.promenadePts);
  }
  const mapPins = [
    teleportPoints.gate1 && { id: 'gate1', label: 'Gate 1', icon: '🚪', color: '#93c5fd', ...teleportPoints.gate1 },
    teleportPoints.polytechnicGround && { id: 'polytechnic', label: 'Polytechnic', icon: '🏛️', color: '#fbbf24', ...teleportPoints.polytechnicGround },
    teleportPoints.cafe && { id: 'cafe', label: 'Cafe', icon: '☕', color: '#fb923c', ...teleportPoints.cafe },
    teleportPoints.stationery && { id: 'stationery', label: 'Stationery', icon: '🛍️', color: '#c084fc', ...teleportPoints.stationery },
    teleportPoints.canteen && { id: 'canteen', label: 'Canteen', icon: '🍔', color: '#f87171', ...teleportPoints.canteen },
    teleportPoints.turf && { id: 'turf', label: 'Sports Turf', icon: '⚽', color: '#4ade80', ...teleportPoints.turf },
    teleportPoints.creekside && { id: 'creekside', label: 'Creekside', icon: '🌊', color: '#38bdf8', ...teleportPoints.creekside },
  ].filter(Boolean);
  campusMapPins = mapPins;
  minimap.setCampusData({
    buildings: buildingFootprints,
    waters: waterFootprints,
    greens: greenFootprints,
    roads: mapRoads,
    pins: mapPins,
  });
  // Build obstacle-avoiding A* pathfinder for smart map + 3D glittery routes
  let pfMinX = -150, pfMaxX = 195, pfMinZ = -180, pfMaxZ = 190;
  for (const p of mapPins) {
    pfMinX = Math.min(pfMinX, p.x - 35);
    pfMaxX = Math.max(pfMaxX, p.x + 35);
    pfMinZ = Math.min(pfMinZ, p.z - 35);
    pfMaxZ = Math.max(pfMaxZ, p.z + 35);
  }
  const pfBuildings = brimsGroundSplitFootprints
    ? buildingFootprints.filter((b) => b.id !== 'way/352965428').concat(brimsGroundSplitFootprints)
    : buildingFootprints;
  const campusPathfinder = createCampusPathfinder({
    bounds: { minX: pfMinX, maxX: pfMaxX, minZ: pfMinZ, maxZ: pfMaxZ },
    buildings: pfBuildings,
    waters: waterFootprints,
    roads: roadSegments,
    wallSegments: compoundWallSegments,
    colliders: buildingColliders,
    cellSize: 2.0,
  });
  minimap.setPathfinder(campusPathfinder);
  const questLookup = {};
  for (const p of mapPins) questLookup[p.id] = p;
  if (polytechnicInteriorSystem?.submissionDeskPos) {
    questLookup.polytechnic = polytechnicInteriorSystem.submissionDeskPos;
  }
  quests.setMarkerPositions(questLookup);

  // Pre-compile active shaders once against the fixed PointLight pool so movement stays stutter-free
  try {
    renderer.compile(scene, camera);
  } catch {
    // Ignore on restricted WebGL contexts
  }
  renderer.shadowMap.needsUpdate = true;

  // Staggered idle pre-warm of all 5 time-of-day PMREM envMaps so phase changes NEVER stall the GPU!
  for (let i = 1; i < TIME_PRESETS.length; i++) {
    setTimeout(() => {
      try {
        getPresetEnvMap(i);
      } catch {}
    }, 1800 + i * 700);
  }

  // Persist freshly drawn procedural textures once after a short settle delay so entry stays buttery smooth
  setTimeout(() => {
    flushPendingTexturesToCache()
      .then(() => refreshCacheStatusUI())
      .catch(() => {});
  }, 2400);
}

// --- Time of Day & Smooth Transitions ---
let timeIndex = 0;
const timeLabelEl = document.getElementById('timeLabel');
const posLabelEl = document.getElementById('posLabel');
const seatHintEl = document.getElementById('seatHint');
const coffeeToastEl = document.getElementById('coffeeToast');
let bistroSystem = null;
let gate2System = null;
let gate1GardenSystem = null;
let polyCourtyardSystem = null;
let sportsComplexSystem = null;
let eastSouthAnchorPt = null;
let stationerySystem = null;
let hasCoffee = false;
let currentHeldItemId = '';
let heldSnackMesh = null;
let sipTimer = 0;
let baristaWaveTimer = 0;
let shopkeeperWaveTimer = 0;
let coffeeToastTimer = null;
let stationeryModalOpen = false;
let canteenModalOpen = false;
let submissionModalOpen = false;
let studentCoins = 200;
let speedBoostTimer = 0;
let speedBoostFactor = 1.0;
let activeEmote = '';
let emoteTimer = 0;
let emoteBarOpen = false;
let coffeeSteamTimer = 0;
let campusMapPins = [];
const coffeeSteamParticles = [];
const stationeryBag = [];

// --- 3D Glittery Waypoint Path & Beacon Pillar ---
const sparkleTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(254,240,138,0.9)');
  g.addColorStop(0.65, 'rgba(56,189,248,0.35)');
  g.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

const WP_GLITTER_COUNT = 22;
const wpGlitterSprites = [];
const wpGroup = new THREE.Group();
wpGroup.visible = false;
for (let i = 0; i < WP_GLITTER_COUNT; i++) {
  const spMat = new THREE.SpriteMaterial({
    map: sparkleTex,
    color: i % 2 === 0 ? 0xfef08a : 0x7dd3fc,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sp = new THREE.Sprite(spMat);
  sp.scale.setScalar(0.62);
  wpGroup.add(sp);
  wpGlitterSprites.push(sp);
}
const wpBeacon = new THREE.Mesh(
  new THREE.CylinderGeometry(0.18, 0.58, 16, 12, 1, true),
  new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
);
wpBeacon.position.y = 8;
wpGroup.add(wpBeacon);
const wpGroundRing = new THREE.Mesh(
  new THREE.RingGeometry(0.9, 1.35, 24),
  new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
);
wpGroundRing.rotation.x = -Math.PI / 2;
wpGroundRing.position.y = 0.14;
wpGroup.add(wpGroundRing);
scene.add(wpGroup);
let activeWaypoint = null;
let activeRoutePoints = [];

function setWorldWaypoint(wp) {
  activeWaypoint = wp ? { x: wp.x, z: wp.z, label: wp.label } : null;
  activeRoutePoints =
    wp && Array.isArray(wp.path) && wp.path.length >= 2
      ? wp.path.map((p) => ({ x: p.x, z: p.z }))
      : wp
        ? [{ x: player.position.x, z: player.position.z }, { x: wp.x, z: wp.z }]
        : [];
  wpGroup.visible = Boolean(activeWaypoint);
  if (activeWaypoint) {
    wpBeacon.position.set(activeWaypoint.x, 8, activeWaypoint.z);
    wpGroundRing.position.set(activeWaypoint.x, 0.14, activeWaypoint.z);
    const distLabel = Number.isFinite(wp?.lengthMeters) ? ` (${Math.round(wp.lengthMeters)}m)` : '';
    showCoffeeToast(`✨ Smart route marked to ${activeWaypoint.label}${distLabel}!`);
  }
}

function updateWorldWaypoint(tSec) {
  if (!activeWaypoint) return;
  const distToDest = Math.hypot(
    activeWaypoint.x - player.position.x,
    activeWaypoint.z - player.position.z
  );
  if (distToDest < 3.6) {
    const arrived = activeWaypoint.label;
    activeWaypoint = null;
    activeRoutePoints = [];
    wpGroup.visible = false;
    minimap?.clearWaypoint?.(false);
    audio.playReward();
    showCoffeeToast(`🎯 Arrived at ${arrived}!`);
    return;
  }

  const pulse = 1 + Math.sin(tSec * 5.2) * 0.18;
  wpGroundRing.scale.setScalar(pulse);
  wpBeacon.material.opacity = 0.24 + 0.12 * Math.sin(tSec * 4.0);

  // Build live polyline anchored at the player's current position
  const pts = activeRoutePoints;
  if (pts.length < 2) return;
  pts[0].x = player.position.x;
  pts[0].z = player.position.z;

  let totalLen = 0;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    cum.push(totalLen);
  }
  if (totalLen < 0.5) return;

  for (let i = 0; i < WP_GLITTER_COUNT; i++) {
    const phase = ((i / WP_GLITTER_COUNT) + tSec * 0.26) % 1;
    const targetD = phase * totalLen;
    let segIdx = 0;
    while (segIdx < cum.length - 2 && cum[segIdx + 1] < targetD) segIdx++;
    const segLen = Math.max(1e-4, cum[segIdx + 1] - cum[segIdx]);
    const frac = (targetD - cum[segIdx]) / segLen;
    const ax = pts[segIdx].x;
    const az = pts[segIdx].z;
    const bx = pts[segIdx + 1].x;
    const bz = pts[segIdx + 1].z;
    const x = ax + (bx - ax) * frac;
    const z = az + (bz - az) * frac;
    const px = -(bz - az) / segLen;
    const pz = (bx - ax) / segLen;
    const sway = Math.sin(tSec * 3.8 + i * 1.3) * 0.2;
    const sp = wpGlitterSprites[i];
    sp.position.set(x + px * sway, 0.38 + Math.abs(Math.sin(tSec * 4.6 + i * 0.9)) * 0.34, z + pz * sway);
    const sz = (0.42 + 0.38 * Math.sin(tSec * 8 + i * 1.7)) * Math.min(1, phase * 5);
    sp.scale.setScalar(Math.max(0.18, sz));
    sp.material.opacity = (0.45 + 0.55 * Math.sin(tSec * 6.5 + i * 2.1)) * Math.min(1, (1 - phase) * 6 + 0.2);
  }
}

const currentTimeState = {
  skyTop: new THREE.Color(),
  skyMid: new THREE.Color(),
  skyHorizon: new THREE.Color(),
  fog: new THREE.Color(),
  sunColor: new THREE.Color(),
  sunPos: new THREE.Vector3(),
  sunHaloColor: new THREE.Color(),
  sunDiscColor: new THREE.Color(),
  cloudColor: new THREE.Color(),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  fillColor: new THREE.Color(),
  waterColor: new THREE.Color(),
  lampColor: new THREE.Color(),
  sunIntensity: 1.6,
  sunHaloPower: 14,
  sunDiscSize: 0.9985,
  cloudOpacity: 0.34,
  starIntensity: 0,
  hemiIntensity: 0.85,
  fillIntensity: 0.28,
  envIntensity: 0.95,
  pathLightIntensity: 0,
  sportsLightIntensity: 0,
  sportsLampGlow: 0.05,
  windowGlow: 0,
  lampGlow: 0.08,
  bloomStrength: 0.22,
  bloomThreshold: 0.95,
  bloomRadius: 0.4,
  fogNear: 230,
  fogFar: 740,
  fogExpDensity: 0,
  exposure: 1.04,
};

let timeTransition = null;

function syncSceneFromTimeState() {
  skyUniforms.topColor.value.copy(currentTimeState.skyTop);
  skyUniforms.midColor.value.copy(currentTimeState.skyMid);
  skyUniforms.horizonColor.value.copy(currentTimeState.skyHorizon);
  skyUniforms.sunDir.value.copy(currentTimeState.sunPos).normalize();
  skyUniforms.sunHaloColor.value.copy(currentTimeState.sunHaloColor);
  skyUniforms.sunHaloPower.value = currentTimeState.sunHaloPower;
  skyUniforms.sunDiscSize.value = currentTimeState.sunDiscSize;
  skyUniforms.sunDiscColor.value.copy(currentTimeState.sunDiscColor);
  skyUniforms.cloudColor.value.copy(currentTimeState.cloudColor);
  skyUniforms.cloudOpacity.value = currentTimeState.cloudOpacity;
  skyUniforms.starIntensity.value = currentTimeState.starIntensity;

  const bScale = activeGraphics.brightness;
  const gScale = activeGraphics.glowIntensity;
  const dScale = activeGraphics.viewDistance;

  if (currentTimeState.fogExpDensity >= 0.008) {
    nightFogExp2.color.copy(currentTimeState.fog);
    nightFogExp2.density = currentTimeState.fogExpDensity / Math.max(0.55, dScale);
    scene.fog = nightFogExp2;
  } else {
    linearFog.color.copy(currentTimeState.fog);
    linearFog.near = currentTimeState.fogNear * dScale;
    linearFog.far = currentTimeState.fogFar * dScale;
    scene.fog = linearFog;
  }
  if (skylineLightsMatRef) {
    skylineLightsMatRef.color.copy(currentTimeState.lampColor).multiplyScalar(currentTimeState.windowGlow > 0.1 ? 1.0 : 0.25);
  }

  sun.color.copy(currentTimeState.sunColor);
  sun.intensity = currentTimeState.sunIntensity * bScale;
  sun.position.copy(currentTimeState.sunPos);

  fillLight.color.copy(currentTimeState.fillColor);
  fillLight.intensity = currentTimeState.fillIntensity * bScale;
  fillLight.position.set(
    -currentTimeState.sunPos.x,
    Math.max(80, currentTimeState.sunPos.y * 0.6),
    -currentTimeState.sunPos.z
  );

  hemiLight.color.copy(currentTimeState.hemiSky);
  hemiLight.groundColor.copy(currentTimeState.hemiGround);
  hemiLight.intensity = currentTimeState.hemiIntensity * bScale;

  const rainState = weatherSystem?.getState() || { rainIntensity: 0, wetness: 0 };
  waterMat.userData.updateEnvironment?.({
    skyTop: currentTimeState.skyTop,
    skyHorizon: currentTimeState.skyHorizon,
    sunPos: currentTimeState.sunPos,
    sunColor: currentTimeState.sunColor,
    waterColor: currentTimeState.waterColor,
    lampColor: currentTimeState.lampColor,
    rainIntensity: rainState.rainIntensity,
    hemiIntensity: currentTimeState.hemiIntensity,
    fog: scene.fog,
  });
  scene.environmentIntensity = currentTimeState.envIntensity * (0.85 + 0.15 * bScale);
  renderer.toneMappingExposure = currentTimeState.exposure * (0.82 + 0.18 * bScale);

  for (const wm of wallMatList) wm.emissiveIntensity = currentTimeState.windowGlow * gScale;

  lampBulbMat.emissive.copy(currentTimeState.lampColor);
  lampBulbMat.emissiveIntensity = currentTimeState.lampGlow * gScale;
  lampHaloMat.uniforms.uColor.value.copy(currentTimeState.lampColor);
  const haloOpacity = Math.min(0.55, Math.max(0, (currentTimeState.lampGlow * gScale - 0.15) * 0.34));
  lampHaloMat.uniforms.uOpacity.value = haloOpacity;
  if (lampHaloInst) lampHaloInst.visible = haloOpacity > 0.015;

  const poolOpacity = Math.min(0.28, Math.max(0, (currentTimeState.lampGlow * gScale - 0.25) * 0.17));
  lampPoolMat.color.copy(currentTimeState.lampColor);
  lampPoolMat.opacity = poolOpacity;
  if (lampPoolInst) lampPoolInst.visible = poolOpacity > 0.015;
  for (const sp of sanctuaryPoolMeshes) sp.visible = poolOpacity > 0.015;

  const coneOpacity = Math.min(0.14, Math.max(0, (currentTimeState.lampGlow * gScale - 0.35) * 0.085));
  lampConeMat.uniforms.uColor.value.copy(currentTimeState.lampColor);
  lampConeMat.uniforms.uOpacity.value = coneOpacity;
  if (lampConeInst) lampConeInst.visible = coneOpacity > 0.01;

  for (const light of campusLampLights) {
    light.color.copy(currentTimeState.lampColor);
    light.intensity = currentTimeState.pathLightIntensity * gScale;
  }

  // Subtle cool moon rim light on player only during very dark night so avatar silhouette stays readable
  const nightDarkness = Math.max(0, Math.min(1, (0.35 - currentTimeState.hemiIntensity) / 0.24));
  playerMoonRim.intensity = nightDarkness * 0.9;

  sportsFloodlightMat.emissive.copy(currentTimeState.lampColor);
  sportsFloodlightMat.emissiveIntensity = currentTimeState.sportsLampGlow * gScale;
  sportsHaloMat.uniforms.uColor.value.copy(currentTimeState.lampColor);
  const sportsHaloOpacity = Math.min(0.4, Math.max(0, (currentTimeState.sportsLampGlow * gScale - 0.15) * 0.28));
  sportsHaloMat.uniforms.uOpacity.value = sportsHaloOpacity;
  for (const halo of sportsHaloMeshes) halo.visible = sportsHaloOpacity > 0.015;
  for (const light of sportsFieldLights) {
    light.color.copy(currentTimeState.lampColor);
    light.intensity = currentTimeState.sportsLightIntensity * gScale;
  }

  if (bistroSystem) {
    const nightFactor = Math.min(1.35, (currentTimeState.windowGlow / 0.58) * gScale);
    bistroSystem.updateLighting(nightFactor, currentTimeState.lampColor);
  }
  if (gate2System?.updateLighting) {
    const nf = Math.min(1.35, Math.max(0.25, (currentTimeState.windowGlow / 0.52) * gScale));
    gate2System.updateLighting(nf);
  }
  if (gate1GardenSystem?.updateLighting) {
    const nf = Math.min(1.35, Math.max(0.15, (currentTimeState.windowGlow / 0.52) * gScale));
    gate1GardenSystem.updateLighting(nf);
  }
  if (polyCourtyardSystem?.updateLighting) {
    const nf = Math.min(1.35, Math.max(0.0, (currentTimeState.windowGlow / 0.58) * gScale));
    polyCourtyardSystem.updateLighting(nf);
  }
  if (sportsComplexSystem?.updateLighting) {
    const nf = Math.min(1.35, Math.max(0.0, (currentTimeState.windowGlow / 0.58) * gScale));
    sportsComplexSystem.updateLighting(nf);
  }
  stationerySystem?.updateLighting(
    Math.min(1.25, (currentTimeState.windowGlow / 0.58) * gScale),
    currentTimeState.lampColor
  );

  const polyNightFactor = Math.min(1.0, (currentTimeState.windowGlow / 0.65) * gScale);
  polytechnicFrontageLighting?.(polyNightFactor, currentTimeState.lampColor);
  polytechnicInteriorSystem?.updateLighting(polyNightFactor, currentTimeState.lampColor);
  surroundingArchSystem?.updateLighting(polyNightFactor);
  const trafficLightFactor = Math.min(
    1.35,
    Math.max(polyNightFactor * 1.1, rainState.rainIntensity * 0.72)
  );
  trafficSystem?.updateLighting(trafficLightFactor);

  if (postPipeline) {
    postPipeline.updateLook({
      bloomStrength: currentTimeState.bloomStrength,
      bloomThreshold: currentTimeState.bloomThreshold,
      bloomRadius: currentTimeState.bloomRadius,
      glowScale: gScale,
      rainIntensity: rainState.rainIntensity,
      label: TIME_PRESETS[timeIndex]?.label || 'Morning',
    });
  }
}

function ensureBloomPipeline() {
  if (!activeGraphics.bloomEnabled) return null;
  if (!postPipeline) {
    postPipeline = createPostProcessingPipeline({
      renderer,
      scene,
      camera,
      width: window.innerWidth,
      height: window.innerHeight,
      pixelRatio: renderer.getPixelRatio(),
    });
    postPipeline.updateLook({
      bloomStrength: currentTimeState.bloomStrength,
      bloomThreshold: currentTimeState.bloomThreshold,
      bloomRadius: currentTimeState.bloomRadius,
      glowScale: activeGraphics.glowIntensity,
      rainIntensity: weatherSystem?.getState().rainIntensity || 0,
      label: TIME_PRESETS[timeIndex]?.label || 'Morning',
    });
  }
  return postPipeline;
}

function setTimeStateFromPreset(state, preset) {
  state.skyTop.setHex(preset.skyTop);
  state.skyMid.setHex(preset.skyMid);
  state.skyHorizon.setHex(preset.skyHorizon);
  state.fog.setHex(preset.fog);
  state.sunColor.setHex(preset.sunColor);
  state.sunPos.set(...preset.sunPos);
  state.sunHaloColor.setHex(preset.sunHaloColor);
  state.sunDiscColor.setHex(preset.sunDiscColor);
  state.cloudColor.setHex(preset.cloudColor);
  state.hemiSky.setHex(preset.hemiSky);
  state.hemiGround.setHex(preset.hemiGround);
  state.fillColor.setHex(preset.fillColor);
  state.waterColor.setHex(preset.waterColor);
  state.lampColor.setHex(preset.lampColor);

  state.sunIntensity = preset.sunIntensity;
  state.sunHaloPower = preset.sunHaloPower;
  state.sunDiscSize = preset.sunDiscSize;
  state.cloudOpacity = preset.cloudOpacity;
  state.starIntensity = preset.starIntensity;
  state.hemiIntensity = preset.hemiIntensity;
  state.fillIntensity = preset.fillIntensity;
  state.envIntensity = preset.envIntensity;
  state.pathLightIntensity = preset.pathLightIntensity;
  state.sportsLightIntensity = preset.sportsLightIntensity;
  state.sportsLampGlow = preset.sportsLampGlow;
  state.windowGlow = preset.windowGlow;
  state.lampGlow = preset.lampGlow;
  state.bloomStrength = preset.bloomStrength;
  state.bloomThreshold = preset.bloomThreshold;
  state.bloomRadius = preset.bloomRadius;
  state.fogNear = preset.fogNear;
  state.fogFar = preset.fogFar;
  state.fogExpDensity = preset.fogExpDensity ?? 0;
  state.exposure = preset.exposure;
}

function cloneTimeState(src) {
  return {
    ...src,
    skyTop: src.skyTop.clone(),
    skyMid: src.skyMid.clone(),
    skyHorizon: src.skyHorizon.clone(),
    fog: src.fog.clone(),
    sunColor: src.sunColor.clone(),
    sunPos: src.sunPos.clone(),
    sunHaloColor: src.sunHaloColor.clone(),
    sunDiscColor: src.sunDiscColor.clone(),
    cloudColor: src.cloudColor.clone(),
    hemiSky: src.hemiSky.clone(),
    hemiGround: src.hemiGround.clone(),
    fillColor: src.fillColor.clone(),
    waterColor: src.waterColor.clone(),
    lampColor: src.lampColor.clone(),
  };
}

const NUMERIC_TIME_KEYS = [
  'sunIntensity',
  'sunHaloPower',
  'sunDiscSize',
  'cloudOpacity',
  'starIntensity',
  'hemiIntensity',
  'fillIntensity',
  'envIntensity',
  'pathLightIntensity',
  'sportsLightIntensity',
  'sportsLampGlow',
  'windowGlow',
  'lampGlow',
  'bloomStrength',
  'bloomThreshold',
  'bloomRadius',
  'fogNear',
  'fogFar',
  'fogExpDensity',
  'exposure',
];

const COLOR_TIME_KEYS = [
  'skyTop',
  'skyMid',
  'skyHorizon',
  'fog',
  'sunColor',
  'sunHaloColor',
  'sunDiscColor',
  'cloudColor',
  'hemiSky',
  'hemiGround',
  'fillColor',
  'waterColor',
  'lampColor',
];

function updateTimeTransition(dt) {
  if (!timeTransition) return;
  timeTransition.elapsed += dt;
  const rawT = Math.min(1, timeTransition.elapsed / timeTransition.duration);
  const t = rawT * rawT * (3 - 2 * rawT);

  const { from, to } = timeTransition;
  for (const key of COLOR_TIME_KEYS) {
    currentTimeState[key].copy(from[key]).lerp(to[key], t);
  }
  currentTimeState.sunPos.copy(from.sunPos).lerp(to.sunPos, t);
  for (const key of NUMERIC_TIME_KEYS) {
    currentTimeState[key] = THREE.MathUtils.lerp(from[key], to[key], t);
  }

  syncSceneFromTimeState();
  if (rawT >= 1) {
    timeTransition = null;
    updateLightPool(true);
    if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
  } else if (shadowTickCounter % 8 === 0) {
    updateLightPool(true);
  }
}

let autoCycleEnabled = true;
let autoCycleElapsed = 0;
let autoCycleSyncAccum = 0;
const AUTO_CROSSFADE_SEC = 22.0;
const cycleFromState = cloneTimeState(currentTimeState);
const cycleToState = cloneTimeState(currentTimeState);
const RAIN_CLOUD_COL = new THREE.Color(0x4b5563);
const BOLT_CLOUD_COL = new THREE.Color(0xdbeafe);
const RAIN_TOP_COL = new THREE.Color(0x283244);
const BOLT_TOP_COL = new THREE.Color(0x93c5fd);
const RAIN_HOR_COL = new THREE.Color(0x64748b);
const BOLT_HOR_COL = new THREE.Color(0xcbe5ff);

function updateAutoTimeCycle(dt) {
  if (!autoCycleEnabled || timeTransition || trailerCam.isActive()) return;
  const curPreset = TIME_PRESETS[timeIndex];
  const nextIdx = (timeIndex + 1) % TIME_PRESETS.length;
  const nextPreset = TIME_PRESETS[nextIdx];
  const dur = Math.max(30, curPreset.durationSec || 90);
  const fadeDur = Math.min(AUTO_CROSSFADE_SEC, dur * 0.45);
  autoCycleElapsed += dt;

  if (autoCycleElapsed >= dur) {
    autoCycleElapsed -= dur;
    autoCycleSyncAccum = 0;
    timeIndex = nextIdx;
    scene.environment = getPresetEnvMap(timeIndex);
    setTimeStateFromPreset(currentTimeState, TIME_PRESETS[timeIndex]);
    timeLabelEl.textContent = TIME_PRESETS[timeIndex].label;
    audio.setTimeOfDay(TIME_PRESETS[timeIndex].label);
    syncSceneFromTimeState();
    updateLightPool(true);
    if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
    return;
  }

  const fadeStart = dur - fadeDur;
  if (autoCycleElapsed > fadeStart) {
    autoCycleSyncAccum += dt;
    if (autoCycleSyncAccum < 0.065) return; // ~15 Hz zero-alloc smooth crossfade!
    autoCycleSyncAccum = 0;

    const rawT = Math.min(1, (autoCycleElapsed - fadeStart) / fadeDur);
    const t = rawT * rawT * (3 - 2 * rawT);
    setTimeStateFromPreset(cycleFromState, curPreset);
    setTimeStateFromPreset(cycleToState, nextPreset);

    for (const key of COLOR_TIME_KEYS) {
      currentTimeState[key].copy(cycleFromState[key]).lerp(cycleToState[key], t);
    }
    currentTimeState.sunPos.copy(cycleFromState.sunPos).lerp(cycleToState.sunPos, t);
    for (const key of NUMERIC_TIME_KEYS) {
      currentTimeState[key] = THREE.MathUtils.lerp(cycleFromState[key], cycleToState[key], t);
    }
    if (t > 0.5 && timeLabelEl.textContent !== nextPreset.label) {
      timeLabelEl.textContent = nextPreset.label;
      scene.environment = getPresetEnvMap(nextIdx);
      audio.setTimeOfDay(nextPreset.label);
    }
    syncSceneFromTimeState();
    if (shadowTickCounter % 12 === 0) updateLightPool(true);
  }
}

function applyTimeOfDay(idx, immediate = false) {
  autoCycleElapsed = 0;
  const preset = TIME_PRESETS[idx];
  scene.environment = getPresetEnvMap(idx);
  timeLabelEl.textContent = preset.label;
  audio.setTimeOfDay(preset.label);

  if (immediate) {
    timeTransition = null;
    setTimeStateFromPreset(currentTimeState, preset);
    syncSceneFromTimeState();
    updateLightPool(true);
    return;
  }

  const targetState = cloneTimeState(currentTimeState);
  setTimeStateFromPreset(targetState, preset);
  timeTransition = {
    elapsed: 0,
    duration: 1.15,
    from: cloneTimeState(currentTimeState),
    to: targetState,
  };
}

// --- Controls & Camera ---
const keys = {};
let freeCamMode = false;
let velocityY = 0;
let walkCycle = 0;
let seatedAt = null;
let seatedSeatIndex = -1;
let isLocalMoving = false;
let isLocalSprinting = false;

function snapFollowCamera() {
  controls.target.set(player.position.x, player.position.y + 1.6, player.position.z);
  camera.position.set(player.position.x - 14, 10, player.position.z + 14);
  controls.update();
}

function getNearestComputerLabSeat(maxDistance) {
  let nearest = null;
  let nearestDistance = maxDistance;
  for (let i = 0; i < computerLabSeats.length; i++) {
    const seat = computerLabSeats[i];
    if (Math.abs((seat.y ?? 0) - player.position.y) > 1.8) continue;
    const distance = Math.hypot(player.position.x - seat.x, player.position.z - seat.z);
    if (distance < nearestDistance) {
      nearest = { ...seat, index: i };
      nearestDistance = distance;
    }
  }
  return nearest;
}

function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

const multiplayer = createMultiplayerManager({
  scene,
  createAvatar: (opts = {}) => createAvatar({ ...opts, castShadow: !isMobileDevice }),
  applyAvatarSeed,
  createCoffeeCup: createCoffeeCupMesh,
  createHeldItem: (id) => createHeldItemMesh(id),
  onRemoteThrow: (msg) => {
    spawnThrownProp(msg.itemId, msg.x, msg.y, msg.z, msg.yaw);
    audio.playThrow();
  },
  onRemoteEmote: (msg) => {
    const labelMap = { wave: '👋', sit: '🪑', cheer: '🎉', sip: '☕' };
    if (labelMap[msg.emote]) audio.playEmote();
  },
  setAvatarSeatedPose,
  getLocalState: () => ({
    x: player.position.x,
    y: player.position.y,
    z: player.position.z,
    yaw: player.rotation.y,
    isMoving: isLocalMoving,
    isSprinting: isLocalSprinting,
    isSeated: Boolean(seatedAt),
    seatIndex: seatedSeatIndex,
    hasCoffee,
    heldItem: currentHeldItemId,
  }),
  onLocalProfileChange: (profile) => {
    applyAvatarSeed(player, profile.name, profile.shirtColor, profile.gender, profile.avatarConfig);
    fpHands.setAvatarConfig(player.userData.avatarConfig || profile.avatarConfig);
  },
  onTimeSync: (syncedIndex, immediate) => {
    const idx = ((syncedIndex % TIME_PRESETS.length) + TIME_PRESETS.length) % TIME_PRESETS.length;
    if (idx !== timeIndex || immediate) {
      timeIndex = idx;
      applyTimeOfDay(timeIndex, immediate);
    }
  },
  onModalVisibilityChange: (open) => {
    modalOpen = open;
    if (open) {
      clearMovementKeys();
      releasePointerWithoutPause();
    }
  },
  onChatFocusRequest: () => {
    clearMovementKeys();
    releasePointerWithoutPause();
  },
  onChatBlurRequest: () => {
    clearMovementKeys();
  },
  onCustomMessage: (msg) => {
    miniGames?.handleServerMessage(msg);
  },
});

const quests = createQuestManager({
  audio,
  onReward: (amount) => {
    studentCoins += amount;
    updateShopUI();
  },
  onToast: showCoffeeToast,
});

const minimap = createMinimapSystem({
  getPlayerPose: () => ({ x: player.position.x, z: player.position.z, yaw: player.rotation.y }),
  getRemotePlayers: () => multiplayer.getRemotePlayers(),
  getQuestMarkers: () => quests.getActiveMarkers(),
  getGameLobbies: () => miniGames?.getLobbyZones?.() || [],
  shouldHideOtherPlayers: () => Boolean(miniGames?.isHideSeekActive?.()),
  isMobile: isMobileDevice,
  onFastTravel: (pin) => {
    if (miniGames?.isTeleportBlocked?.()) {
      showCoffeeToast('🚫 Fast travel disabled during active mini-games!');
      return false;
    }
    teleportTo(pin, { force: true });
    showCoffeeToast(`🗺 Fast traveled to ${pin.label}`);
    return true;
  },
  onWaypointChange: (wp) => {
    setWorldWaypoint(wp);
  },
  onRouteUpdate: (pts) => {
    if (activeWaypoint && Array.isArray(pts) && pts.length >= 2) {
      activeRoutePoints = pts.map((p) => ({ x: p.x, z: p.z }));
    }
  },
  onModalVisibilityChange: (open) => {
    modalOpen = open || multiplayer.isModalOpen() || stationeryModalOpen || canteenModalOpen || submissionModalOpen || Boolean(miniGames?.isModalOpen());
    if (open) {
      clearMovementKeys();
      releasePointerWithoutPause();
    }
  },
  audio,
});

const photoMode = createPhotoMode({ camera, renderer, audio, onToast: showCoffeeToast });
photoMode.bindCapture(() => {
  if (activeGraphics.bloomEnabled) {
    skyMesh.position.copy(camera.position);
    const composer = ensureBloomPipeline();
    if (composer) {
      composer.render();
      return;
    }
  }
  skyMesh.position.copy(camera.position);
  renderer.render(scene, camera);
});

const miniGames = createMiniGamesManager({
  scene,
  createAvatar: (opts = {}) => createAvatar({ ...opts, castShadow: false }),
  createNametag: createPlayerNametag,
  getLocalPlayer: () => player,
  getSelfId: () => multiplayer.getSelfId(),
  getRemotePlayers: () => multiplayer.getRemotePlayers(),
  getOnlineCount: () => multiplayer.getOnlineCount(),
  getCampusSpots: () => campusMapPins,
  resolveWorldCollisions: (pos, radius) => resolveCollisions(pos, radius),
  getFloorHeight: (x, z, y) => getInteriorFloorHeight(x, z, y),
  sendPacket: (payload) => multiplayer.sendPacket(payload),
  onTeleportToTurf: () => teleportTo(teleportPoints.turf, { force: true }),
  onTeleportToGate1: () => teleportTo(teleportPoints.gate1, { force: true }),
  onFootballKick: () => quests.notifyFootballKick(),
  onToast: showCoffeeToast,
  audio,
  onModalVisibilityChange: (open) => {
    if (open && paused) {
      paused = false;
      pauseMenuEl.classList.remove('visible');
      pauseMenuEl.setAttribute('aria-hidden', 'true');
    }
    modalOpen = open || multiplayer.isModalOpen() || stationeryModalOpen || canteenModalOpen || submissionModalOpen || minimap.isOpen();
    if (open) {
      clearMovementKeys();
      releasePointerWithoutPause();
    }
  },
});
if (detectedSportsPitch) miniGames.setPitchInfo(detectedSportsPitch);

editAvatarButtonEl.addEventListener('click', () => {
  multiplayer.openProfileEditor();
});

function adjustCameraDistance(scaleFactor) {
  if (firstPersonMode) return;
  const offset = camera.position.clone().sub(controls.target);
  const distance = THREE.MathUtils.clamp(
    offset.length() * scaleFactor,
    controls.minDistance,
    controls.maxDistance
  );
  if (offset.lengthSq() > 0) {
    camera.position.copy(controls.target).add(offset.setLength(distance));
    controls.update();
    if (cameraUnderStructure) exteriorCameraDistance = distance;
  }
}

function triggerJump() {
  if (paused || modalOpen || freeCamMode || seatedAt) return;
  const floorHeight = getInteriorFloorHeight(
    player.position.x,
    player.position.z,
    player.position.y
  );
  if (player.position.y <= floorHeight + 0.01) {
    velocityY = 7.2;
    audio.playJump();
  }
}

function cycleTimeOfDay() {
  timeIndex = (timeIndex + 1) % TIME_PRESETS.length;
  applyTimeOfDay(timeIndex);
  multiplayer.sendTimeChange(timeIndex);
}

function setFirstPersonMode(enabled, { silent = false } = {}) {
  const next = Boolean(enabled);
  if (next === firstPersonMode) return firstPersonMode;
  if (next) {
    if (trailerCam.isActive()) trailerCam.stop(true);
    if (freeCamMode) toggleFreeCam();
    camera.getWorldDirection(fpDirScratch);
    fpYaw = Math.atan2(fpDirScratch.x, fpDirScratch.z);
    fpPitch = THREE.MathUtils.clamp(
      Math.asin(THREE.MathUtils.clamp(fpDirScratch.y, -0.95, 0.95)),
      -1.22,
      1.22
    );
    firstPersonMode = true;
    player.rotation.y = fpYaw;
    player.visible = false;
    controls.enabled = false;
    camera.rotation.order = 'YXZ';
    fpHands.setAvatarConfig(player.userData.avatarConfig);
    fpHands.setHeldItem(currentHeldItemId, createHeldItemMesh);
    if (!silent) showCoffeeToast('👁 First-Person ON — press P or tap 👁 1P to exit');
  } else {
    firstPersonMode = false;
    player.visible = true;
    camera.rotation.order = 'XYZ';
    controls.enabled = document.pointerLockElement !== renderer.domElement;
    const dist = Math.min(12, controls.maxDistance);
    const eyeY = player.position.y + (seatedAt ? 1.2 : 1.6);
    controls.target.set(player.position.x, eyeY, player.position.z);
    camera.position.set(
      player.position.x - Math.sin(fpYaw) * dist,
      eyeY + Math.max(2.6, dist * 0.34),
      player.position.z - Math.cos(fpYaw) * dist
    );
    controls.update();
    if (!silent) showCoffeeToast('🎥 Third-Person View');
  }
  document.body.classList.toggle('first-person', firstPersonMode);
  mobileControls?.setFirstPersonActive?.(firstPersonMode);
  if (fpToggleEl) fpToggleEl.checked = firstPersonMode;
  return firstPersonMode;
}

function toggleFirstPersonMode() {
  return setFirstPersonMode(!firstPersonMode);
}

fpToggleEl?.addEventListener('change', () => {
  setFirstPersonMode(Boolean(fpToggleEl.checked), { silent: false });
});

function toggleFreeCam() {
  if (!freeCamMode && miniGames?.isAnyGameActive?.()) {
    showCoffeeToast('📷 Free Cam is disabled during active mini-games!');
    return false;
  }
  if (!freeCamMode && firstPersonMode) {
    setFirstPersonMode(false, { silent: true });
  }
  freeCamMode = !freeCamMode;
  controls.enablePan = freeCamMode;
  if (!freeCamMode) snapFollowCamera();
  mobileControls.setFreeCamActive(freeCamMode);
  photoMode.setActive(freeCamMode);
  if (freeCamMode) showCoffeeToast('📷 Photo Mode ON — drag to frame, adjust FOV/filter & Capture PNG!');
  return freeCamMode;
}

function isNearBarista() {
  if (!bistroSystem) return false;
  const { baristaInteractPos, baristaWorldPos } = bistroSystem.cafe;
  const dFront = Math.hypot(
    player.position.x - baristaInteractPos.x,
    player.position.z - baristaInteractPos.z
  );
  const dBot = Math.hypot(
    player.position.x - baristaWorldPos.x,
    player.position.z - baristaWorldPos.z
  );
  return Math.min(dFront, dBot) < 3.4;
}

function showCoffeeToast(msg) {
  if (!coffeeToastEl) return;
  coffeeToastEl.textContent = msg;
  coffeeToastEl.classList.add('visible');
  if (coffeeToastTimer) clearTimeout(coffeeToastTimer);
  coffeeToastTimer = setTimeout(() => {
    coffeeToastEl.classList.remove('visible');
  }, 3200);
}

function isNearStationery() {
  if (!stationerySystem) return false;
  const p = stationerySystem.interactPos;
  return Math.hypot(player.position.x - p.x, player.position.z - p.z) < 4.2;
}

const stationeryModalEl = document.getElementById('stationeryModal');
const shopBalanceBadgeEl = document.getElementById('shopBalanceBadge');
const shopRefillBtnEl = document.getElementById('shopRefillBtn');
const shopBagSummaryEl = document.getElementById('shopBagSummary');
const shopItemsListEl = document.getElementById('shopItemsList');
const shopCloseBtnEl = document.getElementById('shopCloseBtn');

function updateShopUI() {
  if (shopBalanceBadgeEl) shopBalanceBadgeEl.textContent = `₹${studentCoins}`;
  if (shopBagSummaryEl) {
    shopBagSummaryEl.textContent =
      stationeryBag.length === 0
        ? 'Bag: Empty'
        : `Bag: ${stationeryBag.slice(-3).join(', ')}`;
  }
}

function openStationeryShop() {
  if (!stationeryModalEl || paused || multiplayer.isModalOpen()) return;
  stationeryModalOpen = true;
  modalOpen = true;
  clearMovementKeys();
  releasePointerWithoutPause();
  updateShopUI();
  stationeryModalEl.classList.add('visible');
  stationeryModalEl.setAttribute('aria-hidden', 'false');
}

function closeStationeryShop() {
  if (!stationeryModalEl) return;
  stationeryModalOpen = false;
  modalOpen = multiplayer.isModalOpen();
  stationeryModalEl.classList.remove('visible');
  stationeryModalEl.setAttribute('aria-hidden', 'true');
}

shopCloseBtnEl?.addEventListener('click', closeStationeryShop);
shopRefillBtnEl?.addEventListener('click', () => {
  studentCoins += 100;
  updateShopUI();
  audio.playPurchase();
  showCoffeeToast('💳 Added +₹100 campus allowance!');
});

// --- Inventory Hotbar (Equip / Unequip / Throw 3D Props) ---
const ITEM_DEFS = {
  coffee: { id: 'coffee', label: 'Hot Coffee', icon: '☕', color: 0xf5f5f4 },
  print: { id: 'print', label: 'Printed Lab Manual', icon: '🖨️', color: 0xf8fafc },
  notebook: { id: 'notebook', label: 'Notebook & Pens', icon: '📓', color: 0x2563eb },
  sheets: { id: 'sheets', label: 'A2 Drawing Sheets', icon: '📐', color: 0xe2e8f0 },
  dairy: { id: 'dairy', label: 'Dairy Chocolate', icon: '🍫', color: 0x6d28d9 },
  wafer: { id: 'wafer', label: 'Wafer Chocolate', icon: '🍫', color: 0xdc2626 },
  torch: { id: 'torch', label: 'Torch', icon: '🔦', color: 0xfef08a, permanent: true },
};
const SLOT_PLACEHOLDERS = ['☕', '🖨️', '📓', '📐', '🍫', '🍫', '🔦'];
const ITEM_SLOT_MAP = {
  coffee: 0,
  print: 1,
  notebook: 2,
  sheets: 3,
  dairy: 4,
  wafer: 5,
  torch: 6,
};
const inventorySlots = [
  null,
  null,
  null,
  null,
  null,
  null,
  { ...ITEM_DEFS.torch, count: 1 },
];
let equippedSlotIndex = -1;
let heldItemMesh = null;
const thrownProps = [];
const invSlotEls = Array.from(document.querySelectorAll('[data-inv-slot]'));
const invUseBtnEl = document.getElementById('invUseBtn');
const invThrowBtnEl = document.getElementById('invThrowBtn');
const boostBadgeEl = document.getElementById('boostBadge');
const emoteBarEl = document.getElementById('emoteBar');
const mobileEmoteBtnEl = document.getElementById('mobileEmoteBtn');
const canteenModalEl = document.getElementById('canteenModal');
const canteenBalanceBadgeEl = document.getElementById('canteenBalanceBadge');
const canteenItemsListEl = document.getElementById('canteenItemsList');
const canteenCloseBtnEl = document.getElementById('canteenCloseBtn');
const submissionModalEl = document.getElementById('submissionModal');
const subBalanceBadgeEl = document.getElementById('subBalanceBadge');
const subItemsListEl = document.getElementById('subItemsList');
const subCloseBtnEl = document.getElementById('subCloseBtn');

function isNearCanteenCounter() {
  if (!bistroSystem?.canteen?.counterInteractPos) return false;
  const p = bistroSystem.canteen.counterInteractPos;
  return Math.abs(player.position.y) < 1.5 && Math.hypot(player.position.x - p.x, player.position.z - p.z) < 4.5;
}

function isNearSubmissionDesk() {
  if (!polytechnicInteriorSystem?.submissionDeskPos) return false;
  const p = polytechnicInteriorSystem.submissionDeskPos;
  return Math.abs(player.position.y - p.y) < 1.5 && Math.hypot(player.position.x - p.x, player.position.z - p.z) < 3.6;
}

function syncBalanceBadges() {
  if (shopBalanceBadgeEl) shopBalanceBadgeEl.textContent = `₹${studentCoins}`;
  if (canteenBalanceBadgeEl) canteenBalanceBadgeEl.textContent = `₹${studentCoins}`;
  if (subBalanceBadgeEl) subBalanceBadgeEl.textContent = `₹${studentCoins}`;
}

function openCanteenModal() {
  if (!canteenModalEl || paused || multiplayer.isModalOpen()) return;
  canteenModalOpen = true;
  modalOpen = true;
  clearMovementKeys();
  releasePointerWithoutPause();
  syncBalanceBadges();
  canteenModalEl.classList.add('visible');
  canteenModalEl.setAttribute('aria-hidden', 'false');
}

function closeCanteenModal() {
  if (!canteenModalEl) return;
  canteenModalOpen = false;
  modalOpen = multiplayer.isModalOpen() || stationeryModalOpen || submissionModalOpen || minimap.isOpen() || Boolean(miniGames?.isModalOpen());
  canteenModalEl.classList.remove('visible');
  canteenModalEl.setAttribute('aria-hidden', 'true');
}

function openSubmissionModal() {
  if (!submissionModalEl || paused || multiplayer.isModalOpen()) return;
  submissionModalOpen = true;
  modalOpen = true;
  clearMovementKeys();
  releasePointerWithoutPause();
  syncBalanceBadges();
  submissionModalEl.classList.add('visible');
  submissionModalEl.setAttribute('aria-hidden', 'false');
}

function closeSubmissionModal() {
  if (!submissionModalEl) return;
  submissionModalOpen = false;
  modalOpen = multiplayer.isModalOpen() || stationeryModalOpen || canteenModalOpen || minimap.isOpen() || Boolean(miniGames?.isModalOpen());
  submissionModalEl.classList.remove('visible');
  submissionModalEl.setAttribute('aria-hidden', 'true');
}

canteenCloseBtnEl?.addEventListener('click', closeCanteenModal);
subCloseBtnEl?.addEventListener('click', closeSubmissionModal);

function grantSpeedBoost(multiplier, seconds, label) {
  speedBoostFactor = Math.max(speedBoostFactor, multiplier);
  speedBoostTimer = Math.max(speedBoostTimer, seconds);
  showCoffeeToast(label);
}

canteenItemsListEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('.shop-item-btn');
  if (!btn) return;
  const price = Number(btn.dataset.price || 0);
  const snack = btn.dataset.snack;
  if (studentCoins < price) {
    studentCoins += 100;
    showCoffeeToast('💳 Pocket money refilled (+₹100)!');
  }
  studentCoins -= price;
  syncBalanceBadges();
  audio.playConsume();
  const names = { vadapav: 'Hot Vada Pav', samosa: 'Samosa Pav', chai: 'Cutting Chai', maggi: 'Masala Maggi' };
  grantSpeedBoost(snack === 'chai' ? 1.2 : 1.35, snack === 'chai' ? 12 : 16, `🍽 Enjoyed ${names[snack] || snack}! Speed boost active!`);
  quests.notifyCanteenSnack();
  if (snack === 'chai') spawnCoffeeSteamBurst(5);
});

subItemsListEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('.shop-item-btn');
  if (!btn) return;
  const itemId = btn.dataset.submit;
  const payout = Number(btn.dataset.payout || 40);
  const idx = inventorySlots.findIndex((s) => s && s.id === itemId);
  if (idx < 0) {
    showCoffeeToast(`ℹ️ Buy a ${ITEM_DEFS[itemId]?.label || itemId} at Stationery Shop first!`);
    return;
  }
  inventorySlots[idx].count -= 1;
  if (inventorySlots[idx].count <= 0) {
    inventorySlots[idx] = null;
    if (equippedSlotIndex === idx) equippedSlotIndex = -1;
  }
  syncEquippedHandMesh();
  renderInventoryUI();
  studentCoins += payout;
  syncBalanceBadges();
  audio.playReward();
  showCoffeeToast(`✅ Submitted ${ITEM_DEFS[itemId]?.label || itemId}! Earned +₹${payout}`);
  quests.notifyLabSubmitted(itemId);
});

// Rising 3D steam sprites for hot coffee/chai
const steamTexture = (() => {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

function spawnCoffeeSteamBurst(count = 1) {
  const sinY = Math.sin(player.rotation.y);
  const cosY = Math.cos(player.rotation.y);
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({ map: steamTexture, transparent: true, opacity: 0.55, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(
      player.position.x + sinY * 0.42 + (Math.random() - 0.5) * 0.16,
      player.position.y + 1.38 + Math.random() * 0.15,
      player.position.z + cosY * 0.42 + (Math.random() - 0.5) * 0.16
    );
    sp.scale.setScalar(0.18);
    scene.add(sp);
    coffeeSteamParticles.push({ sprite: sp, life: 1.1 + Math.random() * 0.4, vy: 0.65 + Math.random() * 0.25 });
  }
  while (coffeeSteamParticles.length > 18) {
    const old = coffeeSteamParticles.shift();
    scene.remove(old.sprite);
    old.sprite.material.dispose();
  }
}

function updateCoffeeSteam(dt) {
  if (hasCoffee && !paused && !modalOpen) {
    coffeeSteamTimer += dt;
    if (coffeeSteamTimer >= 0.45) {
      coffeeSteamTimer = 0;
      spawnCoffeeSteamBurst(1);
    }
  }
  for (let i = coffeeSteamParticles.length - 1; i >= 0; i--) {
    const p = coffeeSteamParticles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.sprite);
      p.sprite.material.dispose();
      coffeeSteamParticles.splice(i, 1);
      continue;
    }
    p.sprite.position.y += p.vy * dt;
    p.sprite.scale.multiplyScalar(1 + dt * 0.65);
    p.sprite.material.opacity = Math.max(0, p.life * 0.45);
  }
}

function consumeEquippedItem() {
  if (paused || modalOpen || freeCamMode || equippedSlotIndex < 0) return;
  const slot = inventorySlots[equippedSlotIndex];
  if (!slot) return;
  if (slot.id === 'torch') {
    toggleEquipSlot(equippedSlotIndex);
    return;
  }
  if (slot.id === 'coffee') {
    audio.playCoffee();
    sipTimer = 1.35;
    fpHands.triggerSwing(0.38);
    spawnCoffeeSteamBurst(6);
    grantSpeedBoost(1.22, 10, '☕ Warm sip! +22% energy boost for 10s');
    return;
  }
  if (slot.id === 'dairy' || slot.id === 'wafer') {
    slot.count -= 1;
    const label = slot.label;
    if (slot.count <= 0) {
      inventorySlots[equippedSlotIndex] = null;
      equippedSlotIndex = -1;
    }
    syncEquippedHandMesh();
    renderInventoryUI();
    audio.playConsume();
    fpHands.triggerSwing(0.34);
    grantSpeedBoost(1.4, 12, `🍫 Ate ${label}! +40% sprint boost for 12s!`);
    return;
  }
  showCoffeeToast('ℹ️ Submit stationery items at the Polytechnic Submission Desk!');
}

function toggleEmoteBar(force) {
  emoteBarOpen = typeof force === 'boolean' ? force : !emoteBarOpen;
  emoteBarEl?.classList.toggle('visible', emoteBarOpen);
}

function triggerEmote(emote) {
  toggleEmoteBar(false);
  if (emote === 'sit') {
    if (getNearestComputerLabSeat(2.1) || seatedAt) {
      toggleComputerLabSeat();
      return;
    }
  }
  activeEmote = emote;
  emoteTimer = 2.2;
  if (emote === 'sip') spawnCoffeeSteamBurst(4);
  audio.playEmote();
  multiplayer.sendEmote(emote);
  const labels = { wave: '👋 Waving!', sit: '🪑 Taking a break!', cheer: '🎉 Cheering!', sip: '☕ Sipping!' };
  showCoffeeToast(labels[emote] || emote);
}

emoteBarEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-emote]');
  if (!btn) return;
  e.stopPropagation();
  triggerEmote(btn.dataset.emote);
});
mobileEmoteBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleEmoteBar();
});

function createHeldItemMesh(itemId) {
  if (itemId === 'coffee') return createCoffeeCupMesh();
  const group = new THREE.Group();
  if (itemId === 'dairy' || itemId === 'wafer') {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.05, 0.24),
      new THREE.MeshStandardMaterial({
        color: itemId === 'dairy' ? 0x6d28d9 : 0xdc2626,
        roughness: 0.45,
      })
    );
    group.add(bar);
  } else if (itemId === 'notebook') {
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.045, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.65 })
    );
    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.036, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 })
    );
    pages.position.x = 0.015;
    group.add(cover, pages);
  } else if (itemId === 'sheets') {
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.44, 10),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78 })
    );
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.04, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 })
    );
    roll.rotation.x = Math.PI / 2;
    band.rotation.x = Math.PI / 2;
    group.add(roll, band);
  } else if (itemId === 'torch') {
    // Sleek matte-black metallic handheld LED flashlight with bright lens + soft volumetric cone
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.03, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.72 })
    );
    body.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.038, 0.085, 12),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.25, metalness: 0.85 })
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.14;
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.048, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc })
    );
    lens.position.z = 0.186;
    const beamCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 1.55, 8.8, 14, 1, true),
      torchBeamConeMat
    );
    beamCone.rotation.x = -Math.PI / 2;
    beamCone.position.z = 4.58;
    group.userData.beamCone = beamCone;
    group.add(body, head, lens, beamCone);
  } else {
    const stack = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.035, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 })
    );
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.04, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.6 })
    );
    header.position.z = -0.09;
    group.add(stack, header);
  }
  return group;
}

function syncEquippedHandMesh() {
  if (heldItemMesh) {
    player.userData.rightArm.remove(heldItemMesh);
    disposeObject3D(heldItemMesh);
    heldItemMesh = null;
  }
  heldSnackMesh = null;
  const active = equippedSlotIndex >= 0 ? inventorySlots[equippedSlotIndex] : null;
  const nextHeldId = active ? active.id : '';
  const nowCoffee = nextHeldId === 'coffee';
  const heldChanged = currentHeldItemId !== nextHeldId || hasCoffee !== nowCoffee;
  currentHeldItemId = nextHeldId;
  hasCoffee = nowCoffee;

  if (active) {
    const mesh = createHeldItemMesh(active.id);
    if (active.id === 'coffee') {
      mesh.position.set(0, -0.66, 0.14);
      mesh.rotation.x = Math.PI / 6;
    } else if (active.id === 'torch') {
      mesh.position.set(0, -0.6, 0.14);
      mesh.rotation.x = Math.PI / 2; // exact collinear alignment with rightArm (-Y axis) so beam & light always match!
    } else {
      mesh.position.set(0, -0.62, 0.13);
      heldSnackMesh = mesh;
    }
    player.userData.rightArm.add(mesh);
    heldItemMesh = mesh;
  }
  fpHands.setHeldItem(nextHeldId, createHeldItemMesh);
  if (heldChanged) multiplayer.syncNow();
}

function renderInventoryUI() {
  const emptyHints = [
    'Coffee slot (grab at Cafe)',
    'Lab Manual slot (Stationery Shop)',
    'Notebook & Pens slot (Stationery Shop)',
    'Drawing Sheets slot (Stationery Shop)',
    'Dairy Chocolate slot (Stationery Shop)',
    'Wafer Chocolate slot (Stationery Shop)',
    'Torch (Permanent — press 7 to shine!)',
  ];
  for (let i = 0; i < invSlotEls.length; i++) {
    const el = invSlotEls[i];
    const slot = inventorySlots[i];
    const iconEl = el.querySelector('.inv-icon');
    const countEl = el.querySelector('.inv-count');
    el.classList.toggle('filled', Boolean(slot));
    el.classList.toggle('empty', !slot);
    el.classList.toggle('equipped', Boolean(slot && equippedSlotIndex === i));
    if (iconEl) iconEl.textContent = slot ? slot.icon : SLOT_PLACEHOLDERS[i] || '';
    if (countEl) countEl.textContent = slot && slot.count > 1 ? `×${slot.count}` : '';
    el.title = slot
      ? `${slot.label}${equippedSlotIndex === i ? ' (Equipped — tap to unequip)' : ' (Tap to equip)'}`
      : emptyHints[i] || `Empty slot ${i + 1}`;
  }
  const hasEquipped = equippedSlotIndex >= 0 && Boolean(inventorySlots[equippedSlotIndex]);
  const equippedItem = hasEquipped ? inventorySlots[equippedSlotIndex] : null;
  const isConsumable = Boolean(equippedItem && ['coffee', 'dairy', 'wafer', 'torch'].includes(equippedItem.id));
  if (invUseBtnEl) {
    invUseBtnEl.disabled = !isConsumable;
    invUseBtnEl.classList.toggle('active', isConsumable);
  }
  if (invThrowBtnEl) {
    const canThrow = hasEquipped && !equippedItem.permanent;
    invThrowBtnEl.disabled = !canThrow;
    invThrowBtnEl.classList.toggle('active', canThrow);
  }
  syncBalanceBadges();
}

function addInventoryItem(itemId) {
  const def = ITEM_DEFS[itemId];
  if (!def) return;
  let targetIdx = inventorySlots.findIndex((s) => s && s.id === itemId);
  if (targetIdx >= 0) {
    inventorySlots[targetIdx].count += 1;
  } else {
    const preferred = ITEM_SLOT_MAP[itemId] ?? -1;
    if (preferred >= 0 && !inventorySlots[preferred]) {
      targetIdx = preferred;
    } else {
      targetIdx = inventorySlots.findIndex((s) => !s);
    }
    if (targetIdx < 0) return;
    inventorySlots[targetIdx] = { ...def, count: 1 };
  }
  equippedSlotIndex = targetIdx;
  syncEquippedHandMesh();
  renderInventoryUI();
}

function toggleEquipSlot(idx) {
  const slot = inventorySlots[idx];
  if (!slot) {
    showCoffeeToast(idx === 0 ? '☕ Visit Cafe to grab a coffee!' : '🛍️ Visit Stationery Shop for items!');
    return;
  }
  equippedSlotIndex = equippedSlotIndex === idx ? -1 : idx;
  syncEquippedHandMesh();
  renderInventoryUI();
  if (equippedSlotIndex === idx) {
    showCoffeeToast(`${slot.icon} Equipped ${slot.label}`);
  } else {
    showCoffeeToast(`Unequipped ${slot.label}`);
  }
}

function spawnThrownProp(itemId, x, y, z, yaw) {
  const proj = createHeldItemMesh(itemId);
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  proj.position.set(x, y, z);
  scene.add(proj);
  thrownProps.push({
    mesh: proj,
    vx: sinY * 7.8,
    vy: 3.9,
    vz: cosY * 7.8,
    spinX: 6.5 + Math.random() * 4,
    spinZ: 3.5 + Math.random() * 3,
    floorY: Math.max(0.08, y - 1.27),
    life: 25,
    settled: false,
  });
  while (thrownProps.length > 12) {
    const old = thrownProps.shift();
    scene.remove(old.mesh);
    disposeObject3D(old.mesh);
  }
}

function throwEquippedItem() {
  if (paused || modalOpen || freeCamMode) return;
  if (equippedSlotIndex < 0) return;
  const slot = inventorySlots[equippedSlotIndex];
  if (!slot) return;
  if (slot.permanent) {
    showCoffeeToast('🔦 Torch is permanent — tap slot 7 to turn it on/off!');
    return;
  }

  const thrownId = slot.id;
  const thrownLabel = slot.label;
  const thrownIcon = slot.icon;

  slot.count -= 1;
  if (slot.count <= 0) {
    inventorySlots[equippedSlotIndex] = null;
    equippedSlotIndex = -1;
  }
  syncEquippedHandMesh();
  renderInventoryUI();

  const sinY = Math.sin(player.rotation.y);
  const cosY = Math.cos(player.rotation.y);
  const sx = player.position.x + sinY * 0.55;
  const sy = player.position.y + 1.35;
  const sz = player.position.z + cosY * 0.55;
  spawnThrownProp(thrownId, sx, sy, sz, player.rotation.y);
  multiplayer.sendItemThrow({
    itemId: thrownId,
    x: sx,
    y: sy,
    z: sz,
    yaw: player.rotation.y,
  });
  audio.playThrow();
  fpHands.triggerSwing(0.32);
  sipTimer = 0.65;
  showCoffeeToast(`${thrownIcon} Threw ${thrownLabel}!`);
}

function updateThrownProps(dt) {
  for (let i = thrownProps.length - 1; i >= 0; i--) {
    const p = thrownProps[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      disposeObject3D(p.mesh);
      thrownProps.splice(i, 1);
      continue;
    }
    if (p.settled) continue;
    p.vy -= 14.5 * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.mesh.rotation.x += p.spinX * dt;
    p.mesh.rotation.z += p.spinZ * dt;
    if (p.mesh.position.y <= p.floorY) {
      p.mesh.position.y = p.floorY;
      p.vy = -p.vy * 0.34;
      p.vx *= 0.62;
      p.vz *= 0.62;
      p.spinX *= 0.5;
      p.spinZ *= 0.5;
      if (Math.abs(p.vy) < 0.45 && Math.hypot(p.vx, p.vz) < 0.35) {
        p.settled = true;
      }
    }
  }
}

for (let i = 0; i < invSlotEls.length; i++) {
  invSlotEls[i].addEventListener('click', (e) => {
    e.stopPropagation();
    toggleEquipSlot(i);
  });
}
invUseBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  consumeEquippedItem();
});
invThrowBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  throwEquippedItem();
});
renderInventoryUI();

shopItemsListEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('.shop-item-btn');
  if (!btn) return;
  const item = btn.dataset.item;
  const price = Number(btn.dataset.price || 0);
  if (studentCoins < price) {
    studentCoins += 100; // Instant campus allowance refill so players never get stuck
    showCoffeeToast('💳 Pocket money refilled (+₹100)!');
  }
  studentCoins -= price;
  shopkeeperWaveTimer = 1.5;

  const labels = {
    print: 'Printed Lab Manual',
    notebook: 'Notebook & Pens',
    sheets: 'A2 Drawing Sheets',
    dairy: 'Dairy Chocolate',
    wafer: 'Wafer Chocolate',
  };
  stationeryBag.push(labels[item] || item);
  updateShopUI();
  addInventoryItem(item);
  audio.playPurchase();
  sipTimer = 1.1;
  const invHint = document.body.classList.contains('clean-hud') ? ' (tap ☰ Menu for inventory)' : '';
  showCoffeeToast(`${ITEM_DEFS[item]?.icon || '🛍️'} Bought ${labels[item] || item} (₹${price})!${invHint}`);
});

function handleCoffeeAction() {
  if (paused || modalOpen || freeCamMode) return;
  fpHands.triggerSwing(0.28);
  if (miniGames?.tryAction()) return;
  if (isNearSubmissionDesk()) {
    openSubmissionModal();
    return;
  }
  if (isNearCanteenCounter()) {
    openCanteenModal();
    return;
  }
  if (isNearStationery()) {
    openStationeryShop();
    return;
  }
  if (isNearBarista()) {
    const coffeeSlotIdx = inventorySlots.findIndex((s) => s && s.id === 'coffee');
    if (coffeeSlotIdx < 0) {
      addInventoryItem('coffee');
      const invHint = document.body.classList.contains('clean-hud') ? ' (tap ☰ Menu for inventory)' : '';
      showCoffeeToast(`☕ Barista Kabir served you a hot coffee!${invHint}`);
    } else if (equippedSlotIndex !== coffeeSlotIdx) {
      equippedSlotIndex = coffeeSlotIdx;
      syncEquippedHandMesh();
      renderInventoryUI();
      showCoffeeToast('☕ Equipped your hot coffee!');
    } else {
      showCoffeeToast('☕ Enjoying another warm sip of coffee!');
    }
    audio.playCoffee();
    spawnCoffeeSteamBurst(5);
    quests.notifyCoffeeGrabbed();
    sipTimer = 1.35;
    baristaWaveTimer = 1.5;
  } else if (hasCoffee) {
    audio.playCoffee();
    spawnCoffeeSteamBurst(4);
    sipTimer = 1.25;
    showCoffeeToast('☕ Taking a sip of coffee!');
  }
}

mobileControls = createMobileControls({
  domElement: renderer.domElement,
  onJump: triggerJump,
  onSitToggle: () => {
    if (!freeCamMode) toggleComputerLabSeat();
  },
  onCoffee: handleCoffeeAction,
  onShop: openStationeryShop,
  onCycleTime: cycleTimeOfDay,
  onToggleFreeCam: toggleFreeCam,
  onToggleFirstPerson: toggleFirstPersonMode,
  onOpenSettings: pauseGame,
  onLookDelta: (dx, dy) => {
    pendingMouseDeltaX += dx;
    pendingMouseDeltaY += dy;
  },
  onPinchZoom: (scale) => adjustCameraDistance(scale),
  isBlocked: () => paused || modalOpen,
});

function toggleComputerLabSeat() {
  if (seatedAt) {
    const seat = seatedAt;
    seatedAt = null;
    seatedSeatIndex = -1;
    setAvatarSeatedPose(player, false);

    const forwardX = Math.sin(seat.rotation);
    const forwardZ = Math.cos(seat.rotation);
    const standDist = seat.standOffset ?? 1.8;
    const standX = seat.x - forwardX * standDist;
    const standZ = seat.z - forwardZ * standDist;
    const dx = standX - player.position.x;
    const dz = standZ - player.position.z;
    player.position.set(standX, seat.y ?? 0, standZ);
    player.rotation.y = seat.rotation;
    resolveCollisions(player.position, 0.65);
    camera.position.x += dx;
    camera.position.z += dz;
    controls.target.set(player.position.x, (seat.y ?? 0) + 1.6, player.position.z);
    multiplayer.syncNow();
    return;
  }

  const seat = getNearestComputerLabSeat(2.1);
  if (!seat) return;
  if (multiplayer.getSeatOccupant(seat.index)) return;

  const dx = seat.x - player.position.x;
  const dz = seat.z - player.position.z;
  seatedAt = seat;
  seatedSeatIndex = seat.index;
  velocityY = 0;
  player.position.set(seat.x, seat.y ?? 0, seat.z);
  player.rotation.y = seat.rotation;
  setAvatarSeatedPose(player, true);
  camera.position.x += dx;
  camera.position.z += dz;
  controls.target.set(player.position.x, (seat.y ?? 0) + 1.15, player.position.z);
  multiplayer.syncNow();
}

window.addEventListener('keydown', (e) => {
  if (canteenModalOpen) {
    if (e.code === 'Escape') {
      e.preventDefault();
      closeCanteenModal();
    }
    return;
  }
  if (submissionModalOpen) {
    if (e.code === 'Escape') {
      e.preventDefault();
      closeSubmissionModal();
    }
    return;
  }
  if (minimap.isOpen()) {
    if (e.code === 'Escape') {
      e.preventDefault();
      minimap.handleEscape();
    } else if (e.code === 'KeyN') {
      e.preventDefault();
      minimap.close();
    }
    return;
  }
  if (stationeryModalOpen) {
    if (e.code === 'Escape') {
      e.preventDefault();
      closeStationeryShop();
    }
    return;
  }
  if (miniGames?.isModalOpen()) {
    if (e.code === 'Escape' || e.code === 'KeyM') {
      e.preventDefault();
      miniGames.closeModal();
    }
    return;
  }
  if (modalOpen || multiplayer.isChatFocused()) return;

  if (e.code === 'Enter' && !e.repeat && !paused) {
    e.preventDefault();
    clearMovementKeys();
    releasePointerWithoutPause();
    mobileControls?.setChatOpen(true);
    multiplayer.focusChat();
    return;
  }

  if (e.code === 'Escape') {
    e.preventDefault();
    if (emoteBarOpen) {
      toggleEmoteBar(false);
    } else if (paused) resumeGame();
    else pauseGame();
    return;
  }
  if (paused) return;

  audio.unlock();
  keys[e.code] = true;
  if (e.code === 'KeyF' && !e.repeat && !freeCamMode) toggleComputerLabSeat();
  if (e.code === 'KeyE' && !e.repeat && !freeCamMode) handleCoffeeAction();
  if (e.code === 'KeyC' && !e.repeat && !freeCamMode) consumeEquippedItem();
  if (e.code === 'KeyG' && !e.repeat && !freeCamMode) throwEquippedItem();
  if (e.code === 'Digit7' && !e.repeat) toggleEquipSlot(6);
  if (e.code === 'KeyZ' && !e.repeat && !freeCamMode) toggleEmoteBar();
  if (e.code === 'KeyN' && !e.repeat) {
    clearMovementKeys();
    releasePointerWithoutPause();
    minimap.open();
  }
  if (e.code === 'KeyM' && !e.repeat) {
    showCoffeeToast('🎮 Walk into the glowing orange (Hide & Seek) or green (Football) lobby circle on the map!');
  }
  if (e.code === 'KeyV' && !e.repeat) toggleFreeCam();
  if (e.code === 'KeyP' && !e.repeat) toggleFirstPersonMode();
  if (e.code === 'KeyT' && !e.repeat) cycleTimeOfDay();
  if (e.code === 'KeyR' && !e.repeat && weatherSystem) {
    const ws = weatherSystem.getState();
    if (ws.phase === 'buildup' || ws.phase === 'rain') weatherSystem.stopRain();
    else weatherSystem.triggerRain(48);
  }
  if (e.code === 'KeyH' && !e.repeat) document.body.classList.toggle('clean-hud');
  if (e.code === 'Space' && !freeCamMode) triggerJump();
});

// --- Control guide toggle (OFF by default, persisted in localStorage) ---
const controlGuideToggleEl = document.getElementById('settingControlGuide');
let showControlGuide = false;
try {
  showControlGuide = window.localStorage.getItem('vpm_campus_control_guide_v1') === '1';
} catch {}
function applyControlGuideSetting() {
  document.body.classList.toggle('show-control-guide', showControlGuide);
  if (controlGuideToggleEl) controlGuideToggleEl.checked = showControlGuide;
}
applyControlGuideSetting();
controlGuideToggleEl?.addEventListener('change', () => {
  showControlGuide = Boolean(controlGuideToggleEl.checked);
  try {
    window.localStorage.setItem('vpm_campus_control_guide_v1', showControlGuide ? '1' : '0');
  } catch {}
  applyControlGuideSetting();
});

// --- Cinematic Trailer Camera & Clean Screen (Hide ALL HUD) ---
const TRAILER_HUD_SELECTORS = [
  '#chatCornerBtn',
  '#hud',
  '#badge',
  '#mpPanel',
  '#mpChat',
  '#floatingChatFeed',
  '#inventoryBar',
  '#boostBadge',
  '#questHud',
  '#miniRadar',
  '#emoteBar',
  '#photoModeBar',
  '#controls',
  '#mobileHudRestoreBtn',
  '#mgHud',
  '#mgBanner',
  '#mgActionBtn',
  '#coffeeToast',
  '#seatHint',
  '#mobileControls',
];
const hideAllHudToggleEl = document.getElementById('settingHideAllHud');
renderer.domElement.parentElement?.setAttribute('data-trailer-keep', 'true');
const trailerCam = createTrailerCamera(camera, {
  scene,
  hudSelectors: TRAILER_HUD_SELECTORS,
  autoHideHudOnPlay: true,
  onStart: () => {
    clearMovementKeys();
    controls.enabled = false;
  },
  onStop: () => {
    controls.enabled = true;
  },
  onHudToggle: (hidden) => {
    if (hideAllHudToggleEl) hideAllHudToggleEl.checked = hidden;
    for (const label of buildingLabelSprites) label.visible = !hidden;
  },
});
hideAllHudToggleEl?.addEventListener('change', () => {
  trailerCam.setHudHidden(Boolean(hideAllHudToggleEl.checked));
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

// --- Click-to-Inspect Buildings ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const hud = document.getElementById('hud');
let selectionOutline = null;
let pointerDownPos = { x: 0, y: 0 };

window.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (e.target !== renderer.domElement) return;
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

window.addEventListener('pointerup', (e) => {
  if (!DEBUG_MODE) return;
  if (e.target !== renderer.domElement) return;
  if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 5) return;

  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(clickableBuildings);

  if (selectionOutline) {
    scene.remove(selectionOutline);
    disposeObject3D(selectionOutline);
    selectionOutline = null;
  }

  if (hits.length > 0) {
    const hit = hits[0].object;
    selectionOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(hit.geometry, 20),
      new THREE.LineBasicMaterial({ color: 0xf97316 })
    );
    selectionOutline.position.copy(hit.position);
    selectionOutline.scale.setScalar(1.003);
    scene.add(selectionOutline);

    const { name, id, floors, paletteKey, center } = hit.userData;
    const snippet = `'${id}': { name: 'Building Name', floors: ${floors}, palette: '${paletteKey}' },`;
    hud.innerHTML = `
      <strong>${name}</strong><br/>
      OSM ID: <code>${id}</code><br/>
      ${floors} floors · Palette: <code>${paletteKey}</code> · (${center.x}, ${center.z})<br/>
      <button id="copyOsmSnippetBtn" class="copy-osm-btn" type="button">Copy Snippet</button>
    `;
    const copyBtn = document.getElementById('copyOsmSnippetBtn');
    copyBtn?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      navigator.clipboard?.writeText(snippet).then(
        () => showCoffeeToast('📋 Copied OSM config snippet!'),
        () => console.log(snippet)
      );
    });
    console.log(snippet);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  fpHands.resize(window.innerWidth, window.innerHeight, camera.fov);
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (postPipeline) {
    postPipeline.setSize(window.innerWidth, window.innerHeight);
  }
});

// --- Main Loop ---
let lastFrameTimeMs = performance.now();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const moveDir = new THREE.Vector3();
const upAxis = new THREE.Vector3(0, 1, 0);
const camOffsetScratch = new THREE.Vector3();
const camSphericalScratch = new THREE.Spherical();
let lastPosText = '';
let lastSeatHintText = '';
let lastSeatHintVisible = false;

function setPosLabelCached(x, z) {
  const txt = `(${Math.round(x)}, ${Math.round(z)})`;
  if (txt !== lastPosText) {
    lastPosText = txt;
    posLabelEl.textContent = txt;
  }
}

function setSeatHintCached(visible, text = '') {
  if (visible !== lastSeatHintVisible) {
    lastSeatHintVisible = visible;
    seatHintEl.classList.toggle('visible', visible);
  }
  if (visible && text !== lastSeatHintText) {
    lastSeatHintText = text;
    seatHintEl.textContent = text;
  }
}

function updatePlayer(dt) {
  if (paused || freeCamMode || modalOpen || miniGames?.isMovementLocked()) {
    isLocalMoving = false;
    isLocalSprinting = false;
    mobileControls.setSitState({ visible: false });
    return;
  }
  if (seatedAt) {
    isLocalMoving = false;
    isLocalSprinting = false;
    controls.target.set(player.position.x, player.position.y + 1.15, player.position.z);
    setSeatHintCached(true, 'Press F or tap Stand to get up');
    mobileControls.setSitState({ visible: true, label: 'Stand' });
    setPosLabelCached(player.position.x, player.position.z);
    return;
  }

  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  right.crossVectors(forward, upAxis).normalize();

  const joy = mobileControls.getMoveInput();
  moveDir.set(0, 0, 0);
  if (!multiplayer.isChatFocused()) {
    if (keys.KeyW || keys.ArrowUp) moveDir.add(forward);
    if (keys.KeyS || keys.ArrowDown) moveDir.sub(forward);
    if (keys.KeyD || keys.ArrowRight) moveDir.add(right);
    if (keys.KeyA || keys.ArrowLeft) moveDir.sub(right);
    if (joy.x !== 0 || joy.y !== 0) {
      moveDir.addScaledVector(forward, -joy.y);
      moveDir.addScaledVector(right, joy.x);
    }
  }

  const prevX = player.position.x;
  const prevZ = player.position.z;
  const speedLimit = miniGames?.getSpeedLimits?.();
  if (speedBoostTimer > 0) {
    speedBoostTimer = Math.max(0, speedBoostTimer - dt);
    if (speedBoostTimer === 0) speedBoostFactor = 1.0;
    if (boostBadgeEl) {
      boostBadgeEl.classList.toggle('visible', speedBoostTimer > 0);
      boostBadgeEl.textContent = `⚡ Boost ${Math.ceil(speedBoostTimer)}s`;
    }
  }
  const boost = speedLimit ? 1.0 : speedBoostFactor;
  const isSprinting = keys.ShiftLeft || keys.ShiftRight || joy.isSprinting;
  const walkMax = (speedLimit ? speedLimit.walk : 9) * boost;
  const sprintMax = (speedLimit ? speedLimit.sprint : 18) * boost;
  const moveStrength = Math.min(1, moveDir.length());
  const speed = (isSprinting ? sprintMax : walkMax) * (moveStrength > 0 ? Math.max(0.35, moveStrength) : 1);
  isLocalMoving = moveDir.lengthSq() > 0.001;
  isLocalSprinting = isLocalMoving && isSprinting && !speedLimit;

  if (moveDir.lengthSq() > 0) {
    moveDir.normalize();
    player.position.x += moveDir.x * speed * dt;
    player.position.z += moveDir.z * speed * dt;

    if (!firstPersonMode) {
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = ((targetYaw - player.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      player.rotation.y += diff * Math.min(1, dt * 12);
    }

    const animRate = speedLimit ? (isSprinting ? 7.5 : 5.5) : (isSprinting ? 14 : 9);
    walkCycle += dt * animRate;
    const swing = Math.sin(walkCycle) * (isSprinting ? 0.75 : 0.45);
    player.userData.leftLeg.rotation.x = swing;
    player.userData.rightLeg.rotation.x = -swing;
    player.userData.leftArm.rotation.x = -swing * 0.8;
    player.userData.rightArm.rotation.x = swing * 0.8;
    const stepFloor = getInteriorFloorHeight(player.position.x, player.position.z, player.position.y);
    if (player.position.y <= stepFloor + 0.08) {
      let surface = 'concrete';
      if (player.position.y > 0.4) {
        surface = 'indoor';
      } else if (detectedSportsPitch && Math.hypot(player.position.x - detectedSportsPitch.cx, player.position.z - detectedSportsPitch.cz) < 28) {
        surface = 'turf';
      } else if (pointInAnyFootprint(player.position.x, player.position.z, greenFootprints, 0)) {
        surface = 'grass';
      }
      audio.playStep(isSprinting && !speedLimit, Boolean(speedLimit), surface);
    }
  } else {
    player.userData.leftLeg.rotation.x *= 0.8;
    player.userData.rightLeg.rotation.x *= 0.8;
    player.userData.leftArm.rotation.x *= 0.8;
    player.userData.rightArm.rotation.x *= 0.8;
  }

  const floorHeight = getInteriorFloorHeight(
    player.position.x,
    player.position.z,
    player.position.y
  );
  if (player.position.y <= floorHeight && velocityY <= 0) {
    player.position.y = floorHeight;
    velocityY = 0;
  } else {
    velocityY -= 20 * dt;
    player.position.y += velocityY * dt;
    if (player.position.y < floorHeight) {
      player.position.y = floorHeight;
      velocityY = 0;
    }
  }

  resolveCollisions(player.position, 0.65);

  if (!firstPersonMode) {
    const dx = player.position.x - prevX;
    const dz = player.position.z - prevZ;
    camera.position.x += dx;
    camera.position.z += dz;
    controls.target.set(player.position.x, player.position.y + 1.6, player.position.z);
  }

  setPosLabelCached(player.position.x, player.position.z);
  const nearBarista = isNearBarista();
  const nearStationery = isNearStationery();
  mobileControls.setCoffeeVisible(!nearStationery && (nearBarista || hasCoffee));
  mobileControls.setShopVisible(nearStationery);

  const nearbySeat = getNearestComputerLabSeat(2.1);
  if (nearbySeat) {
    const occupant = multiplayer.getSeatOccupant(nearbySeat.index);
    setSeatHintCached(
      true,
      occupant
        ? `Seat occupied by ${occupant.name}`
        : nearbySeat.prompt || 'Press F or tap Sit to use this PC'
    );
    mobileControls.setSitState({ visible: !occupant, label: 'Sit' });
  } else if (isNearSubmissionDesk()) {
    setSeatHintCached(true, 'Press E to submit Lab Manuals / Drawing Sheets for ₹');
    mobileControls.setSitState({ visible: false });
  } else if (isNearCanteenCounter()) {
    setSeatHintCached(true, 'Press E to order snacks & chai at the Canteen Counter');
    mobileControls.setSitState({ visible: false });
  } else if (nearStationery) {
    setSeatHintCached(true, 'Press E or tap Shop to buy prints, pens & chocolates');
    mobileControls.setSitState({ visible: false });
  } else if (nearBarista) {
    setSeatHintCached(
      true,
      hasCoffee
        ? 'Press E to sip coffee (or chat with Barista Kabir)'
        : 'Press E to get coffee from Barista Kabir'
    );
    mobileControls.setSitState({ visible: false });
  } else {
    setSeatHintCached(false);
    mobileControls.setSitState({ visible: false });
  }

  if (sipTimer > 0) {
    sipTimer = Math.max(0, sipTimer - dt);
    const phase = Math.sin((sipTimer / 1.35) * Math.PI);
    player.userData.rightArm.rotation.x = -1.45 * phase;
  } else if (hasCoffee && !isLocalMoving) {
    player.userData.rightArm.rotation.x = -0.35;
  }
}

// --- Universal Camera Ceiling-Lock & Spring-Arm Collision System ---
// Automatically lowers camera height under ANY balcony, portico, roof overhang,
// archway, or interior ceiling, and pulls clear of walls — never clips hollow faces.
const cameraOccluders = [];
const camRaycaster = new THREE.Raycaster();
const camProbeOrigin = new THREE.Vector3();
const camProbeDir = new THREE.Vector3();
const camQueryBox = new THREE.Box3();
const camNormalMat = new THREE.Matrix3();
const camHitNormal = new THREE.Vector3();
const camNearbyMeshes = [];
const camUpVec = new THREE.Vector3(0, 1, 0);
const CEILING_CLEARANCE = 0.46;
const WALL_CLEARANCE = 0.38;
const CEILING_PROBE_DIST = 6.5;

function isOpaqueCameraOccluderMat(mat) {
  if (!mat) return false;
  if (Array.isArray(mat)) return mat.some((m) => isOpaqueCameraOccluderMat(m));
  if (mat.transparent && (mat.opacity ?? 1) < 0.7) return false;
  if (mat.blending === THREE.AdditiveBlending) return false;
  return true;
}

function buildCameraOccluders() {
  cameraOccluders.length = 0;
  scene.updateMatrixWorld(true);
  const skipSet = new Set([ground, player]);
  if (skyMesh) skipSet.add(skyMesh);
  if (roadsGroupRef) skipSet.add(roadsGroupRef);
  if (landscapeGroupRef) skipSet.add(landscapeGroupRef);

  scene.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || obj.isSprite) return;
    let p = obj;
    while (p && p !== scene) {
      if (skipSet.has(p) || p.userData?.noBatch || p.userData?.noCameraCollide) return;
      p = p.parent;
    }
    if (!isOpaqueCameraOccluderMat(obj.material)) return;
    if (!obj.geometry) return;

    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    // Skip ultra-flat ground decals/plaza/sports turf markings (< 0.14m tall)
    if (box.max.y - box.min.y < 0.14 && box.min.y < 0.25) return;

    const ancestors = [];
    let anc = obj;
    while (anc && anc !== scene) {
      ancestors.push(anc);
      anc = anc.parent;
    }
    cameraOccluders.push({ mesh: obj, box, ancestors });
  });
}

function collectNearbyCameraMeshes(targetX, targetY, targetZ, camX, camY, camZ) {
  camNearbyMeshes.length = 0;
  camQueryBox.min.set(
    Math.min(targetX, camX) - 0.6,
    Math.min(targetY, camY) - 0.6,
    Math.min(targetZ, camZ) - 0.6
  );
  camQueryBox.max.set(
    Math.max(targetX, camX) + 0.6,
    Math.max(targetY, camY) + CEILING_PROBE_DIST,
    Math.max(targetZ, camZ) + 0.6
  );

  for (let i = 0; i < cameraOccluders.length; i++) {
    const entry = cameraOccluders[i];
    if (!entry.box.intersectsBox(camQueryBox)) continue;
    let vis = true;
    for (let j = 0; j < entry.ancestors.length; j++) {
      if (!entry.ancestors[j].visible) {
        vis = false;
        break;
      }
    }
    if (vis) camNearbyMeshes.push(entry.mesh);
  }
  return camNearbyMeshes;
}

function probeLowestCeilingY(x, startY, z, meshes) {
  if (meshes.length === 0) return Infinity;
  camProbeOrigin.set(x, startY, z);
  camRaycaster.set(camProbeOrigin, camUpVec);
  camRaycaster.near = 0.05;
  camRaycaster.far = CEILING_PROBE_DIST;
  const hits = camRaycaster.intersectObjects(meshes, false);
  let lowest = Infinity;
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    if (h.point.y <= startY + 0.35) continue;
    if (h.face) {
      camNormalMat.getNormalMatrix(h.object.matrixWorld);
      camHitNormal.copy(h.face.normal).applyMatrix3(camNormalMat).normalize();
      if (Math.abs(camHitNormal.y) < 0.5) continue;
    }
    if (h.point.y < lowest) lowest = h.point.y;
  }
  return lowest;
}

const camRightVec = new THREE.Vector3();
const camShoulderOffset = new THREE.Vector3();
let indoorCamBlend = 0;

function resolveCameraCollisions() {
  if (freeCamMode || cameraOccluders.length === 0) return;

  const target = controls.target;
  const nearby = collectNearbyCameraMeshes(
    target.x,
    target.y,
    target.z,
    camera.position.x,
    camera.position.y,
    camera.position.z
  );

  // Stage A: Detect overhead slab/ceiling above player or camera
  const ceilAbovePlayer = nearby.length > 0 ? probeLowestCeilingY(target.x, player.position.y + 1.2, target.z, nearby) : Infinity;
  const ceilAboveCam = nearby.length > 0 ? probeLowestCeilingY(camera.position.x, player.position.y + 1.2, camera.position.z, nearby) : Infinity;
  const ceilingY = Math.min(ceilAbovePlayer, ceilAboveCam);
  const isIndoors = ceilingY < Infinity;

  // Smooth over-the-shoulder X-offset indoors so the avatar never blocks narrow corridor/foyer sightlines
  indoorCamBlend += ((isIndoors ? 1 : 0) - indoorCamBlend) * 0.14;
  let adjusted = false;

  if (indoorCamBlend > 0.02) {
    camProbeDir.copy(target).sub(camera.position);
    camProbeDir.y = 0;
    if (camProbeDir.lengthSq() > 0.001) {
      camProbeDir.normalize();
      camRightVec.crossVectors(camProbeDir, camUpVec).normalize();
      camShoulderOffset.copy(camRightVec).multiplyScalar(0.58 * indoorCamBlend);
    }
  } else {
    camShoulderOffset.set(0, 0, 0);
  }

  if (nearby.length === 0) return;

  if (isIndoors) {
    const maxCamY = Math.max(player.position.y + 1.05, ceilingY - CEILING_CLEARANCE);
    if (camera.position.y > maxCamY) {
      camera.position.y = maxCamY;
      adjusted = true;
    }
  }

  // Stage B: Raycast from player head toward camera; lower height on overhead hits, pull in on walls
  for (let pass = 0; pass < 2; pass++) {
    camProbeDir.copy(camera.position).sub(target);
    const fullDist = camProbeDir.length();
    if (fullDist < 0.25) break;
    camProbeDir.divideScalar(fullDist);

    camRaycaster.set(target, camProbeDir);
    camRaycaster.near = 0.1;
    camRaycaster.far = fullDist + WALL_CLEARANCE;
    const hits = camRaycaster.intersectObjects(nearby, false);
    if (hits.length === 0) break;

    const hit = hits[0];
    let isOverheadSlab = false;
    if (hit.face) {
      camNormalMat.getNormalMatrix(hit.object.matrixWorld);
      camHitNormal.copy(hit.face.normal).applyMatrix3(camNormalMat).normalize();
      isOverheadSlab = Math.abs(camHitNormal.y) > 0.55 && hit.point.y > target.y + 0.2;
    }

    if (isOverheadSlab && pass === 0) {
      const loweredY = Math.max(player.position.y + 0.95, hit.point.y - CEILING_CLEARANCE);
      if (loweredY < camera.position.y) {
        camera.position.y = loweredY;
        adjusted = true;
        continue;
      }
    }

    // Clamp minimum spring-arm distance to 2.15m indoors (prevents camera jamming right into avatar's back)
    const minArmDist = isIndoors ? 2.15 : 1.35;
    const safeDist = Math.max(minArmDist, hit.distance - WALL_CLEARANCE);
    if (safeDist < fullDist) {
      camera.position.copy(target).addScaledVector(camProbeDir, safeDist);
      adjusted = true;
    }
    break;
  }

  // Keep camera cleanly above current floor level
  const minCamY = player.position.y + 0.62;
  if (camera.position.y < minCamY) {
    camera.position.y = minCamY;
    adjusted = true;
  }

  if (adjusted || indoorCamBlend > 0.02) {
    camProbeOrigin.copy(target).add(camShoulderOffset);
    camera.lookAt(camProbeOrigin);
  }
}

function updateCameraForStructure() {
  player.visible = !firstPersonMode || freeCamMode || trailerCam.isActive();
  const maxAllowed = miniGames?.getMaxCameraDistance?.() ?? 420;
  controls.minDistance = freeCamMode ? 2.5 : 1.5;
  controls.maxDistance = maxAllowed;
  controls.minPolarAngle = 0.08;
  controls.maxPolarAngle = 1.62;
  if (firstPersonMode) return;
  // Clamp live camera distance immediately when a mini-game restricts zoom-out
  if (!freeCamMode && maxAllowed < 100) {
    camOffsetScratch.copy(camera.position).sub(controls.target);
    const curDist = camOffsetScratch.length();
    if (curDist > maxAllowed) {
      camOffsetScratch.setLength(maxAllowed);
      camera.position.copy(controls.target).add(camOffsetScratch);
    }
  }
}

function updateMouseLook(dt) {
  if (paused || modalOpen) return;

  const smoothing = 1 - Math.exp(-22 * dt);
  const deltaX = pendingMouseDeltaX * smoothing;
  const deltaY = pendingMouseDeltaY * smoothing;
  pendingMouseDeltaX -= deltaX;
  pendingMouseDeltaY -= deltaY;
  if (Math.abs(deltaX) + Math.abs(deltaY) < 0.001) return;

  if (firstPersonMode) {
    const fpSens = 0.0024;
    fpYaw -= deltaX * fpSens;
    fpPitch = THREE.MathUtils.clamp(fpPitch - deltaY * fpSens, -1.24, 1.24);
    player.rotation.y = fpYaw;
    fpLookDeltaX += deltaX;
    fpLookDeltaY += deltaY;
    return;
  }

  camOffsetScratch.copy(camera.position).sub(controls.target);
  camSphericalScratch.setFromVector3(camOffsetScratch);
  const sensitivity = 0.0022;
  camSphericalScratch.theta -= deltaX * sensitivity;
  camSphericalScratch.phi -= deltaY * sensitivity;
  camSphericalScratch.phi = THREE.MathUtils.clamp(
    camSphericalScratch.phi,
    controls.minPolarAngle,
    controls.maxPolarAngle
  );
  camOffsetScratch.setFromSpherical(camSphericalScratch);
  camera.position.copy(controls.target).add(camOffsetScratch);
}

function getInteriorFloorHeight(x, z, currentHeight) {
  const stairY = polytechnicInteriorSystem?.getStairElevationAt(x, z, currentHeight);
  if (stairY != null) return stairY;

  let bestFloor = 0;
  for (const floor of interiorFloorAreas) {
    if (!pointInRing(x, z, floor.outer)) continue;
    if (floor.height <= 0.35 || currentHeight >= floor.height - 0.65) {
      if (floor.height > bestFloor) bestFloor = floor.height;
    }
  }
  return bestFloor;
}

let fpsAccumTime = 0;
let fpsFrameCount = 0;
let fpsWarmupTime = 0;
let adaptiveTierApplied = false;
let shadowTickCounter = 0;

// --- Dynamic Proximity PointLight Pool ---
// Keeps PBR fragment shaders capped at 6 (PC) / 4 (mobile) active lights instead of 19-23!
const MAX_POOL_LIGHTS = 10;
const pointLightPool = [];
const virtualLights = [];
let activePoolSize = isMobileDevice ? 4 : 6;
let lightPoolTimer = 0;
let lastLightPoolX = Infinity;
let lastLightPoolZ = Infinity;

function buildDynamicPointLightPool() {
  if (pointLightPool.length > 0) return;
  scene.updateMatrixWorld(true);
  const found = [];
  scene.traverse((obj) => {
    if (obj.isPointLight) found.push(obj);
  });
  for (const light of found) {
    if (light === playerMoonRim) continue;
    const worldPos = new THREE.Vector3();
    light.getWorldPosition(worldPos);
    const ancestors = [];
    let p = light.parent;
    while (p && p !== scene) {
      ancestors.push(p);
      p = p.parent;
    }
    virtualLights.push({ src: light, worldPos, ancestors, score: 0 });
    light.parent?.remove(light);
  }
  for (let i = 0; i < MAX_POOL_LIGHTS; i++) {
    const pl = new THREE.PointLight(0xffffff, 0, 35, 1.5);
    pl.visible = i < activePoolSize;
    scene.add(pl);
    pointLightPool.push(pl);
  }
}

const lightPoolCandidates = [];

function updateLightPool(force = false) {
  if (pointLightPool.length === 0 || virtualLights.length === 0) return;
  const focusPos = freeCamMode ? camera.position : player.position;
  if (
    !force &&
    lightPoolTimer < 0.28 &&
    Math.hypot(focusPos.x - lastLightPoolX, focusPos.z - lastLightPoolZ) < 3.5
  ) {
    return;
  }
  lightPoolTimer = 0;
  lastLightPoolX = focusPos.x;
  lastLightPoolZ = focusPos.z;

  lightPoolCandidates.length = 0;
  for (let i = 0; i < virtualLights.length; i++) {
    const v = virtualLights[i];
    const intensity = Number.isFinite(v.src.intensity) ? v.src.intensity : 0;
    if (intensity <= 0.02) continue;
    let visible = true;
    for (let j = 0; j < v.ancestors.length; j++) {
      if (!v.ancestors[j].visible) {
        visible = false;
        break;
      }
    }
    if (!visible) continue;
    const dx = v.worldPos.x - focusPos.x;
    const dy = v.worldPos.y - (focusPos.y + 1.5);
    const dz = v.worldPos.z - focusPos.z;
    const distSq = dx * dx + dy * dy + dz * dz;
    const range = v.src.distance > 0 ? v.src.distance : 35;
    v.score = (intensity * range) / (25 + distSq);
    lightPoolCandidates.push(v);
  }

  // Zero-allocation partial selection of the top activePoolSize brightest/closest lights
  const count = Math.min(activePoolSize, lightPoolCandidates.length);
  for (let i = 0; i < count; i++) {
    let bestIdx = i;
    let bestScore = lightPoolCandidates[i].score;
    for (let j = i + 1; j < lightPoolCandidates.length; j++) {
      if (lightPoolCandidates[j].score > bestScore) {
        bestScore = lightPoolCandidates[j].score;
        bestIdx = j;
      }
    }
    if (bestIdx !== i) {
      const tmp = lightPoolCandidates[i];
      lightPoolCandidates[i] = lightPoolCandidates[bestIdx];
      lightPoolCandidates[bestIdx] = tmp;
    }
  }

  for (let i = 0; i < activePoolSize; i++) {
    const slot = pointLightPool[i];
    const picked = i < count ? lightPoolCandidates[i] : null;
    if (picked) {
      slot.position.copy(picked.worldPos);
      slot.color.copy(picked.src.color);
      slot.intensity = picked.src.intensity;
      slot.distance = picked.src.distance;
      slot.decay = picked.src.decay;
    } else {
      slot.intensity = 0;
    }
  }
}

function updateInteriorVisibility() {
  if (!polytechnicInteriorSystem) return;
  const baseRadius = 82;
  const showRadius = baseRadius * activeGraphics.viewDistance;
  const hideRadius = showRadius + 18;
  const polyDistPlayer = Math.hypot(player.position.x - 44, player.position.z + 55);
  const polyDistCam = Math.hypot(camera.position.x - 44, camera.position.z + 55);
  const minDist = Math.min(polyDistPlayer, polyDistCam);
  const wasVisible = polytechnicInteriorSystem.interiorGroup.visible;
  const showInterior = wasVisible ? minDist < hideRadius : minDist < showRadius;
  if (wasVisible !== showInterior) {
    polytechnicInteriorSystem.interiorGroup.visible = showInterior;
    for (const slab of polytechnicInteriorSystem.slabMeshes) {
      slab.visible = showInterior;
    }
    updateLightPool(true);
  }
}

function applyPointLightTier(mode) {
  activePoolSize =
    mode === 'minimal'
      ? 2
      : mode === 'full'
        ? isMobileDevice ? 8 : MAX_POOL_LIGHTS
        : isMobileDevice ? 4 : 6;
  for (let i = 0; i < pointLightPool.length; i++) {
    pointLightPool[i].visible = i < activePoolSize;
  }
  updateLightPool(true);
}

function applyAnisotropyToScene(targetAniso) {
  if (targetAniso === currentAnisotropy) return;
  currentAnisotropy = targetAniso;
  setTextureAnisotropy(targetAniso);
  const updated = new Set();
  scene.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.emissiveMap]) {
        if (tex && !updated.has(tex)) {
          updated.add(tex);
          tex.anisotropy = targetAniso;
          tex.needsUpdate = true;
        }
      }
    }
  });
}

function applyGraphicsConfig(cfg) {
  activeGraphics = cfg;
  renderer.setPixelRatio(cfg.resolutionScale);
  if (cfg.bloomEnabled) {
    const composer = ensureBloomPipeline();
    composer?.setPixelRatio(cfg.resolutionScale);
    composer?.setSize(window.innerWidth, window.innerHeight);
  }
  const targetAniso = Math.min(
    cfg.preset === 'high' || cfg.preset === 'ultra'
      ? 8
      : cfg.preset === 'low'
        ? 2
        : 4,
    maxDeviceAniso
  );
  applyAnisotropyToScene(targetAniso);

  const wantsShadow = cfg.shadowMode !== 'off';
  renderer.shadowMap.enabled = wantsShadow;
  sun.castShadow = wantsShadow;
  if (wantsShadow) {
    const size = Number(cfg.shadowMode) || 1024;
    if (sun.shadow.mapSize.width !== size) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(size, size);
    }
    renderer.shadowMap.needsUpdate = true;
  }

  for (const { mesh, fullCount } of foliageGroups) {
    mesh.count = Math.max(1, Math.round(fullCount * cfg.foliageDensity));
  }
  skyUniforms.uCloudSteps.value = cfg.cloudDetail;
  applyPointLightTier(cfg.pointLightsMode);
  syncSceneFromTimeState();
  updateLightPool(true);
}

const graphicsController = createGraphicsSettingsController({
  isMobile: isMobileDevice,
  deviceDpr: window.devicePixelRatio || 1,
  onApply: applyGraphicsConfig,
});

const audioEnabledChk = document.getElementById('settingAudioEnabled');
const ambientEnabledChk = document.getElementById('settingAmbientEnabled');
const masterVolSlider = document.getElementById('settingMasterVol');
const masterVolVal = document.getElementById('settingMasterVolVal');
const audioVolSlider = document.getElementById('settingAudioVol');
const audioVolVal = document.getElementById('settingAudioVolVal');
if (audioEnabledChk) {
  audioEnabledChk.checked = audio.isEnabled();
  audioEnabledChk.addEventListener('change', () => {
    audio.setEnabled(audioEnabledChk.checked);
    if (audioEnabledChk.checked) audio.unlock();
  });
}
if (ambientEnabledChk) {
  ambientEnabledChk.checked = audio.isAmbientEnabled();
  ambientEnabledChk.addEventListener('change', () => {
    audio.setAmbientEnabled(ambientEnabledChk.checked);
    if (ambientEnabledChk.checked) audio.unlock();
  });
}
if (masterVolSlider) {
  masterVolSlider.value = String(audio.getMasterVolume());
  if (masterVolVal) masterVolVal.textContent = `${Math.round(audio.getMasterVolume() * 100)}%`;
  masterVolSlider.addEventListener('input', () => {
    const v = Number(masterVolSlider.value);
    audio.setMasterVolume(v);
    if (masterVolVal) masterVolVal.textContent = `${Math.round(v * 100)}%`;
  });
}
if (audioVolSlider) {
  audioVolSlider.value = String(audio.getVolume());
  if (audioVolVal) audioVolVal.textContent = `${Math.round(audio.getVolume() * 100)}%`;
  audioVolSlider.addEventListener('input', () => {
    const v = Number(audioVolSlider.value);
    audio.setVolume(v);
    if (audioVolVal) audioVolVal.textContent = `${Math.round(v * 100)}%`;
  });
}

const weatherEnabledChk = document.getElementById('settingWeatherEnabled');
const weatherTriggerBtn = document.getElementById('weatherTriggerBtn');
weatherEnabledChk?.addEventListener('change', () => {
  weatherSystem?.setEnabled(weatherEnabledChk.checked);
});
weatherTriggerBtn?.addEventListener('click', () => {
  if (!weatherSystem) return;
  const ws = weatherSystem.getState();
  if (ws.phase === 'buildup' || ws.phase === 'rain') weatherSystem.stopRain();
  else weatherSystem.triggerRain(48);
});

let smoothDt = 1 / 60;

function animate() {
  requestAnimationFrame(animate);
  const nowMs = performance.now();
  const rawDt = Math.max(0, (nowMs - lastFrameTimeMs) / 1000);
  lastFrameTimeMs = nowMs;
  const clampedDt = Math.min(rawDt, 0.04);
  smoothDt = smoothDt * 0.65 + clampedDt * 0.35;
  const dt = smoothDt;

  if (activeGraphics.autoFpsGuard && !adaptiveTierApplied) {
    // Skip initial shader/asset settle window so one-time startup frames don't trigger a false downgrade
    if (fpsWarmupTime < 3.0) {
      fpsWarmupTime += rawDt;
    } else {
      fpsAccumTime += rawDt;
      fpsFrameCount += 1;
      if (fpsAccumTime >= 2.2) {
        const avgFps = fpsFrameCount / fpsAccumTime;
        if (isMobileDevice && avgFps < 22) {
          const nextRes = Math.min(activeGraphics.resolutionScale, 1.1);
          activeGraphics = { ...activeGraphics, resolutionScale: nextRes, bloomEnabled: false };
          renderer.setPixelRatio(nextRes);
          graphicsController.setExternalPatch({ resolutionScale: nextRes, bloomEnabled: false });
          showCoffeeToast('⚡ Auto FPS Guard lowered resolution for smoother FPS');
          adaptiveTierApplied = true;
        } else if (!isMobileDevice && avgFps < 26) {
          const nextRes = Math.min(activeGraphics.resolutionScale, 1.0);
          activeGraphics = {
            ...activeGraphics,
            resolutionScale: nextRes,
            shadowMode: 'off',
            bloomEnabled: false,
          };
          renderer.setPixelRatio(nextRes);
          renderer.shadowMap.enabled = false;
          sun.castShadow = false;
          graphicsController.setExternalPatch({
            resolutionScale: nextRes,
            shadowMode: 'off',
            bloomEnabled: false,
          });
          showCoffeeToast('⚡ Auto FPS Guard disabled shadows & lowered scale for smoother FPS');
          adaptiveTierApplied = true;
        }
        fpsAccumTime = 0;
        fpsFrameCount = 0;
      }
    }
  }

  skyUniforms.time.value += dt;
  const nightDarknessNow = Math.max(0, Math.min(1, (0.35 - currentTimeState.hemiIntensity) / 0.24));
  const camCheckPos = trailerCam.isActive() ? camera.position : player.position;
  const insideNow = interiorFloorAreas.some(
    (area) => area.height === 0 && pointInRing(camCheckPos.x, camCheckPos.z, area.outer)
  );
  if (weatherSystem) {
    weatherSystem.update(
      dt,
      trailerCam.isActive() ? camera.position : player.position,
      nightDarknessNow,
      insideNow
    );
    const ws = weatherSystem.getState();
    // Smooth wet-asphalt & wet-paver sheen during Thane monsoon showers (and gradual dry-out!)
    const wet = ws.wetness;
    const rainI = ws.rainIntensity;
    const boltFlash = ws.lightningFlash || 0;
    roadMat.roughness = THREE.MathUtils.lerp(1.0, 0.46, wet);
    roadMat.envMapIntensity = THREE.MathUtils.lerp(0.3, 0.72, wet);
    roadMat.color.setScalar(THREE.MathUtils.lerp(1.0, 0.72, wet));
    footpathMat.roughness = THREE.MathUtils.lerp(1.0, 0.55, wet);
    footpathMat.envMapIntensity = THREE.MathUtils.lerp(0.35, 0.78, wet);
    // Authentic monsoon overcast sky, sun softening & cool electric-blue lightning flashes!
    if (rainI > 0.01 || boltFlash > 0.01) {
      sun.intensity =
        currentTimeState.sunIntensity *
        activeGraphics.brightness *
        THREE.MathUtils.lerp(1.0, 0.38, rainI) +
        boltFlash * 1.15;
      skyUniforms.cloudOpacity.value = Math.min(0.96, currentTimeState.cloudOpacity + rainI * 0.42);
      skyUniforms.cloudColor.value
        .copy(currentTimeState.cloudColor)
        .lerp(RAIN_CLOUD_COL, rainI * 0.58)
        .lerp(BOLT_CLOUD_COL, Math.min(0.95, boltFlash * 0.78));
      skyUniforms.sunDiscSize.value = THREE.MathUtils.lerp(currentTimeState.sunDiscSize, 1.0, rainI * 0.9);
      skyUniforms.topColor.value
        .copy(currentTimeState.skyTop)
        .lerp(RAIN_TOP_COL, rainI * 0.55)
        .lerp(BOLT_TOP_COL, Math.min(0.65, boltFlash * 0.45));
      skyUniforms.horizonColor.value
        .copy(currentTimeState.skyHorizon)
        .lerp(RAIN_HOR_COL, rainI * 0.48)
        .lerp(BOLT_HOR_COL, Math.min(0.75, boltFlash * 0.55));
      if (boltFlash > 0.01) {
        hemiLight.intensity = currentTimeState.hemiIntensity * activeGraphics.brightness + boltFlash * 0.85;
        fillLight.intensity = currentTimeState.fillIntensity * activeGraphics.brightness + boltFlash * 0.75;
      } else {
        hemiLight.intensity = currentTimeState.hemiIntensity * activeGraphics.brightness;
        fillLight.intensity = currentTimeState.fillIntensity * activeGraphics.brightness;
      }
    } else if (!timeTransition) {
      sun.intensity = currentTimeState.sunIntensity * activeGraphics.brightness;
      skyUniforms.cloudOpacity.value = currentTimeState.cloudOpacity;
      skyUniforms.cloudColor.value.copy(currentTimeState.cloudColor);
      skyUniforms.sunDiscSize.value = currentTimeState.sunDiscSize;
      skyUniforms.topColor.value.copy(currentTimeState.skyTop);
      skyUniforms.horizonColor.value.copy(currentTimeState.skyHorizon);
      hemiLight.intensity = currentTimeState.hemiIntensity * activeGraphics.brightness;
      fillLight.intensity = currentTimeState.fillIntensity * activeGraphics.brightness;
    }
    puddlesSystem?.update({
      time: skyUniforms.time.value,
      wetness: wet,
      rainIntensity: ws.rainIntensity,
      skyTop: currentTimeState.skyTop,
      skyHorizon: currentTimeState.skyHorizon,
      sunPos: currentTimeState.sunPos,
      sunColor: currentTimeState.sunColor,
      lampColor: currentTimeState.lampColor,
      nightFactor: nightDarknessNow,
      fog: scene.fog,
    });
    trafficSystem?.updateLighting(
      Math.min(1.35, Math.max((currentTimeState.windowGlow / 0.65) * activeGraphics.glowIntensity * 1.1, ws.rainIntensity * 0.72))
    );
    postPipeline?.updateLook({
      bloomStrength: currentTimeState.bloomStrength + ws.wetness * 0.08 * nightDarknessNow,
      bloomThreshold: currentTimeState.bloomThreshold,
      bloomRadius: currentTimeState.bloomRadius,
      glowScale: activeGraphics.glowIntensity,
      rainIntensity: ws.rainIntensity,
      label: TIME_PRESETS[timeIndex]?.label || 'Morning',
    });
  }
  trafficSystem?.update(dt);
  waterMat.userData.updateEnvironment?.({
    time: skyUniforms.time.value,
    lampColor: currentTimeState.lampColor,
    rainIntensity: weatherSystem?.getState().rainIntensity || 0,
    fog: scene.fog,
  });

  updateTimeTransition(dt);
  updateAutoTimeCycle(dt);
  if (renderer.shadowMap.enabled) {
    shadowTickCounter += 1;
    const rate = activeGraphics.shadowRate;
    if (
      (timeTransition && shadowTickCounter % 12 === 0) ||
      (rate === 'smooth' && (isLocalMoving || shadowTickCounter % 20 === 0)) ||
      (rate === 'throttled' &&
        ((isLocalMoving && shadowTickCounter % 36 === 0) || shadowTickCounter % 180 === 0))
    ) {
      renderer.shadowMap.needsUpdate = true;
    }
  }
  if (bistroSystem) {
    const barista = bistroSystem.cafe.barista;
    if (baristaWaveTimer > 0) {
      baristaWaveTimer = Math.max(0, baristaWaveTimer - dt);
      barista.userData.rightArm.rotation.x = -1.2 * Math.sin((baristaWaveTimer / 1.5) * Math.PI);
    } else {
      barista.userData.rightArm.rotation.x = Math.sin(skyUniforms.time.value * 1.8) * 0.08;
    }
    barista.userData.head.rotation.y = Math.sin(skyUniforms.time.value * 0.9) * 0.16;
  }
  if (stationerySystem) {
    const keeper = stationerySystem.shopkeeper;
    if (shopkeeperWaveTimer > 0) {
      shopkeeperWaveTimer = Math.max(0, shopkeeperWaveTimer - dt);
      keeper.userData.rightArm.rotation.x = -1.2 * Math.sin((shopkeeperWaveTimer / 1.5) * Math.PI);
    } else {
      keeper.userData.rightArm.rotation.x = Math.sin(skyUniforms.time.value * 1.4) * 0.06;
    }
    keeper.userData.head.rotation.y = Math.sin(skyUniforms.time.value * 0.8 + 1.0) * 0.18;
  }
  // Prevent spying overhead via Free Cam or Trailer Cam during active mini-games
  if (miniGames?.isAnyGameActive?.()) {
    if (freeCamMode) toggleFreeCam();
    if (trailerCam.isActive()) trailerCam.stop(true);
  }
  if (trailerCam.isActive()) {
    trailerCam.update(dt);
  } else {
    updateMouseLook(dt);
    updatePlayer(dt);
    playerMoonRim.position.set(player.position.x, player.position.y + 3.2, player.position.z + 1.8);
    if (emoteTimer > 0) {
      emoteTimer = Math.max(0, emoteTimer - dt);
      if (activeEmote === 'wave') {
        player.userData.rightArm.rotation.x = -2.35;
        player.userData.rightArm.rotation.z = Math.sin(emoteTimer * 12) * 0.35;
      } else if (activeEmote === 'cheer') {
        player.userData.leftArm.rotation.x = -2.6;
        player.userData.rightArm.rotation.x = -2.6;
      } else if (activeEmote === 'sip') {
        player.userData.rightArm.rotation.x = -1.45 * Math.sin((emoteTimer / 2.2) * Math.PI);
      }
      if (emoteTimer <= 0) {
        player.userData.rightArm.rotation.z = 0;
        activeEmote = '';
      }
    }
    updateCoffeeSteam(dt);
    updateWorldWaypoint(skyUniforms.time.value);
    updateThrownProps(dt);
  }
  multiplayer.update(dt);
  miniGames.update(dt);
  if (!trailerCam.isHudHidden()) minimap.update();
  if (!trailerCam.isActive()) {
    updateCameraForStructure();
    updateInteriorVisibility();
    lightPoolTimer += dt;
    updateLightPool(false);
    if (firstPersonMode && !freeCamMode) {
      const floorYNow = getInteriorFloorHeight(player.position.x, player.position.z, player.position.y);
      const onGroundNow = player.position.y <= floorYNow + 0.05 && velocityY >= -0.2;
      fpCamBob = fpHands.update(dt, {
        isMoving: isLocalMoving,
        isSprinting: isLocalSprinting,
        isSeated: Boolean(seatedAt),
        onGround: onGroundNow,
        velocityY,
        lookDeltaX: fpLookDeltaX,
        lookDeltaY: fpLookDeltaY,
        isMobile: isMobileDevice,
      });
      fpLookDeltaX = 0;
      fpLookDeltaY = 0;
      const eyeH = seatedAt ? 1.22 : 1.62;
      camera.position.set(player.position.x, player.position.y + eyeH + fpCamBob.camY, player.position.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(
        THREE.MathUtils.clamp(fpPitch + fpCamBob.camPitch, -1.28, 1.28),
        fpYaw + Math.PI,
        fpCamBob.camRoll
      );
      fpRightScratch.set(Math.sin(fpYaw), 0, Math.cos(fpYaw));
      controls.target.set(
        player.position.x + fpRightScratch.x * 5,
        player.position.y + eyeH,
        player.position.z + fpRightScratch.z * 5
      );
      fpHands.syncLighting({
        sunColor: sun.color,
        sunIntensity: sun.intensity,
        sunWorldDir: currentTimeState.sunPos,
        hemiSkyColor: hemiLight.color,
        hemiGroundColor: hemiLight.groundColor,
        hemiIntensity: hemiLight.intensity,
        nightFactor: nightDarknessNow,
        torchActive: currentHeldItemId === 'torch',
        rainIntensity: weatherSystem?.getState().rainIntensity || 0,
      });
    } else {
      controls.update();
      resolveCameraCollisions();
    }
  } else {
    updateInteriorVisibility();
    lightPoolTimer += dt;
    updateLightPool(false);
  }
  const shouldRenderFpHands = firstPersonMode && !freeCamMode && !trailerCam.isActive();
  updateTorchLighting(dt, nightDarknessNow, weatherSystem?.getState().rainIntensity || 0);
  if (activeGraphics.bloomEnabled) {
    skyMesh.position.copy(camera.position);
    const composer = ensureBloomPipeline();
    if (composer) {
      composer.render();
      if (shouldRenderFpHands) fpHands.render(renderer);
      return;
    }
  }
  skyMesh.position.copy(camera.position);
  renderer.render(scene, camera);
  if (shouldRenderFpHands) fpHands.render(renderer);
}

if (DEBUG_MODE) {
  window.__vpmSetCam = (px, py, pz, tx, ty, tz) => {
    freeCamMode = true;
    controls.enablePan = true;
    camera.position.set(px, py, pz);
    controls.target.set(tx, ty, tz);
    controls.update();
    skyMesh.position.copy(camera.position);
    if (activeGraphics.bloomEnabled) {
      const composer = ensureBloomPipeline();
      if (composer) {
        composer.render();
        return;
      }
    }
    renderer.render(scene, camera);
  };
  window.__vpmTeleport = (x, z) => {
    freeCamMode = false;
    player.position.set(x, 0, z);
    snapFollowCamera();
  };
  window.__vpmSetTime = (idx) => {
    timeIndex = ((idx % TIME_PRESETS.length) + TIME_PRESETS.length) % TIME_PRESETS.length;
    applyTimeOfDay(timeIndex, true);
  };
  window.__vpmTriggerRain = (dur = 48) => weatherSystem?.triggerRain(dur);
  window.__vpmSetRain = (intensity = 1, wetness = 1) => {
    weatherSystem?.setImmediateRain(intensity, wetness);
    syncSceneFromTimeState();
  };
  window.__vpmGetAntiCheat = () => ({
    hideSeekActive: miniGames?.isHideSeekActive?.() ?? false,
    anyGameActive: miniGames?.isAnyGameActive?.() ?? false,
    maxCamDist: miniGames?.getMaxCameraDistance?.() ?? 420,
    controlsMaxDist: controls.maxDistance,
  });
  window.__vpmTriggerTestMiniGame = (mode) => {
    if (mode === 'hs') document.getElementById('mgHsAiHidersBtn')?.click();
    if (mode === 'fb') document.getElementById('mgFbAiPenaltyBtn')?.click();
    if (mode === 'stop') {
      document.getElementById('mgHsStopBtn')?.click();
      document.getElementById('mgFbStopBtn')?.click();
    }
  };
  window.__vpmToggleTorch = () => toggleEquipSlot(6);
  window.__vpmSetFirstPerson = (on) => setFirstPersonMode(Boolean(on), { silent: true });
  window.__vpmSetFpLook = (yaw, pitch) => {
    fpYaw = yaw;
    fpPitch = THREE.MathUtils.clamp(pitch, -1.24, 1.24);
    player.rotation.y = fpYaw;
  };
  window.__vpmStepFp = (dt, opts) => fpHands.update(dt, opts);
  window.__vpmGetFpState = () => ({
    firstPersonMode,
    fpYaw,
    fpPitch,
    held: currentHeldItemId,
    playerVisible: player.visible,
  });
  window.__vpmAddTestItem = (itemId) => addInventoryItem(itemId);
  window.__vpmTriggerSwing = () => fpHands.triggerSwing(0.36);
  window.__vpmGetLobbies = () => miniGames?.getLobbyZones?.() || [];
  window.__vpmGetWeather = () => weatherSystem?.getState() || null;
  window.__vpmTriggerLightning = (power = 1.25) =>
    weatherSystem?.triggerLightning({ x: player.position.x, z: player.position.z }, power, 0.25);
  window.__vpmGetTimeCycle = () => ({
    timeIndex,
    label: TIME_PRESETS[timeIndex]?.label,
    durationSec: TIME_PRESETS[timeIndex]?.durationSec,
    elapsed: Number(autoCycleElapsed.toFixed(2)),
    totalCycleSec: TIME_PRESETS.reduce((s, p) => s + (p.durationSec || 0), 0),
    allDurations: TIME_PRESETS.map((p) => ({ label: p.label, durationSec: p.durationSec })),
  });
  window.__vpmTestWalk = (sx, sz, tx, tz, steps = 40) => {
    const pos = new THREE.Vector3(sx, 0, sz);
    const stepX = (tx - sx) / steps;
    const stepZ = (tz - sz) / steps;
    for (let i = 0; i < steps; i++) {
      pos.x += stepX;
      pos.z += stepZ;
      resolveCollisions(pos, 0.65);
    }
    return {
      start: [sx, sz],
      target: [tx, tz],
      end: [Number(pos.x.toFixed(2)), Number(pos.z.toFixed(2))],
      reached: Math.hypot(pos.x - tx, pos.z - tz) < 1.2,
    };
  };
  window.__vpmGetGates = () => ({
    g1: teleportPoints.gate1 || null,
    g2: gate2System?.group ? { x: gate2System.group.position.x, z: gate2System.group.position.z, rotY: gate2System.group.rotation.y, L: gate2System.tunnelLength } : null,
  });
  window.__vpmRenderStats = () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    occluders: cameraOccluders.length,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
  });
  window.__vpmGetAllSpots = () => ({
    teleportPoints,
    gate2: gate2System?.group ? { x: gate2System.group.position.x, z: gate2System.group.position.z, rotY: gate2System.group.rotation.y, L: gate2System.tunnelLength } : null,
    stationeryPos: stationerySystem?.group ? { x: stationerySystem.group.position.x, z: stationerySystem.group.position.z, rotY: stationerySystem.group.rotation.y } : null,
    gardenPos: gate1GardenSystem?.group?.children?.[0] ? { x: gate1GardenSystem.group.children[0].position.x, z: gate1GardenSystem.group.children[0].position.z, rotY: gate1GardenSystem.group.children[0].rotation.y } : null,
    cafePos: bistroSystem?.cafe?.group ? { x: bistroSystem.cafe.group.position.x, z: bistroSystem.cafe.group.position.z, rotY: bistroSystem.cafe.group.rotation.y } : null,
    canteenPos: bistroSystem?.canteen?.group ? { x: bistroSystem.canteen.group.position.x, z: bistroSystem.canteen.group.position.z, rotY: bistroSystem.canteen.group.rotation.y } : null,
    shotCount: trailerCam.getShots().length,
  });
  window.__vpmTrailerShotAt = (idx, rawT) => {
    const name = trailerCam.previewAt(idx, rawT);
    skyMesh.position.copy(camera.position);
    if (activeGraphics.bloomEnabled) {
      const composer = ensureBloomPipeline();
      if (composer) {
        composer.render();
        return { name, pos: camera.position.toArray().map((v) => Math.round(v * 100) / 100) };
      }
    }
    renderer.render(scene, camera);
    return { name, pos: camera.position.toArray().map((v) => Math.round(v * 100) / 100) };
  };
  window.__vpmTrailerStop = () => trailerCam.stop(true);
}

window.__VPM_CAMPUS_READY = true;
applyTimeOfDay(0, true);
controls.enablePan = false;
refreshCacheStatusUI();
loadCampus();
animate();
