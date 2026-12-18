import * as THREE from 'three';
import { batchGroupMeshes } from './meshBatcher.js';
import {
  createBrickTexture,
  createStripedAwningTexture,
  createWoodPlankTexture,
  createSignBannerTexture,
  createTerracottaRoofTexture,
} from './textures.js';

function createMenuListTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1b2621';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#8b5e3c';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 184);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('RATE CARD', 128, 30);

  ctx.textAlign = 'left';
  ctx.font = '15px system-ui, sans-serif';
  const rows = [
    ['Xerox / Printouts', '₹10'],
    ['Spiral Notebook', '₹45'],
    ['Gel Pens Pack', '₹25'],
    ['CAD / A2 Sheets', '₹30'],
    ['Chocolates & Mint', '₹20'],
  ];
  rows.forEach(([k, v], i) => {
    const y = 60 + i * 26;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(k, 20, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(v, 236, y);
    ctx.textAlign = 'left';
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPrintScreenTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0c1b2a';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('PRINT QUEUE • XEROX PRO', 12, 18);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(14, 38, 120, 14);
  ctx.fillStyle = '#34d399';
  ctx.fillRect(14, 62, 180, 10);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(14, 82, 210, 8);
  ctx.fillRect(14, 98, 160, 8);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(14, 122, 92, 18);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a small, aesthetic non-enterable Campus Stationery & Print Shop
 * flush against BRIMS edge 31 (`(22.04, 77.60)` facing `(35, 79)`),
 * visible from outside with detailed interior props and shopkeeper interaction.
 */
export function createStationeryShop({
  position,
  rotationY,
  createAvatar,
  lowPower = false,
}) {
  const group = new THREE.Group();
  group.position.set(position.x, 0, position.z);
  group.rotation.y = rotationY;

  const colliders = [];
  const W = 7.4;
  const D = 2.95;
  const H = 3.45;

  // --- Shared Aesthetic Materials (harmonized with Cafe, Canteen & BRIMS) ---
  const brickMat = new THREE.MeshStandardMaterial({
    map: createBrickTexture('#965442', '#cbbba8', 2.5, 1),
    roughness: 0.88,
  });
  const creamWallMat = new THREE.MeshStandardMaterial({
    color: 0xefe9db,
    emissive: new THREE.Color(0xcbc2b0),
    emissiveIntensity: 0.25,
    roughness: 0.82,
  });
  const greenTrimMat = new THREE.MeshStandardMaterial({
    color: 0x2f5a41,
    roughness: 0.72,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: createWoodPlankTexture(2, 2),
    emissive: new THREE.Color(0x523622),
    emissiveIntensity: 0.28,
    roughness: 0.74,
  });
  const tileFloorMat = new THREE.MeshStandardMaterial({
    color: 0xe2dcd0,
    emissive: new THREE.Color(0xc4bdb0),
    emissiveIntensity: 0.4,
    roughness: 0.65,
  });
  const interiorBackMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe3,
    emissive: new THREE.Color(0xdad3c3),
    emissiveIntensity: 0.45,
    roughness: 0.82,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x242e3b,
    metalness: 0.45,
    roughness: 0.48,
  });
  const printerBodyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: new THREE.Color(0x94a3b8),
    emissiveIntensity: 0.22,
    roughness: 0.42,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbfe7f7,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.22,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: createTerracottaRoofTexture(3, 1.5),
    roughness: 0.82,
  });
  const awningMat = new THREE.MeshStandardMaterial({
    map: createStripedAwningTexture('#6d2e26', '#f4ede1', 4, 1),
    roughness: 0.85,
  });
  const signTex = createSignBannerTexture({
    title: 'VPM STATIONERY & XEROX',
    subtitle: 'PRINTS • NOTEBOOKS • PENS • CHOCOLATES',
    bg: '#1e3528',
    border: '#f59e0b',
    accent: '#fde68a',
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(0xffd78c),
    emissiveMap: signTex,
    emissiveIntensity: 0.28,
    roughness: 0.55,
  });

  const warmBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: new THREE.Color(0xffcf70),
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  const interiorLedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xfef6e4),
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });
  const screenMat = new THREE.MeshBasicMaterial({ map: createPrintScreenTexture() });
  const rateCardMat = new THREE.MeshStandardMaterial({
    map: createMenuListTexture(),
    emissive: new THREE.Color(0xfff1d6),
    emissiveMap: createMenuListTexture(),
    emissiveIntensity: 0.25,
    roughness: 0.6,
  });

  const addBox = (x, y, z, w, h, d, mat, rotY = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rotY) m.rotation.y = rotY;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // --- Exterior Structure & Plinth (non-enterable, flush at z=0.05..3.0) ---
  addBox(0, 0.08, D / 2 + 0.12, W + 0.4, 0.16, D + 0.45, darkMetalMat); // base curb
  addBox(0, 0.18, D / 2 + 0.06, W, 0.06, D, tileFloorMat); // floor
  // Back wall (flush against building wall) & side walls
  addBox(0, H / 2, 0.12, W, H, 0.18, interiorBackMat);
  for (const sx of [-W / 2 + 0.1, W / 2 - 0.1]) {
    addBox(sx, 0.56, D / 2 + 0.06, 0.2, 0.96, D, brickMat);
    addBox(sx, 2.24, D / 2 + 0.06, 0.2, 2.4, D, creamWallMat);
  }
  // Forest-green corner pilasters
  for (const px of [-W / 2 + 0.08, -1.35, 1.35, W / 2 - 0.08]) {
    addBox(px, H / 2, D + 0.04, 0.22, H, 0.22, greenTrimMat);
  }

  // Front lower brick dado (waist-high, completely encloses the shop!) + serving shelf
  addBox(0, 0.56, D - 0.02, W - 0.16, 0.96, 0.22, brickMat);
  addBox(0, 1.07, D + 0.08, W - 0.08, 0.08, 0.48, woodMat); // outside service ledge!

  // Upper header fascia + signboard + striped awning + sloped terracotta roof cap
  addBox(0, H - 0.42, D / 2 + 0.06, W + 0.1, 0.22, D + 0.12, interiorBackMat); // ceiling
  addBox(0, H - 0.24, D + 0.04, W, 0.62, 0.22, creamWallMat);
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(W - 0.8, 0.68, 0.08), signMat);
  signMesh.position.set(0, H + 0.25, D + 0.12);
  group.add(signMesh);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(W + 0.28, 0.08, 1.35), awningMat);
  awning.position.set(0, 2.66, D + 0.58);
  awning.rotation.x = 0.28;
  group.add(awning);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.45, 0.22, D + 0.45), roofMat);
  roof.position.set(0, H + 0.08, D / 2 + 0.06);
  group.add(roof);

  // Left & Right showcase glass windows (center bay stays open service hatch above counter!)
  for (const gx of [-2.45, 2.45]) {
    addBox(gx, 1.85, D, 2.05, 1.5, 0.05, glassMat);
  }

  // Front Rate Card & Wall Sconce Lanterns flanking the awning
  const rateCard = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.86), rateCardMat);
  rateCard.position.set(2.45, 1.88, D + 0.11);
  group.add(rateCard);

  for (const lx of [-3.35, 3.35]) {
    addBox(lx, 2.38, D + 0.18, 0.08, 0.18, 0.2, darkMetalMat);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), warmBulbMat);
    lantern.position.set(lx, 2.24, D + 0.24);
    group.add(lantern);
  }

  // Interior glowing LED ceiling cove strips + hanging brass pendant bulbs
  for (const cx of [-2.1, 0, 2.1]) {
    addBox(cx, H - 0.55, 1.55, 1.4, 0.05, 0.28, interiorLedMat);
  }
  for (const px of [-1.8, 0, 1.8]) {
    addBox(px, H - 0.82, 2.35, 0.03, 0.5, 0.03, darkMetalMat);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 10, 1, true), darkMetalMat);
    shade.position.set(px, H - 1.06, 2.35);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), warmBulbMat);
    bulb.position.set(px, H - 1.12, 2.35);
    group.add(shade, bulb);
  }

  // =========================================================================
  // COMPACT INTERIOR PROPS (clearly visible through window & service hatch!)
  // =========================================================================
  // 1. Photocopier & Laser Printer Unit (left interior: x=-2.75, z=1.1)
  addBox(-2.7, 0.55, 1.05, 1.1, 0.72, 0.82, printerBodyMat);
  addBox(-2.7, 1.06, 1.05, 0.92, 0.32, 0.72, darkMetalMat);
  addBox(-2.7, 1.25, 1.05, 0.94, 0.06, 0.74, printerBodyMat); // scanner lid
  addBox(-2.12, 0.92, 1.05, 0.22, 0.04, 0.42, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdbeafe, emissiveIntensity: 0.35 })); // paper output tray
  addBox(-2.22, 1.02, 1.32, 0.14, 0.06, 0.04, new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.5 })); // green ready LED

  // 2. Two Print/DTP Computers along rear desk (x=-1.4..0.5, z=0.65)
  addBox(-0.45, 0.46, 0.65, 2.6, 0.74, 0.68, woodMat);
  for (const pcX of [-1.25, 0.35]) {
    addBox(pcX, 1.02, 0.5, 0.56, 0.36, 0.04, darkMetalMat);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), screenMat);
    scr.position.set(pcX, 1.02, 0.525);
    group.add(scr);
    addBox(pcX, 0.85, 0.76, 0.36, 0.02, 0.14, darkMetalMat); // keyboard
  }

  // 3. Paper Reams, Notebooks & Stationery Wall Shelves (back wall right & top)
  const bookMats = [0x2563eb, 0xdc2626, 0x16a34a, 0xd97706, 0x7c3aed].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 0.18, roughness: 0.65 })
  );
  const paperReamMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: new THREE.Color(0xe2e8f0),
    emissiveIntensity: 0.25,
    roughness: 0.6,
  });

  // Back wall shelving unit (x=1.4..3.2, z=0.45)
  addBox(2.3, 1.35, 0.42, 1.85, 2.2, 0.42, woodMat);
  for (const sy of [0.85, 1.35, 1.85, 2.25]) {
    // Stacks of A4 paper reams & colorful spiral notebooks
    addBox(1.75, sy + 0.12, 0.48, 0.42, 0.2, 0.32, paperReamMat);
    for (let b = 0; b < 5; b++) {
      addBox(2.22 + b * 0.16, sy + 0.16, 0.48, 0.1, 0.26, 0.28, bookMats[b % bookMats.length]);
    }
  }
  // Rolled drawing / chart paper cylinder rack on far left
  addBox(-3.3, 0.55, 1.9, 0.38, 0.6, 0.38, darkMetalMat);
  for (let r = 0; r < 3; r++) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.85, 8), paperReamMat);
    roll.position.set(-3.38 + r * 0.09, 0.92, 1.9);
    roll.rotation.z = (r - 1) * 0.12;
    group.add(roll);
  }

  // 4. Pen Cups, Highlighters & Stationery Showcase (front counter center-left)
  for (let p = 0; p < 3; p++) {
    const cupX = -1.7 + p * 0.34;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.16, 8), darkMetalMat);
    cup.position.set(cupX, 1.19, D - 0.14);
    group.add(cup);
    for (let k = 0; k < 4; k++) {
      const pen = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6),
        bookMats[(p + k) % bookMats.length]
      );
      pen.position.set(cupX + (k - 1.5) * 0.025, 1.29, D - 0.14);
      pen.rotation.z = (k - 1.5) * 0.14;
      group.add(pen);
    }
  }
  // Sticky-note & geometry box stacks
  addBox(-0.75, 1.17, D - 0.14, 0.22, 0.1, 0.18, bookMats[3]);
  addBox(-0.48, 1.16, D - 0.14, 0.24, 0.08, 0.16, bookMats[0]);

  // 5. Chocolates & Confectionery Display Rack (right window showcase, clearly visible!)
  const chocColors = [0x6d28d9, 0xdc2626, 0x92400e, 0xeab308, 0x0d9488];
  const chocMats = chocColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 0.24, roughness: 0.45 })
  );
  addBox(2.25, 1.32, D - 0.22, 1.45, 0.42, 0.34, woodMat);
  for (let tier = 0; tier < 2; tier++) {
    for (let i = 0; i < 6; i++) {
      addBox(
        1.68 + i * 0.22,
        1.24 + tier * 0.22,
        D - 0.16 - tier * 0.08,
        0.16,
        0.12,
        0.07,
        chocMats[(i + tier * 2) % chocMats.length]
      );
    }
  }
  // Glass chocolate jar on counter
  const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.28, 10), glassMat);
  jar.position.set(1.15, 1.25, D - 0.12);
  const jarCap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 10), bookMats[1]);
  jarCap.position.set(1.15, 1.4, D - 0.12);
  group.add(jar, jarCap);

  // Solid single shop collider (non-enterable)
  colliders.push({ cx: 0, cz: D / 2 + 0.08, hw: W / 2 + 0.15, hd: D / 2 + 0.22 });

  // Shopkeeper NPC behind open service counter (excluded from mesh batching for idle/wave!)
  const shopkeeper = createAvatar({
    shirtColor: '#15803d',
    seed: 'Shopkeeper Riya',
    gender: 'female',
    castShadow: false,
  });
  shopkeeper.userData.noBatch = true;
  shopkeeper.position.set(0.0, 0.21, 1.82);
  shopkeeper.rotation.y = 0; // faces +Z out the service window toward customers!
  group.add(shopkeeper);

  // Optional 1 hardware PointLight on desktop only; mobile uses crisp backlit emissive glow
  let shopLight = null;
  if (!lowPower) {
    shopLight = new THREE.PointLight(0xffcf87, 0, 18, 1.45);
    shopLight.position.set(0, 2.5, D - 0.35);
    group.add(shopLight);
  }

  // Collapse ~80 static props into ~15 batched draw calls
  batchGroupMeshes(group, { forceNoCastShadow: true });

  group.updateMatrixWorld(true);
  const interactPos = new THREE.Vector3(0, 0, D + 1.35).applyMatrix4(group.matrixWorld);
  const lookTarget = new THREE.Vector3(0, 0, 1.6).applyMatrix4(group.matrixWorld);

  function updateLighting(nightFactor, lampColor) {
    const glow = Math.max(0, Math.min(1, nightFactor));
    warmBulbMat.emissive.copy(lampColor);
    warmBulbMat.emissiveIntensity = 0.65 + glow * 1.9;
    interiorLedMat.emissiveIntensity = 1.1 + glow * 0.75;
    signMat.emissive.copy(lampColor);
    signMat.emissiveIntensity = 0.18 + glow * 0.85;
    if (shopLight) {
      shopLight.color.copy(lampColor);
      shopLight.intensity = 1.5 + glow * 7.5;
    }
  }

  return {
    group,
    colliders,
    shopkeeper,
    interactPos,
    teleportPoint: {
      x: interactPos.x,
      y: 0,
      z: interactPos.z + 1.2,
      lookX: lookTarget.x,
      lookZ: lookTarget.z,
      cameraDistance: 8,
    },
    updateLighting,
  };
}
