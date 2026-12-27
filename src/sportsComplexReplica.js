import * as THREE from 'three';
import {
  createLeafCanopyTexture,
  createOrganicLeafPuffGeo,
  createCoolFloodPoolTexture,
  buildOrganicShadeTree,
  buildCoconutPalm,
} from './polyCourtyardReplica.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function seededRng(seed = 303) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createArtificialTurfTexture(hasMiniBoxes = true) {
  const { canvas, ctx } = makeCanvas(1024, 1024);
  const stripes = 12;
  const sw = 1024 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f8f47' : '#357f3d';
    ctx.fillRect(0, i * sw, 1024, sw + 1);
  }
  const rng = seededRng(hasMiniBoxes ? 404 : 505);
  for (let i = 0; i < 18000; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(205,240,185,0.08)' : 'rgba(18,52,24,0.12)';
    ctx.fillRect(rng() * 1024, rng() * 1024, 2, 2);
  }

  // Crisp white football markings
  const pad = 62;
  const pw = 1024 - pad * 2;
  const ph = 1024 - pad * 2;
  ctx.strokeStyle = 'rgba(244, 248, 245, 0.92)';
  ctx.lineWidth = 7;
  ctx.strokeRect(pad, pad, pw, ph);

  // Halfway line + center circle
  ctx.beginPath();
  ctx.moveTo(pad, 512);
  ctx.lineTo(pad + pw, 512);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(512, 512, 92, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(512, 512, 8, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes & goal areas (North & South ends)
  const boxW = hasMiniBoxes ? 390 : 340;
  const boxH = 148;
  for (const isTop of [true, false]) {
    const by = isTop ? pad : pad + ph - boxH;
    ctx.strokeRect(512 - boxW * 0.5, by, boxW, boxH);
    const goalW = 200;
    const goalH = 62;
    const gy = isTop ? pad : pad + ph - goalH;
    ctx.strokeRect(512 - goalW * 0.5, gy, goalW, goalH);

    // Penalty spot & arc
    const spY = isTop ? pad + 108 : pad + ph - 108;
    ctx.beginPath();
    ctx.arc(512, spY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(512, spY, 68, isTop ? 0.28 * Math.PI : 1.28 * Math.PI, isTop ? 0.72 * Math.PI : 1.72 * Math.PI);
    ctx.stroke();
  }

  // Subtle worn cricket pitch strip in G-1 center (multi-sport Indian turf!)
  if (hasMiniBoxes) {
    ctx.fillStyle = 'rgba(220, 224, 198, 0.16)';
    ctx.fillRect(492, 340, 40, 344);
    ctx.strokeStyle = 'rgba(244, 248, 245, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(486, 340, 52, 344);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createArenaNetTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  // Real fine nylon cricket/football turf netting (subtle & easy to see right through!)
  ctx.strokeStyle = 'rgba(34, 44, 42, 0.72)';
  ctx.lineWidth = 1.6;
  for (let i = -256; i <= 512; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createOpenEarthTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#c59d66';
  ctx.fillRect(0, 0, 512, 512);
  const rng = seededRng(8842);
  for (let i = 0; i < 65; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 28 + rng() * 75;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    const tone = i % 3;
    if (tone === 0) grad.addColorStop(0, 'rgba(176, 118, 66, 0.24)'); // red-soil patches
    else if (tone === 1) grad.addColorStop(0, 'rgba(218, 188, 134, 0.24)');
    else grad.addColorStop(0, 'rgba(98, 118, 56, 0.16)'); // sparse grass patches
    grad.addColorStop(1, 'rgba(197, 157, 102, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 11000; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const p = i % 10;
    ctx.fillStyle =
      p === 0 ? 'rgba(98, 68, 40, 0.34)' : p < 3 ? 'rgba(240, 222, 178, 0.2)' : 'rgba(110, 128, 62, 0.16)';
    ctx.fillRect(x, y, p === 0 ? 3 : 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.08, 0.08);
  tex.anisotropy = 4;
  return tex;
}

function createJungleFloorTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#684e38';
  ctx.fillRect(0, 0, 512, 512);
  const rng = seededRng(2299);
  for (let i = 0; i < 55; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 24 + rng() * 68;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(54, 42, 30, 0.38)' : 'rgba(72, 92, 42, 0.22)');
    grad.addColorStop(1, 'rgba(104, 78, 56, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fallen dry leaves & twigs
  for (let i = 0; i < 4500; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(154, 114, 68, 0.35)' : i % 3 === 1 ? 'rgba(84, 58, 38, 0.38)' : 'rgba(66, 98, 42, 0.25)';
    ctx.fillRect(x, y, 4, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.1, 0.1);
  return tex;
}

function createFlagstonePaverTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#aba396';
  ctx.fillRect(0, 0, 512, 512);
  const rng = seededRng(5150);
  // Warm weathered grey-beige stone slabs matching real promenade videos!
  const cols = 4;
  const rows = 8;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = 166 + Math.floor(rng() * 28);
      ctx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 8})`;
      ctx.fillRect(c * cw + shift + 3, r * rh + 3, cw - 6, rh - 6);
      // Slight mossy edge speck
      if (rng() > 0.65) {
        ctx.fillStyle = 'rgba(72, 92, 52, 0.22)';
        ctx.fillRect(c * cw + shift + 3, r * rh + 3, cw - 6, 4);
      }
    }
  }
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.06)' : 'rgba(55,50,44,0.07)';
    ctx.fillRect(rng() * 512, rng() * 512, 3, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createParkingConcreteTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#b6aa9c';
  ctx.fillRect(0, 0, 512, 512);
  const rng = seededRng(601);
  for (let i = 0; i < 5500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,242,0.06)' : 'rgba(84,74,64,0.06)';
    ctx.fillRect(rng() * 512, rng() * 512, 3, 2);
  }
  ctx.strokeStyle = 'rgba(72, 66, 60, 0.34)';
  ctx.lineWidth = 3;
  for (let k = 0; k <= 512; k += 128) {
    ctx.beginPath();
    ctx.moveTo(k, 0); ctx.lineTo(k, 512);
    ctx.moveTo(0, k); ctx.lineTo(512, k);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.08, 0.08);
  tex.anisotropy = 4;
  return tex;
}

function createPremierLeagueBannerTexture() {
  const { canvas, ctx } = makeCanvas(512, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(10, 10, 492, 108);
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 484, 100);
  ctx.fillStyle = '#fde047';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('VPM PREMIER LEAGUE', 256, 52, 456);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('TURF ARENA · G-1', 256, 94);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSponsorBoardTexture(variant = 0) {
  const { canvas, ctx } = makeCanvas(512, 96);
  const bg = variant % 3 === 0 ? '#f8fafc' : variant % 3 === 1 ? '#fef3c7' : '#e0f2fe';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 90);
  const badges = [
    ['#1e3a8a', 'SPORTS CLUB'],
    ['#ea580c', 'VPM CUP'],
    ['#15803d', 'JNANADWEEPA'],
    ['#b91c1c', 'THANE XI'],
  ];
  for (let i = 0; i < 4; i++) {
    const [col, label] = badges[(i + variant) % badges.length];
    ctx.fillStyle = col;
    ctx.fillRect(16 + i * 124, 22, 110, 52);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(label, 71 + i * 124, 48);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildLatticeTrussMast({ height = 14.2, steelMat, floodHeadMat, lookDir = [1, 0] }) {
  const g = new THREE.Group();
  const w = 0.56;
  const hw = w * 0.5;
  // 4 slender vertical steel corner uprights
  const legGeo = new THREE.BoxGeometry(0.08, height, 0.08);
  for (const [sx, sz] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) {
    const leg = new THREE.Mesh(legGeo, steelMat);
    leg.position.set(sx, height * 0.5, sz);
    leg.castShadow = true;
    g.add(leg);
  }
  // Horizontal & cross-brace rungs up the tower
  const rungs = Math.max(6, Math.round(height / 1.45));
  const rungH = new THREE.BoxGeometry(w, 0.06, 0.05);
  const rungD = new THREE.BoxGeometry(0.05, 0.06, w);
  const diag = new THREE.BoxGeometry(Math.hypot(w, 1.35), 0.04, 0.04);
  for (let i = 1; i <= rungs; i++) {
    const y = (i / rungs) * height;
    for (const sz of [-hw, hw]) {
      const r = new THREE.Mesh(rungH, steelMat);
      r.position.set(0, y, sz);
      g.add(r);
    }
    for (const sx of [-hw, hw]) {
      const r = new THREE.Mesh(rungD, steelMat);
      r.position.set(sx, y, 0);
      g.add(r);
    }
    if (i < rungs && i % 2 === 1) {
      const d = new THREE.Mesh(diag, steelMat);
      d.position.set(0, y + 0.65, hw);
      d.rotation.z = 1.15;
      g.add(d);
    }
  }
  // Floodlight bar at ~86% height aiming inward across pitch
  const yaw = Math.atan2(lookDir[0], lookDir[1]);
  const barGroup = new THREE.Group();
  barGroup.position.set(0, height * 0.86, 0);
  barGroup.rotation.y = yaw;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.14), steelMat);
  bar.position.z = 0.42;
  barGroup.add(bar);
  for (const lx of [-0.55, 0, 0.55]) {
    const head = new THREE.Group();
    head.position.set(lx, 0.05, 0.54);
    head.rotation.x = 0.45;
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.14), steelMat));
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.22), floodHeadMat);
    lens.position.z = 0.075;
    head.add(lens);
    barGroup.add(head);
  }
  g.add(barGroup);
  return g;
}

function buildGoalPost({ width = 5.4, height = 2.35, depth = 1.6, frameMat, netMat }) {
  const g = new THREE.Group();
  const postR = 0.065;
  for (const sx of [-width * 0.5, width * 0.5]) {
    const front = new THREE.Mesh(new THREE.CylinderGeometry(postR, postR, height, 8), frameMat);
    front.position.set(sx, height * 0.5, 0);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(postR * 0.85, postR * 0.85, height, 7), frameMat);
    back.position.set(sx, height * 0.5, -depth);
    const topSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, depth), frameMat);
    topSide.position.set(sx, height, -depth * 0.5);
    const botSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, depth), frameMat);
    botSide.position.set(sx, 0.04, -depth * 0.5);
    g.add(front, back, topSide, botSide);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.1, 0.1), frameMat);
  cross.position.set(0, height, 0);
  const backCross = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.08, 0.08), frameMat);
  backCross.position.set(0, height, -depth);
  g.add(cross, backCross);

  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(width, height), netMat);
  backNet.position.set(0, height * 0.5, -depth);
  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), netMat);
  topNet.rotation.x = -Math.PI / 2;
  topNet.position.set(0, height, -depth * 0.5);
  g.add(backNet, topNet);
  for (const sx of [-width * 0.5, width * 0.5]) {
    const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(depth, height), netMat);
    sideNet.rotation.y = Math.PI / 2;
    sideNet.position.set(sx, height * 0.5, -depth * 0.5);
    g.add(sideNet);
  }
  return g;
}

function buildUnderstoryFan({ leafMat, scale = 1.0, wide = false, seed = 1 }) {
  const rng = seededRng(seed);
  const g = new THREE.Group();
  const bladeGeo = new THREE.ConeGeometry(wide ? 0.44 : 0.26, wide ? 1.75 : 1.45, 4, 3);
  bladeGeo.scale(1.0, 1.0, 0.14);
  bladeGeo.translate(0, wide ? 0.88 : 0.72, 0);
  const pos = bladeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const f = y / (wide ? 1.75 : 1.45);
    pos.setZ(i, pos.getZ(i) - f * f * (wide ? 0.78 : 0.52));
  }
  bladeGeo.computeVertexNormals();

  const blades = wide ? 9 : 7;
  for (let i = 0; i < blades; i++) {
    const m = new THREE.Mesh(bladeGeo, leafMat);
    m.rotation.y = (i / blades) * Math.PI * 2 + rng() * 0.35;
    m.rotation.x = (wide ? 0.52 : 0.35) + rng() * 0.4;
    m.scale.set(0.85 + rng() * 0.45, 0.72 + rng() * 0.55, 1);
    g.add(m);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildCctvPole({ poleMat }) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 4.6, 8), poleMat);
  pole.position.y = 2.3;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.06), poleMat);
  arm.position.set(0.2, 4.35, 0);
  const cam = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.14, 0.16),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 })
  );
  cam.position.set(0.4, 4.3, 0);
  cam.rotation.z = -0.35;
  g.add(pole, arm, cam);
  return g;
}

function buildPromenadeRibbon(points, width = 3.4, y = 0.075, mat) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let accum = 0;
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    if (i > 0) accum += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const nx = -tz;
    const nz = tx;
    const hw = width * 0.5;
    positions.push(
      points[i].x + nx * hw, y, points[i].z + nz * hw,
      points[i].x - nx * hw, y, points[i].z - nz * hw
    );
    uvs.push(0, accum / 4.2, 1, accum / 4.2);
    if (i < points.length - 1) {
      const b = i * 2;
      // Upward (+Y) counter-clockwise winding so ribbon never culls from above!
      indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Full high-detail expansion of the VPM Jnanadweepa East Sports Complex & North Jungle Promenade:
 * - G-1: Premier League Box Turf Arena with orange/blue striped tent, truss masts, overhead nets, & parking lot
 * - Open Ground: Spacious sandy cricket/sports field with mounds, saplings, & black ribbed water tank
 * - G-2: North Netted Football Turf Arena with black steel goals, tall truss masts, CCTV, benches, & spreading tree
 * - New Walk Path: Wide flagstone creekside promenade with rusted-steel creeper pergola tunnel & panoramic seawall
 * - Trees / Jungle-like: Lush tropical woodland behind Polytechnic with thick roots, wild ginger fans, PVC pipe & dustbin
 */
function createWarmPathPoolTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 206, 128, 0.42)');
  grad.addColorStop(0.42, 'rgba(255, 184, 96, 0.18)');
  grad.addColorStop(0.8, 'rgba(255, 150, 62, 0.04)');
  grad.addColorStop(1, 'rgba(255, 150, 62, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSportsComplexReplica({ createScooter, eastSouthAnchor = null }) {
  const group = new THREE.Group();
  group.userData.noCameraCollide = true;
  const colliders = [];
  const poolMeshes = [];

  const puffGeo = createOrganicLeafPuffGeo(29, 1);

  // --- Shared PBR & Procedural Materials ---
  const g1TurfMat = new THREE.MeshStandardMaterial({ map: createArtificialTurfTexture(true), roughness: 0.88 });
  const g2TurfMat = new THREE.MeshStandardMaterial({ map: createArtificialTurfTexture(false), roughness: 0.88 });
  const openEarthMat = new THREE.MeshStandardMaterial({ map: createOpenEarthTexture(), roughness: 0.96 });
  const jungleFloorMat = new THREE.MeshStandardMaterial({ map: createJungleFloorTexture(), roughness: 0.97 });
  const parkingMat = new THREE.MeshStandardMaterial({ map: createParkingConcreteTexture(), roughness: 0.88 });
  const paverMat = new THREE.MeshStandardMaterial({
    map: createFlagstonePaverTexture(),
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const netTex = createArenaNetTexture();
  netTex.repeat.set(9, 4);
  const sideNetMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.38,
    alphaTest: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const roofNetTex = createArenaNetTexture();
  roofNetTex.repeat.set(10, 10);
  const roofNetMat = new THREE.MeshBasicMaterial({
    map: roofNetTex,
    transparent: true,
    opacity: 0.24,
    alphaTest: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const goalNetMat = new THREE.MeshBasicMaterial({
    map: createArenaNetTexture(),
    transparent: true,
    opacity: 0.48,
    alphaTest: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.52, metalness: 0.65 });
  const silverPoleMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.45, metalness: 0.6 });
  const rustSteelMat = new THREE.MeshStandardMaterial({ color: 0x6b4735, roughness: 0.78, metalness: 0.42 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xaeb3b8, roughness: 0.88 });
  const orangeTentMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.78, side: THREE.DoubleSide });
  const blueTentMat = new THREE.MeshStandardMaterial({ color: 0x1d3b8b, roughness: 0.78, side: THREE.DoubleSide });
  const whiteTentMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x47382e, roughness: 0.96 });
  const barkLightMat = new THREE.MeshStandardMaterial({ color: 0x5c4b3d, roughness: 0.95 });
  const tarpMat = new THREE.MeshStandardMaterial({ color: 0x1d5fd6, roughness: 0.58, side: THREE.DoubleSide });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x1f2428, roughness: 0.52, metalness: 0.12 });
  const woodBenchMat = new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.84 });
  const floodHeadMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.12,
    roughness: 0.25,
  });
  const coolFloodPoolMat = new THREE.MeshBasicMaterial({
    map: createCoolFloodPoolTexture(),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bollardLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xffc870,
    emissiveIntensity: 0.15,
    roughness: 0.3,
  });
  const warmPathPoolMat = new THREE.MeshBasicMaterial({
    map: createWarmPathPoolTexture(),
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const jungleFoliage = [
    new THREE.MeshStandardMaterial({ map: createLeafCanopyTexture('#244d23', '#35682c', '#4b8236', '#142c13', 201), roughness: 0.96 }),
    new THREE.MeshStandardMaterial({ map: createLeafCanopyTexture('#315f29', '#487933', '#62923f', '#1a3517', 211), roughness: 0.96 }),
    new THREE.MeshStandardMaterial({ map: createLeafCanopyTexture('#466f2f', '#608939', '#7ca146', '#26401c', 223), roughness: 0.95 }),
  ];
  const badamFoliage = [
    new THREE.MeshStandardMaterial({ map: createLeafCanopyTexture('#335728', '#466f2f', '#5c8438', '#1d3618', 11), roughness: 0.96 }),
    new THREE.MeshStandardMaterial({ map: createLeafCanopyTexture('#6c422c', '#855134', '#9e623f', '#422618', 51), roughness: 0.96 }),
  ];
  const creeperMat = new THREE.MeshStandardMaterial({
    map: createLeafCanopyTexture('#34682e', '#4c8638', '#75a644', '#1d3f19', 307),
    roughness: 0.92,
  });
  const bougainvilleaMat = new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.85 });
  const understoryMat = new THREE.MeshStandardMaterial({
    map: createLeafCanopyTexture('#2e6e31', '#448a3b', '#66a846', '#1b401c', 331),
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const grassTuftMat = new THREE.MeshStandardMaterial({
    color: 0x5c7c34,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  const palmFrondMat = new THREE.MeshStandardMaterial({
    map: createLeafCanopyTexture('#29592b', '#387035', '#4c843c', '#183719', 149),
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const soilMoundMat = new THREE.MeshStandardMaterial({ color: 0x8b5634, roughness: 0.97 });

  // =========================================================================
  // 0. EXTENDED CREEK-SIDE DRY TERRACE (solid BoxGeometry slabs — never inverted!)
  // =========================================================================
  const seJoin = eastSouthAnchor || { x: 126.0, z: 58.0 };
  const terraceMat = new THREE.MeshStandardMaterial({ color: 0xbcb5a8, roughness: 0.94, side: THREE.DoubleSide });
  // Main north-east terrace deck covering G-1, Open Ground, G-2 & creek promenade (top = 0.046 > water 0.028!)
  const terraceMain = new THREE.Mesh(new THREE.BoxGeometry(65.5, 0.02, 165.0), terraceMat);
  terraceMain.position.set(111.4, 0.036, -33.5); // x: 78.65..144.15, z: -116..+49
  terraceMain.receiveShadow = true;
  group.add(terraceMain);
  // North terrace deck covering the jungle grove & curved north loop (top = 0.046)
  const terraceNorth = new THREE.Mesh(new THREE.BoxGeometry(118.0, 0.02, 48.0), terraceMat);
  terraceNorth.position.set(83.0, 0.036, -133.0); // x: 24..142, z: -157..-109
  terraceNorth.receiveShadow = true;
  group.add(terraceNorth);
  // Solid SE promenade corner deck seamlessly meeting East Thane Creek South wall
  const seLen = Math.hypot(140.6 - seJoin.x, 49.0 - seJoin.z) + 2.5;
  const terraceSE = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.02, seLen + 14.0), terraceMat);
  terraceSE.position.set((140.6 + seJoin.x) * 0.5 - 3.0, 0.036, (49.0 + seJoin.z) * 0.5 + 3.0);
  terraceSE.rotation.y = Math.atan2(140.6 - seJoin.x, 49.0 - seJoin.z);
  terraceSE.receiveShadow = true;
  group.add(terraceSE);
  // Subtle concrete bridge bed directly under the SE curved promenade approach
  const seApproachLen = Math.hypot(135.8 - 118.9, 36.0 - 74.4) + 2.0;
  const terraceApproach = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.02, seApproachLen), terraceMat);
  terraceApproach.position.set((135.8 + 118.9) * 0.5, 0.036, (36.0 + 74.4) * 0.5);
  terraceApproach.rotation.y = Math.atan2(135.8 - 118.9, 36.0 - 74.4);
  terraceApproach.receiveShadow = true;
  group.add(terraceApproach);

  // Subtle creekside embankment stone face descending into water along outer terrace edge
  const bankPts = [
    [seJoin.x + 0.5, seJoin.z + 1.0],
    [140.6, 49.0], [143.2, 12.0], [144.2, -18], [144.2, -68], [144.0, -114], [136.5, -141],
  ];
  for (let i = 0; i < bankPts.length - 1; i++) {
    const [ax, az] = bankPts[i];
    const [bx, bz] = bankPts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, len + 0.4), concreteMat);
    slab.position.set((ax + bx) * 0.5, -0.46, (az + bz) * 0.5);
    slab.rotation.y = Math.atan2(bx - ax, bz - az);
    group.add(slab);
  }

  // =========================================================================
  // 1. PARKING APRON + SCOOTER ROW (top Y = 0.024 — strictly BELOW roads 0.052+!)
  // =========================================================================
  const parkingApron = new THREE.Mesh(new THREE.BoxGeometry(27, 0.02, 48), parkingMat);
  parkingApron.position.set(67.5, 0.014, 20);
  parkingApron.receiveShadow = true;
  group.add(parkingApron);

  if (typeof createScooter === 'function') {
    const bikeColors = [0x18181b, 0x334155, 0x64748b, 0x991b1b, 0x1e3a8a, 0xe2e8f0, 0x27272a, 0x475569];
    // Main left-side row of 14 parked scooters/bikes under shade tree
    for (let i = 0; i < 14; i++) {
      const sc = createScooter(bikeColors[i % bikeColors.length]);
      const col = i < 8 ? 0 : 1;
      const row = i < 8 ? i : i - 8;
      const sx = 60.2 + col * 2.55;
      const sz = 25.0 + row * 2.25;
      sc.position.set(sx, 0.04, sz);
      sc.rotation.y = -Math.PI * 0.4 + (i % 3 - 1) * 0.1;
      group.add(sc);
      if (i % 2 === 0) colliders.push({ cx: sx, cz: sz, hw: 0.9, hd: 1.0 });
    }
    // 2 scooters parked near the right edge shrub border (exact photo match!)
    for (let i = 0; i < 2; i++) {
      const sc = createScooter(bikeColors[(i + 3) % bikeColors.length]);
      sc.position.set(70.2 + i * 2.1, 0.04, -1.8 + i * 0.6);
      sc.rotation.y = -0.3 + i * 0.35;
      group.add(sc);
    }
  }

  // Spreading Badam shade tree on parking left corner (matches photo left!)
  const parkingBadam = buildOrganicShadeTree({
    height: 11.2,
    spread: 5.5,
    trunks: 2,
    leanX: 0.5,
    barkMat,
    foliageMats: badamFoliage,
    puffGeo,
    seed: 707,
  });
  parkingBadam.position.set(59.2, 0.04, 38.5);
  group.add(parkingBadam);
  colliders.push({ cx: 59.2, cz: 38.5, hw: 0.72, hd: 0.72 });

  // =========================================================================
  // 2. G-1 — MAIN PREMIER LEAGUE TURF ARENA (South, 50m × 44m!)
  // =========================================================================
  const g1CX = 106;
  const g1CZ = 17;
  const g1W = 50; // x: 81..131
  const g1L = 44; // z: -5..39
  const g1H = 14.0;

  const g1Pitch = new THREE.Mesh(new THREE.BoxGeometry(g1W, 0.036, g1L), [
    concreteMat, concreteMat, g1TurfMat, concreteMat, concreteMat, concreteMat,
  ]);
  g1Pitch.position.set(g1CX, 0.046, g1CZ); // top = 0.064 (+20mm above terraceMesh)
  g1Pitch.receiveShadow = true;
  group.add(g1Pitch);

  // Dual steel football goals inside G-1 (North & South ends)
  const goal1N = buildGoalPost({ width: 6.2, height: 2.5, depth: 1.8, frameMat: whiteTentMat, netMat: goalNetMat });
  goal1N.position.set(g1CX, 0.056, g1CZ - g1L * 0.5 + 2.8);
  goal1N.rotation.y = Math.PI;
  const goal1S = buildGoalPost({ width: 6.2, height: 2.5, depth: 1.8, frameMat: whiteTentMat, netMat: goalNetMat });
  goal1S.position.set(g1CX, 0.056, g1CZ + g1L * 0.5 - 2.8);
  group.add(goal1N, goal1S);

  // 8 towering 14 m black steel lattice truss floodlight masts around G-1
  const g1Masts = [
    [g1CX - g1W * 0.5, g1CZ - g1L * 0.5, [1, 0.5]],
    [g1CX - g1W * 0.5, g1CZ - 7.5, [1, 0]],
    [g1CX - g1W * 0.5, g1CZ + 7.5, [1, 0]],
    [g1CX - g1W * 0.5, g1CZ + g1L * 0.5, [1, -0.5]],
    [g1CX + g1W * 0.5, g1CZ - g1L * 0.5, [-1, 0.5]],
    [g1CX + g1W * 0.5, g1CZ - 7.5, [-1, 0]],
    [g1CX + g1W * 0.5, g1CZ + 7.5, [-1, 0]],
    [g1CX + g1W * 0.5, g1CZ + g1L * 0.5, [-1, -0.5]],
  ];
  for (const [mx, mz, look] of g1Masts) {
    const mast = buildLatticeTrussMast({ height: g1H, steelMat: darkSteelMat, floodHeadMat, lookDir: look });
    mast.position.set(mx, 0, mz);
    group.add(mast);
  }

  // Tall side safety netting around G-1 (with wide walk-in gap on West under Premier League arch!)
  function addArenaNetWall(x1, z1, x2, z2, h) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, h), sideNetMat);
    panel.position.set((x1 + x2) * 0.5, h * 0.5, (z1 + z2) * 0.5);
    panel.rotation.y = Math.atan2(x2 - x1, z2 - z1) + Math.PI * 0.5;
    group.add(panel);
    colliders.push({
      cx: (x1 + x2) * 0.5,
      cz: (z1 + z2) * 0.5,
      hw: Math.abs(x2 - x1) * 0.5 + 0.18,
      hd: Math.abs(z2 - z1) * 0.5 + 0.18,
    });
  }
  const g1x0 = g1CX - g1W * 0.5;
  const g1x1 = g1CX + g1W * 0.5;
  const g1z0 = g1CZ - g1L * 0.5;
  const g1z1 = g1CZ + g1L * 0.5;
  addArenaNetWall(g1x0, g1z0, g1x1, g1z0, 12.2); // North
  addArenaNetWall(g1x0, g1z1, g1x1, g1z1, 12.2); // South
  addArenaNetWall(g1x1, g1z0, g1x1, g1z1, 12.2); // East (facing creek pergola)
  // West edge: leave wide 4.8 m open walk-in entrance right under the Premier League arch
  // + continuous upper netting bridge above the doorway (y = 2.8 .. 12.2)!
  addArenaNetWall(g1x0, g1z0, g1x0, g1CZ - 2.4, 12.2);
  addArenaNetWall(g1x0, g1CZ + 2.4, g1x0, g1z1, 12.2);
  const g1DoorHeaderNet = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 9.4), sideNetMat);
  g1DoorHeaderNet.position.set(g1x0, 2.8 + 4.7, g1CZ);
  g1DoorHeaderNet.rotation.y = Math.PI * 0.5;
  group.add(g1DoorHeaderNet);

  // Gently sagging overhead catenary safety roof net across G-1
  const g1RoofNetGeo = new THREE.PlaneGeometry(g1W, g1L, 8, 8);
  g1RoofNetGeo.rotateX(-Math.PI / 2);
  const g1rn = g1RoofNetGeo.attributes.position;
  for (let i = 0; i < g1rn.count; i++) {
    const nx = g1rn.getX(i) / (g1W * 0.5);
    const nz = g1rn.getZ(i) / (g1L * 0.5);
    g1rn.setY(i, 12.4 - (1 - nx * nx * 0.65) * (1 - nz * nz * 0.65) * 1.45);
  }
  g1RoofNetGeo.computeVertexNormals();
  const g1RoofNet = new THREE.Mesh(g1RoofNetGeo, roofNetMat);
  g1RoofNet.position.set(g1CX, 0, g1CZ);
  group.add(g1RoofNet);

  // Iconic Orange & Royal-Blue Striped Festival Canopy Tent along G-1 West edge (exact photo!)
  const tentX = g1x0 - 2.2;
  const tentW = 5.4;
  const bayCount = 12;
  const bayLen = (g1L + 1.0) / bayCount;
  for (let i = 0; i < bayCount; i++) {
    const bz = g1z0 - 0.5 + (i + 0.5) * bayLen;
    const isOrange = i % 2 === 0;
    const mat = isOrange ? orangeTentMat : blueTentMat;
    // Sloped canopy stripe
    const roof = new THREE.Mesh(new THREE.BoxGeometry(tentW, 0.08, bayLen + 0.04), mat);
    roof.position.set(tentX, 3.65, bz);
    roof.rotation.z = 0.08;
    roof.castShadow = true;
    group.add(roof);
    // Front draped valance drop
    const valance = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, bayLen + 0.04), mat);
    valance.position.set(tentX - tentW * 0.5, 3.15, bz);
    group.add(valance);
    // Slender support poles (skip any pole blocking the center entrance doorway!)
    const poleZ = bz - bayLen * 0.48;
    if (i % 2 === 0 && Math.abs(poleZ - g1CZ) > 2.6) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.55, 6), rustSteelMat);
      pole.position.set(tentX - tentW * 0.5 + 0.1, 1.78, poleZ);
      group.add(pole);
    }
    // Side privacy orange tarps on bay 2 and bay 9 (exact match to photo!)
    if (i === 2 || i === 9) {
      const sideTarp = new THREE.Mesh(new THREE.PlaneGeometry(bayLen * 1.4, 1.65), orangeTentMat);
      sideTarp.position.set(tentX - tentW * 0.42, 2.05, bz);
      sideTarp.rotation.y = Math.PI * 0.5;
      group.add(sideTarp);
    }
  }

  // White `VPM PREMIER LEAGUE` Entrance Archway centered at G-1 West gate (open walk-in!)
  const archX = tentX - tentW * 0.5 - 0.15;
  const archMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  for (const sz of [-2.4, 2.4]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, 4.15, 0.52), archMat);
    col.position.set(archX, 2.08, g1CZ + sz);
    group.add(col);
    colliders.push({ cx: archX, cz: g1CZ + sz, hw: 0.35, hd: 0.3 });
  }
  const archHeader = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 1.15, 5.5),
    new THREE.MeshStandardMaterial({ map: createPremierLeagueBannerTexture(), roughness: 0.5 })
  );
  // Placed slightly proud of columns so "VPM PREMIER LEAGUE" stays 100% unclipped!
  archHeader.position.set(archX - 0.14, 3.85, g1CZ);
  group.add(archHeader);

  // Sponsor advertising boards lining G-1 inner west sideline + spectator benches
  for (let i = 0; i < 6; i++) {
    const bz = g1z0 + 4.0 + i * 6.8;
    if (Math.abs(bz - g1CZ) < 3.4) continue; // keep entrance gate open!
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 1.05, 5.6),
      new THREE.MeshStandardMaterial({ map: createSponsorBoardTexture(i), roughness: 0.65 })
    );
    board.position.set(g1x0 + 0.18, 0.55, bz);
    group.add(board);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 3.4), woodBenchMat);
    bench.position.set(tentX + 0.6, 0.21, bz);
    group.add(bench);
  }

  // Cool floodlight additive ground pools across G-1 for dramatic night matches!
  for (const px of [g1CX - 12, g1CX + 12]) {
    for (const pz of [g1CZ - 10, g1CZ + 10]) {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), coolFloodPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(px, 0.092, pz);
      pool.visible = false;
      pool.userData.noBatch = true;
      group.add(pool);
      poolMeshes.push(pool);
    }
  }

  // =========================================================================
  // 3. OPEN GROUND — Middle Sandy Cricket & Multi-Sport Field (Video 2!)
  // =========================================================================
  const openGround = new THREE.Mesh(new THREE.BoxGeometry(54, 0.02, 43), [
    openEarthMat, openEarthMat, openEarthMat, openEarthMat, openEarthMat, openEarthMat,
  ]);
  openGround.position.set(105.5, 0.044, -27.5); // top = 0.054 (+10mm above terraceMesh)
  openGround.receiveShadow = true;
  group.add(openGround);

  // Softer recessed red-earth dirt mounds + wild grass clumps along east edge (Video 2 00:00–00:02)
  const moundPositions = [
    [126.5, -16.5, 3.1, 0.42],
    [129.2, -21.0, 2.3, 0.36],
    [127.0, -31.0, 2.6, 0.34],
    [122.0, -44.2, 2.4, 0.32],
  ];
  for (const [mx, mz, mr, mh] of moundPositions) {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), soilMoundMat);
    mound.position.set(mx, 0.05, mz);
    mound.scale.set(mr, mh, mr * 0.78);
    group.add(mound);
  }
  const tuftRng = seededRng(912);
  for (let i = 0; i < 28; i++) {
    const tx = 118 + tuftRng() * 14.5;
    const tz = -48 + tuftRng() * 40;
    const tuft = buildUnderstoryFan({ leafMat: grassTuftMat, scale: 0.42 + tuftRng() * 0.28, seed: 500 + i });
    tuft.position.set(tx, 0.04, tz);
    group.add(tuft);
  }

  // Young coconut palm sapling + small mango saplings on Open Ground east edge (Video 2 00:02!)
  const youngPalm = buildCoconutPalm({
    height: 3.8,
    leanX: 0.35,
    leanZ: 0.2,
    barkMat: barkLightMat,
    frondMat: palmFrondMat,
    seed: 901,
  });
  youngPalm.position.set(126.8, 0.04, -24.5);
  group.add(youngPalm);

  const openSapling = buildOrganicShadeTree({
    height: 4.5,
    spread: 2.0,
    trunks: 1,
    barkMat: barkLightMat,
    foliageMats: jungleFoliage,
    puffGeo,
    seed: 902,
  });
  openSapling.position.set(129.4, 0.04, -28.0);
  group.add(openSapling);

  // Black ribbed Sintex-style water tank on concrete pad beside pergola walkway (Video 2 00:04!)
  const tankGroup = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.32, 2.3), concreteMat);
  pad.position.y = 0.16;
  const tankBody = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.95, 18), tankMat);
  tankBody.position.y = 1.28;
  tankGroup.add(pad, tankBody);
  for (const ry of [0.65, 1.15, 1.65, 2.05]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.035, 6, 18), tankMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = ry;
    tankGroup.add(rib);
  }
  tankGroup.position.set(130.6, 0.04, -36.5);
  group.add(tankGroup);
  colliders.push({ cx: 130.6, cz: -36.5, hw: 1.2, hd: 1.2 });

  // =========================================================================
  // 4. G-2 — NORTH NETTED FOOTBALL TURF ARENA (Video 3 — 33m × 44m!)
  // =========================================================================
  const g2CX = 115.5;
  const g2CZ = -74.0;
  const g2W = 33; // x: 99..132 (cleanly clears Polytechnic east corner at x=94.8!)
  const g2L = 44; // z: -96..-52
  const g2H = 12.6;

  const g2Pitch = new THREE.Mesh(new THREE.BoxGeometry(g2W, 0.036, g2L), [
    concreteMat, concreteMat, g2TurfMat, concreteMat, concreteMat, concreteMat,
  ]);
  g2Pitch.position.set(g2CX, 0.046, g2CZ); // top = 0.064 (+20mm above terraceMesh)
  g2Pitch.receiveShadow = true;
  group.add(g2Pitch);

  // Dual black steel-frame football goal posts with dark nets (Video 3 00:00 & 00:08!)
  const goal2S = buildGoalPost({ width: 5.4, height: 2.35, depth: 1.5, frameMat: darkSteelMat, netMat: goalNetMat });
  goal2S.position.set(g2CX, 0.056, g2CZ + g2L * 0.5 - 2.6);
  const goal2N = buildGoalPost({ width: 5.4, height: 2.35, depth: 1.5, frameMat: darkSteelMat, netMat: goalNetMat });
  goal2N.position.set(g2CX, 0.056, g2CZ - g2L * 0.5 + 2.6);
  goal2N.rotation.y = Math.PI;
  group.add(goal2S, goal2N);

  // 6 towering 12.6 m black steel lattice truss masts around G-2
  const g2x0 = g2CX - g2W * 0.5;
  const g2x1 = g2CX + g2W * 0.5;
  const g2z0 = g2CZ - g2L * 0.5;
  const g2z1 = g2CZ + g2L * 0.5;
  for (const [mx, mz, look] of [
    [g2x0, g2z0, [1, 0.4]], [g2x0, g2CZ, [1, 0]], [g2x0, g2z1, [1, -0.4]],
    [g2x1, g2z0, [-1, 0.4]], [g2x1, g2CZ, [-1, 0]], [g2x1, g2z1, [-1, -0.4]],
  ]) {
    const mast = buildLatticeTrussMast({ height: g2H, steelMat: darkSteelMat, floodHeadMat, lookDir: look });
    mast.position.set(mx, 0, mz);
    group.add(mast);
  }

  // Side safety netting around G-2 (wide open 4.4 m walk-in entry gate on South facing Open Ground!)
  addArenaNetWall(g2x0, g2z0, g2x1, g2z0, 10.8); // North
  addArenaNetWall(g2x0, g2z0, g2x0, g2z1, 10.8); // West
  addArenaNetWall(g2x1, g2z0, g2x1, g2z1, 10.8); // East
  addArenaNetWall(g2x0, g2z1, g2CX - 2.2, g2z1, 10.8); // South left
  addArenaNetWall(g2CX + 2.2, g2z1, g2x1, g2z1, 10.8); // South right
  const g2DoorHeaderNet = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 8.0), sideNetMat);
  g2DoorHeaderNet.position.set(g2CX, 2.8 + 4.0, g2z1);
  group.add(g2DoorHeaderNet);

  // Gently sagging overhead roof catenary net across G-2
  const g2RoofNetGeo = new THREE.PlaneGeometry(g2W, g2L, 6, 8);
  g2RoofNetGeo.rotateX(-Math.PI / 2);
  const g2rn = g2RoofNetGeo.attributes.position;
  for (let i = 0; i < g2rn.count; i++) {
    const nx = g2rn.getX(i) / (g2W * 0.5);
    const nz = g2rn.getZ(i) / (g2L * 0.5);
    g2rn.setY(i, 11.0 - (1 - nx * nx * 0.65) * (1 - nz * nz * 0.65) * 1.25);
  }
  g2RoofNetGeo.computeVertexNormals();
  const g2RoofNet = new THREE.Mesh(g2RoofNetGeo, roofNetMat);
  g2RoofNet.position.set(g2CX, 0, g2CZ);
  group.add(g2RoofNet);

  // Low spectator seating benches along G-2 west sideline (Video 3 00:10!)
  for (const bz of [-84, -74, -64]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 4.6), woodBenchMat);
    bench.position.set(g2x0 + 1.2, 0.24, bz);
    group.add(bench);
  }

  // Slender silver CCTV camera pole at G-2 SE apron corner (Video 3 00:02 & 00:08!)
  const cctvG2 = buildCctvPole({ poleMat: silverPoleMat });
  cctvG2.position.set(130.0, 0.04, -50.2);
  cctvG2.rotation.y = Math.PI * 0.65;
  group.add(cctvG2);

  // Mature spreading dark-bark shade tree beside G-2 north curved walkway (Video 3 00:04!)
  const g2HeroTree = buildOrganicShadeTree({
    height: 11.8,
    spread: 5.8,
    trunks: 2,
    leanX: -0.6,
    leanZ: -0.4,
    barkMat,
    foliageMats: jungleFoliage,
    puffGeo,
    seed: 950,
  });
  g2HeroTree.position.set(121.0, 0.04, -101.5);
  group.add(g2HeroTree);
  colliders.push({ cx: 121.0, cz: -101.5, hw: 0.78, hd: 0.78 });

  // Small weathered concrete utility corner + blue tarp tucked behind G-2 (Video 3 00:04!)
  const utilWall = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.8, 0.42), concreteMat);
  utilWall.position.set(106, 1.4, -100.5);
  const tarpSheet = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15, 2.2), tarpMat);
  tarpSheet.position.set(108.5, 0.58, -102.0);
  group.add(utilWall, tarpSheet);
  colliders.push({ cx: 106, cz: -100.5, hw: 2.8, hd: 0.3 });

  // G-2 night floodlight additive pools
  for (const pz of [g2CZ - 10, g2CZ + 10]) {
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), coolFloodPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(g2CX, 0.092, pz);
    pool.visible = false;
    pool.userData.noBatch = true;
    group.add(pool);
    poolMeshes.push(pool);
  }

  // =========================================================================
  // 5. NEW WALK PATH — Creekside Creeper Pergola Promenade + North Jungle Loop
  // =========================================================================
  const promenadePts = [
    { x: 118.9, z: 74.4 },
    { x: 126.0, z: 54.0 },
    { x: 135.8, z: 36.0 },
    { x: 138.0, z: 12.0 },
    { x: 138.6, z: -20.0 },
    { x: 138.6, z: -56.0 },
    { x: 138.6, z: -90.0 },
    { x: 137.4, z: -112.0 },
    { x: 132.5, z: -133.5 },
    { x: 118.0, z: -146.5 },
    { x: 96.0, z: -150.5 },
    { x: 70.0, z: -150.5 },
    { x: 46.0, z: -146.0 },
    { x: 31.0, z: -132.5 },
    { x: 32.0, z: -119.5 },
    { x: 37.7, z: -114.4 },
  ];
  group.add(buildPromenadeRibbon(promenadePts, 3.4, 0.098, paverMat));

  // Sealed seawall curb + twin rusted-steel rail fence connecting SE wall -> Creekside -> NE end!
  // Uses exact thin diagonal segments (never bloated axis-aligned boxes that block (119, 57)!)
  const sewallSegments = [];
  const seawallPts = [
    { x: seJoin.x, z: seJoin.z },
    { x: 140.2, z: 46.0 },
    { x: 142.2, z: 12.0 },
    { x: 142.5, z: -20.0 },
    { x: 142.5, z: -56.0 },
    { x: 142.5, z: -90.0 },
    { x: 140.8, z: -112.0 },
  ];
  for (let i = 0; i < seawallPts.length; i++) {
    const p = seawallPts[i];
    // Square concrete corner/end piers for polished architectural join to the compound wall!
    if (i === 0 || i === 1 || i === seawallPts.length - 1) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.4, 0.75), concreteMat);
      pier.position.set(p.x, 0.7, p.z);
      group.add(pier);
    }
    if (i >= seawallPts.length - 1) break;
    const a = seawallPts[i];
    const b = seawallPts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.62, len + 0.1), concreteMat);
    curb.position.set(mx, 0.31, mz);
    curb.rotation.y = yaw;
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, len), rustSteelMat);
    railTop.position.set(mx, 1.15, mz);
    railTop.rotation.y = yaw;
    const railMid = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, len), rustSteelMat);
    railMid.position.set(mx, 0.85, mz);
    railMid.rotation.y = yaw;
    group.add(curb, railTop, railMid);
    // Thin vertical steel balusters along the newly sealed corner bay for extra crisp look
    if (i === 0) {
      const posts = Math.max(2, Math.round(len / 2.8));
      for (let k = 1; k < posts; k++) {
        const t = k / posts;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.2, 0.07), rustSteelMat);
        post.position.set(a.x + (b.x - a.x) * t, 0.6, a.z + (b.z - a.z) * t);
        group.add(post);
      }
    }
    sewallSegments.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
  }

  // Iconic Rusted-Brown Creeper Pergola Tunnel along Creekside (Video 2 00:06–00:10!)
  const pRng = seededRng(1313);
  const plinthGeo = new THREE.BoxGeometry(0.42, 0.34, 0.42);
  const pPostGeo = new THREE.CylinderGeometry(0.055, 0.06, 2.85, 6);
  const pergolaZList = [];
  for (let z = 30; z >= -92; z -= 6.1) pergolaZList.push(z);
  for (let idx = 0; idx < pergolaZList.length; idx++) {
    const z = pergolaZList[idx];
    const centerX = z > 12 ? 137.4 + ((30 - z) / 18) * 1.1 : 138.6;
    const hw = 1.95;

    for (const sx of [-hw, hw]) {
      const plinth = new THREE.Mesh(plinthGeo, concreteMat);
      plinth.position.set(centerX + sx, 0.17, z);
      const post = new THREE.Mesh(pPostGeo, rustSteelMat);
      post.position.set(centerX + sx, 1.62, z);
      group.add(plinth, post);
    }
    // Arched curved steel overhead cross-rib
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(centerX - hw, 2.95, z),
      new THREE.Vector3(centerX, 3.42, z),
      new THREE.Vector3(centerX + hw, 2.95, z),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 8, 0.045, 5, false), rustSteelMat));

    // Longitudinal wire/rail & draped green creeper canopy + pink bougainvillea blooms!
    if (idx < pergolaZList.length - 1) {
      const nz = pergolaZList[idx + 1];
      const mz = (z + nz) * 0.5;
      for (const sx of [-hw, 0, hw]) {
        const runner = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, Math.abs(nz - z) + 0.1), rustSteelMat);
        runner.position.set(centerX + sx, sx === 0 ? 3.42 : 2.96, mz);
        group.add(runner);
      }
      // Dense trailing leafy creeper puffs across pergola arches
      for (let k = 0; k < 5; k++) {
        const puff = new THREE.Mesh(puffGeo, creeperMat);
        puff.position.set(
          centerX + (pRng() - 0.5) * 3.4,
          3.25 + (pRng() - 0.4) * 0.45,
          z - pRng() * 5.8
        );
        puff.scale.set(0.95 + pRng() * 0.45, 0.36 + pRng() * 0.22, 1.05 + pRng() * 0.45);
        puff.rotation.set(pRng() * 1.2, pRng() * 6, pRng() * 1.2);
        group.add(puff);
      }
      // Pink bougainvillea blooms nestled right on the green creeper wire frame!
      if (idx % 2 === 0) {
        const stemLeaf = new THREE.Mesh(puffGeo, creeperMat);
        stemLeaf.position.set(centerX + hw - 0.12, 2.86, mz);
        stemLeaf.scale.set(0.55, 0.38, 0.72);
        const bloom = new THREE.Mesh(puffGeo, bougainvilleaMat);
        bloom.position.set(centerX + hw - 0.05, 2.94, mz);
        bloom.scale.set(0.32, 0.26, 0.44);
        group.add(stemLeaf, bloom);
      }
    }

    // Subtle warm promenade lantern globe & dim amber floor pool every 3rd arch
    if (idx % 3 === 0) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), bollardLampMat);
      lamp.position.set(centerX - hw + 0.12, 2.86, z);
      group.add(lamp);

      const pPool = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 13.5), warmPathPoolMat);
      pPool.rotation.x = -Math.PI / 2;
      pPool.position.set(centerX - 0.4, 0.118, z);
      pPool.visible = false;
      pPool.userData.noBatch = true;
      group.add(pPool);
      poolMeshes.push(pPool);
    }
  }

  // Dim warm pathway bollard lamps along the curved north jungle path so Night stays navigable yet moody!
  const jungleBollardPts = [
    [136.0, -112.0],
    [131.5, -132.5],
    [118.0, -146.5],
    [96.0, -150.5],
    [70.0, -150.5],
    [46.0, -145.5],
    [32.0, -131.0],
  ];
  const bPostGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.92, 6);
  const bCapGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.22, 8);
  const bPoolGeo = new THREE.PlaneGeometry(12.5, 12.5);
  for (const [bx, bz] of jungleBollardPts) {
    const bPost = new THREE.Mesh(bPostGeo, darkSteelMat);
    bPost.position.set(bx - 1.9, 0.46, bz);
    const bBulb = new THREE.Mesh(bCapGeo, bollardLampMat);
    bBulb.position.set(bx - 1.9, 1.0, bz);
    group.add(bPost, bBulb);

    const bPool = new THREE.Mesh(bPoolGeo, warmPathPoolMat);
    bPool.rotation.x = -Math.PI / 2;
    bPool.position.set(bx, 0.118, bz);
    bPool.visible = false;
    bPool.userData.noBatch = true;
    group.add(bPool);
    poolMeshes.push(bPool);
  }

  // Slender creek-side CCTV pole matching Video 2 00:08!
  const cctvCreek = buildCctvPole({ poleMat: rustSteelMat });
  cctvCreek.position.set(140.4, 0.04, -26.5);
  cctvCreek.rotation.y = Math.PI;
  group.add(cctvCreek);

  // Small ornamental coconut palms lining creekside outside walkway
  for (let i = 0; i < 6; i++) {
    const pz = 22 - i * 21;
    const palm = buildCoconutPalm({
      height: 11.5 + (i % 3) * 2.4,
      leanX: 1.1,
      leanZ: (i % 2 === 0 ? 1 : -1) * 0.6,
      barkMat: barkLightMat,
      frondMat: palmFrondMat,
      seed: 1400 + i * 19,
    });
    palm.position.set(142.3, 0.02, pz);
    group.add(palm);
  }

  // =========================================================================
  // 6. TREES / JUNGLE-LIKE GROVE (North of Polytechnic — Video 1!)
  // =========================================================================
  const jungleGround = new THREE.Mesh(new THREE.BoxGeometry(68, 0.02, 42), [
    jungleFloorMat, jungleFloorMat, jungleFloorMat, jungleFloorMat, jungleFloorMat, jungleFloorMat,
  ]);
  jungleGround.position.set(78, 0.044, -124.5); // top = 0.054 (+10mm above terraceMesh)
  jungleGround.receiveShadow = true;
  group.add(jungleGround);

  // 18 thick multi-stem dark-bark jungle trees with sprawling roots & overlapping canopy
  const jRng = seededRng(202699);
  const treeCoords = [
    [50, -116], [62, -114], [74, -112], [86, -113], [98, -115], [108, -118],
    [48, -128], [60, -126], [71, -128], [84, -125], [96, -127], [107, -129],
    [54, -139], [67, -138], [80, -140], [93, -139], [105, -138], [116, -132],
  ];
  for (let i = 0; i < treeCoords.length; i++) {
    const [tx, tz] = treeCoords[i];
    const t = buildOrganicShadeTree({
      height: 9.8 + jRng() * 4.2,
      spread: 5.0 + jRng() * 1.8,
      trunks: i % 3 === 0 ? 1 : 2,
      leanX: (jRng() - 0.5) * 1.4,
      leanZ: (jRng() - 0.5) * 1.4,
      barkMat,
      foliageMats: jungleFoliage,
      puffGeo,
      seed: 1600 + i * 23,
    });
    t.position.set(tx, 0.04, tz);
    group.add(t);
    colliders.push({ cx: tx, cz: tz, hw: 0.72, hd: 0.72 });
  }

  // Dense broad-leaf wild ginger / banana / heliconia understory fans (Video 1 00:00–00:02!)
  for (let i = 0; i < 64; i++) {
    const ux = 46 + jRng() * 64;
    const uz = -143 + jRng() * 38;
    const fan = buildUnderstoryFan({
      leafMat: understoryMat,
      scale: 0.92 + jRng() * 0.78,
      wide: true,
      seed: 2200 + i,
    });
    fan.position.set(ux, 0.068, uz);
    fan.rotation.y = jRng() * Math.PI * 2;
    group.add(fan);
  }

  // Slender white PVC irrigation pipe along north grove border (Video 1 00:04–00:06!)
  const pvcPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 62, 6),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.5 })
  );
  pvcPipe.rotation.z = Math.PI / 2;
  pvcPipe.position.set(78, 0.1, -144.2);
  group.add(pvcPipe);

  // Iconic blue cylindrical campus dustbin beside curved flagstone promenade (Video 1 00:06!)
  const binGroup = new THREE.Group();
  const binPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6), darkSteelMat);
  binPost.position.y = 0.58;
  const binDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.21, 0.62, 12),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45 })
  );
  binDrum.position.set(0.24, 0.78, 0);
  binGroup.add(binPost, binDrum);
  binGroup.position.set(114, 0.04, -143.0);
  group.add(binGroup);

  function updateLighting(nightFactor = 0.0) {
    const nf = Math.max(0, Math.min(1.4, nightFactor));
    floodHeadMat.emissiveIntensity = nf > 0.1 ? 0.55 + nf * 2.5 : 0.12;
    coolFloodPoolMat.opacity = Math.min(0.75, 0.18 + nf * 0.52);
    bollardLampMat.emissiveIntensity = nf > 0.1 ? 0.65 + nf * 1.45 : 0.12;
    warmPathPoolMat.opacity = Math.min(0.46, 0.08 + nf * 0.3);
    for (const pool of poolMeshes) {
      pool.visible = nf > 0.12;
    }
  }
  updateLighting(0);

  // Keep Football Penalty Shootout mini-game cleanly playable inside G-1!
  const g1PitchInfo = {
    cx: g1CX,
    cz: g1CZ,
    angle: Math.PI / 2, // length runs N-S along Z
    pitchLength: g1L - 4,
    pitchWidth: g1W - 8,
    goalWidth: 6.2,
  };

  // Clear zones to prevent random instanced lollipop trees from spawning inside our expansion
  const clearZones = [
    { x: 96, z: 16, r: 44 },
    { x: 105, z: -28, r: 34 },
    { x: 115, z: -74, r: 32 },
    { x: 82, z: -126, r: 42 },
    { x: 138, z: -20, r: 22 },
    { x: 138, z: -75, r: 22 },
    { x: 130, z: -126, r: 22 },
    { x: 42, z: -132, r: 20 },
  ];

  return { group, colliders, sewallSegments, poolMeshes, promenadePts, g1PitchInfo, clearZones, updateLighting };
}
