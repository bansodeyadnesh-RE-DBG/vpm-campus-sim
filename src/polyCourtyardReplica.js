import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function seededRng(seed = 101) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Rich painted botanical leaf-cluster texture so foliage puffs read like real dense
 * tropical almond / neem leaves instead of smooth plastic cushions!
 */
const _leafTexCache = new Map();

export function createLeafCanopyTexture(baseHex, midHex, tipHex, darkHex, seed = 42) {
  const key = `${baseHex}|${midHex}|${tipHex}|${darkHex}|${seed}`;
  if (_leafTexCache.has(key)) return _leafTexCache.get(key);
  const { canvas, ctx } = makeCanvas(256, 256);
  const rng = seededRng(seed);

  ctx.fillStyle = darkHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle shadowed leaf bed
  const palette = [darkHex, baseHex, baseHex, midHex, midHex, tipHex];
  for (let i = 0; i < 640; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rx = 4 + rng() * 10;
    const ry = 2.4 + rng() * 5.2;
    const ang = rng() * Math.PI * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tiny sunlit midrib catchlight on upper leaves
    if (i % 5 === 0) {
      ctx.strokeStyle = 'rgba(255,255,215,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.7, 0);
      ctx.lineTo(rx * 0.7, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Soft interior micro-occlusion dots between leaves
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = 'rgba(10, 22, 12, 0.32)';
    ctx.beginPath();
    ctx.arc(rng() * 256, rng() * 256, 1.5 + rng() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  _leafTexCache.set(key, tex);
  return tex;
}

/**
 * Deterministic bumpy organic cluster geometry (perturbed normals + leaf-tuft silhouette)
 * shared across all shade trees and border shrubs for zero extra draw memory.
 */
export function createOrganicLeafPuffGeo(seed = 13, detail = 2) {
  const geo = new THREE.IcosahedronGeometry(1.0, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      0.82 +
      0.16 * Math.sin(x * 4.7 + y * 3.1 + seed) +
      0.13 * Math.cos(z * 5.3 - x * 2.9 + seed * 1.7) +
      0.09 * Math.sin(y * 7.2 + z * 4.1 - seed * 0.6);
    pos.setXYZ(i, x * n, y * n, z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createCoolFloodPoolTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
  grad.addColorStop(0, 'rgba(220, 238, 255, 0.56)');
  grad.addColorStop(0.38, 'rgba(186, 218, 255, 0.28)');
  grad.addColorStop(0.75, 'rgba(140, 185, 240, 0.08)');
  grad.addColorStop(1, 'rgba(140, 185, 240, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBasketballCourtTexture() {
  const { canvas, ctx } = makeCanvas(1024, 1024);

  // Outer sage-mint green acrylic apron (exact VPM court border)
  ctx.fillStyle = '#89b098';
  ctx.fillRect(0, 0, 1024, 1024);

  const rng = seededRng(202604);
  for (let i = 0; i < 14000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.038)' : 'rgba(20,38,32,0.04)';
    ctx.fillRect(rng() * 1024, rng() * 1024, 2, 2);
  }

  // Inner slate-blue playing court rectangle
  const padX = 112;
  const padY = 82;
  const cw = 1024 - padX * 2;
  const ch = 1024 - padY * 2;

  const courtGrad = ctx.createLinearGradient(0, padY, 0, padY + ch);
  courtGrad.addColorStop(0, '#5f8bbd');
  courtGrad.addColorStop(0.45, '#527eb3');
  courtGrad.addColorStop(1, '#3d6b9e');
  ctx.fillStyle = courtGrad;
  ctx.fillRect(padX, padY, cw, ch);

  for (const cy of [padY + 120, padY + ch - 120]) {
    const rad = ctx.createRadialGradient(512, cy, 12, 512, cy, 190);
    rad.addColorStop(0, 'rgba(255,255,255,0.08)');
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(padX, padY, cw, ch);
  }

  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(15,35,62,0.032)';
    ctx.fillRect(padX + rng() * cw, padY + rng() * ch, 2, 2);
  }

  const midY = padY + ch * 0.5;
  ctx.strokeStyle = '#f2f5f8';
  ctx.lineWidth = 7;
  ctx.strokeRect(padX, padY, cw, ch);

  ctx.beginPath();
  ctx.moveTo(padX, midY);
  ctx.lineTo(padX + cw, midY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(512, midY, 82, 0, Math.PI * 2);
  ctx.stroke();

  const keyW = 240;
  const keyH = 190;
  const ftR = 82;
  const tpR = 308;

  for (const isTop of [true, false]) {
    const baseY = isTop ? padY : padY + ch;
    const dir = isTop ? 1 : -1;
    const keyY = isTop ? baseY : baseY - keyH;
    const ftY = baseY + dir * keyH;
    const hoopY = baseY + dir * 56;

    ctx.fillStyle = isTop ? 'rgba(42, 77, 122, 0.38)' : 'rgba(34, 65, 106, 0.44)';
    ctx.fillRect(512 - keyW * 0.5, keyY, keyW, keyH);

    ctx.strokeStyle = '#f2f5f8';
    ctx.lineWidth = 6;
    ctx.strokeRect(512 - keyW * 0.5, keyY, keyW, keyH);

    for (const d of [58, 92, 126, 158]) {
      const ty = baseY + dir * d;
      ctx.beginPath();
      ctx.moveTo(512 - keyW * 0.5 - 12, ty);
      ctx.lineTo(512 - keyW * 0.5, ty);
      ctx.moveTo(512 + keyW * 0.5, ty);
      ctx.lineTo(512 + keyW * 0.5 + 12, ty);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(512, ftY, ftR, isTop ? 0 : Math.PI, isTop ? Math.PI : Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([14, 14]);
    ctx.beginPath();
    ctx.arc(512, ftY, ftR, isTop ? Math.PI : 0, isTop ? Math.PI * 2 : Math.PI);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(512 - tpR, baseY);
    ctx.lineTo(512 - tpR, hoopY);
    ctx.arc(512, hoopY, tpR, Math.PI, 0, !isTop);
    ctx.lineTo(512 + tpR, baseY);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(512, hoopY, 54, isTop ? 0 : Math.PI, isTop ? Math.PI : Math.PI * 2);
    ctx.stroke();
  }

  // Secondary warm golden-yellow markings (matches real photo multi-sport court lines!)
  ctx.strokeStyle = 'rgba(242, 198, 92, 0.88)';
  ctx.lineWidth = 4;
  ctx.strokeRect(padX + 42, padY + 42, cw - 84, ch - 84);
  ctx.beginPath();
  ctx.arc(512, midY, 52, 0, Math.PI * 2);
  ctx.stroke();
  for (const isTop of [true, false]) {
    const baseY = isTop ? padY + 42 : padY + ch - 42;
    const dir = isTop ? 1 : -1;
    const ftY = baseY + dir * 145;
    ctx.strokeRect(512 - 90, isTop ? baseY : baseY - 145, 180, 145);
    ctx.beginPath();
    ctx.arc(512, ftY, 58, isTop ? 0 : Math.PI, isTop ? Math.PI : Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(240, 248, 242, 0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, 984, 984);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createSandyGroundTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#c8a572';
  ctx.fillRect(0, 0, 512, 512);

  const rng = seededRng(7711);
  for (let i = 0; i < 48; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 34 + rng() * 78;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    const warm = i % 2 === 0;
    grad.addColorStop(0, warm ? 'rgba(222, 190, 134, 0.22)' : 'rgba(156, 120, 74, 0.20)');
    grad.addColorStop(1, 'rgba(200, 165, 114, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 9500; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const pick = i % 11;
    if (pick === 0) ctx.fillStyle = 'rgba(110, 78, 46, 0.36)';
    else if (pick < 4) ctx.fillStyle = 'rgba(244, 224, 182, 0.22)';
    else if (pick === 5) ctx.fillStyle = 'rgba(148, 88, 52, 0.28)';
    else ctx.fillStyle = 'rgba(138, 106, 66, 0.16)';
    const sz = pick === 0 ? 3 : pick === 5 ? 4 : 2;
    ctx.fillRect(x, y, sz, sz === 4 ? 2 : sz);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.11, 0.11);
  tex.anisotropy = 4;
  return tex;
}

function createChainLinkTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  // Fine dark green-black diamond wire mesh so the blue court shines clearly through!
  ctx.strokeStyle = 'rgba(22, 46, 36, 0.58)';
  ctx.lineWidth = 2;
  const step = 16;
  ctx.beginPath();
  for (let i = -128; i <= 256; i += step) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(195, 220, 205, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -128; i <= 256; i += step) {
    ctx.moveTo(i + 1, 0);
    ctx.lineTo(i + 129, 128);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.2);
  return tex;
}

function createBackboardTexture() {
  const { canvas, ctx } = makeCanvas(256, 160);
  ctx.fillStyle = 'rgba(232, 244, 252, 0.42)';
  ctx.fillRect(0, 0, 256, 160);

  const sheen = ctx.createLinearGradient(0, 0, 256, 160);
  sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(1, 'rgba(180,215,240,0.2)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 160);

  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 244, 148);
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 7;
  ctx.strokeRect(92, 66, 72, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHoopNetTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let i = -128; i <= 256; i += 22) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
  }
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 1.2);
  return tex;
}

function createNoParkingSignTexture() {
  const { canvas, ctx } = makeCanvas(256, 96);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 31px system-ui, sans-serif';
  ctx.fillText('NO PARKING', 128, 34);

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(46, 58, 164, 14);
  ctx.beginPath();
  ctx.moveTo(22, 65);
  ctx.lineTo(52, 50);
  ctx.lineTo(52, 80);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(234, 65);
  ctx.lineTo(204, 50);
  ctx.lineTo(204, 80);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGreenSignTexture() {
  const { canvas, ctx } = makeCanvas(160, 120);
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 160, 120);
  ctx.strokeStyle = '#f0fdf4';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 144, 104);
  ctx.fillStyle = '#f0fdf4';
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('KEEP', 80, 48);
  ctx.fillText('CLEAN', 80, 78);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCorrugatedRoofTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#38404b';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 12) {
    ctx.fillStyle = '#262c34';
    ctx.fillRect(x, 0, 4, 256);
    ctx.fillStyle = 'rgba(205, 220, 236, 0.16)';
    ctx.fillRect(x + 4, 0, 3, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 2);
  return tex;
}

function createConcreteSlabApronTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#c5bfb4';
  ctx.fillRect(0, 0, 512, 512);
  const rng = seededRng(909);
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,242,0.06)' : 'rgba(92,86,78,0.05)';
    ctx.fillRect(rng() * 512, rng() * 512, 3, 2);
  }
  ctx.strokeStyle = 'rgba(80, 76, 70, 0.34)';
  ctx.lineWidth = 3;
  for (let k = 0; k <= 512; k += 128) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k, 512);
    ctx.moveTo(0, k);
    ctx.lineTo(512, k);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.11, 0.11);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Multi-canopy organic shade tree using dense leaf-painted textures + bumped multi-tuft
 * crowns clustered around forked branching trunks.
 */
export function buildOrganicShadeTree({
  height = 10.5,
  spread = 5.4,
  trunks = 2,
  leanX = 0,
  leanZ = 0,
  barkMat,
  foliageMats,
  puffGeo,
  seed = 1,
}) {
  const rng = seededRng(seed);
  const g = new THREE.Group();

  // Subtle root buttresses hugging the earth
  for (let r = 0; r < 4; r++) {
    const ang = (r / 4) * Math.PI * 2 + rng() * 0.45;
    const root = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.24, 1.05, 6),
      barkMat
    );
    root.position.set(Math.cos(ang) * 0.24, 0.2, Math.sin(ang) * 0.24);
    root.rotation.z = -Math.cos(ang) * 0.62;
    root.rotation.x = Math.sin(ang) * 0.62;
    g.add(root);
  }

  const branchTips = [];

  for (let t = 0; t < trunks; t++) {
    const baseOffX = trunks === 1 ? 0 : (t - (trunks - 1) * 0.5) * 0.28;
    const baseOffZ = (rng() - 0.5) * 0.18;
    const trunkH = height * (0.46 + rng() * 0.1);
    const tx = baseOffX + leanX * 0.55 + (t - (trunks - 1) * 0.5) * 0.92;
    const tz = baseOffZ + leanZ * 0.55 + (rng() - 0.5) * 0.85;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(baseOffX, 0, baseOffZ),
      new THREE.Vector3(baseOffX + tx * 0.42, trunkH * 0.48, baseOffZ + tz * 0.42),
      new THREE.Vector3(tx, trunkH, tz),
    ]);
    const mainR = trunks === 1 ? 0.29 : 0.21;
    const mainGeo = new THREE.TubeGeometry(curve, 6, mainR, 7, false);
    const pos = mainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const yFrac = Math.max(0, Math.min(1, pos.getY(i) / trunkH));
      const cPt = curve.getPoint(yFrac);
      const scale = 1.0 - yFrac * 0.45;
      pos.setX(i, cPt.x + (pos.getX(i) - cPt.x) * scale);
      pos.setZ(i, cPt.z + (pos.getZ(i) - cPt.z) * scale);
    }
    mainGeo.computeVertexNormals();
    const trunkMesh = new THREE.Mesh(mainGeo, barkMat);
    trunkMesh.castShadow = true;
    g.add(trunkMesh);

    const limbCount = trunks === 1 ? 5 : 4;
    for (let b = 0; b < limbCount; b++) {
      const ang = (b / limbCount) * Math.PI * 2 + rng() * 0.65 + t * 1.1;
      const limbR = spread * (0.38 + rng() * 0.4);
      const limbEndY = trunkH + height * (0.2 + rng() * 0.26);
      const ex = tx + Math.cos(ang) * limbR + leanX * 0.42;
      const ez = tz + Math.sin(ang) * limbR + leanZ * 0.42;
      const limbCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tx, trunkH * (0.76 + rng() * 0.2), tz),
        new THREE.Vector3((tx + ex) * 0.5, (trunkH + limbEndY) * 0.54, (tz + ez) * 0.5),
        new THREE.Vector3(ex, limbEndY, ez),
      ]);
      const limb = new THREE.Mesh(new THREE.TubeGeometry(limbCurve, 4, 0.08, 5, false), barkMat);
      g.add(limb);
      branchTips.push({ x: ex, y: limbEndY, z: ez });
    }
    branchTips.push({ x: tx + leanX * 0.25, y: height * (0.85 + rng() * 0.14), z: tz + leanZ * 0.25 });
  }

  // Dense multi-tuft irregular foliage puffs clustered organically at each branch tip
  const puffScale = spread / 5.4;
  for (const tip of branchTips) {
    const subCount = 4 + (rng() > 0.4 ? 1 : 0);
    for (let k = 0; k < subCount; k++) {
      const mat = foliageMats[Math.floor(rng() * foliageMats.length)];
      const m = new THREE.Mesh(puffGeo, mat);
      const s = (0.78 + rng() * 0.62) * puffScale;
      m.scale.set(
        s * (0.9 + rng() * 0.35),
        s * (0.62 + rng() * 0.34),
        s * (0.9 + rng() * 0.35)
      );
      m.position.set(
        tip.x + (rng() - 0.5) * 1.95 * puffScale,
        tip.y + (rng() - 0.42) * 1.25 * (height / 10.5),
        tip.z + (rng() - 0.5) * 1.95 * puffScale
      );
      m.rotation.set(rng() * Math.PI, rng() * Math.PI * 2, rng() * Math.PI);
      m.castShadow = false;
      m.receiveShadow = true;
      g.add(m);
    }
  }

  return g;
}

export function buildCoconutPalm({ height = 24.5, leanX = 1.6, leanZ = -0.8, barkMat, frondMat, seed = 1 }) {
  const rng = seededRng(seed);
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.25, height * 0.36, leanZ * 0.25),
    new THREE.Vector3(leanX * 0.65, height * 0.72, leanZ * 0.65),
    new THREE.Vector3(leanX, height, leanZ),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 12, 0.27, 7, false);
  const pos = trunkGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / height));
    const cPt = curve.getPoint(t);
    const scale = 1.2 - t * 0.48;
    pos.setX(i, cPt.x + (pos.getX(i) - cPt.x) * scale);
    pos.setZ(i, cPt.z + (pos.getZ(i) - cPt.z) * scale);
  }
  trunkGeo.computeVertexNormals();
  g.add(new THREE.Mesh(trunkGeo, barkMat));

  // Lush fuller arching coconut fronds rising gracefully behind rooftop shed
  const top = new THREE.Vector3(leanX, height, leanZ);
  const frondGeo = new THREE.ConeGeometry(0.95, 5.6, 5, 4);
  frondGeo.scale(1.0, 1.0, 0.14);
  frondGeo.translate(0, 2.8, 0);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const y = fPos.getY(i);
    const f = y / 5.6;
    fPos.setZ(i, fPos.getZ(i) - f * f * 2.35);
  }
  frondGeo.computeVertexNormals();

  for (let i = 0; i < 14; i++) {
    const f = new THREE.Mesh(frondGeo, frondMat);
    f.position.copy(top);
    f.rotation.y = (i / 14) * Math.PI * 2 + rng() * 0.22;
    f.rotation.x = 0.62 + (i % 3) * 0.24;
    g.add(f);
  }
  return g;
}

function buildTerracottaPot({ potMat, soilMat, leafMats, puffGeo, flowerMat, scale = 1, variant = 0 }) {
  const g = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.24, 0.34),
    new THREE.Vector2(0.27, 0.36),
    new THREE.Vector2(0.27, 0.42),
    new THREE.Vector2(0.22, 0.42),
    new THREE.Vector2(0.21, 0.34),
  ];
  const pot = new THREE.Mesh(new THREE.LatheGeometry(profile, 10), potMat);
  g.add(pot);

  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.21, 10), soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.37;
  g.add(soil);

  const rng = seededRng(17 + variant * 31);
  const stemCount = variant % 3 === 0 ? 6 : 5;
  for (let i = 0; i < stemCount; i++) {
    const ang = (i / stemCount) * Math.PI * 2 + rng() * 0.45;
    const h = 0.28 + rng() * (variant % 4 === 1 ? 0.56 : 0.28);
    const lMat = leafMats[Math.floor(rng() * leafMats.length)];
    const cluster = new THREE.Mesh(puffGeo, lMat);
    const s = 0.14 + rng() * 0.07;
    cluster.scale.set(s * 1.15, s * 1.0, s * 0.95);
    cluster.position.set(
      Math.cos(ang) * (0.09 + rng() * 0.08),
      0.38 + h * 0.65,
      Math.sin(ang) * (0.09 + rng() * 0.08)
    );
    cluster.rotation.set(rng() * 1.2, rng() * 3, rng() * 1.2);
    g.add(cluster);

    if (variant % 3 === 2 && flowerMat && i < 2) {
      const bloom = new THREE.Mesh(puffGeo, flowerMat);
      bloom.scale.setScalar(0.058);
      bloom.position.set(cluster.position.x, cluster.position.y + 0.12, cluster.position.z);
      g.add(bloom);
    }
  }

  g.scale.setScalar(scale);
  return g;
}

function buildNoParkingStand({ steelMat, signMat }) {
  const g = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.06, 6);
  for (const sx of [-0.46, 0.46]) {
    const front = new THREE.Mesh(legGeo, steelMat);
    front.position.set(sx, 0.5, 0.2);
    front.rotation.x = -0.34;
    const back = new THREE.Mesh(legGeo, steelMat);
    back.position.set(sx, 0.5, -0.2);
    back.rotation.x = 0.34;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.72), steelMat);
    foot.position.set(sx, 0.015, 0);
    g.add(front, back, foot);
  }
  const crossTop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.98, 6), steelMat);
  crossTop.rotation.z = Math.PI / 2;
  crossTop.position.set(0, 0.98, 0);
  const crossLow = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.98, 6), steelMat);
  crossLow.rotation.z = Math.PI / 2;
  crossLow.position.set(0, 0.26, 0.26);
  g.add(crossTop, crossLow);

  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.04), signMat);
  signBoard.position.set(0, 0.88, 0.06);
  g.add(signBoard);
  return g;
}

function buildBasketballHoop({ maroonMat, darkSteelMat, backboardMat, rimMat, netMat }) {
  const g = new THREE.Group();

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.75), darkSteelMat);
  plate.position.y = 0.07;
  g.add(plate);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.1, 0),
    new THREE.Vector3(0, 2.25, 0),
    new THREE.Vector3(0, 3.15, 0.35),
    new THREE.Vector3(0, 3.55, 1.05),
    new THREE.Vector3(0, 3.5, 1.55),
  ]);
  const pole = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.095, 10, false), maroonMat);
  pole.castShadow = true;
  g.add(pole);

  for (const sx of [-0.45, 0.45]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 6), darkSteelMat);
    strut.position.set(sx * 0.55, 3.48, 1.48);
    strut.rotation.x = Math.PI / 2 - 0.12;
    strut.rotation.z = sx > 0 ? -0.36 : 0.36;
    g.add(strut);
  }

  const board = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.18, 0.06), backboardMat);
  board.position.set(0, 3.52, 1.72);
  g.add(board);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 8, 20), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 3.06, 2.02);
  g.add(rim);

  const net = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.13, 0.44, 14, 1, true), netMat);
  net.position.set(0, 2.83, 2.02);
  g.add(net);

  return g;
}

/**
 * Exact replica of the real-life VPM Jnanadweepa Campus courtyard between Polytechnic
 * (`way/234978229`) and `way/352965466` (front wing of BRIMS complex):
 * - Blue & sage-mint green Basketball Court (`way/969607266`) with maroon hoops, fence, cool floodlights
 * - 4 red-and-white NO PARKING A-frame stands linked by drooping white safety ropes
 * - Warm golden-tan sandy ground + textured multi-canopy Badam / Neem / Rain shade trees
 * - Polytechnic -> BRIMS driveway (`way/1083010376`) terracotta pots, iron rail fence, blue tarp, parked bike
 * - `way/352965466` north rooftop sloped corrugated steel canopy shed + 6 tall coconut palms behind it
 */
export function createPolyCourtyardReplica({ createScooter, brimsHeight = 14.0 }) {
  const group = new THREE.Group();
  const colliders = [];
  const courtColliders = [];
  const poolMeshes = [];

  // Shared organic puff geometry (zero smooth plastic spheres!)
  const puffGeo = createOrganicLeafPuffGeo(19, 1);

  const courtMat = new THREE.MeshStandardMaterial({
    map: createBasketballCourtTexture(),
    roughness: 0.72,
    metalness: 0.02,
  });
  const courtCurbMat = new THREE.MeshStandardMaterial({ color: 0x9aa39e, roughness: 0.88 });
  const sandyMat = new THREE.MeshStandardMaterial({
    map: createSandyGroundTexture(),
    roughness: 0.96,
    metalness: 0.0,
  });
  const apronMat = new THREE.MeshStandardMaterial({
    map: createConcreteSlabApronTexture(),
    roughness: 0.88,
  });
  const chainLinkMat = new THREE.MeshStandardMaterial({
    map: createChainLinkTexture(),
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.35,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e252b,
    roughness: 0.55,
    metalness: 0.62,
  });
  const maroonMat = new THREE.MeshStandardMaterial({
    color: 0x8b2635,
    roughness: 0.42,
    metalness: 0.38,
  });
  const backboardMat = new THREE.MeshStandardMaterial({
    map: createBackboardTexture(),
    transparent: true,
    opacity: 0.92,
    roughness: 0.16,
    metalness: 0.12,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.38,
    metalness: 0.55,
  });
  const netMat = new THREE.MeshStandardMaterial({
    map: createHoopNetTexture(),
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.88,
  });
  const floodHeadMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.1,
    roughness: 0.3,
  });
  const coolFloodPoolMat = new THREE.MeshBasicMaterial({
    map: createCoolFloodPoolTexture(),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const noParkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.55,
    metalness: 0.55,
  });
  const noParkSignMat = new THREE.MeshStandardMaterial({
    map: createNoParkingSignTexture(),
    roughness: 0.55,
  });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xe8eaed, roughness: 0.88 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3b30, roughness: 0.97 });
  const barkLightMat = new THREE.MeshStandardMaterial({ color: 0x5d4c3e, roughness: 0.96 });

  // Matte leaf-textured canopy materials (natural monsoon-India palette, zero plastic gloss!)
  const badamFoliage = [
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#335728', '#466f2f', '#5c8438', '#1d3618', 11),
      roughness: 0.96,
      metalness: 0.0,
    }),
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#3f682d', '#587d34', '#72943b', '#26421d', 23),
      roughness: 0.96,
      metalness: 0.0,
    }),
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#4f7432', '#6a8b3a', '#87a144', '#2e491f', 37),
      roughness: 0.95,
      metalness: 0.0,
    }),
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#6c422c', '#855134', '#9e623f', '#422618', 51),
      roughness: 0.96,
      metalness: 0.0,
    }),
  ];
  const neemFoliage = [
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#315b29', '#457632', '#5f8f3e', '#1c3818', 63),
      roughness: 0.96,
      metalness: 0.0,
    }),
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#406d30', '#5b8a3b', '#76a447', '#25431c', 79),
      roughness: 0.95,
      metalness: 0.0,
    }),
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#537e35', '#709841', '#8baf50', '#314d20', 97),
      roughness: 0.95,
      metalness: 0.0,
    }),
  ];
  const shrubFoliage = [
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#2a5628', '#3c7132', '#548b3b', '#173317', 113),
      roughness: 0.96,
    }),
    new THREE.MeshStandardMaterial({
      map: createLeafCanopyTexture('#376a2e', '#4d8237', '#669841', '#1f3e1b', 129),
      roughness: 0.96,
    }),
  ];
  const palmFrondMat = new THREE.MeshStandardMaterial({
    map: createLeafCanopyTexture('#29592b', '#387035', '#4c843c', '#183719', 149),
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb65d3d, roughness: 0.82 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3d2e23, roughness: 0.96 });
  const flowerPinkMat = new THREE.MeshStandardMaterial({ color: 0xd44b70, roughness: 0.82 });
  const flowerOrangeMat = new THREE.MeshStandardMaterial({ color: 0xe07a28, roughness: 0.82 });
  const tarpMat = new THREE.MeshStandardMaterial({
    color: 0x1d5fd6,
    roughness: 0.56,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const shedRoofMat = new THREE.MeshStandardMaterial({
    map: createCorrugatedRoofTexture(),
    roughness: 0.62,
    metalness: 0.45,
    side: THREE.DoubleSide,
  });
  const shedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x262d36,
    roughness: 0.55,
    metalness: 0.6,
  });

  // =========================================================================
  // 1. BLUE & GREEN BASKETBALL COURT (`way/969607266`)
  // =========================================================================
  const courtCX = 37.22;
  const courtCZ = 9.77;
  const courtW = 20.8;
  const courtL = 28.4;
  const courtYaw = Math.atan2(-0.3739, 0.9275); // -0.3832 rad

  const courtRoot = new THREE.Group();
  courtRoot.position.set(courtCX, 0, courtCZ);
  courtRoot.rotation.y = courtYaw;
  group.add(courtRoot);

  const courtSlab = new THREE.Mesh(
    new THREE.BoxGeometry(courtW, 0.052, courtL),
    [courtCurbMat, courtCurbMat, courtMat, courtCurbMat, courtCurbMat, courtCurbMat]
  );
  courtSlab.position.y = 0.026;
  courtSlab.receiveShadow = true;
  courtRoot.add(courtSlab);

  const northHoop = buildBasketballHoop({ maroonMat, darkSteelMat, backboardMat, rimMat, netMat });
  northHoop.position.set(0, 0.05, -courtL * 0.5 + 1.05);
  courtRoot.add(northHoop);

  const southHoop = buildBasketballHoop({ maroonMat, darkSteelMat, backboardMat, rimMat, netMat });
  southHoop.position.set(0, 0.05, courtL * 0.5 - 1.05);
  southHoop.rotation.y = Math.PI;
  courtRoot.add(southHoop);

  const fenceH = 2.85;
  const halfW = courtW * 0.5 - 0.12;
  const halfL = courtL * 0.5 - 0.12;

  function addFenceSpan(x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.3) return;
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const rotY = Math.atan2(dx, dz);

    const meshGeo = new THREE.PlaneGeometry(len, fenceH - 0.14);
    const uv = meshGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, uv.getX(i) * (len / 2.2));
      uv.setY(i, uv.getY(i) * ((fenceH - 0.14) / 2.2));
    }
    const wire = new THREE.Mesh(meshGeo, chainLinkMat);
    wire.position.set(midX, 0.05 + (fenceH - 0.14) * 0.5, midZ);
    wire.rotation.y = rotY + Math.PI * 0.5;
    courtRoot.add(wire);

    for (const ry of [0.14, fenceH - 0.02]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 6), darkSteelMat);
      rail.position.set(midX, ry, midZ);
      rail.rotation.x = Math.PI / 2;
      rail.rotation.z = -rotY;
      courtRoot.add(rail);
    }

    const posts = Math.max(2, Math.round(len / 3.4) + 1);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, fenceH + 0.08, 7), darkSteelMat);
      post.position.set(x1 + dx * t, fenceH * 0.5, z1 + dz * t);
      courtRoot.add(post);
    }

    courtColliders.push({
      cx: midX,
      cz: midZ,
      hw: Math.abs(dx) * 0.5 + 0.16,
      hd: Math.abs(dz) * 0.5 + 0.16,
    });
  }

  addFenceSpan(-halfW, -halfL, halfW, -halfL);
  addFenceSpan(-halfW, halfL, halfW, halfL);
  addFenceSpan(-halfW, -halfL, -halfW, -2.0);
  addFenceSpan(-halfW, 2.0, -halfW, halfL);
  addFenceSpan(halfW, -halfL, halfW, -2.0);
  addFenceSpan(halfW, 2.0, halfW, halfL);

  const floodPositions = [
    [-halfW + 1.0, -halfL - 0.55],
    [halfW - 1.0, -halfL - 0.55],
    [-halfW - 0.55, halfL - 3.2],
    [halfW + 0.55, halfL - 3.2],
  ];
  for (const [fx, fz] of floodPositions) {
    const poleH = 6.2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, poleH, 8), darkSteelMat);
    pole.position.set(fx, poleH * 0.5, fz);
    courtRoot.add(pole);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.12), darkSteelMat);
    bar.position.set(fx, poleH - 0.15, fz);
    courtRoot.add(bar);

    for (const lx of [-0.26, 0.26]) {
      const head = new THREE.Group();
      head.position.set(fx + lx, poleH - 0.26, fz + (fz < 0 ? 0.08 : -0.08));
      head.rotation.y = fz < 0 ? 0 : Math.PI;
      head.rotation.x = 0.42;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.14), darkSteelMat);
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.18), floodHeadMat);
      lens.position.z = 0.075;
      head.add(housing, lens);
      courtRoot.add(head);
    }

    const pool = new THREE.Mesh(new THREE.PlaneGeometry(19.5, 19.5), coolFloodPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(fx, 0.082, fz + (fz < 0 ? 7.0 : -7.0));
    pool.visible = false;
    pool.userData.noBatch = true;
    courtRoot.add(pool);
    poolMeshes.push(pool);
  }

  // Lush low textured shrub row along North (-Z) fence edge + 3 terracotta pots
  const shrubRng = seededRng(5502);
  for (let i = 0; i < 15; i++) {
    const sx = -halfW + 0.75 + (i / 14) * (courtW - 1.9);
    const sz = -halfL - 0.72;
    for (let k = 0; k < 3; k++) {
      const mat = shrubFoliage[(i + k) % shrubFoliage.length];
      const puff = new THREE.Mesh(puffGeo, mat);
      const r = 0.42 + shrubRng() * 0.18;
      puff.position.set(sx + (shrubRng() - 0.5) * 0.45, 0.36 + shrubRng() * 0.18, sz + (shrubRng() - 0.5) * 0.28);
      puff.scale.set(r * 1.15, r * 0.78, r * 0.9);
      puff.rotation.set(shrubRng() * 2, shrubRng() * 6, shrubRng() * 2);
      courtRoot.add(puff);
    }
  }
  for (const px of [-halfW + 2.8, 0.2, halfW - 3.6]) {
    const pot = buildTerracottaPot({
      potMat,
      soilMat,
      leafMats: neemFoliage,
      puffGeo,
      flowerMat: flowerPinkMat,
      scale: 0.9,
      variant: Math.abs(Math.round(px)),
    });
    pot.position.set(px, 0.02, -halfL - 1.05);
    courtRoot.add(pot);
  }

  const youngSapling = buildOrganicShadeTree({
    height: 2.9,
    spread: 1.45,
    trunks: 1,
    barkMat: barkLightMat,
    foliageMats: neemFoliage,
    puffGeo,
    seed: 91,
  });
  youngSapling.position.set(-halfW + 5.2, 0.02, -halfL - 0.85);
  courtRoot.add(youngSapling);

  // =========================================================================
  // 2. WARM GOLDEN-TAN SANDY GROUND + CONCRETE APRON + NO PARKING STANDS
  // =========================================================================
  // Flush right along way/352965466 north wall (14.49, 19.41) -> (-10.23, 10.45)
  const sandyPts = [
    [-3.1, -18.0],
    [32.98, -7.4],
    [22.29, 18.82],
    [14.5, 19.4],
    [-10.3, 10.45],
    [-17.4, 9.8],
  ];
  const sandyShape = new THREE.Shape();
  sandyShape.moveTo(sandyPts[0][0], -sandyPts[0][1]);
  for (let i = 1; i < sandyPts.length; i++) {
    sandyShape.lineTo(sandyPts[i][0], -sandyPts[i][1]);
  }
  sandyShape.closePath();
  const sandyGeo = new THREE.ShapeGeometry(sandyShape);
  sandyGeo.rotateX(-Math.PI / 2);
  const sandyMesh = new THREE.Mesh(sandyGeo, sandyMat);
  sandyMesh.position.y = 0.036;
  sandyMesh.receiveShadow = true;
  group.add(sandyMesh);

  // Subtle concrete expansion-joint apron strip strictly south of Polytechnic wall (below roads)
  const apronPts = [
    [6.76, -29.64],
    [52.42, -11.7],
    [55.2, -4.5],
    [1.8, -22.2],
  ];
  const apronShape = new THREE.Shape();
  apronShape.moveTo(apronPts[0][0], -apronPts[0][1]);
  for (let i = 1; i < apronPts.length; i++) apronShape.lineTo(apronPts[i][0], -apronPts[i][1]);
  apronShape.closePath();
  const apronGeo = new THREE.ShapeGeometry(apronShape);
  apronGeo.rotateX(-Math.PI / 2);
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.position.y = 0.022;
  apronMesh.receiveShadow = true;
  group.add(apronMesh);

  // 4 Red-and-white `NO PARKING` A-frame stands tucked right along the north shrub/sand line
  // (completely clear of the brick footpath curb!)
  const barricadePts = [
    [49.8, -1.6],
    [36.8, -6.9],
    [22.4, -11.8],
    [9.4, -16.9],
  ];
  const barricadeYaw = Math.atan2(-0.376, -0.927);
  for (let i = 0; i < barricadePts.length; i++) {
    const [bx, bz] = barricadePts[i];
    const stand = buildNoParkingStand({ steelMat: noParkSteelMat, signMat: noParkSignMat });
    stand.position.set(bx, 0.04, bz);
    stand.rotation.y = barricadeYaw;
    group.add(stand);

    if (i < barricadePts.length - 1) {
      const [nx, nz] = barricadePts[i + 1];
      const midX = (bx + nx) * 0.5;
      const midZ = (bz + nz) * 0.5;
      const ropeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(bx, 0.88, bz),
        new THREE.Vector3(midX, 0.58, midZ),
        new THREE.Vector3(nx, 0.88, nz),
      ]);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 12, 0.022, 5, false), ropeMat);
      group.add(rope);
    }
  }

  // =========================================================================
  // 3. MULTI-CANOPY ORGANIC SHADE TREES (Zero building clipping!)
  // =========================================================================
  // Hero multi-trunk Indian Almond (Badam) right between court NW corner & sandy ground
  const heroBadam = buildOrganicShadeTree({
    height: 11.4,
    spread: 5.6,
    trunks: 2,
    leanX: 0.6,
    leanZ: 0.4,
    barkMat,
    foliageMats: badamFoliage,
    puffGeo,
    seed: 202,
  });
  heroBadam.position.set(24.0, 0.036, -5.0);
  group.add(heroBadam);
  colliders.push({ cx: 24.0, cz: -5.0, hw: 0.72, hd: 0.72 });

  // Tiny green campus sign on white bucket beside the hero Badam trunk
  const signPostGroup = new THREE.Group();
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.14, 0.36, 10),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.75 })
  );
  bucket.position.y = 0.18;
  const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.38, 6), maroonMat);
  sPost.position.y = 0.82;
  const sBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.5, 0.04),
    new THREE.MeshStandardMaterial({ map: createGreenSignTexture(), roughness: 0.65 })
  );
  sBoard.position.y = 1.48;
  signPostGroup.add(bucket, sPost, sBoard);
  signPostGroup.position.set(22.3, 0.036, -5.7);
  signPostGroup.rotation.y = Math.PI - 0.38;
  group.add(signPostGroup);

  // Leaning feathery Neem / Rain tree on west side of sandy ground framing driveway
  const leaningNeem = buildOrganicShadeTree({
    height: 10.4,
    spread: 5.2,
    trunks: 2,
    leanX: -1.4,
    leanZ: 0.5,
    barkMat,
    foliageMats: neemFoliage,
    puffGeo,
    seed: 303,
  });
  leaningNeem.position.set(-4.8, 0.036, -2.5);
  group.add(leaningNeem);
  colliders.push({ cx: -4.8, cz: -2.5, hw: 0.62, hd: 0.62 });

  // Slender young sapling just north of leaning Neem
  const sandySapling = buildOrganicShadeTree({
    height: 5.6,
    spread: 2.3,
    trunks: 1,
    leanX: -0.35,
    leanZ: 0.25,
    barkMat: barkLightMat,
    foliageMats: neemFoliage,
    puffGeo,
    seed: 404,
  });
  sandySapling.position.set(-0.2, 0.036, -11.4);
  group.add(sandySapling);

  // Continuous low leafy shrub hedge along west edge of sandy ground facing driveway (open center gap!)
  const borderRng = seededRng(883);
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    if (i >= 6 && i <= 8) continue; // comfortable open walking gap into sandy court!
    const hx = -2.2 + (-14.8 - -2.2) * t;
    const hz = -16.5 + (8.2 - -16.5) * t;
    for (let k = 0; k < 2; k++) {
      const puff = new THREE.Mesh(puffGeo, shrubFoliage[(i + k) % shrubFoliage.length]);
      const r = 0.44 + borderRng() * 0.2;
      puff.position.set(hx + (borderRng() - 0.5) * 0.5, 0.36 + borderRng() * 0.16, hz + (borderRng() - 0.5) * 0.5);
      puff.scale.set(r * 1.25, r * 0.78, r * 1.15);
      puff.rotation.set(borderRng() * 2, borderRng() * 6, borderRng() * 2);
      group.add(puff);
    }
  }

  // Framing canopy clusters strictly OUTSIDE way/352965466 footprint!
  const outerTrees = [
    { x: 54.0, z: 22.0, h: 11.6, s: 6.0, trunks: 2, mats: badamFoliage, seed: 501 },
    { x: 47.0, z: 34.0, h: 10.8, s: 5.6, trunks: 2, mats: neemFoliage, seed: 502 },
    { x: 57.5, z: 6.5, h: 10.2, s: 5.0, trunks: 1, mats: neemFoliage, seed: 503 },
    { x: -12.6, z: 5.2, h: 8.8, s: 4.2, trunks: 1, mats: neemFoliage, seed: 504 }, // safely north of (-10.23, 10.45)!
  ];
  for (const t of outerTrees) {
    const tree = buildOrganicShadeTree({
      height: t.h,
      spread: t.s,
      trunks: t.trunks,
      barkMat,
      foliageMats: t.mats,
      puffGeo,
      seed: t.seed,
    });
    tree.position.set(t.x, 0.036, t.z);
    group.add(tree);
    colliders.push({ cx: t.x, cz: t.z, hw: 0.7, hd: 0.7 });
  }

  // =========================================================================
  // 4. POLYTECHNIC -> BRIMS DRIVEWAY (`way/1083010376`) DETAILS
  // =========================================================================
  const drvStart = { x: -4.13, z: -26.62 };
  const drvEnd = { x: -20.6, z: 7.78 };
  const drvDx = drvEnd.x - drvStart.x;
  const drvDz = drvEnd.z - drvStart.z;
  const drvLen = Math.hypot(drvDx, drvDz);
  const drvDirX = drvDx / drvLen;
  const drvDirZ = drvDz / drvLen;
  const drvWestX = -drvDirZ;
  const drvWestZ = drvDirX;
  const drvYaw = Math.atan2(drvDirX, drvDirZ);

  // 12 terracotta clay potted plants spaced cleanly down the footpath/road seam
  for (let i = 0; i < 12; i++) {
    const t = 0.14 + (i / 11) * 0.74;
    const basePx = drvStart.x + drvDx * t;
    const basePz = drvStart.z + drvDz * t;
    const offset = -1.16 - (i % 2) * 0.12;
    const pot = buildTerracottaPot({
      potMat,
      soilMat,
      leafMats: i % 3 === 0 ? badamFoliage : neemFoliage,
      puffGeo,
      flowerMat: i % 2 === 0 ? flowerPinkMat : flowerOrangeMat,
      scale: 0.94 + (i % 3) * 0.1,
      variant: i,
    });
    pot.position.set(basePx + drvWestX * offset, 0.068, basePz + drvWestZ * offset);
    group.add(pot);
  }

  // Low dark iron rail fence along the West Canal side of the driveway
  const fenceStartX = drvStart.x + drvWestX * 3.15;
  const fenceStartZ = drvStart.z + drvWestZ * 3.15;
  const fenceEndX = drvEnd.x + drvWestX * 3.15;
  const fenceEndZ = drvEnd.z + drvWestZ * 3.15;
  const fMidX = (fenceStartX + fenceEndX) * 0.5;
  const fMidZ = (fenceStartZ + fenceEndZ) * 0.5;
  for (const ry of [0.32, 0.86]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, drvLen * 0.92), darkSteelMat);
    bar.position.set(fMidX, ry, fMidZ);
    bar.rotation.y = drvYaw;
    group.add(bar);
  }
  for (let i = 0; i < 10; i++) {
    const t = 0.04 + (i / 9) * 0.92;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.96, 0.07), darkSteelMat);
    post.position.set(
      drvStart.x + drvDx * t + drvWestX * 3.15,
      0.48,
      drvStart.z + drvDz * t + drvWestZ * 3.15
    );
    group.add(post);
  }

  // Lush overhanging shade trees along the West Canal edge
  for (let i = 0; i < 4; i++) {
    const t = 0.18 + i * 0.24;
    const canalTree = buildOrganicShadeTree({
      height: 11.4 + (i % 2) * 1.4,
      spread: 5.2,
      trunks: 2,
      leanX: -drvWestX * 1.4,
      leanZ: -drvWestZ * 1.4,
      barkMat,
      foliageMats: i % 2 === 0 ? neemFoliage : badamFoliage,
      puffGeo,
      seed: 610 + i * 17,
    });
    canalTree.position.set(
      drvStart.x + drvDx * t + drvWestX * 5.2,
      0.02,
      drvStart.z + drvDz * t + drvWestZ * 5.2
    );
    group.add(canalTree);
  }

  // Blue tarp-covered storage corner tucked cleanly OFF the asphalt lane near the junction
  const tarpGroup = new THREE.Group();
  const tarpCrate = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 1.35, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.9 })
  );
  tarpCrate.position.y = 0.68;
  const tarpGeo = new THREE.PlaneGeometry(3.3, 4.1, 10, 10);
  tarpGeo.rotateX(-Math.PI / 2);
  const tPos = tarpGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i);
    const edgeDrop = Math.max(Math.abs(vx) / 1.38, Math.abs(vz) / 1.78);
    const h = edgeDrop > 0.88 ? 0.35 + (1.0 - edgeDrop) * 6.0 : 1.42;
    const ripple = Math.sin(vx * 3.1 + vz * 2.2) * 0.08 + Math.cos(vx * 2.0 - vz * 2.8) * 0.06;
    tPos.setY(i, Math.max(0.08, h + ripple));
  }
  tarpGeo.computeVertexNormals();
  tarpGroup.add(tarpCrate, new THREE.Mesh(tarpGeo, tarpMat));
  const tarpPosX = drvEnd.x + drvWestX * 3.65 + drvDirX * 1.4;
  const tarpPosZ = drvEnd.z + drvWestZ * 3.65 + drvDirZ * 1.4;
  tarpGroup.position.set(tarpPosX, 0.02, tarpPosZ);
  tarpGroup.rotation.y = drvYaw + 0.14;
  group.add(tarpGroup);
  colliders.push({ cx: tarpPosX, cz: tarpPosZ, hw: 1.4, hd: 1.75 });

  // Parked matte-black motorcycle on far right/west curb edge
  if (typeof createScooter === 'function') {
    const bike = createScooter(0x18181b);
    const bT = 0.62;
    const bx = drvStart.x + drvDx * bT + drvWestX * 2.05;
    const bz = drvStart.z + drvDz * bT + drvWestZ * 2.05;
    bike.position.set(bx, 0.068, bz);
    bike.rotation.y = drvYaw + 0.12;
    group.add(bike);
    colliders.push({ cx: bx, cz: bz, hw: 0.45, hd: 0.85 });
  }

  // =========================================================================
  // 5. `way/352965466` NORTH ROOFTOP SLOPED CANOPY SHED + 6 COCONUT PALMS
  // =========================================================================
  // Exact north facade facing Polytechnic balcony: East (38.61, 29.12) -> West (-10.23, 10.45)
  const bEastX = 38.61;
  const bEastZ = 29.12;
  const bWestX = -10.23;
  const bWestZ = 10.45;
  const bLen = Math.hypot(bWestX - bEastX, bWestZ - bEastZ); // ~52.29 m
  const bDirX = (bWestX - bEastX) / bLen; // unit heading West along north facade
  const bDirZ = (bWestZ - bEastZ) / bLen;
  // Inward normal pointing SOUTH onto way/352965466 terrace roof (+Z hemisphere)
  const bInX = bDirZ;
  const bInZ = -bDirX;
  const bYaw = Math.atan2(bDirX, bDirZ);

  const shedLen = bLen * 0.64; // ~33.5 m spanning east ~64% of north facade (real photo!)
  const shedDepth = 12.6;
  const shedBaseH = 3.1;
  const shedRoot = new THREE.Group();
  const sCenterX = bEastX + bDirX * (shedLen * 0.5) + bInX * (shedDepth * 0.5 + 0.25);
  const sCenterZ = bEastZ + bDirZ * (shedLen * 0.5) + bInZ * (shedDepth * 0.5 + 0.25);
  shedRoot.position.set(sCenterX, brimsHeight, sCenterZ);
  shedRoot.rotation.y = bYaw;
  group.add(shedRoot);

  // Dark slate-grey sloped corrugated steel terrace canopy roof
  const roofSheet = new THREE.Mesh(
    new THREE.BoxGeometry(shedDepth + 1.4, 0.14, shedLen + 1.0),
    shedRoofMat
  );
  roofSheet.position.set(0, shedBaseH + 0.48, 0);
  roofSheet.rotation.z = 0.088; // front (-X) lower at 3.1m, rear (+X) higher at 4.02m
  roofSheet.castShadow = true;
  shedRoot.add(roofSheet);

  const colCount = 8;
  for (let i = 0; i < colCount; i++) {
    const lz = -shedLen * 0.5 + (i / (colCount - 1)) * shedLen;
    for (const [lx, h] of [
      [-shedDepth * 0.44, shedBaseH],
      [shedDepth * 0.44, shedBaseH + 0.92],
    ]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18), shedSteelMat);
      col.position.set(lx, h * 0.5, lz);
      shedRoot.add(col);
    }
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(shedDepth, 0.2, 0.14), shedSteelMat);
    rafter.position.set(0, shedBaseH + 0.36, lz);
    rafter.rotation.z = 0.088;
    shedRoot.add(rafter);
  }
  for (const lx of [-shedDepth * 0.44, 0, shedDepth * 0.44]) {
    const py = shedBaseH + 0.3 + (lx / shedDepth) * 0.98;
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, shedLen), shedSteelMat);
    purlin.position.set(lx, py, 0);
    shedRoot.add(purlin);
  }

  // 6 tall coconut palms rising gracefully behind the rooftop canopy shed
  for (let i = 0; i < 6; i++) {
    const t = 0.08 + (i / 5) * 0.56;
    const px = bEastX + bDirX * (bLen * t) + bInX * (16.5 + (i % 2) * 3.0);
    const pz = bEastZ + bDirZ * (bLen * t) + bInZ * (16.5 + (i % 2) * 3.0);
    const palm = buildCoconutPalm({
      height: 24.4 + (i % 3) * 1.9,
      leanX: (i % 2 === 0 ? 1 : -1) * 1.4,
      leanZ: -0.9,
      barkMat: barkLightMat,
      frondMat: palmFrondMat,
      seed: 800 + i * 29,
    });
    palm.position.set(px, 0, pz);
    group.add(palm);
  }

  function updateLighting(nightFactor = 0.0) {
    const nf = Math.max(0, Math.min(1.4, nightFactor));
    floodHeadMat.emissiveIntensity = nf > 0.1 ? 0.5 + nf * 2.4 : 0.08;
    coolFloodPoolMat.opacity = Math.min(0.82, 0.22 + nf * 0.56);
    for (const pool of poolMeshes) {
      pool.visible = nf > 0.14;
    }
  }
  updateLighting(0);

  return { group, courtRoot, colliders, courtColliders, poolMeshes, updateLighting };
}
