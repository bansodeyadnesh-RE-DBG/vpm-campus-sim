import * as THREE from 'three';
import { batchGroupMeshes } from './meshBatcher.js';
import { createLeafCanopyTexture, createOrganicLeafPuffGeo } from './polyCourtyardReplica.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function makeTex(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 2;
  return tex;
}

function createFountainTileTexture() {
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.fillStyle = '#e8f7ff';
  ctx.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 10) {
    for (let y = 0; y < 64; y += 10) {
      const r = (x * 13 + y * 29) % 12;
      ctx.fillStyle = r < 2 ? '#0284c7' : r < 5 ? '#7dd3fc' : '#f0f9ff';
      ctx.fillRect(x + 1, y + 1, 8, 8);
    }
  }
  return makeTex(canvas, 8, 1);
}

function createFlutedStoneTexture() {
  const { canvas, ctx } = makeCanvas(256, 128);
  ctx.fillStyle = '#4c4f54';
  ctx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = '#62666d';
    ctx.fillRect(x, 0, 4, 128);
    ctx.fillStyle = '#383a3e';
    ctx.fillRect(x + 4, 0, 4, 128);
  }
  return makeTex(canvas, 4, 1);
}

function createMemorialWallTexture() {
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('स्वप्न साकारत आहे...', 256, 38);

  // Subtle inscribed gold text columns mimicking the memorial wall
  ctx.fillStyle = 'rgba(226, 192, 92, 0.68)';
  for (let col = 0; col < 6; col++) {
    const x = 52 + col * 76;
    for (let row = 0; row < 10; row++) {
      const w = 42 + ((col * 7 + row * 11) % 18);
      ctx.fillRect(x - w / 2, 62 + row * 16, w, 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCorrugatedTexture(baseHex = '#8d908a', ribHex = '#575b56', rx = 5, ry = 6) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 10) {
    ctx.fillStyle = ribHex;
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, y + 3, 256, 2);
  }
  return makeTex(canvas, rx, ry);
}

function createBannerTexture({ bg, border, lines, width = 512, height = 192 }) {
  const { canvas, ctx } = makeCanvas(width, height);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, width - 12, height - 12);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const line of lines) {
    ctx.fillStyle = line.color;
    ctx.font = line.font;
    ctx.fillText(line.text, width / 2, line.y, width - 36);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSlantedCylinder(radius, height, slopeX, slopeZ, mat, capMat = null) {
  const group = new THREE.Group();
  const geo = new THREE.CylinderGeometry(radius, radius, height, 32, 1, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, y + x * slopeX + z * slopeZ);
    }
  }
  geo.translate(0, height / 2, 0);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  if (capMat) {
    const capGeo = new THREE.CylinderGeometry(radius * 0.94, radius * 0.94, 0.05, 32);
    const capPos = capGeo.attributes.position;
    for (let i = 0; i < capPos.count; i++) {
      const x = capPos.getX(i);
      const z = capPos.getZ(i);
      capPos.setY(i, capPos.getY(i) + x * slopeX + z * slopeZ);
    }
    capGeo.computeVertexNormals();
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = height + 0.01;
    group.add(cap);
  }
  return group;
}

function createDrainGrateTexture(rx = 10, ry = 1) {
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.fillStyle = '#363b42';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#191d22';
  for (let x = 4; x < 256; x += 12) {
    ctx.fillRect(x, 6, 7, 52);
  }
  ctx.strokeStyle = '#6b7280';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 2, 256, 60);
  return makeTex(canvas, rx, ry);
}

function createNavrangBannerTexture(vertical = false) {
  const { canvas, ctx } = makeCanvas(vertical ? 256 : 512, vertical ? 512 : 256);
  const w = canvas.width;
  const h = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#f0f9ff');
  grad.addColorStop(0.5, '#fdf2f8');
  grad.addColorStop(1, '#fff7ed');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#db2777';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  const cols = ['#e11d48', '#2563eb', '#f59e0b', '#7c3aed', '#0d9488'];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = cols[i % cols.length];
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(i * (w / 5), h * (i % 2 === 0 ? 0.14 : 0.88), w * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1e3a8a';
  ctx.font = vertical ? 'bold 34px system-ui, sans-serif' : 'bold 38px system-ui, sans-serif';
  ctx.fillText('NAVRANG 2026', w / 2, h * 0.34);
  ctx.fillStyle = '#be185d';
  ctx.font = vertical ? 'bold 58px system-ui, sans-serif' : 'bold 62px system-ui, sans-serif';
  ctx.fillText('झपूझी', w / 2, h * 0.58);
  ctx.fillStyle = '#ea580c';
  ctx.font = vertical ? 'bold 20px system-ui, sans-serif' : 'bold 22px system-ui, sans-serif';
  ctx.fillText('VPM CULTURAL FEST', w / 2, h * 0.8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuntingFlagsGroup(width, y = 0, z = 0, segs = 12) {
  const g = new THREE.Group();
  const colors = [0xec4899, 0xfacc15, 0x06b6d4, 0xf97316, 0x22c55e, 0xa855f7];
  const cord = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.025, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })
  );
  cord.position.set(0, y, z);
  g.add(cord);
  const flagGeo = new THREE.ConeGeometry(0.18, 0.36, 3);
  flagGeo.rotateX(Math.PI);
  for (let i = 0; i < segs; i++) {
    const fx = -width * 0.48 + (i / Math.max(1, segs - 1)) * (width * 0.96);
    const flag = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.65 })
    );
    flag.position.set(fx, y - 0.19 - Math.sin((i / segs) * Math.PI) * 0.14, z);
    g.add(flag);
  }
  return g;
}

function createPottedArecaPlant(potMat, leafMat, scale = 1.0) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.21, 0.56, 10), potMat);
  pot.position.y = 0.28;
  g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 6, 12), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.56;
  g.add(rim);
  const frondGeo = new THREE.ConeGeometry(0.24, 1.35, 4, 2);
  frondGeo.scale(1.0, 1.0, 0.16);
  frondGeo.translate(0, 0.68, 0);
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Mesh(frondGeo, leafMat);
    f.position.y = 0.52;
    f.rotation.y = (i / 7) * Math.PI * 2;
    f.rotation.x = 0.38 + (i % 2) * 0.24;
    g.add(f);
  }
  g.scale.setScalar(scale);
  return g;
}

function createAshokaTree(height = 8.8) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.24, height * 0.65, 7),
    new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.95 })
  );
  trunk.position.y = height * 0.32;
  group.add(trunk);

  // Leaf-textured organic drooping Ashoka foliage (replaces smooth green cones!)
  const leafMats = [
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#2e5c24', '#40762e', '#5d933a', '#1b3a17', 401),
      roughness: 0.94,
    }),
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#386928', '#4f8633', '#6da141', '#21421b', 419),
      roughness: 0.94,
    }),
  ];
  const puffGeo = createOrganicLeafPuffGeo(43, 1);

  const clusterCount = 30;
  for (let i = 0; i < clusterCount; i++) {
    const t = i / (clusterCount - 1);
    const angle = i * 2.39996;
    const maxR = Math.sin(Math.pow(t, 0.62) * Math.PI) * 1.15 + (1 - t) * 0.45;
    const rad = maxR * (0.28 + ((i * 7) % 5) * 0.08);
    const clusterR = 0.5 + (1 - t) * 0.36;
    const blob = new THREE.Mesh(puffGeo, leafMats[i % leafMats.length]);
    blob.position.set(
      Math.cos(angle) * rad,
      1.85 + t * (height - 2.0),
      Math.sin(angle) * rad
    );
    blob.scale.set(clusterR * 1.05, clusterR * 1.48, clusterR * 1.05);
    blob.rotation.set((i % 3) * 0.25, angle, 0.14);
    blob.castShadow = true;
    blob.receiveShadow = true;
    group.add(blob);
  }
  batchGroupMeshes(group);
  return group;
}

export function createAutoRickshaw() {
  const g = new THREE.Group();
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.2, metalness: 0.3 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.54, 2.45), yellowMat);
  lower.position.set(0, 0.52, 0);
  lower.castShadow = true;
  g.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.48, 1.6), blackMat);
  upper.position.set(0, 1.0, -0.36);
  upper.castShadow = true;
  g.add(upper);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.26, 2.2), roofMat);
  roof.position.set(0, 1.62, -0.05);
  roof.castShadow = true;
  g.add(roof);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.54, 0.08), glassMat);
  glass.position.set(0, 1.24, 1.05);
  glass.rotation.x = -0.18;
  g.add(glass);

  for (const sx of [-0.62, 0.62]) {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.08), blackMat);
    p1.position.set(sx, 1.24, 0.98);
    g.add(p1);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.08), blackMat);
    p2.position.set(sx, 1.24, -1.08);
    g.add(p2);
  }

  const light = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.3 })
  );
  light.rotation.x = Math.PI / 2;
  light.position.set(0, 0.7, 1.23);
  g.add(light);

  for (const [wx, wy, wz] of [[0, 0.24, 1.0], [-0.66, 0.24, -0.8], [0.66, 0.24, -0.8]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12), tireMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    g.add(w);
  }
  return g;
}

export function createScooter(colorHex = 0x94a3b8) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 1.5), bodyMat);
  body.position.set(0, 0.56, 0);
  body.castShadow = true;
  g.add(body);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.74), darkMat);
  seat.position.set(0, 0.88, -0.2);
  g.add(seat);

  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.18), bodyMat);
  stem.position.set(0, 0.94, 0.6);
  stem.rotation.x = -0.2;
  g.add(stem);

  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.1), darkMat);
  bar.position.set(0, 1.22, 0.54);
  g.add(bar);

  for (const wz of [-0.54, 0.56]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10), darkMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.22, wz);
    g.add(wheel);
  }
  return g;
}

// =========================================================================
// 1. REAL BRIMS ROUNDABOUT FOUNTAIN
// =========================================================================
export function createBrimsFountain(radius = 5.4) {
  const r = Math.max(3.8, Math.min(7.2, radius));
  const group = new THREE.Group();

  // Crisp low dark-charcoal concrete outer curb matching real-life photo!
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4f545a, roughness: 0.86 });
  const tileMat = new THREE.MeshStandardMaterial({ map: createFountainTileTexture(), roughness: 0.34 });
  const mosaicCapMat = new THREE.MeshStandardMaterial({
    map: createFountainTileTexture(),
    color: 0xdbeafe,
    roughness: 0.3,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.12,
    metalness: 0.22,
    transparent: true,
    opacity: 0.72,
  });
  const monolithMat = new THREE.MeshStandardMaterial({
    map: createFlutedStoneTexture(),
    roughness: 0.72,
  });

  const outerCurb = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.14, 0.56, 44), stoneMat);
  outerCurb.position.y = 0.28;
  outerCurb.castShadow = true;
  outerCurb.receiveShadow = true;
  group.add(outerCurb);

  const planterSoil = new THREE.Mesh(
    new THREE.CylinderGeometry(r - 0.16, r - 0.16, 0.56, 44),
    new THREE.MeshStandardMaterial({ color: 0x3b6324, roughness: 0.94 })
  );
  planterSoil.position.y = 0.285;
  group.add(planterSoil);

  // Lush golden-duranta leaf-textured hedge ring (replaces octagonal nuggets!)
  const shrubMats = [
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#588c1e', '#78ad2c', '#9acc38', '#335714', 521),
      roughness: 0.9,
    }),
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#46761b', '#629827', '#84b933', '#2a4a12', 541),
      roughness: 0.92,
    }),
  ];
  const puffGeo = createOrganicLeafPuffGeo(61, 1);
  const shrubCount = Math.floor(r * 6.5);
  for (let i = 0; i < shrubCount; i++) {
    const a = (i / shrubCount) * Math.PI * 2;
    const sr = r - 0.54;
    const bush = new THREE.Mesh(puffGeo, shrubMats[i % 2]);
    const s = 0.34 + (i % 3) * 0.05;
    bush.position.set(Math.cos(a) * sr, 0.66, Math.sin(a) * sr);
    bush.scale.set(s * 1.45, s * 0.62, s * 1.3);
    bush.rotation.y = -a + i * 0.4;
    group.add(bush);
  }

  // Clean non-overlapping stepped aqua mosaic tiers (eliminates striped z-fighting!)
  const basinR = r - 1.02;
  const basinFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(basinR, basinR, 0.42, 40),
    new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.6 })
  );
  basinFloor.position.y = 0.4;
  group.add(basinFloor);

  const tiers = [
    { rad: basinR * 0.88, h: 0.2, y: 0.72 },
    { rad: basinR * 0.7, h: 0.22, y: 0.93 },
    { rad: basinR * 0.52, h: 0.22, y: 1.15 },
  ];
  const capTileMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4ff,
    roughness: 0.24,
    metalness: 0.08,
  });
  const navyAccentMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4, metalness: 0.14 });
  for (const t of tiers) {
    const step = new THREE.Mesh(
      new THREE.CylinderGeometry(t.rad, t.rad + 0.05, t.h, 40),
      [tileMat, capTileMat, capTileMat]
    );
    step.position.y = t.y;
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);

    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.42, t.h + 0.014, 0.22), navyAccentMat);
      band.position.set(Math.cos(a) * (t.rad - 0.05), t.y + 0.008, Math.sin(a) * (t.rad - 0.05));
      band.rotation.y = -a + Math.PI / 2;
      group.add(band);
    }
  }

  // Smooth glossy translucent water disc cleanly separated from tier tops
  const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(basinR - 0.04, 40), waterMat);
  waterDisc.rotation.x = -Math.PI / 2;
  waterDisc.position.y = 0.618;
  group.add(waterDisc);

  // Three iconic fluted slanted monolith drums with bright blue mosaic tops
  const tallCyl = createSlantedCylinder(0.84, 3.45, -0.34, -0.16, monolithMat, mosaicCapMat);
  tallCyl.position.set(-0.38, 1.24, -0.45);
  group.add(tallCyl);

  const midCyl = createSlantedCylinder(0.92, 2.25, 0.38, 0.14, monolithMat, mosaicCapMat);
  midCyl.position.set(0.42, 1.24, 0.24);
  group.add(midCyl);

  const lowCyl = createSlantedCylinder(0.82, 1.05, 0.24, -0.22, monolithMat, mosaicCapMat);
  lowCyl.position.set(-0.08, 1.24, 0.58);
  group.add(lowCyl);

  return group;
}

// =========================================================================
// 2. REAL BRIMS MAIN ENTRANCE PORTAL
// =========================================================================
export function createBrimsEntrance() {
  const group = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f0eb, roughness: 0.8 });
  const greenBandMat = new THREE.MeshStandardMaterial({ color: 0x457d4a, roughness: 0.82 });
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.85 });
  const stepNosingMat = new THREE.MeshStandardMaterial({ color: 0x646b75, roughness: 0.7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3f464e, metalness: 0.6, roughness: 0.45 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a038, metalness: 0.55, roughness: 0.32 });
  const roofMat = new THREE.MeshStandardMaterial({
    map: createCorrugatedTexture('#d4d2c9', '#9a988f', 4, 3),
    roughness: 0.52,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });

  // 16 wide dark granite steps with crisp lighter tread nosings
  const stepCount = 16;
  const totalRise = 2.45;
  const totalRun = 5.2;
  const stairW = 13.6;
  for (let i = 0; i < stepCount; i++) {
    const h = (totalRise / stepCount) * (i + 1);
    const d = totalRun / stepCount;
    const zPos = totalRun - i * d;
    const step = new THREE.Mesh(new THREE.BoxGeometry(stairW, h, d + 0.04), stepMat);
    step.position.set(0, h / 2, zPos);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);

    const nosing = new THREE.Mesh(new THREE.BoxGeometry(stairW, 0.03, 0.06), stepNosingMat);
    nosing.position.set(0, h + 0.005, zPos + d * 0.46);
    group.add(nosing);
  }

  // Top stone landing & dark granite memorial wall ("स्वप्न साकारत आहे...")
  const landing = new THREE.Mesh(new THREE.BoxGeometry(14.0, totalRise, 2.2), stepMat);
  landing.position.set(0, totalRise / 2, -0.8);
  landing.receiveShadow = true;
  group.add(landing);

  const memorialWall = new THREE.Mesh(
    new THREE.BoxGeometry(13.8, 4.6, 0.42),
    new THREE.MeshStandardMaterial({ map: createMemorialWallTexture(), roughness: 0.55 })
  );
  // Placed cleanly in front of midPoly facade so zero building windows bleed through!
  memorialWall.position.set(0, totalRise + 2.3, -0.58);
  group.add(memorialWall);

  // Golden seated founder statue on stone pedestal at top center of stairs
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), stepMat);
  pedestal.position.set(0, totalRise + 0.475, 0.15);
  pedestal.castShadow = true;
  group.add(pedestal);
  const statueBase = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.24, 0.68), goldMat);
  statueBase.position.set(0, totalRise + 1.07, 0.15);
  group.add(statueBase);
  const statueTorso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.34), goldMat);
  statueTorso.position.set(0, totalRise + 1.46, 0.14);
  statueTorso.castShadow = true;
  group.add(statueTorso);
  const statueHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), goldMat);
  statueHead.position.set(0, totalRise + 1.9, 0.16);
  group.add(statueHead);
  // Subtle marigold garland matching real-life photo
  const garland = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.045, 6, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72 })
  );
  garland.position.set(0, totalRise + 1.66, 0.30);
  garland.rotation.z = Math.PI;
  garland.rotation.x = -0.3;
  group.add(garland);

  // Portico Main Piers (bold clean white monumental frame!)
  for (const sx of [-7.4, 7.4]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.55, 11.4, 3.8), whiteMat);
    pier.position.set(sx, 5.7, -0.1);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);
  }

  // Lower English Sign Beam (full-width crisp readable lettering)
  const engTex = createBannerTexture({
    width: 1024,
    height: 160,
    bg: '#f2f1ed',
    lines: [
      {
        text: "DR. V.N. BEDEKAR INSTITUTE OF MANAGEMENT STUDIES, THANE.",
        color: '#1b4378',
        font: 'bold 28px system-ui, sans-serif',
        y: 62,
      },
      {
        text: 'ISO 9001:2015',
        color: '#1e293b',
        font: 'bold 24px system-ui, sans-serif',
        y: 118,
      },
    ],
  });
  const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(15.8, 1.45, 2.2), whiteMat);
  lowerBeam.position.set(0, 7.1, 0.5);
  lowerBeam.castShadow = true;
  group.add(lowerBeam);

  const engSign = new THREE.Mesh(
    new THREE.PlaneGeometry(15.2, 1.32),
    new THREE.MeshStandardMaterial({ map: engTex, roughness: 0.68 })
  );
  engSign.position.set(0, 7.1, 1.62);
  group.add(engSign);

  // Vibrant NAVRANG 2026 झपूझी fest banner hung across center fascia + colorful buntings!
  const festBannerMat = new THREE.MeshStandardMaterial({
    map: createNavrangBannerTexture(false),
    roughness: 0.62,
  });
  const festBanner = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.75, 0.08), festBannerMat);
  festBanner.position.set(0, 7.45, 1.72);
  group.add(festBanner);
  group.add(createBuntingFlagsGroup(13.6, 6.25, 1.48, 18));
  group.add(createBuntingFlagsGroup(12.2, 8.92, 1.15, 16));
  const leftBunting = createBuntingFlagsGroup(7.2, 5.8, 1.25, 10);
  leftBunting.position.x = -12.4;
  group.add(leftBunting);

  // 4 potted plants on BRIMS granite landing beside founder statue (matching photo!)
  const potTerrMat = new THREE.MeshStandardMaterial({ color: 0xb25a3a, roughness: 0.84 });
  const potLeafMat = new THREE.MeshStandardMaterial({
    map: createLeafCanopyTexture('#2e6f2b', '#448a34', '#63a33f', '#1c441c', 612),
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  for (const [px, pz] of [[-2.6, 0.85], [-1.0, 0.95], [1.2, 0.95], [2.5, 0.85]]) {
    const p = createPottedArecaPlant(potTerrMat, potLeafMat, 0.78);
    p.position.set(px, totalRise - 0.14, pz);
    group.add(p);
  }

  // Stack of 9 grey molded plastic chairs beside left NCC sign (exact photo detail!)
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.58 });
  for (let i = 0; i < 9; i++) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.44), chairMat);
    seat.position.set(-9.4, 0.46 + i * 0.075, 5.95);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.05), chairMat);
    back.position.set(-9.4, 0.68 + i * 0.075, 5.75);
    group.add(seat, back);
  }
  for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.48, 5), chairMat);
    leg.position.set(-9.4 + lx, 0.24, 5.95 + lz);
    group.add(leg);
  }

  // BRIMS Left Side Courtyard Props (orange safety cone, twin blue/green dustbins, drain grate!)
  const drainMat = new THREE.MeshStandardMaterial({
    map: createDrainGrateTexture(14, 1),
    roughness: 0.65,
    metalness: 0.45,
  });
  const drainStrip = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.72), drainMat);
  drainStrip.rotation.x = -Math.PI / 2;
  drainStrip.position.set(-3.0, 0.145, 11.4);
  group.add(drainStrip);

  const coneGroup = new THREE.Group();
  const cBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.05, 0.46),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
  );
  cBase.position.y = 0.025;
  const cBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.76, 12),
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 })
  );
  cBody.position.y = 0.4;
  coneGroup.add(cBase, cBody);
  coneGroup.position.set(-11.8, 0, 9.8);
  group.add(coneGroup);

  const dualBin = new THREE.Group();
  const standMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.65 });
  const barStand = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.06), standMat);
  barStand.position.y = 0.52;
  dualBin.add(barStand);
  for (const [bx, col] of [[-0.32, 0x2563eb], [0.32, 0x16a34a]]) {
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.2, 0.7, 12),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 })
    );
    drum.position.set(bx, 0.62, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), standMat);
    pole.position.set(bx, 0.31, 0);
    dualBin.add(drum, pole);
  }
  dualBin.position.set(-13.8, 0, 9.4);
  group.add(dualBin);

  // Tall vertical NAVRANG 2026 fest banner + potted plants along left wing wall!
  const vBanner = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 4.4, 2.2),
    new THREE.MeshStandardMaterial({ map: createNavrangBannerTexture(true), roughness: 0.62 })
  );
  vBanner.position.set(-15.5, 6.4, 6.2);
  group.add(vBanner);
  for (let i = 0; i < 4; i++) {
    const p = createPottedArecaPlant(potTerrMat, potLeafMat, 0.68);
    p.position.set(-14.2 + i * 0.42, 0, 7.6 - i * 1.15);
    group.add(p);
  }

  // Open Upper Gallery with green balcony spandrel & columns
  const galleryCeiling = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.35, 3.0), whiteMat);
  galleryCeiling.position.set(0, 10.1, -0.2);
  group.add(galleryCeiling);

  const greenSpandrel = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.95, 0.38), greenBandMat);
  greenSpandrel.position.set(0, 8.35, 0.92);
  greenSpandrel.castShadow = true;
  group.add(greenSpandrel);

  for (const cx of [-4.2, -1.4, 1.4, 4.2]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.4, 0.42), whiteMat);
    col.position.set(cx, 9.0, 0.92);
    group.add(col);
  }

  // Upper Marathi Sign Beam
  const marathiTex = createBannerTexture({
    width: 1024,
    height: 160,
    bg: '#f3f2ee',
    lines: [
      {
        text: 'वि.प्र.मं. चे डॉ. वा. ना. बेडेकर व्यवस्थापन संस्था, ठाणे',
        color: '#1b4378',
        font: 'bold 34px system-ui, sans-serif',
        y: 66,
      },
      {
        text: 'आय. एस. ओ. ९००१ : २०१५',
        color: '#334155',
        font: 'bold 20px system-ui, sans-serif',
        y: 120,
      },
    ],
  });
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(16.0, 1.5, 2.0), whiteMat);
  topBeam.position.set(0, 10.75, 0.55);
  topBeam.castShadow = true;
  group.add(topBeam);

  const marathiSign = new THREE.Mesh(
    new THREE.PlaneGeometry(15.4, 1.38),
    new THREE.MeshStandardMaterial({ map: marathiTex, roughness: 0.68 })
  );
  marathiSign.position.set(0, 10.75, 1.57);
  group.add(marathiSign);

  // Iconic small hanging brass bell underneath the upper gallery beam (from real photo!)
  const bellWire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.65, 6), steelMat);
  bellWire.position.set(0, 9.7, 0.9);
  const bellBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.24, 12),
    new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.72, roughness: 0.3 })
  );
  bellBody.position.set(0, 9.3, 0.9);
  group.add(bellWire, bellBody);

  // Elevated Curved Steel-Truss Barrel Canopy ABOVE the upper beam (matching ref.png!)
  const canopyCenterY = 2.6;
  const archRadius = 11.4;
  const archArc = 1.36;
  const canopyDepth = 5.6;

  // Vertical steel support struts connecting topBeam to canopy arch
  for (const sx of [-7.4, -4.4, 0, 4.4, 7.4]) {
    const theta = Math.asin(Math.max(-0.95, Math.min(0.95, sx / archRadius)));
    const archY = canopyCenterY + archRadius * Math.cos(theta);
    const strutH = Math.max(0.4, archY - 11.45);
    for (const sz of [-1.2, 1.2]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, strutH, 8), steelMat);
      strut.position.set(sx, 11.45 + strutH / 2, sz);
      group.add(strut);
    }
  }

  // Curved steel arch truss ribs underneath the barrel roof
  for (const rz of [-2.2, -0.75, 0.75, 2.2]) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(archRadius - 0.14, 0.075, 6, 32, archArc),
      steelMat
    );
    rib.position.set(0, canopyCenterY, rz);
    rib.rotation.z = Math.PI / 2 - archArc / 2;
    group.add(rib);
  }

  const canopyGeo = new THREE.CylinderGeometry(
    archRadius,
    archRadius,
    canopyDepth,
    28,
    1,
    true,
    -archArc / 2,
    archArc
  );
  canopyGeo.rotateX(-Math.PI / 2);
  const canopy = new THREE.Mesh(canopyGeo, roofMat);
  canopy.position.set(0, canopyCenterY, 0.0);
  canopy.castShadow = true;
  group.add(canopy);

  // Matching Left & Right 2-Story Open Concrete-Frame Colonnade Galleries (matching real Photos 1 & 2!)
  const slatMat = new THREE.MeshStandardMaterial({ color: 0x2a3136, roughness: 0.72, metalness: 0.35 });
  for (const side of [-1, 1]) {
    const cols = side < 0 ? [-10.6, -13.4, -16.2] : [10.6, 13.4, 16.0];
    const centerSpanX = side < 0 ? -12.4 : 12.2;
    const spanW = 8.6;
    for (const wx of cols) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.48, 7.6, 0.48), whiteMat);
      col.position.set(wx, 3.8, 1.2);
      col.castShadow = true;
      group.add(col);
    }
    for (const gy of [3.9, 7.0]) {
      const spandrel = new THREE.Mesh(new THREE.BoxGeometry(spanW, 1.05, 0.36), greenBandMat);
      spandrel.position.set(centerSpanX, gy, 1.2);
      spandrel.castShadow = true;
      group.add(spandrel);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.25, 3.2), whiteMat);
      slab.position.set(centerSpanX, gy - 0.52, -0.2);
      group.add(slab);
    }
    // Subtle dark horizontal louvers/railings inside the 1st-floor gallery opening
    for (const ry of [4.85, 5.25, 5.65]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(spanW - 0.8, 0.055, 0.06), slatMat);
      rail.position.set(centerSpanX, ry, 1.02);
      group.add(rail);
    }
  }

  // Tall Lush Ashoka Trees flanking the portico (Photo 1 & Photo 2 iconic silhouette)
  const leftAshoka = createAshokaTree(10.8);
  leftAshoka.position.set(-8.6, 0, 3.7);
  group.add(leftAshoka);

  const rightAshoka = createAshokaTree(9.4);
  rightAshoka.position.set(8.6, 0, 3.7);
  group.add(rightAshoka);

  const rightOuterAshoka = createAshokaTree(10.2);
  rightOuterAshoka.position.set(13.6, 0, 3.9);
  group.add(rightOuterAshoka);

  // Left-courtyard curved green mesh planter fence
  const leftGardenFence = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 2.4, 0.9, 18, 1, true, 0, Math.PI * 0.9),
    new THREE.MeshStandardMaterial({ color: 0x2e6b34, roughness: 0.85, side: THREE.DoubleSide })
  );
  leftGardenFence.position.set(-10.8, 0.45, 5.2);
  leftGardenFence.rotation.y = Math.PI * 0.55;
  group.add(leftGardenFence);

  const totemMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });

  // Helper to paint real NCC / campus pill banners onto totem boards
  function makePillTexture(bg, text, sub = '', fg = '#ffffff') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(text, 256, sub ? 46 : 64);
    if (sub) {
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(sub, 256, 90);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeArchHeaderTexture(title, sub) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(256, 250, 232, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#1e3a8a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(title, 256, 128);
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(sub, 256, 204);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const leftArchTex = makeArchHeaderTexture('K.G. JOSHI & N.G. BEDEKAR', 'NATIONAL CADET CORPS');
  const rightArchTex = makeArchHeaderTexture("VPM'S THANE", 'NCC UNIT');
  const leftBar1Mat = new THREE.MeshStandardMaterial({
    map: makePillTexture('#1e3a8a', '1 MAH. NAVAL UNIT NCC', "MUMBAI 'B'"),
    roughness: 0.62,
  });
  const leftBar2Mat = new THREE.MeshStandardMaterial({
    map: makePillTexture('#c2410c', '1 MAH. ARMY GIRLS BN. NCC', "MUMBAI 'B'"),
    roughness: 0.62,
  });
  const rightBar1Mat = new THREE.MeshStandardMaterial({
    map: makePillTexture('#b91c1c', '1 MAH. BN. NCC', "MUMBAI 'B'"),
    roughness: 0.62,
  });
  const rightBar2Mat = new THREE.MeshStandardMaterial({
    map: makePillTexture('#b91c1c', 'ASC THANE', 'NCC ARMY BOYS'),
    roughness: 0.62,
  });

  function buildNccTotem(sx, sz, archTex, mat1, mat2) {
    const totem = new THREE.Group();
    totem.position.set(sx, 0, sz);
    for (const px of [-0.58, 0.58]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.35, 8), totemMat);
      post.position.set(px, 1.18, 0);
      totem.add(post);
    }
    const archMat = new THREE.MeshStandardMaterial({ map: archTex, roughness: 0.65 });
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 0.1, 20, 1, false, 0, Math.PI),
      [totemMat, archMat, archMat]
    );
    cap.rotation.z = Math.PI / 2;
    cap.rotation.y = Math.PI / 2;
    cap.position.set(0, 2.02, 0);
    totem.add(cap);

    const sign1 = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.36, 0.09), mat1);
    sign1.position.set(0, 1.62, 0.04);
    totem.add(sign1);
    const sign2 = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.36, 0.09), mat2);
    sign2.position.set(0, 1.16, 0.04);
    totem.add(sign2);
    group.add(totem);
  }

  // Exact real-life NCC totem placement flanking BRIMS stairs (Photo 1 LEFT + Photo 2 RIGHT)
  buildNccTotem(-9.5, 5.2, leftArchTex, leftBar1Mat, leftBar2Mat);
  buildNccTotem(8.4, 5.2, rightArchTex, rightBar1Mat, rightBar2Mat);

  // Small blue directional tripod sign left of stairs ("DR. V.N. BEDEKAR ... Bldg. No. 4 ->", Photo 1!)
  const dirTex = createBannerTexture({
    width: 512,
    height: 256,
    bg: '#1d75bd',
    border: '#e0f2fe',
    lines: [
      { text: 'DR. V.N. BEDEKAR INSTITUTE', color: '#ffffff', font: 'bold 26px system-ui, sans-serif', y: 66 },
      { text: 'OF MANAGEMENT STUDIES', color: '#e0f2fe', font: 'bold 22px system-ui, sans-serif', y: 112 },
      { text: 'Bldg. No. 4  →', color: '#fef08a', font: 'bold 34px system-ui, sans-serif', y: 184 },
    ],
  });
  const dirStand = new THREE.Group();
  dirStand.position.set(-11.8, 0, 5.4);
  const dirLegMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
  for (const lx of [-0.45, 0.45]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.18, 6), dirLegMat);
    leg.position.set(lx, 0.59, 0);
    dirStand.add(leg);
  }
  const dirBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.68, 0.06),
    new THREE.MeshStandardMaterial({ map: dirTex, roughness: 0.6 })
  );
  dirBoard.position.set(0, 1.16, 0.02);
  dirStand.add(dirBoard);
  group.add(dirStand);

  // Iconic "जन गण मन" (National Anthem) slanted white standee beside bottom-left stairs (Photo 1!)
  const anthemTex = createBannerTexture({
    width: 384,
    height: 512,
    bg: '#f8fafc',
    border: '#0d9488',
    lines: [
      { text: 'जन गण मन', color: '#0f766e', font: 'bold 46px system-ui, sans-serif', y: 88 },
      { text: 'अधिनायक जय हे', color: '#334155', font: 'bold 22px system-ui, sans-serif', y: 164 },
      { text: 'भारत भाग्य विधाता', color: '#334155', font: 'bold 22px system-ui, sans-serif', y: 208 },
      { text: 'जय हे · जय हे · जय हे', color: '#15803d', font: 'bold 22px system-ui, sans-serif', y: 310 },
    ],
  });
  const anthemBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 1.65, 0.09),
    new THREE.MeshStandardMaterial({ map: anthemTex, roughness: 0.62 })
  );
  anthemBoard.position.set(-7.9, 0.92, 6.2);
  anthemBoard.rotation.x = -0.14;
  group.add(anthemBoard);

  // Rustic wooden picnic table in right courtyard between fountain & right passage (Photo 2!)
  const picnicWoodMat = new THREE.MeshStandardMaterial({ color: 0x8b6240, roughness: 0.86 });
  const picnic = new THREE.Group();
  picnic.position.set(5.2, 0, 7.2);
  const topPlank = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.92), picnicWoodMat);
  topPlank.position.y = 0.74;
  picnic.add(topPlank);
  for (const bz of [-0.7, 0.7]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.34), picnicWoodMat);
    bench.position.set(0, 0.44, bz);
    picnic.add(bench);
  }
  for (const lx of [-0.78, 0.78]) {
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.84, 0.1), picnicWoodMat);
    legL.position.set(lx, 0.38, -0.35);
    legL.rotation.x = 0.25;
    const legR = legL.clone();
    legR.position.z = 0.35;
    legR.rotation.x = -0.25;
    picnic.add(legL, legR);
  }
  group.add(picnic);

  // Cylindrical green campus dustbin beside right column (Photo 2!)
  const bin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.2, 0.68, 12),
    new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.78 })
  );
  bin.position.set(10.1, 0.34, 4.4);
  group.add(bin);

  // Parked black motorcycle left of North passage (Photo 1!)
  const bike = createScooter(0x18181b);
  bike.position.set(-14.6, 0, 4.8);
  bike.rotation.y = 0.28;
  group.add(bike);

  // Warm architectural foyer light + subtle under-gallery passage lights (Evening/Night visibility)
  const foyerLight = new THREE.PointLight(0xffe4b5, 2.4, 20, 1.6);
  foyerLight.position.set(0, 6.2, 0.8);
  group.add(foyerLight);
  for (const px of [-12.2, 12.2]) {
    const pl = new THREE.PointLight(0xffe9c2, 1.8, 14, 1.6);
    pl.position.set(px, 3.1, -0.5);
    group.add(pl);
  }

  batchGroupMeshes(group);
  return group;
}

export function createPolytechnicFrontage(length, height, { balconyDoorways = [] } = {}) {
  const group = new THREE.Group();
  const colliderBoxes = [];
  const frontLights = [];
  const localSeats = [];
  const localBalconyFloors = [];

  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf2efe2, roughness: 0.8 });
  const warmWallMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d0, roughness: 0.86 });
  const balconyTileMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.82 });
  const darkRecessMat = new THREE.MeshStandardMaterial({ color: 0x262e2c, roughness: 0.84 });
  const railMetalMat = new THREE.MeshStandardMaterial({
    color: 0x222933,
    metalness: 0.62,
    roughness: 0.42,
  });
  const teakMat = new THREE.MeshStandardMaterial({
    color: 0x6f462b,
    roughness: 0.68,
  });
  const glassRailMat = new THREE.MeshStandardMaterial({
    color: 0x9ec7dc,
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const doorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7cb0c9,
    emissive: new THREE.Color(0xffe1a6),
    emissiveIntensity: 0.0,
    roughness: 0.16,
    metalness: 0.2,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc59a50,
    metalness: 0.72,
    roughness: 0.32,
  });
  const brickPlanterMat = new THREE.MeshStandardMaterial({ color: 0x944f3c, roughness: 0.88 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x3b7f33, roughness: 0.86 });
  const vineMat = new THREE.MeshStandardMaterial({ color: 0x2e6b29, roughness: 0.88 });
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xe68a1e, roughness: 0.76 });
  const pinkFlowerMat = new THREE.MeshStandardMaterial({ color: 0xe879a8, roughness: 0.76 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.45 });
  const soffitBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: new THREE.Color(0xffe0a3),
    emissiveIntensity: 0.18,
    roughness: 0.35,
  });
  const warmLanternMat = new THREE.MeshStandardMaterial({
    color: 0xfff7e2,
    emissive: new THREE.Color(0xffc970),
    emissiveIntensity: 0.18,
    roughness: 0.3,
  });

  const fasciaWidth = Math.max(20, length - 0.8);
  const topY = Math.max(9.8, height);
  const deckDepth = 3.3; // z = -0.45 (flush inside wall) to z = +2.85 (walkable open terrace!)
  const deckZCenter = 1.2;
  const railZ = 2.74;
  const validDoorways = balconyDoorways.filter(
    (d) => Math.abs(d.u) + d.width / 2 < fasciaWidth / 2 - 1.4
  );

  // --- 1st Floor Balcony Slab (also serves as Grand Ground Floor Portico Canopy!) ---
  const floor1Slab = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaWidth, 0.36, deckDepth),
    creamMat
  );
  floor1Slab.position.set(0, 3.32, deckZCenter);
  floor1Slab.castShadow = true;
  floor1Slab.receiveShadow = true;
  group.add(floor1Slab);

  const floor1Tiles = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaWidth - 0.18, 0.04, deckDepth - 0.18),
    balconyTileMat
  );
  floor1Tiles.position.set(0, 3.5, deckZCenter);
  floor1Tiles.receiveShadow = true;
  group.add(floor1Tiles);

  const floor1Fascia = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaWidth + 0.08, 0.82, 0.18),
    creamMat
  );
  floor1Fascia.position.set(0, 3.16, 2.86);
  floor1Fascia.receiveShadow = true;
  group.add(floor1Fascia);

  // --- 2nd Floor Balcony Slab ---
  const floor2Slab = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaWidth, 0.36, deckDepth),
    creamMat
  );
  floor2Slab.position.set(0, 6.82, deckZCenter);
  floor2Slab.castShadow = true;
  floor2Slab.receiveShadow = true;
  group.add(floor2Slab);

  const floor2Tiles = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaWidth - 0.18, 0.04, deckDepth - 0.18),
    balconyTileMat
  );
  floor2Tiles.position.set(0, 7.0, deckZCenter);
  floor2Tiles.receiveShadow = true;
  group.add(floor2Tiles);

  const floor2Fascia = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaWidth + 0.08, 0.62, 0.18),
    creamMat
  );
  floor2Fascia.position.set(0, 6.72, 2.86);
  floor2Fascia.receiveShadow = true;
  group.add(floor2Fascia);

  // --- Roof Overhang Canopy Band covering the 2nd floor balcony ---
  const topBand = new THREE.Mesh(
    new THREE.BoxGeometry(fasciaWidth + 0.1, 1.18, deckDepth + 0.12),
    creamMat
  );
  topBand.position.set(0, topY - 0.12, deckZCenter + 0.06);
  topBand.castShadow = true;
  topBand.receiveShadow = true;
  group.add(topBand);

  // Top Signboard: "वि.प्र.मं. चे तंत्रनिकेतन ठाणे. V.P.M.'s POLYTECHNIC THANE"
  const topSignTex = createBannerTexture({
    width: 2048,
    height: 160,
    bg: '#f2efe2',
    lines: [
      {
        text: "वि.प्र.मं. चे तंत्रनिकेतन ठाणे.   V.P.M.'s POLYTECHNIC THANE",
        color: '#1e293b',
        font: 'bold 54px system-ui, sans-serif',
        y: 82,
      },
    ],
  });
  const topSignMat = new THREE.MeshStandardMaterial({
    map: topSignTex,
    emissive: new THREE.Color(0xfff1d6),
    emissiveMap: topSignTex,
    emissiveIntensity: 0.0,
    roughness: 0.7,
  });
  const topSign = new THREE.Mesh(
    new THREE.PlaneGeometry(fasciaWidth * 0.92, 1.04),
    topSignMat
  );
  topSign.position.set(0, topY - 0.12, 2.98);
  group.add(topSign);

  // Ground Canopy Signboard on left side of 1st-floor balcony edge fascia
  const itSignTex = createBannerTexture({
    width: 1024,
    height: 160,
    bg: '#f2efe2',
    lines: [
      {
        text: 'वि.प्र.मं. चे माहिती तंत्रज्ञान केंद्र',
        color: '#1e293b',
        font: 'bold 40px system-ui, sans-serif',
        y: 52,
      },
      {
        text: "V. P. M's I. T. CENTRE",
        color: '#1e293b',
        font: 'bold 42px system-ui, sans-serif',
        y: 114,
      },
    ],
  });
  const itSignMat = new THREE.MeshStandardMaterial({
    map: itSignTex,
    emissive: new THREE.Color(0xfff1d6),
    emissiveMap: itSignTex,
    emissiveIntensity: 0.0,
    roughness: 0.7,
  });
  const itSign = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 0.76), itSignMat);
  itSign.position.set(-fasciaWidth * 0.22, 3.16, 2.97);
  group.add(itSign);

  // Slender architectural arcade columns framing all 8 open terrace bays along outer edge
  const bayCount = 8;
  const colPositions = [];
  for (let i = 0; i <= bayCount; i++) {
    const cx = -fasciaWidth / 2 + 0.65 + (i / bayCount) * (fasciaWidth - 1.3);
    colPositions.push(cx);
    // Upper arcade columns (Floor 1 & Floor 2 supporting balcony & roof canopy)
    const upperCol = new THREE.Mesh(new THREE.BoxGeometry(0.32, topY - 3.6, 0.34), warmWallMat);
    upperCol.position.set(cx, 3.5 + (topY - 3.6) / 2, 2.66);
    upperCol.castShadow = true;
    upperCol.receiveShadow = true;
    group.add(upperCol);

    // Subtle ground-floor portico pillar support at outer corners & flanking center
    if (i === 0 || i === bayCount || i === 3 || i === 5) {
      const gCol = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.25, 0.32), warmWallMat);
      gCol.position.set(cx, 1.625, 2.66);
      gCol.castShadow = true;
      gCol.receiveShadow = true;
      group.add(gCol);
      colliderBoxes.push({ cx, cz: 2.66, hw: 0.2, hd: 0.2, minY: 0, maxY: 3.3 });
    }
  }

  // Helper: Build cozy teak balcony bench with real sit point
  const addBalconyBench = (bx, floorY, label) => {
    const bz = 0.42;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.52), teakMat);
    seat.position.set(bx, floorY + 0.48, bz);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.46, 0.07), teakMat);
    back.position.set(bx, floorY + 0.78, bz - 0.24);
    back.rotation.x = -0.1;
    group.add(seat, back);
    for (const lx of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.46), railMetalMat);
      leg.position.set(bx + lx, floorY + 0.24, bz);
      group.add(leg);
    }
    colliderBoxes.push({ cx: bx, cz: bz, hw: 0.9, hd: 0.34, minY: floorY, maxY: floorY + 1.4 });
    localSeats.push({ x: bx - 0.38, y: floorY, z: bz + 0.04, rotation: 0, standOffset: 0.9, prompt: label });
    localSeats.push({ x: bx + 0.38, y: floorY, z: bz + 0.04, rotation: 0, standOffset: 0.9, prompt: label });
  };

  // Helper: Potted ornamental plant beside doors & corners
  const addPottedPlant = (px, floorY, pz, scale = 1.0) => {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26 * scale, 0.19 * scale, 0.46 * scale, 8),
      brickPlanterMat
    );
    pot.position.set(px, floorY + 0.23 * scale, pz);
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36 * scale, 0), shrubMat);
    foliage.position.set(px, floorY + 0.68 * scale, pz);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * scale, 0), vineMat);
    crown.position.set(px + 0.08 * scale, floorY + 0.96 * scale, pz - 0.04 * scale);
    group.add(pot, foliage, crown);
    colliderBoxes.push({ cx: px, cz: pz, hw: 0.28 * scale, hd: 0.28 * scale, minY: floorY, maxY: floorY + 1.5 });
  };

  // --- Decorate Both 1st Floor (y=3.5) and 2nd Floor (y=7.0) Open Walkable Balconies ---
  for (const [floorIdx, floorY] of [[1, 3.5], [2, 7.0]]) {
    const ceilingY = floorY === 3.5 ? 6.62 : topY - 0.72;
    const floorTag = floorIdx === 1 ? '1st Floor' : '2nd Floor';

    // Walkable floor area descriptor (local coords converted to world below)
    localBalconyFloors.push({
      minX: -fasciaWidth / 2 + 0.05,
      maxX: fasciaWidth / 2 - 0.05,
      minZ: -0.45,
      maxZ: 2.85,
      height: floorY,
    });

    // Low stucco curb plinth + continuous teak handrail + glass/iron balustrade along front
    const curbFront = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaWidth - 0.1, 0.16, 0.22),
      creamMat
    );
    curbFront.position.set(0, floorY + 0.08, railZ);
    const handrailFront = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaWidth - 0.1, 0.08, 0.16),
      teakMat
    );
    handrailFront.position.set(0, floorY + 1.06, railZ);
    const lowerRailFront = new THREE.Mesh(
      new THREE.BoxGeometry(fasciaWidth - 0.1, 0.05, 0.07),
      railMetalMat
    );
    lowerRailFront.position.set(0, floorY + 0.2, railZ);
    group.add(curbFront, handrailFront, lowerRailFront);

    // Front safety collider (prevents walking off the balcony edge)
    colliderBoxes.push({
      cx: 0,
      cz: railZ,
      hw: fasciaWidth / 2,
      hd: 0.22,
      minY: floorY,
      maxY: floorY + 3.2,
    });

    // Side end railings & safety colliders
    for (const side of [-1, 1]) {
      const ex = side * (fasciaWidth / 2 - 0.1);
      const sideCurb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, deckDepth - 0.3), creamMat);
      sideCurb.position.set(ex, floorY + 0.08, 1.25);
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, deckDepth - 0.3), teakMat);
      sideRail.position.set(ex, floorY + 1.06, 1.25);
      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.82, deckDepth - 0.5), glassRailMat);
      sideGlass.position.set(ex, floorY + 0.61, 1.25);
      group.add(sideCurb, sideRail, sideGlass);
      colliderBoxes.push({
        cx: ex,
        cz: 1.25,
        hw: 0.2,
        hd: deckDepth / 2,
        minY: floorY,
        maxY: floorY + 3.2,
      });
    }

    // Populate all 8 bays with glass panels, vertical balusters, railing planters, flowers & hanging lanterns
    for (let i = 0; i < bayCount; i++) {
      const x0 = colPositions[i];
      const x1 = colPositions[i + 1];
      const bayW = x1 - x0;
      const midX = (x0 + x1) / 2;

      const glassPanel = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(1, bayW - 0.38), 0.82, 0.04),
        glassRailMat
      );
      glassPanel.position.set(midX, floorY + 0.61, railZ);
      group.add(glassPanel);

      // Decorative vertical iron balusters
      const balCount = 3;
      for (let b = 1; b <= balCount; b++) {
        const bx = x0 + (b / (balCount + 1)) * bayW;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.86, 0.04), railMetalMat);
        bar.position.set(bx, floorY + 0.62, railZ);
        group.add(bar);
      }

      // Lush terracotta railing planter box with flowers & trailing vines along each bay
      const boxW = Math.min(2.8, bayW * 0.56);
      const planter = new THREE.Mesh(new THREE.BoxGeometry(boxW, 0.28, 0.36), brickPlanterMat);
      planter.position.set(midX, floorY + 1.12, railZ + 0.14);
      group.add(planter);
      const foliageCount = 4;
      for (let s = 0; s < foliageCount; s++) {
        const sx = midX - boxW / 2 + 0.32 + (s / (foliageCount - 1)) * (boxW - 0.64);
        const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), s % 2 === 0 ? shrubMat : vineMat);
        shrub.position.set(sx, floorY + 1.38, railZ + 0.16);
        group.add(shrub);
        // Trailing vine drape facing outward for lush aesthetic facade look
        if (s === 0 || s === foliageCount - 1) {
          const drape = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.08), vineMat);
          drape.position.set(sx, floorY + 0.96, railZ + 0.34);
          group.add(drape);
        }
        const blossom = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 6, 6),
          (i + s) % 2 === 0 ? flowerMat : pinkFlowerMat
        );
        blossom.position.set(sx + 0.05, floorY + 1.54, railZ + 0.24);
        group.add(blossom);
      }

      // Ceiling recessed LED soffit strip + warm hanging brass pendant lantern in every bay
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.18), soffitBulbMat);
      strip.position.set(midX, ceilingY, 1.35);
      group.add(strip);

      if (i % 2 === 0 || bayW > 5.0) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 5), railMetalMat);
        cord.position.set(midX, ceilingY - 0.22, 2.05);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.1, 8), brassMat);
        cap.position.set(midX, ceilingY - 0.46, 2.05);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), warmLanternMat);
        globe.position.set(midX, ceilingY - 0.54, 2.05);
        group.add(cord, cap, globe);
      }
    }

    // French doorway frames, propped-open glass doors, flanking plants & warm wall sconces
    for (const dw of validDoorways) {
      const topFrame = new THREE.Mesh(new THREE.BoxGeometry(dw.width + 0.28, 0.18, 0.38), darkRecessMat);
      topFrame.position.set(dw.u, floorY + 2.75, 0.02);
      group.add(topFrame);

      for (const side of [-1, 1]) {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.38), darkRecessMat);
        jamb.position.set(dw.u + side * (dw.width / 2 + 0.06), floorY + 1.375, 0.02);
        group.add(jamb);

        // Open glass French door leaf swung gracefully outward beside the doorway
        const leafW = Math.min(1.05, dw.width * 0.34);
        const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, 2.58, 0.06), darkRecessMat);
        doorLeaf.position.set(dw.u + side * (dw.width / 2 + leafW * 0.52), floorY + 1.32, 0.2);
        const doorPane = new THREE.Mesh(new THREE.PlaneGeometry(leafW - 0.16, 2.2), doorGlassMat);
        doorPane.position.set(dw.u + side * (dw.width / 2 + leafW * 0.52), floorY + 1.36, 0.235);
        group.add(doorLeaf, doorPane);

        // Brass warm glowing wall sconce beside doorway
        const sconceBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.12), brassMat);
        sconceBase.position.set(dw.u + side * (dw.width / 2 + 0.42), floorY + 2.1, 0.08);
        const sconceBulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), warmLanternMat);
        sconceBulb.position.set(dw.u + side * (dw.width / 2 + 0.42), floorY + 2.14, 0.16);
        group.add(sconceBase, sconceBulb);
      }

      // Flanking potted plants next to main central doorway
      if (dw.width >= 3.5) {
        addPottedPlant(dw.u - dw.width / 2 - 1.35, floorY, 0.65, 1.05);
        addPottedPlant(dw.u + dw.width / 2 + 1.35, floorY, 0.65, 1.05);
      }
    }

    // Corner potted plants & cozy teak benches spaced between doorways (clear of doors!)
    addPottedPlant(-fasciaWidth / 2 + 0.9, floorY, 0.72, 1.12);
    addPottedPlant(fasciaWidth / 2 - 0.9, floorY, 0.72, 1.12);

    const benchCandidates = [-14.2, -0.8, 11.8];
    for (const bx of benchCandidates) {
      if (Math.abs(bx) + 1.4 > fasciaWidth / 2) continue;
      const hitsDoor = validDoorways.some((d) => Math.abs(bx - d.u) < d.width / 2 + 1.9);
      if (!hitsDoor) addBalconyBench(bx, floorY, `Press F to sit on ${floorTag} Balcony`);
    }
  }

  // Ground Entrance Portal Framing (centered at x=0, matching doorway width=3.8m)
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, 0.45), darkRecessMat);
  doorFrameTop.position.set(0, 2.65, 0.25);
  group.add(doorFrameTop);

  const proppedDoor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.45, 0.08), creamMat);
  proppedDoor.position.set(2.35, 1.25, 0.38);
  proppedDoor.castShadow = true;
  group.add(proppedDoor);

  // Ground Floor Noticeboards flanking the doorway
  const noticeBlue = createBannerTexture({
    width: 512,
    height: 256,
    bg: '#1d4ed8',
    border: '#cbd5e1',
    lines: [
      { text: 'NOTICE BOARD', color: '#ffffff', font: 'bold 34px system-ui, sans-serif', y: 72 },
      { text: 'TIMETABLE · LABS · EVENTS', color: '#dbeafe', font: 'bold 22px system-ui, sans-serif', y: 150 },
    ],
  });
  const nb1 = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.05),
    new THREE.MeshStandardMaterial({ map: noticeBlue, roughness: 0.65 })
  );
  nb1.position.set(-6.2, 1.65, 0.28);
  group.add(nb1);

  const nb2 = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.05),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 })
  );
  nb2.position.set(5.6, 1.65, 0.28);
  group.add(nb2);

  // Brick/terracotta flowerbed planters lined along the front base (leaving doorway clear!)
  for (const [px, pw] of [
    [-fasciaWidth * 0.36, 4.4],
    [-fasciaWidth * 0.17, 3.6],
    [fasciaWidth * 0.17, 3.6],
    [fasciaWidth * 0.36, 4.4],
  ]) {
    const planter = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.42, 0.85), brickPlanterMat);
    planter.position.set(px, 0.21, 0.68);
    planter.castShadow = true;
    planter.receiveShadow = true;
    group.add(planter);
    colliderBoxes.push({ cx: px, cz: 0.68, hw: pw / 2, hd: 0.46 });

    const shrubCount = Math.max(3, Math.floor(pw / 0.8));
    for (let s = 0; s < shrubCount; s++) {
      const sx = px - pw / 2 + 0.45 + (s / Math.max(1, shrubCount - 1)) * (pw - 0.9);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), shrubMat);
      bush.position.set(sx, 0.56, 0.68);
      bush.castShadow = true;
      group.add(bush);
      if (s % 2 === 0) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), flowerMat);
        fl.position.set(sx + 0.08, 0.72, 0.82);
        group.add(fl);
      }
    }
  }

  // Top-right roof floodlight arm (visible in reference photo)
  const floodArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.8, 6), metalMat);
  floodArm.position.set(fasciaWidth * 0.26, topY + 0.8, 2.2);
  floodArm.rotation.x = 0.55;
  group.add(floodArm);

  // Warm recessed soffit lights under the Ground Floor portico ceiling (time-of-day driven!)
  for (const lx of [-fasciaWidth * 0.3, 0, fasciaWidth * 0.3]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.22), soffitBulbMat);
    strip.position.set(lx, 3.12, 1.45);
    group.add(strip);
  }

  const frontWashLight = new THREE.PointLight(0xffcf87, 0, 34, 1.5);
  frontWashLight.position.set(0, 2.85, 2.1);
  group.add(frontWashLight);
  frontLights.push({ light: frontWashLight, maxIntensity: 7.5 });

  function updateLighting(nightFactor, lampColor) {
    const glow = Math.max(0, Math.min(1, nightFactor));
    doorGlassMat.emissive.copy(lampColor);
    doorGlassMat.emissiveIntensity = glow * 0.38;
    soffitBulbMat.emissive.copy(lampColor);
    soffitBulbMat.emissiveIntensity = 0.16 + glow * 1.65;
    warmLanternMat.emissive.copy(lampColor);
    warmLanternMat.emissiveIntensity = 0.18 + glow * 1.85;
    topSignMat.emissive.copy(lampColor);
    topSignMat.emissiveIntensity = glow * 0.24;
    itSignMat.emissive.copy(lampColor);
    itSignMat.emissiveIntensity = glow * 0.24;
    for (const { light, maxIntensity } of frontLights) {
      light.color.copy(lampColor);
      light.intensity = glow * maxIntensity;
    }
  }

  batchGroupMeshes(group);
  return {
    group,
    colliderBoxes,
    localSeats,
    localBalconyFloors,
    updateLighting,
  };
}

// =========================================================================
// 3. REAL GATE 1 STRUCTURE (Wide 24m Road-Edge Gate, No Bridge)
// Outer walls attach at leftWallX (-12.0) & rightWallX (+12.0).
// Internal driveway canal-hiding walls attach cleanly at leftDrivewayX (-4.6) & rightDrivewayX (+4.6).
// =========================================================================
export function createGate1() {
  const group = new THREE.Group();
  const colliderBoxes = [];
  const leftWallX = -12.0;
  const rightWallX = 12.0;
  const leftDrivewayX = -4.6;
  const rightDrivewayX = 4.6;

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x7b756b, roughness: 0.9 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.85 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x22262c, metalness: 0.55, roughness: 0.5 });
  const tarpMat = new THREE.MeshStandardMaterial({ color: 0x1d5ec4, roughness: 0.72, side: THREE.DoubleSide });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.85 });

  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(25, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 })
  );
  apron.position.set(0, 0.045, -0.5);
  apron.receiveShadow = true;
  group.add(apron);

  const pillarSpecs = [
    { x: leftWallX, h: 3.6, w: 1.05 },
    { x: leftDrivewayX, h: 4.4, w: 1.1 },
    { x: rightDrivewayX, h: 4.4, w: 1.1 },
    { x: rightWallX, h: 4.4, w: 1.1 },
  ];
  for (const p of pillarSpecs) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.w), pillarMat);
    pillar.position.set(p.x, p.h / 2, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.25, 0.24, p.w + 0.25), capMat);
    cap.position.set(p.x, p.h + 0.12, 0);
    cap.castShadow = true;
    group.add(cap);

    colliderBoxes.push({ cx: p.x, cz: 0, hw: p.w * 0.55, hd: p.w * 0.55 });
  }

  function makeBarredGate(width, height) {
    const g = new THREE.Group();
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.09), ironMat);
    topBar.position.y = height;
    g.add(topBar);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, 0.09), ironMat);
    midBar.position.y = height * 0.52;
    g.add(midBar);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.09), ironMat);
    botBar.position.y = 0.18;
    g.add(botBar);

    const bars = Math.max(5, Math.floor(width / 0.34));
    for (let i = 0; i <= bars; i++) {
      const bx = -width / 2 + (i / bars) * width;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.055, height, 0.055), ironMat);
      bar.position.set(bx, height / 2, 0);
      bar.castShadow = true;
      g.add(bar);
    }
    return g;
  }

  // Open central iron gate leaves tucked neatly against the inside of the driveway corridor walls
  const leftGate = makeBarredGate(4.0, 2.45);
  leftGate.position.set(leftDrivewayX + 0.45, 0, -2.5);
  leftGate.rotation.y = Math.PI / 2 - 0.06;
  group.add(leftGate);

  const rightGate = makeBarredGate(4.0, 2.45);
  rightGate.position.set(rightDrivewayX - 0.45, 0, -2.5);
  rightGate.rotation.y = -Math.PI / 2 + 0.06;
  group.add(rightGate);

  const noticeTex = createBannerTexture({
    bg: '#f8fafc',
    border: '#b91c1c',
    lines: [
      { text: 'NO PARKING IN FRONT OF GATE', color: '#b91c1c', font: 'bold 28px system-ui, sans-serif', y: 74 },
      { text: 'STUDENTS MUST CARRY COLLEGE ID', color: '#1e293b', font: 'bold 22px system-ui, sans-serif', y: 128 },
    ],
  });
  const noticeBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.9, 0.08),
    new THREE.MeshStandardMaterial({ map: noticeTex, roughness: 0.7 })
  );
  noticeBoard.position.set(leftDrivewayX + 0.45, 1.35, -2.5);
  noticeBoard.rotation.y = Math.PI / 2 - 0.06;
  group.add(noticeBoard);

  // Right side pedestrian gate & overhead dark VPM campus signboard arch
  const rightSpan = rightWallX - rightDrivewayX;
  const rightCenter = (rightWallX + rightDrivewayX) / 2;
  const rightSideGate = makeBarredGate(rightSpan - 1.0, 2.45);
  rightSideGate.position.set(rightCenter, 0, 0);
  group.add(rightSideGate);
  colliderBoxes.push({ cx: rightCenter, cz: 0, hw: rightSpan * 0.48, hd: 0.35 });

  const archTex = createBannerTexture({
    bg: '#1c2430',
    border: '#64748b',
    lines: [
      { text: 'विद्या प्रसारक मंडळ, ठाणे', color: '#f1f5f9', font: 'bold 34px system-ui, sans-serif', y: 70 },
      { text: 'JNANADWEEPA COLLEGE CAMPUS · GATE 1', color: '#93c5fd', font: 'bold 20px system-ui, sans-serif', y: 132 },
    ],
  });
  const archSignMat = new THREE.MeshStandardMaterial({
    map: archTex,
    emissive: 0xffffff,
    emissiveMap: archTex,
    emissiveIntensity: 0.42,
    roughness: 0.55,
  });
  const archBoard = new THREE.Mesh(
    new THREE.BoxGeometry(rightSpan + 0.8, 1.5, 0.35),
    [
      ironMat, ironMat, ironMat, ironMat,
      archSignMat,
      archSignMat,
    ]
  );
  archBoard.position.set(rightCenter, 5.1, 0);
  archBoard.castShadow = true;
  group.add(archBoard);

  // Left side barrier + security cabin + blue tarpaulin guard shed (kept strictly left of leftDrivewayX)
  const leftSpan = leftDrivewayX - leftWallX;
  const leftCenter = (leftWallX + leftDrivewayX) / 2;
  const leftBarrier = makeBarredGate(leftSpan - 1.0, 2.45);
  leftBarrier.position.set(leftCenter, 0, 0);
  group.add(leftBarrier);
  colliderBoxes.push({ cx: leftCenter, cz: 0, hw: leftSpan * 0.48, hd: 0.35 });

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 2.8), cabinMat);
  cabin.position.set(-9.5, 1.5, -1.8);
  cabin.castShadow = true;
  group.add(cabin);
  colliderBoxes.push({ cx: -9.5, cz: -1.8, hw: 1.7, hd: 1.5 });

  const tarp = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.12, 4.8), tarpMat);
  tarp.position.set(-8.2, 3.4, -2.1);
  tarp.rotation.z = -0.07;
  tarp.castShadow = true;
  group.add(tarp);

  for (const [px, pz] of [[-11.2, -4.3], [-5.2, -4.3], [-5.2, -0.4]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.45, 6), ironMat);
    pole.position.set(px, 1.72, pz);
    group.add(pole);
  }

  const potMat = new THREE.MeshStandardMaterial({ color: 0xa14d31, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({
    map: createLeafCanopyTexture('#2e6f2b', '#448a34', '#63a33f', '#1c441c', 709),
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  for (const [px, pz, sc] of [[-7.8, 1.2, 0.95], [-6.8, 1.35, 1.05], [-8.8, 1.1, 0.88]]) {
    const p = createPottedArecaPlant(potMat, leafMat, sc);
    p.position.set(px, 0, pz);
    group.add(p);
  }

  // Wide flush slotted iron storm-water drainage grating strip across Gate 1 driveway entrance!
  const g1Drain = new THREE.Mesh(
    new THREE.PlaneGeometry(10.8, 0.72),
    new THREE.MeshStandardMaterial({ map: createDrainGrateTexture(10, 1), roughness: 0.6, metalness: 0.48 })
  );
  g1Drain.rotation.x = -Math.PI / 2;
  g1Drain.position.set(0, 0.148, -4.6);
  group.add(g1Drain);

  // Sleek white wall wing + orange/black automatic boom barrier pedestal on left (north) edge!
  const whiteWallMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.82 });
  const leftWhiteWing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.8, 4.8), whiteWallMat);
  leftWhiteWing.position.set(leftDrivewayX - 0.55, 1.4, -2.5);
  group.add(leftWhiteWing);
  const boomBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 1.05, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 })
  );
  boomBox.position.set(leftDrivewayX + 0.05, 0.52, -3.5);
  const boomArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 4.2, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
  );
  boomArm.position.set(leftDrivewayX + 0.08, 2.85, -3.5);
  group.add(boomBox, boomArm);

  // Crisp white "सुरक्षा कक्ष" Security Guard Cabin on RIGHT (south) side matching real photo!
  const kabinTex = createBannerTexture({
    bg: '#f4f5f6',
    border: '#cbd5e1',
    lines: [{ text: 'सुरक्षा कक्ष', color: '#1e3a8a', font: 'bold 72px system-ui, sans-serif', y: 98 }],
  });
  const kabinSignMat = new THREE.MeshStandardMaterial({ map: kabinTex, roughness: 0.65 });
  const guardHouse = new THREE.Group();
  guardHouse.position.set(8.2, 0, -2.2);
  const ghBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.75, 3.6), whiteWallMat);
  ghBase.position.y = 1.38;
  ghBase.castShadow = true;
  const ghWinMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.45 });
  const ghWinFront = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 0.08), ghWinMat);
  ghWinFront.position.set(0, 1.55, 1.81);
  const ghWinSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 2.4), ghWinMat);
  ghWinSide.position.set(-2.21, 1.55, 0);
  const ghRoof = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.55, 4.2), whiteWallMat);
  ghRoof.position.y = 2.95;
  const ghSignFront = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.46), kabinSignMat);
  ghSignFront.position.set(0, 2.96, 2.12);
  const ghSignBack = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.46), kabinSignMat);
  ghSignBack.rotation.y = Math.PI;
  ghSignBack.position.set(0, 2.96, -2.12);
  const ghSignSide = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.46), kabinSignMat);
  ghSignSide.rotation.y = -Math.PI / 2;
  ghSignSide.position.set(-2.46, 2.96, 0);
  guardHouse.add(ghBase, ghWinFront, ghWinSide, ghRoof, ghSignFront, ghSignBack, ghSignSide);
  group.add(guardHouse);
  colliderBoxes.push({ cx: 8.2, cz: -2.2, hw: 2.35, hd: 1.9 });

  // 5 lush potted ornamental areca palms lining front of सुरक्षा कक्ष!
  const g1PotMat = new THREE.MeshStandardMaterial({ color: 0xb65d3d, roughness: 0.84 });
  const g1LeafMat = new THREE.MeshStandardMaterial({
    map: createLeafCanopyTexture('#2e6f2b', '#448a34', '#63a33f', '#1c441c', 701),
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 5; i++) {
    const p = createPottedArecaPlant(g1PotMat, g1LeafMat, 0.92 + (i % 2) * 0.22);
    p.position.set(5.4 + i * 1.15, 0.08, -4.35);
    group.add(p);
  }

  const auto = createAutoRickshaw();
  auto.position.set(-9.2, 0, 2.5);
  auto.rotation.y = 1.25;
  group.add(auto);
  colliderBoxes.push({ cx: -9.2, cz: 2.5, hw: 1.25, hd: 1.35 });

  batchGroupMeshes(group);
  return { group, colliderBoxes, leftWallX, rightWallX, leftDrivewayX, rightDrivewayX };
}

// =========================================================================
// 4. REAL GATE 2 WALKABLE CYLINDRICAL WAREHOUSE TUNNEL
// Local z = 0 sits flush with the outer road boundary line.
// Local -Z extends deep into campus; local -X = North (Left), +X = South (Right).
// =========================================================================
export function createGate2({
  tunnelRadius = 9.0,
  tunnelLength = 24.5,
  sideShedWidth = 5.4,
} = {}) {
  const group = new THREE.Group();
  const colliderBoxes = [];

  const R = Math.max(8.4, Math.min(11.2, tunnelRadius));
  const L = Math.max(22.0, Math.min(31.0, tunnelLength));
  const eaveHeight = 2.45;
  const sideWallThick = 1.1;

  const leftWallX = -(R + 0.3);
  const rightWallX = R + sideShedWidth;

  const metalMat = new THREE.MeshStandardMaterial({
    map: createCorrugatedTexture('#8d908a', '#575b56', 5, 7),
    emissive: 0xcbe6ff,
    emissiveIntensity: 0.0,
    roughness: 0.54,
    metalness: 0.34,
    side: THREE.DoubleSide,
  });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0xa17c2a, metalness: 0.4, roughness: 0.58 });
  const sideWallMat = new THREE.MeshStandardMaterial({
    color: 0xd9ceba,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.0,
    roughness: 0.88,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xc5bba8,
    emissive: 0xcfe8ff,
    emissiveIntensity: 0.0,
    roughness: 0.88,
  });
  const gateGoldMat = new THREE.MeshStandardMaterial({ color: 0xa6803c, metalness: 0.48, roughness: 0.48 });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(R * 2 + 1.4, 0.14, L + 16), floorMat);
  floor.position.set(0, 0.07, -L / 2 - 4.0);
  floor.receiveShadow = true;
  group.add(floor);

  const archGeo = new THREE.CylinderGeometry(
    R,
    R,
    L,
    44,
    1,
    true,
    -Math.PI / 2,
    Math.PI
  );
  archGeo.rotateX(-Math.PI / 2);
  const archMesh = new THREE.Mesh(archGeo, metalMat);
  archMesh.position.set(0, eaveHeight, -L / 2);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  group.add(archMesh);

  const ribCount = Math.max(6, Math.round(L / 3.5));
  for (let i = 0; i <= ribCount; i++) {
    const rz = -0.35 - (i / ribCount) * (L - 0.7);
    const rib = new THREE.Mesh(new THREE.TorusGeometry(R - 0.16, 0.14, 8, 40, Math.PI), ribMat);
    rib.position.set(0, eaveHeight, rz);
    group.add(rib);
  }

  // Panoramic wide windowed side walls on BOTH LEFT (garden + river view!) and RIGHT sides of Gate 2 tunnel
  const winFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 });
  const winGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    metalness: 0.25,
    roughness: 0.08,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  function buildPanoramicWall(wallX, wallLen, wallZOffset = 0, wallThick = sideWallThick) {
    const sillH = 0.62;
    const headerH = 0.42;
    const totalH = eaveHeight + 1.0;
    const winH = totalH - sillH - headerH;
    const bayCount = Math.max(4, Math.round(wallLen / 4.6));
    const bayLen = wallLen / bayCount;
    const pilasterW = 0.46;

    // Continuous low concrete sill
    const sill = new THREE.Mesh(new THREE.BoxGeometry(wallThick, sillH, wallLen), sideWallMat);
    sill.position.set(wallX, sillH * 0.5, -wallLen * 0.5 + wallZOffset);
    sill.receiveShadow = true;
    group.add(sill);

    // Continuous top lintel beam under the corrugated vault edge
    const header = new THREE.Mesh(new THREE.BoxGeometry(wallThick, headerH, wallLen), sideWallMat);
    header.position.set(wallX, totalH - headerH * 0.5, -wallLen * 0.5 + wallZOffset);
    header.castShadow = true;
    group.add(header);

    // Structural pilasters + crisp wide clear glass bays
    for (let i = 0; i <= bayCount; i++) {
      const pz = -i * bayLen + wallZOffset;
      const pilaster = new THREE.Mesh(
        new THREE.BoxGeometry(wallThick * 1.06, winH, pilasterW),
        sideWallMat
      );
      pilaster.position.set(wallX, sillH + winH * 0.5, pz);
      pilaster.castShadow = true;
      group.add(pilaster);

      if (i < bayCount) {
        const bayMidZ = -(i + 0.5) * bayLen + wallZOffset;
        const paneW = bayLen - pilasterW;
        // Thin dark aluminum window frame (top, bottom, center vertical mullion)
        const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, paneW), winFrameMat);
        frameTop.position.set(wallX, sillH + winH - 0.04, bayMidZ);
        const frameBot = frameTop.clone();
        frameBot.position.y = sillH + 0.04;
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, winH, 0.07), winFrameMat);
        mullion.position.set(wallX, sillH + winH * 0.5, bayMidZ);
        // Crystal-clear panoramic glass pane
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(paneW - 0.06, winH - 0.1), winGlassMat);
        pane.rotation.y = Math.PI / 2;
        pane.position.set(wallX, sillH + winH * 0.5, bayMidZ);
        group.add(frameTop, frameBot, mullion, pane);
      }
    }
  }

  for (const sx of [-(R - sideWallThick * 0.45), R - sideWallThick * 0.45]) {
    buildPanoramicWall(sx, L, 0, sideWallThick);
    // Keep solid colliders intact so players view the garden & river safely through the glass!
    colliderBoxes.push({ cx: sx, cz: -L / 2, hw: sideWallThick * 0.65, hd: L / 2 });
  }

  // Adjoining smaller curved corrugated shed / open windowed pavilion on the south (right) side
  // Opening its outer wall lets players inside Gate 2 see right out through the RIGHT windows too!
  const shedR = sideShedWidth * 0.56;
  const shedLen = L * 0.84;
  const shedCenterX = R + sideShedWidth * 0.48;

  const sideShedGeo = new THREE.CylinderGeometry(
    shedR,
    shedR,
    shedLen,
    24,
    1,
    true,
    -Math.PI / 2,
    Math.PI
  );
  sideShedGeo.rotateX(-Math.PI / 2);
  const sideShed = new THREE.Mesh(sideShedGeo, metalMat);
  sideShed.position.set(shedCenterX, eaveHeight * 0.85, -shedLen / 2 - 0.4);
  sideShed.castShadow = true;
  group.add(sideShed);

  // Outer windowed pavilion wall matching the tunnel windows (replaces solid opaque block!)
  buildPanoramicWall(R + sideShedWidth - 0.4, shedLen, -0.4, 0.72);
  const kioskFloor = new THREE.Mesh(new THREE.BoxGeometry(sideShedWidth, 0.14, shedLen), floorMat);
  kioskFloor.position.set(shedCenterX, 0.07, -shedLen / 2 - 0.4);
  kioskFloor.receiveShadow = true;
  group.add(kioskFloor);
  colliderBoxes.push({
    cx: shedCenterX,
    cz: -shedLen / 2 - 0.4,
    hw: sideShedWidth * 0.52,
    hd: shedLen * 0.52,
  });

  const bannerW = Math.min(9.2, R * 1.02);
  const topBannerTex = createBannerTexture({
    bg: '#d9d8d2',
    border: '#334155',
    lines: [
      { text: 'B. N. BANDODKAR COLLEGE', color: '#1e293b', font: 'bold 24px system-ui, sans-serif', y: 48 },
      { text: 'B.Sc. HOSPITALITY STUDIES', color: '#0f172a', font: 'bold 34px system-ui, sans-serif', y: 118 },
    ],
  });
  const topBannerMat = new THREE.MeshStandardMaterial({
    map: topBannerTex,
    emissive: 0xeef6ff,
    emissiveMap: topBannerTex,
    emissiveIntensity: 0.12,
    roughness: 0.65,
  });
  const topBanner = new THREE.Mesh(new THREE.BoxGeometry(bannerW, 2.0, 0.18), topBannerMat);
  topBanner.position.set(0, eaveHeight + R * 0.62, -0.6);
  group.add(topBanner);

  const yellowBannerTex = createBannerTexture({
    bg: '#d4bd58',
    border: '#7c2d12',
    lines: [
      { text: 'VIDYA PRASARAK MANDAL COLLEGE CAMPUS, THANE', color: '#7f1d1d', font: 'bold 18px system-ui, sans-serif', y: 38 },
      { text: 'Bldg. No. 1 · Digital Curiosity', color: '#1e293b', font: 'bold 30px system-ui, sans-serif', y: 108 },
      { text: "VPM'S POLYTECHNIC · IT CENTRE", color: '#3f3f46', font: 'bold 18px system-ui, sans-serif', y: 158 },
    ],
  });
  const yellowBannerMat = new THREE.MeshStandardMaterial({
    map: yellowBannerTex,
    emissive: 0xfefce8,
    emissiveMap: yellowBannerTex,
    emissiveIntensity: 0.12,
    roughness: 0.65,
  });
  const yellowBanner = new THREE.Mesh(new THREE.BoxGeometry(bannerW + 0.5, 1.95, 0.18), yellowBannerMat);
  yellowBanner.position.set(0, eaveHeight + R * 0.62 - 2.1, -0.6);
  group.add(yellowBanner);

  for (const rx of [-bannerW * 0.42, bannerW * 0.42]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6), ribMat);
    rod.position.set(rx, eaveHeight + R * 0.78, -0.6);
    group.add(rod);
  }

  function makeDiagonalGateLeaf(w, h) {
    const g = new THREE.Group();
    const frameParts = [
      [w, 0.14, 0.09, w / 2, h, 0],
      [w, 0.14, 0.09, w / 2, 0.14, 0],
      [0.14, h, 0.09, 0.07, h / 2, 0],
      [0.14, h, 0.09, w - 0.07, h / 2, 0],
    ];
    for (const [bw, bh, bd, x, y, z] of frameParts) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), gateGoldMat);
      m.position.set(x, y, z);
      g.add(m);
    }
    const diagLen = Math.hypot(w, h);
    const diagAngle = Math.atan2(h, w);
    for (const sign of [-1, 1]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(diagLen * 0.92, 0.1, 0.07), gateGoldMat);
      brace.position.set(w / 2, h / 2, 0);
      brace.rotation.z = sign * diagAngle;
      g.add(brace);
    }
    for (const shift of [-w * 0.22, w * 0.22]) {
      const sub = new THREE.Mesh(new THREE.BoxGeometry(diagLen * 0.55, 0.07, 0.06), gateGoldMat);
      sub.position.set(w / 2 + shift, h / 2, 0);
      sub.rotation.z = diagAngle;
      g.add(sub);
    }
    return g;
  }

  const gateLeafW = Math.min(5.8, R * 0.65);
  const leftLeaf = makeDiagonalGateLeaf(gateLeafW, 3.15);
  leftLeaf.position.set(-(R - 1.3), 0, -1.1);
  leftLeaf.rotation.y = Math.PI / 2 - 0.1;
  group.add(leftLeaf);

  const rightLeaf = makeDiagonalGateLeaf(gateLeafW, 3.15);
  rightLeaf.position.set(R - 1.3, 0, -1.1);
  rightLeaf.rotation.y = Math.PI / 2 + 0.1;
  group.add(rightLeaf);

  // Crisp white laboratory-style LED batten fixtures + glowing cones + floor bounce pools
  const fixtureHousingMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.35 });
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fcff,
    emissive: 0xdbeafe,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const poolTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const gr = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(240, 249, 255, 1)');
    gr.addColorStop(0.45, 'rgba(191, 219, 254, 0.52)');
    gr.addColorStop(1, 'rgba(191, 219, 254, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const coneTex = (() => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    const ctx = c.getContext('2d');
    const gr = ctx.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(235, 246, 255, 0.9)');
    gr.addColorStop(0.32, 'rgba(219, 234, 254, 0.42)');
    gr.addColorStop(0.75, 'rgba(191, 219, 254, 0.08)');
    gr.addColorStop(1, 'rgba(191, 219, 254, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 16, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    color: 0xeef6ff,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coneMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.07,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const tunnelLampPositions = [];
  for (let lz = -3.4; lz >= -L + 3.0; lz -= 4.8) {
    tunnelLampPositions.push(lz);
    const battenY = eaveHeight + R - 0.65;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 0.42), fixtureHousingMat);
    housing.position.set(0, battenY + 0.08, lz);
    group.add(housing);
    for (const tz of [-0.1, 0.1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.09, 0.12), tubeMat);
      lamp.position.set(0, battenY, lz + tz);
      group.add(lamp);
    }
    // Downward soft laboratory light cone (zero shadow cost!)
    const coneH = Math.max(4.5, battenY - 0.4);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 5.2, coneH, 16, 1, true), coneMat);
    cone.position.set(0, battenY - coneH / 2, lz);
    group.add(cone);

    // Bright cool-white floor bounce pool so scooters/player/floor gleam even on Low/mobile!
    const bounce = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 9.5), poolMat);
    bounce.rotation.x = -Math.PI / 2;
    bounce.position.set(0, 0.16, lz);
    group.add(bounce);
  }

  // Real cool-white PointLights inside Gate 2 tunnel (auto-managed by dynamic light pool in main.js!)
  const tunnelLights = [];
  for (const lz of [-L * 0.25, -L * 0.72]) {
    const pl = new THREE.PointLight(0xeef6ff, 14, 34, 1.45);
    pl.position.set(0, eaveHeight + R * 0.62, lz);
    group.add(pl);
    tunnelLights.push(pl);
  }

  // Subtle side-entrance rim pool right at the gate threshold so approaching vehicles/signs read cleanly
  const entryPool = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), poolMat);
  entryPool.rotation.x = -Math.PI / 2;
  entryPool.position.set(0, 0.155, 1.8);
  group.add(entryPool);

  // Real-life Gate 2 Interior: Yellow queue barrier lanes, 3 stainless tripod turnstiles,
  // chrome stanchion, twin-bay wooden cabinet, dual drain grates & potted entry ficus plants!
  const yPostMat = new THREE.MeshStandardMaterial({ color: 0xd4a428, roughness: 0.55, metalness: 0.25 });
  const greyBarMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.4, metalness: 0.65 });
  const turnBlueMat = new THREE.MeshStandardMaterial({ color: 0xbde0f2, roughness: 0.35, metalness: 0.15 });
  const woodCabMat = new THREE.MeshStandardMaterial({ color: 0x8a5b35, roughness: 0.78 });

  // 4 parallel yellow queue barrier rail lines (leaves wide open central corridor -2.2 .. +1.2!)
  for (const laneX of [-5.8, -3.4, 1.5, 3.8]) {
    const startZ = -6.0;
    const endZ = -L + 4.0;
    const len = Math.abs(endZ - startZ);
    const midZ = (startZ + endZ) * 0.5;
    for (const ry of [0.55, 0.92]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 6), greyBarMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(laneX, ry, midZ);
      group.add(rail);
    }
    for (let pz = startZ; pz >= endZ; pz -= 3.2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 1.05, 7), yPostMat);
      post.position.set(laneX, 0.52, pz);
      group.add(post);
    }
  }

  // Twin-bay wooden ID/display cabinet shelf along center-right yellow rail
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 2.8), woodCabMat);
  cab.position.set(1.82, 0.66, -11.0);
  group.add(cab);

  // 3 stainless-steel & light-blue tripod ID turnstile gates + chrome belt stanchion
  for (let i = 0; i < 3; i++) {
    const tx = 3.2 + i * 1.55;
    const tz = -5.2;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.02, 1.15), turnBlueMat);
    body.position.set(tx, 0.51, tz);
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 1.2), greyBarMat);
    topCap.position.set(tx, 1.06, tz);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.62, 6), greyBarMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(tx - 0.35, 0.84, tz + 0.18);
    group.add(body, topCap, arm);
  }
  const stanchionBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 12), greyBarMat);
  stanchionBase.position.set(2.55, 0.15, -3.5);
  const stanchionPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.92, 8), greyBarMat);
  stanchionPost.position.set(2.55, 0.61, -3.5);
  group.add(stanchionBase, stanchionPost);

  // Exterior dual iron storm-drainage grate strips + flanking lush potted ficus plants
  const g2DrainTex = createDrainGrateTexture(14, 1);
  const g2DrainMat = new THREE.MeshStandardMaterial({ map: g2DrainTex, roughness: 0.62, metalness: 0.45 });
  for (const dz of [1.8, 3.0]) {
    const grate = new THREE.Mesh(new THREE.PlaneGeometry(R * 2 - 1.2, 0.52), g2DrainMat);
    grate.rotation.x = -Math.PI / 2;
    grate.position.set(0, 0.152, dz);
    group.add(grate);
  }
  const g2PotMat = new THREE.MeshStandardMaterial({ color: 0xb65d3d, roughness: 0.84 });
  const g2LeafMat = new THREE.MeshStandardMaterial({
    map: createLeafCanopyTexture('#2e6f2b', '#448a34', '#63a33f', '#1c441c', 777),
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  for (const [px, pz, sc] of [
    [-6.6, 2.2, 1.05], [-5.3, 1.6, 0.92], [-7.6, 3.2, 0.95],
    [5.3, 1.6, 0.96], [6.6, 2.4, 1.1], [7.6, 3.4, 0.92],
  ]) {
    const p = createPottedArecaPlant(g2PotMat, g2LeafMat, sc);
    p.position.set(px, 0.14, pz);
    group.add(p);
  }

  const scooterColors = [0x475569, 0xe2e8f0, 0x991b1b, 0x1e3a8a];
  scooterColors.forEach((col, i) => {
    const sc = createScooter(col);
    sc.position.set(-(R * 0.65) + i * 1.45, 0, 4.9);
    sc.rotation.y = 0.25 - i * 0.1;
    group.add(sc);
  });

  const auto = createAutoRickshaw();
  auto.position.set(R * 0.72, 0, 5.2);
  auto.rotation.y = -0.95;
  group.add(auto);
  colliderBoxes.push({ cx: R * 0.68, cz: 2.4, hw: 1.2, hd: 1.35 });

  // Batch only static meshes while keeping PointLights & glow materials live!
  batchGroupMeshes(group);

  function updateLighting(nightFactor = 0.5) {
    const nf = Math.max(0.25, Math.min(1.4, nightFactor));
    tubeMat.emissiveIntensity = 1.0 + nf * 1.45;
    poolMat.opacity = 0.04 + nf * 0.13;
    coneMat.opacity = 0.02 + nf * 0.06;
    sideWallMat.emissiveIntensity = 0.04 + nf * 0.13;
    metalMat.emissiveIntensity = 0.02 + nf * 0.085;
    floorMat.emissiveIntensity = 0.03 + nf * 0.095;
    topBannerMat.emissiveIntensity = 0.12 + nf * 0.4;
    yellowBannerMat.emissiveIntensity = 0.12 + nf * 0.4;
    for (const pl of tunnelLights) {
      pl.intensity = 4.5 + nf * 9.5;
    }
  }
  updateLighting(0.5);

  return { group, colliderBoxes, leftWallX, rightWallX, tunnelRadius: R, tunnelLength: L, updateLighting };
}
