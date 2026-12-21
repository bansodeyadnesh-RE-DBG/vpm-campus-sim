import * as THREE from 'three';
import { batchGroupMeshes } from './meshBatcher.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function createTerrazzoTexture(rx = 18, ry = 18) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#ddd7ca';
  ctx.fillRect(0, 0, 256, 256);

  const specks = ['#c6bfb0', '#b3aba0', '#eae4d7', '#9b9589'];
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = specks[i % specks.length];
    const x = (i * 73 + 19) % 254;
    const y = (i * 139 + 41) % 254;
    const s = 1 + (i % 3);
    ctx.fillRect(x, y, s, s);
  }

  ctx.strokeStyle = 'rgba(115, 108, 96, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRunnerCarpetTexture(rx = 1, ry = 18) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#254a37';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(10, 0, 8, 256);
  ctx.fillRect(238, 0, 8, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(24, y, 208, 14);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWashroomTileTexture(rx = 4, ry = 4) {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#e2edf2';
  ctx.fillRect(0, 0, 256, 256);
  const step = 32;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = ((x / step + y / step) % 2 === 0) ? '#eaf3f7' : '#d5e5ee';
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBookshelfTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#4a3121';
  ctx.fillRect(0, 0, 256, 256);

  const bookColors = ['#1d4ed8', '#b91c1c', '#15803d', '#b45309', '#6d28d9', '#0f766e', '#334155', '#be123c'];
  const shelves = 4;
  const shelfH = 256 / shelves;

  for (let s = 0; s < shelves; s++) {
    const sy = s * shelfH;
    ctx.fillStyle = '#2d1c12';
    ctx.fillRect(8, sy + 6, 240, shelfH - 14);

    let bx = 12;
    let idx = s * 11;
    while (bx < 236) {
      const bw = 7 + (idx % 6) * 2;
      const bh = 28 + ((idx * 5) % 22);
      ctx.fillStyle = bookColors[idx % bookColors.length];
      ctx.fillRect(bx, sy + shelfH - 8 - bh, bw - 1, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(bx + 1, sy + shelfH - 8 - bh + 4, bw - 3, 2);
      bx += bw + (idx % 3 === 0 ? 3 : 0);
      idx++;
    }

    ctx.fillStyle = '#6f4a32';
    ctx.fillRect(0, sy + shelfH - 8, 256, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoardTexture({ bg = '#153228', accent = '#fde68a', title, lines = [], codeMode = false }) {
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#8b684b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 246);

  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(title, 24, 42, 464);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 54);
  ctx.lineTo(488, 54);
  ctx.stroke();

  ctx.font = codeMode ? '16px monospace' : '18px system-ui, sans-serif';
  lines.forEach((line, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#e2e8f0' : '#93c5fd';
    ctx.fillText(line, 26, 84 + idx * 28, 300);
  });

  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(344, 72, 138, 148);
  ctx.beginPath();
  if (codeMode) {
    for (let x = 0; x <= 116; x += 6) {
      const y = 146 - Math.sin(x * 0.14) * 36;
      if (x === 0) ctx.moveTo(355 + x, y);
      else ctx.lineTo(355 + x, y);
    }
  } else {
    ctx.arc(413, 146, 38, 0, Math.PI * 2);
    ctx.moveTo(368, 146);
    ctx.lineTo(458, 146);
    ctx.moveTo(413, 100);
    ctx.lineTo(413, 192);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoomSignTexture(text, bg = '#1e3a2f', fg = '#f8fafc') {
  const { canvas, ctx } = makeCanvas(512, 96);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText(text, 256, 48, 476);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createServerRackTexture() {
  const { canvas, ctx } = makeCanvas(128, 256);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 10; y < 246; y += 22) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(10, y, 108, 17);
    ctx.fillStyle = y % 44 === 10 ? '#22c55e' : '#38bdf8';
    ctx.fillRect(16, y + 6, 8, 5);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(28, y + 6, 5, 5);
    ctx.fillStyle = '#334155';
    for (let vx = 48; vx < 110; vx += 8) {
      ctx.fillRect(vx, y + 5, 4, 7);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMonitorScreenTexture(accent = '#38bdf8') {
  const { canvas, ctx } = makeCanvas(256, 160);
  ctx.fillStyle = '#0b1322';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = '#17253d';
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillStyle = accent;
  ctx.fillRect(12, 32, 86, 110);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(108, 32, 136, 110);
  ctx.fillStyle = '#e2e8f0';
  for (let y = 44; y < 130; y += 14) {
    ctx.fillRect(118, y, 42 + ((y * 13) % 72), 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the sealed, framed, self-illuminated 3-floor interior for VPM Polytechnic (`way/234978229`),
 * aligned cleanly to the real GeoJSON polygon edges in `(u, v)` space.
 */
export function createPolytechnicInteriorSystem({
  rings,
  bestEdge,
  buildShape,
  floorHeight = 3.5,
  lowPower = false,
}) {
  const interiorGroup = new THREE.Group();
  interiorGroup.position.set(bestEdge.mx, 0, bestEdge.mz);
  interiorGroup.rotation.y = Math.atan2(bestEdge.nx, bestEdge.nz);
  interiorGroup.updateMatrixWorld(true);

  const colliderBoxes = [];
  const seats = [];
  const ceilingLights = [];
  const ceilingPanelMats = [];
  const ambientBounceMats = [];
  const displayEmissiveMats = [];
  const stairwellHolesUV = [];

  const registerBounceMat = (mat, baseEmissiveIntensity) => {
    mat.userData.baseEmissiveIntensity = baseEmissiveIntensity;
    ambientBounceMats.push(mat);
    return mat;
  };

  // --- Shared Architectural Interior Materials (self-illuminated so inside feels indoor!) ---
  const terrazzoTex = createTerrazzoTexture(16, 16);
  const slabMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      map: terrazzoTex,
      color: 0xf4f1ea,
      emissive: new THREE.Color(0xdbd5c9),
      emissiveIntensity: 0.42,
      roughness: 0.72,
      side: THREE.DoubleSide,
    }),
    0.42
  );

  const runnerMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      map: createRunnerCarpetTexture(1, 20),
      emissive: new THREE.Color(0x1f3d2d),
      emissiveIntensity: 0.34,
      roughness: 0.88,
    }),
    0.34
  );

  const wallMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0xf3efe4,
      emissive: new THREE.Color(0xdad4c6),
      emissiveIntensity: 0.4,
      roughness: 0.82,
    }),
    0.4
  );

  const wainscotMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9d2c2,
      emissive: new THREE.Color(0xb8b1a2),
      emissiveIntensity: 0.38,
      roughness: 0.78,
    }),
    0.38
  );

  const accentWallMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b533e,
      emissive: new THREE.Color(0x1f3d2d),
      emissiveIntensity: 0.36,
      roughness: 0.78,
    }),
    0.36
  );

  const woodMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a5e3c,
      emissive: new THREE.Color(0x5b3c25),
      emissiveIntensity: 0.34,
      roughness: 0.74,
    }),
    0.34
  );

  const darkMetalMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0x273240,
      emissive: new THREE.Color(0x18202b),
      emissiveIntensity: 0.25,
      metalness: 0.42,
      roughness: 0.48,
    }),
    0.25
  );

  const stainlessMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe3ea,
      emissive: new THREE.Color(0x7d8a99),
      emissiveIntensity: 0.28,
      metalness: 0.65,
      roughness: 0.25,
    }),
    0.28
  );

  // Subtle architectural frosted-teal glass (always legible with mullions & wainscot base!)
  const glassPartMat = new THREE.MeshStandardMaterial({
    color: 0x7ab4ce,
    emissive: new THREE.Color(0x4a7b94),
    emissiveIntensity: 0.26,
    roughness: 0.2,
    metalness: 0.15,
    transparent: true,
    opacity: 0.36,
  });

  const washroomTileMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      map: createWashroomTileTexture(3, 3),
      emissive: new THREE.Color(0xcbdbe6),
      emissiveIntensity: 0.44,
      roughness: 0.38,
    }),
    0.44
  );

  const porcelainMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xdbe4ec),
      emissiveIntensity: 0.42,
      roughness: 0.22,
    }),
    0.42
  );

  const stallMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: new THREE.Color(0x334155),
      emissiveIntensity: 0.34,
      roughness: 0.62,
    }),
    0.34
  );

  const cushionBlueMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0x264b75,
      emissive: new THREE.Color(0x1b3452),
      emissiveIntensity: 0.34,
      roughness: 0.78,
    }),
    0.34
  );

  const bookShelfMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      map: createBookshelfTexture(),
      emissive: new THREE.Color(0x7c5b43),
      emissiveIntensity: 0.36,
      roughness: 0.75,
    }),
    0.36
  );

  const stairMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9c2b3,
      emissive: new THREE.Color(0xa69f91),
      emissiveIntensity: 0.4,
      roughness: 0.8,
    }),
    0.4
  );

  const railMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0x315f43,
      emissive: new THREE.Color(0x1e3c2a),
      emissiveIntensity: 0.32,
      metalness: 0.22,
      roughness: 0.55,
    }),
    0.32
  );

  const plantPotMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0xa26d48,
      emissive: new THREE.Color(0x5d3d27),
      emissiveIntensity: 0.3,
      roughness: 0.85,
    }),
    0.3
  );

  const plantLeafMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f7c33,
      emissive: new THREE.Color(0x285120),
      emissiveIntensity: 0.32,
      roughness: 0.82,
    }),
    0.32
  );

  const safetyYellowMat = registerBounceMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: new THREE.Color(0x9a7506),
      emissiveIntensity: 0.36,
      roughness: 0.65,
    }),
    0.36
  );

  const ceilingStripMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xfcfaf2),
    emissiveIntensity: 1.55,
    roughness: 0.3,
  });
  ceilingPanelMats.push(ceilingStripMat);

  const warmLampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d6,
    emissive: new THREE.Color(0xffd27d),
    emissiveIntensity: 1.65,
    roughness: 0.35,
  });
  displayEmissiveMats.push(warmLampGlowMat);

  const ledBlueMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 1.85,
    roughness: 0.25,
  });
  displayEmissiveMats.push(ledBlueMat);

  const monitorMatCode = new THREE.MeshBasicMaterial({ map: createMonitorScreenTexture('#38bdf8') });
  const monitorMatCad = new THREE.MeshBasicMaterial({ map: createMonitorScreenTexture('#34d399') });
  const serverTex = createServerRackTexture();
  const serverFrontMat = new THREE.MeshStandardMaterial({
    map: serverTex,
    emissive: new THREE.Color(0x1f6b56),
    emissiveMap: serverTex,
    emissiveIntensity: 0.85,
    roughness: 0.45,
  });
  displayEmissiveMats.push(serverFrontMat);

  const mirrorMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: new THREE.Color(0x7ca2bf),
    emissiveIntensity: 0.35,
    metalness: 0.82,
    roughness: 0.12,
  });

  // Shared basic geometries
  const legGeo = new THREE.BoxGeometry(0.06, 0.72, 0.06);
  const monitorPanelGeo = new THREE.BoxGeometry(0.58, 0.36, 0.04);
  const monitorScreenGeo = new THREE.PlaneGeometry(0.52, 0.3);
  const monitorNeckGeo = new THREE.BoxGeometry(0.08, 0.18, 0.06);
  const chairSeatGeo = new THREE.BoxGeometry(0.46, 0.07, 0.46);
  const chairBackGeo = new THREE.BoxGeometry(0.46, 0.46, 0.06);
  const chairPedestalGeo = new THREE.CylinderGeometry(0.04, 0.18, 0.44, 8);
  const ledPanelGeo = new THREE.BoxGeometry(1.6, 0.05, 0.48);

  const addBox = (u, y, v, w, h, d, mat, { collide = false, floorY = 0, rotY = 0 } = {}) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(u, y, -v);
    if (rotY) mesh.rotation.y = rotY;
    mesh.receiveShadow = true;
    interiorGroup.add(mesh);
    if (collide) {
      colliderBoxes.push({
        cx: u,
        cz: -v,
        hw: w / 2,
        hd: d / 2,
        minY: floorY,
        maxY: floorY + floorHeight - 0.15,
      });
    }
    return mesh;
  };

  /**
   * Creates a solid 3D dual-faced plaque so sign text NEVER mirrors on the backside
   * and sits cleanly proud of any wall/door header with zero z-fighting.
   */
  const addRoomSign = (u, y, v, text, rotY = 0, bg = '#1e3a2f', width = 2.6, twoSided = true) => {
    const tex = createRoomSignTexture(text, bg);
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(0xfff1d6),
      emissiveMap: tex,
      emissiveIntensity: 0.32,
      roughness: 0.48,
      side: THREE.FrontSide,
    });
    const signGroup = new THREE.Group();
    signGroup.position.set(u, y, -v);
    signGroup.rotation.y = rotY;

    const backing = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.52, 0.06), darkMetalMat);
    signGroup.add(backing);

    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.46), faceMat);
    frontFace.position.z = 0.036;
    signGroup.add(frontFace);

    if (twoSided) {
      const backFace = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.46), faceMat);
      backFace.position.z = -0.036;
      backFace.rotation.y = Math.PI;
      signGroup.add(backFace);
    }

    interiorGroup.add(signGroup);
  };

  const addWallBoard = (u, y, v, w, h, rotY, opts) => {
    const tex = createBoardTexture(opts);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(0xd1fae5),
      emissiveMap: tex,
      emissiveIntensity: 0.28,
      roughness: 0.65,
      side: THREE.FrontSide,
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    board.position.set(u, y, -v);
    board.rotation.y = rotY;
    interiorGroup.add(board);
  };

  // Builds a framed architectural storefront/solid wall segment with mullions & wooden door casing
  const addWallSegmentV = (u, floorY, v0, v1, useGlass, customMat = wallMat) => {
    const len = v1 - v0;
    if (len < 0.15) return;
    const midV = (v0 + v1) / 2;
    const wallH = floorHeight - 0.08;
    if (!useGlass) {
      addBox(u, floorY + wallH / 2, midV, 0.18, wallH, len, customMat, { collide: true, floorY });
      return;
    }
    // Lower solid knee-wall (1.05m) + framed tinted glass + top soffit beam + vertical mullions
    addBox(u, floorY + 0.525, midV, 0.2, 1.05, len, wainscotMat, { collide: true, floorY });
    addBox(u, floorY + 1.85, midV, 0.08, 1.6, len, glassPartMat, { collide: false });
    addBox(u, floorY + wallH - 0.4, midV, 0.2, 0.8, len, wallMat, { collide: false });
    const mullionCount = Math.max(1, Math.round(len / 2.4));
    for (let i = 0; i <= mullionCount; i++) {
      const mv = v0 + (i / mullionCount) * len;
      addBox(u, floorY + 1.85, mv, 0.14, 1.64, 0.1, darkMetalMat, { collide: false });
    }
  };

  const addWallSegmentU = (v, floorY, u0, u1, useGlass, customMat = wallMat) => {
    const len = u1 - u0;
    if (len < 0.15) return;
    const midU = (u0 + u1) / 2;
    const wallH = floorHeight - 0.08;
    if (!useGlass) {
      addBox(midU, floorY + wallH / 2, v, len, wallH, 0.18, customMat, { collide: true, floorY });
      return;
    }
    addBox(midU, floorY + 0.525, v, len, 1.05, 0.2, wainscotMat, { collide: true, floorY });
    addBox(midU, floorY + 1.85, v, len, 1.6, 0.08, glassPartMat, { collide: false });
    addBox(midU, floorY + wallH - 0.4, v, len, 0.8, 0.2, wallMat, { collide: false });
    const mullionCount = Math.max(1, Math.round(len / 2.4));
    for (let i = 0; i <= mullionCount; i++) {
      const mu = u0 + (i / mullionCount) * len;
      addBox(mu, floorY + 1.85, v, 0.1, 1.64, 0.14, darkMetalMat, { collide: false });
    }
  };

  const addDoorFrameV = (u, floorY, doorCenterV, doorWidth, openIntoNegU = true) => {
    const d0 = doorCenterV - doorWidth / 2;
    const d1 = doorCenterV + doorWidth / 2;
    // Left & right dark wooden jambs + lintel + header wall above door
    addBox(u, floorY + 1.3, d0, 0.24, 2.6, 0.14, woodMat);
    addBox(u, floorY + 1.3, d1, 0.24, 2.6, 0.14, woodMat);
    addBox(u, floorY + 2.6, doorCenterV, 0.26, 0.14, doorWidth + 0.2, woodMat);
    addBox(u, floorY + 3.04, doorCenterV, 0.2, 0.78, doorWidth + 0.1, wallMat);
    // Open wood door leaf clearly marking entry
    const leafW = Math.min(0.95, doorWidth * 0.44);
    const dir = openIntoNegU ? -1 : 1;
    addBox(u + dir * (leafW * 0.42), floorY + 1.25, d0 + 0.18, leafW, 2.5, 0.07, woodMat, {
      rotY: dir * 0.35,
    });
  };

  const addDoorFrameU = (v, floorY, doorCenterU, doorWidth, openIntoPosV = true) => {
    const d0 = doorCenterU - doorWidth / 2;
    const d1 = doorCenterU + doorWidth / 2;
    addBox(d0, floorY + 1.3, v, 0.14, 2.6, 0.24, woodMat);
    addBox(d1, floorY + 1.3, v, 0.14, 2.6, 0.24, woodMat);
    addBox(doorCenterU, floorY + 2.6, v, doorWidth + 0.2, 0.14, 0.26, woodMat);
    addBox(doorCenterU, floorY + 3.04, v, doorWidth + 0.1, 0.78, 0.2, wallMat);
    const leafW = Math.min(0.95, doorWidth * 0.44);
    const dir = openIntoPosV ? 1 : -1;
    addBox(d0 + 0.18, floorY + 1.25, v + dir * (leafW * 0.42), 0.07, 2.5, leafW, woodMat, {
      rotY: dir * 0.35,
    });
  };

  const addPartitionWallAlongV = (u, floorY, vStart, vEnd, doorCenterV = null, doorWidth = 2.4, useGlass = false, openIntoNegU = true, customMat = wallMat) => {
    if (doorCenterV == null) {
      addWallSegmentV(u, floorY, vStart, vEnd, useGlass, customMat);
      return;
    }
    const d0 = doorCenterV - doorWidth / 2;
    const d1 = doorCenterV + doorWidth / 2;
    addWallSegmentV(u, floorY, vStart, d0, useGlass, customMat);
    addWallSegmentV(u, floorY, d1, vEnd, useGlass, customMat);
    addDoorFrameV(u, floorY, doorCenterV, doorWidth, openIntoNegU);
  };

  const addPartitionWallAlongU = (v, floorY, uStart, uEnd, doorCenterU = null, doorWidth = 2.4, useGlass = false, openIntoPosV = true, customMat = wallMat) => {
    if (doorCenterU == null) {
      addWallSegmentU(v, floorY, uStart, uEnd, useGlass, customMat);
      return;
    }
    const d0 = doorCenterU - doorWidth / 2;
    const d1 = doorCenterU + doorWidth / 2;
    addWallSegmentU(v, floorY, uStart, d0, useGlass, customMat);
    addWallSegmentU(v, floorY, d1, uEnd, useGlass, customMat);
    addDoorFrameU(v, floorY, doorCenterU, doorWidth, openIntoPosV);
  };

  const addIndoorPlant = (u, floorY, v, scale = 1) => {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28 * scale, 0.36 * scale, 0.48 * scale, 10),
      plantPotMat
    );
    pot.position.set(u, floorY + 0.24 * scale, -v);
    interiorGroup.add(pot);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 * scale, 1), plantLeafMat);
    bush.position.set(u, floorY + 0.88 * scale, -v);
    interiorGroup.add(bush);
  };

  const addSeat = (u, floorY, v, localYaw, prompt, mat = cushionBlueMat) => {
    const chair = new THREE.Group();
    chair.position.set(u, floorY, -v);
    chair.rotation.y = localYaw;

    const ped = new THREE.Mesh(chairPedestalGeo, darkMetalMat);
    ped.position.y = 0.22;
    const seat = new THREE.Mesh(chairSeatGeo, mat);
    seat.position.y = 0.46;
    const back = new THREE.Mesh(chairBackGeo, mat);
    back.position.set(0, 0.72, -0.2);
    chair.add(ped, seat, back);
    interiorGroup.add(chair);

    const worldPos = new THREE.Vector3(u, floorY, -v).applyMatrix4(interiorGroup.matrixWorld);
    seats.push({
      x: worldPos.x,
      y: floorY,
      z: worldPos.z,
      rotation: interiorGroup.rotation.y + localYaw,
      prompt,
    });
  };

  const addComputerDesk = (u, floorY, v, facingYaw = 0, cadMode = false) => {
    const g = new THREE.Group();
    g.position.set(u, floorY, -v);
    g.rotation.y = facingYaw;

    const top = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.76), woodMat);
    top.position.y = 0.74;
    g.add(top);
    for (const lx of [-0.64, 0.64]) {
      for (const lz of [-0.3, 0.3]) {
        const leg = new THREE.Mesh(legGeo, darkMetalMat);
        leg.position.set(lx, 0.36, lz);
        g.add(leg);
      }
    }
    const panel = new THREE.Mesh(monitorPanelGeo, darkMetalMat);
    panel.position.set(0, 1.04, 0.16);
    const screen = new THREE.Mesh(monitorScreenGeo, cadMode ? monitorMatCad : monitorMatCode);
    screen.position.set(0, 1.04, 0.138);
    screen.rotation.y = Math.PI;
    const neck = new THREE.Mesh(monitorNeckGeo, darkMetalMat);
    neck.position.set(0, 0.84, 0.18);
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.14), darkMetalMat);
    kb.position.set(0, 0.78, -0.1);
    const cpu = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.4), darkMetalMat);
    cpu.position.set(0.52, 0.22, 0.05);
    g.add(panel, screen, neck, kb, cpu);
    interiorGroup.add(g);

    const dz = Math.cos(facingYaw) * -0.58;
    const dx = Math.sin(facingYaw) * -0.58;
    addSeat(u + dx, floorY, v - dz, facingYaw, 'Press F or tap Sit to use workstation');
  };

  const addCeilingFixture = (u, ceilingY, v, rotY = 0) => {
    const p = new THREE.Mesh(ledPanelGeo, ceilingStripMat);
    p.position.set(u, ceilingY, -v);
    p.rotation.y = rotY;
    interiorGroup.add(p);
  };

  /**
   * Completely 4-walled, sealed Gents & Ladies Washrooms + tiled RO Drinking Water alcove.
   * Coordinates fit cleanly inside the East Wing alcove (u=15.8..26.5, v=53.0..63.8).
   */
  const buildDrinkingWaterAndWashrooms = (floorY, floorName) => {
    const ceilingY = floorY + floorHeight - 0.12;

    // 1. Tiled RO Water Purifier Alcove recessed beside the washrooms (u=12.6..15.6, v=53.2..55.4)
    addBox(14.1, floorY + 1.5, 53.1, 3.2, 3.0, 0.18, washroomTileMat, { collide: true, floorY });
    addBox(14.1, floorY + 0.58, 53.55, 1.4, 1.16, 0.55, stainlessMat, { collide: true, floorY });
    addBox(14.1, floorY + 1.24, 53.55, 1.4, 0.16, 0.56, darkMetalMat);
    addBox(14.1, floorY + 1.05, 53.84, 0.5, 0.08, 0.04, ledBlueMat);
    for (const tx of [13.82, 14.38]) {
      addBox(tx, floorY + 0.92, 53.88, 0.05, 0.05, 0.14, stainlessMat);
      addBox(tx, floorY + 0.72, 53.84, 0.24, 0.04, 0.16, porcelainMat);
    }
    addRoomSign(14.1, floorY + 2.25, 53.26, `RO WATER (${floorName})`, 0, '#0c4a6e', 2.2, false);

    // 2. Washroom Tiled Floor + Ceiling Seal (u=15.8..26.5, v=53.0..63.8)
    const tileFloor = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 10.8), washroomTileMat);
    tileFloor.rotation.x = -Math.PI / 2;
    tileFloor.position.set(21.15, floorY + 0.03, -58.4);
    interiorGroup.add(tileFloor);

    // 3. ALL 4 ENCLOSING WALLS + CENTER DIVIDER (zero open/hollow sides!)
    // North outer wall (v=53.0)
    addPartitionWallAlongU(53.0, floorY, 15.8, 26.5, null, 0, false, true, washroomTileMat);
    // South outer wall (v=63.8)
    addPartitionWallAlongU(63.8, floorY, 15.8, 26.5, null, 0, false, true, washroomTileMat);
    // East back wall (u=26.5) sealing off the outer alcove!
    addPartitionWallAlongV(26.5, floorY, 53.0, 63.8, null, 0, false, false, washroomTileMat);
    // Center dividing wall between Gents (v=53..58.4) & Ladies (v=58.4..63.8)
    addPartitionWallAlongU(58.4, floorY, 15.8, 26.5, null, 0, false, true, washroomTileMat);
    // West corridor-facing entry wall (u=15.8) with framed doorways & ajar privacy doors
    addPartitionWallAlongV(15.8, floorY, 53.0, 58.4, 55.8, 1.6, false, false, wallMat);
    addPartitionWallAlongV(15.8, floorY, 58.4, 63.8, 61.0, 1.6, false, false, wallMat);

    // Clean single-sided corridor-facing plaques proud of the wall header (u = 15.62, facing -u corridor!)
    addRoomSign(15.62, floorY + 2.9, 55.8, 'GENTS WASHROOM', -Math.PI / 2, '#1e3a5f', 2.4, false);
    addRoomSign(15.62, floorY + 2.9, 61.0, 'LADIES WASHROOM', -Math.PI / 2, '#581c87', 2.4, false);

    // Interior fixtures inside BOTH enclosed Gents & Ladies rooms
    for (const [isGents, vStall, vCounter, vMirror] of [
      [true, 54.0, 57.95, 58.28],
      [false, 62.8, 58.85, 58.52],
    ]) {
      const doorZOffset = isGents ? 0.78 : -0.78;
      // Modesty privacy screen just inside doorway so you cannot see straight into stalls from corridor!
      addBox(17.1, floorY + 1.15, isGents ? 55.8 : 61.0, 0.12, 2.3, 1.65, stallMat, { collide: true, floorY });

      // 3 enclosed toilet stalls along back/outer side
      for (let i = 0; i < 3; i++) {
        const su = 19.3 + i * 2.2;
        addBox(su - 1.08, floorY + 1.1, vStall, 0.08, 2.15, 1.6, stallMat, { collide: true, floorY });
        if (i === 2) {
          addBox(su + 1.08, floorY + 1.1, vStall, 0.08, 2.15, 1.6, stallMat, { collide: true, floorY });
        }
        addBox(su + 0.1, floorY + 1.05, vStall + doorZOffset, 1.25, 2.0, 0.07, stallMat);
        // Porcelain toilet bowl & cistern
        addBox(su, floorY + 0.22, vStall - doorZOffset * 0.42, 0.42, 0.4, 0.56, porcelainMat);
        addBox(su, floorY + 0.55, vStall - doorZOffset * 0.68, 0.44, 0.36, 0.2, porcelainMat);
      }

      // Vanity washbasin counter + 3 ceramic basins + backlit LED mirror along center divider wall
      addBox(21.5, floorY + 0.42, vCounter, 4.8, 0.84, 0.64, darkMetalMat, { collide: true, floorY });
      for (const bu of [19.9, 21.5, 23.1]) {
        addBox(bu, floorY + 0.87, vCounter, 0.56, 0.12, 0.44, porcelainMat);
        addBox(bu, floorY + 0.98, vCounter + (isGents ? 0.18 : -0.18), 0.05, 0.14, 0.12, stainlessMat);
      }
      addBox(21.5, floorY + 1.62, vMirror, 4.4, 1.05, 0.04, mirrorMat);
      addBox(21.5, floorY + 2.22, vMirror, 4.4, 0.06, 0.08, ceilingStripMat);
      addCeilingFixture(21.2, ceilingY, isGents ? 55.8 : 61.0, 0);
    }
  };

  // =========================================================================
  // STAIRWELLS & FLOOR SLABS (Ground=0, 1st=3.5, 2nd=7.0)
  // =========================================================================
  const staircases = [
    { u: 15.2, vCenter: 22.4, width: 3.2, run: 8.2, baseHeight: 0, riseHeight: floorHeight, climbsPosV: true },
    { u: 19.4, vCenter: 22.4, width: 3.2, run: 8.2, baseHeight: floorHeight, riseHeight: floorHeight, climbsPosV: false },
    { u: 15.2, vCenter: 70.4, width: 3.2, run: 8.2, baseHeight: 0, riseHeight: floorHeight, climbsPosV: true },
    { u: 19.4, vCenter: 70.4, width: 3.2, run: 8.2, baseHeight: floorHeight, riseHeight: floorHeight, climbsPosV: false },
  ];

  const firstFloorShape = buildShape(rings);
  const secondFloorShape = buildShape(rings);

  const uvToShapeXY = (u, v) => {
    const worldPt = new THREE.Vector3(u, 0, -v).applyMatrix4(interiorGroup.matrixWorld);
    return { x: worldPt.x, y: -worldPt.z };
  };

  for (const s of staircases) {
    const vMin = s.vCenter - s.run / 2;
    const vMax = s.vCenter + s.run / 2;
    const vStart = s.climbsPosV ? vMin : vMax;
    const vEnd = s.climbsPosV ? vMax : vMin;
    const dirV = s.climbsPosV ? 1 : -1;

    const hu = s.width / 2 + 0.35;
    const hvMin = vMin - 0.35;
    const hvMax = vMax + 0.35;
    const corners = [
      uvToShapeXY(s.u - hu, hvMin),
      uvToShapeXY(s.u + hu, hvMin),
      uvToShapeXY(s.u + hu, hvMax),
      uvToShapeXY(s.u - hu, hvMax),
    ];
    const hole = new THREE.Path();
    hole.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i++) hole.lineTo(corners[i].x, corners[i].y);
    hole.closePath();

    if (s.baseHeight < 0.5) firstFloorShape.holes.push(hole);
    else secondFloorShape.holes.push(hole);

    stairwellHolesUV.push({
      u: s.u,
      width: s.width + 0.4,
      vStart,
      vEnd,
      run: s.run,
      baseHeight: s.baseHeight,
      riseHeight: s.riseHeight,
      climbsPosV: s.climbsPosV,
    });

    const steps = 12;
    const stepD = s.run / steps;
    const stepH = s.riseHeight / steps;
    for (let i = 0; i < steps; i++) {
      const h = (i + 1) * stepH;
      const tMesh = new THREE.Mesh(new THREE.BoxGeometry(s.width, h, stepD + 0.03), stairMat);
      tMesh.position.set(s.u, s.baseHeight + h / 2, -(vStart + dirV * (i + 0.5) * stepD));
      tMesh.receiveShadow = true;
      interiorGroup.add(tMesh);
    }

    const railLen = Math.hypot(s.run, s.riseHeight);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, railLen, 0.1), railMat);
      rail.position.set(
        s.u + side * (s.width / 2 + 0.1),
        s.baseHeight + s.riseHeight / 2 + 0.9,
        -s.vCenter
      );
      rail.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, s.riseHeight / railLen, -(dirV * s.run) / railLen)
      );
      interiorGroup.add(rail);
    }

    // Properly oriented 2-sided stairwell sign (NEVER mirrored!)
    addRoomSign(
      s.u,
      s.baseHeight + 2.55,
      vStart + dirV * 0.4,
      s.baseHeight < 0.5 ? '↑ STAIRS TO 1ST FLOOR' : '↑ STAIRS TO 2ND FLOOR',
      0,
      '#1e293b',
      2.6,
      true
    );
  }

  // World-space upper floor slabs
  const slabMeshes = [];
  for (const [shape, yLvl] of [
    [firstFloorShape, floorHeight],
    [secondFloorShape, floorHeight * 2],
  ]) {
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const slab = new THREE.Mesh(geo, slabMat);
    slab.position.y = yLvl;
    slab.receiveShadow = true;
    slabMeshes.push(slab);
  }

  // Ground interior terrazzo tiles across every wing (including East alcove u=24..40, v=53..76!)
  for (const [u0, u1, v0, v1] of [
    [-24, 24.5, 0.5, 16],
    [0, 24.5, 16, 28],
    [-24, 24.5, 28, 40.5],
    [0, 24.5, 40.5, 52],
    [-23.5, 39.8, 52, 64.8],
    [0, 39.8, 64.8, 76],
    [-23.5, 25.0, 76, 90.2],
  ]) {
    const gf = new THREE.Mesh(new THREE.PlaneGeometry(u1 - u0, v1 - v0), slabMat);
    gf.rotation.x = -Math.PI / 2;
    gf.position.set((u0 + u1) / 2, 0.055, -((v0 + v1) / 2));
    gf.receiveShadow = true;
    interiorGroup.add(gf);
  }

  // Emerald corridor wayfinding runner on EVERY floor leading straight from main gate down spine!
  for (const fy of [0.068, floorHeight + 0.025, floorHeight * 2 + 0.025]) {
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 76.0), runnerMat);
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(5.4, fy, -39.0);
    interiorGroup.add(runner);
  }

  // =========================================================================
  // GROUND FLOOR (y = 0.05) — ALL ROOMS 100% ENCLOSED & WAYFINDING-CLEAR
  // =========================================================================
  {
    const y = 0.05;
    const cy = floorHeight - 0.14;

    // 1. Entrance Foyer & Reception (clear sightline straight from gate u=0, v=0 down runner u=5.4!)
    // Reception desk set neatly on right edge of foyer facing the gate without blocking corridor
    addBox(9.6, y + 0.52, 8.5, 1.1, 1.04, 4.4, wallMat, { collide: true, floorY: y });
    addBox(9.6, y + 1.08, 8.5, 1.25, 0.1, 4.6, accentWallMat);
    addComputerDesk(10.6, y, 8.5, -Math.PI / 2, false);
    addRoomSign(9.6, y + 2.55, 8.5, "SUBMISSION DESK [E] · INFO", -Math.PI / 2, '#1e3a2f', 2.8, true);

    // Waiting sofas & Directory Board along left/front wall without obstructing runner
    addBox(0.8, y + 0.26, 12.2, 2.8, 0.45, 0.9, cushionBlueMat, { collide: true, floorY: y });
    addSeat(0.2, y, 12.2, Math.PI, 'Press F to sit in Reception Lounge');
    addSeat(1.4, y, 12.2, Math.PI, 'Press F to sit in Reception Lounge');
    addWallBoard(3.8, y + 1.85, 15.6, 4.4, 1.75, 0, {
      title: 'CAMPUS DIRECTORY · VPM POLYTECHNIC',
      lines: [
        'GROUND: I.T. Lab 1 (Left) · Principal · Electronics',
        '        Staff Room · Workshop · RO Water & Toilets',
        '1ST FL: Seminar · Lecture 101 · Server · Chem/Phys',
        '2ND FL: Central Library · CAD Studio · Exam Hall',
      ],
    });
    addIndoorPlant(-0.8, y, 2.2, 1.0);
    addIndoorPlant(11.4, y, 2.2, 1.0);

    // 2. Computer Lab 1 — I.T. Centre (SEALED v=0..16.2 right at u=-1.6 against real wing!)
    addPartitionWallAlongV(-1.6, y, 0.2, 16.2, 6.8, 2.6, true, true);
    addRoomSign(-1.44, y + 2.9, 6.8, '← COMPUTER & I.T. LAB 1', -Math.PI / 2, '#0f3d56', 2.7, true);
    addWallBoard(-23.6, y + 1.85, 8.0, 5.2, 1.9, Math.PI / 2, {
      bg: '#0c1c2c',
      accent: '#38bdf8',
      title: 'I.T. CENTRE · DATA STRUCTURES & C++ LAB',
      lines: [
        'void dijkstra(Graph &g, int src) { ... }',
        'Complexity: O((V + E) log V) with MinHeap',
        'Server Node: 10.20.4.12 · Dual Boot Linux/Win',
        'Keep workstations tidy · ID Card mandatory',
      ],
      codeMode: true,
    });
    for (const u of [-18.5, -14.5, -10.5, -6.5]) {
      for (const v of [4.5, 8.0, 11.5]) {
        addComputerDesk(u, y, v, Math.PI / 2, false);
      }
    }

    // 3. Principal's Office (SEALED 4-sided bay: u=12.4..24.5, v=0.2..16.0!)
    addPartitionWallAlongV(12.4, y, 0.2, 16.0, 7.6, 2.2, true, false);
    addPartitionWallAlongU(16.0, y, 12.4, 24.5, null, 0, false);
    addRoomSign(12.24, y + 2.9, 7.6, "PRINCIPAL'S OFFICE →", -Math.PI / 2, '#4c2c17', 2.6, true);
    addBox(18.6, y + 0.4, 8.0, 1.3, 0.78, 2.8, woodMat, { collide: true, floorY: y });
    addBox(18.6, y + 0.82, 8.0, 1.36, 0.06, 2.86, darkMetalMat);
    addSeat(19.9, y, 8.0, -Math.PI / 2, 'Press F to sit at Principal Desk');
    addSeat(17.3, y, 7.2, Math.PI / 2, 'Press F to sit in Principal Office');
    addSeat(17.3, y, 8.8, Math.PI / 2, 'Press F to sit in Principal Office');
    addBox(22.8, y + 1.1, 8.0, 0.55, 2.2, 4.6, bookShelfMat, { collide: true, floorY: y });
    addIndoorPlant(22.4, y, 3.0, 1.0);

    // 4. Electronics & Embedded Systems Lab (SEALED u=1.8 + return caps v=28.0 & v=40.5!)
    addPartitionWallAlongV(1.8, y, 28.0, 40.5, 34.2, 2.6, true, true);
    addPartitionWallAlongU(28.0, y, -1.9, 1.8, null, 0, false);
    addPartitionWallAlongU(40.5, y, -2.9, 1.8, null, 0, false);
    addRoomSign(1.96, y + 2.9, 34.2, '← ELECTRONICS LAB', Math.PI / 2, '#14532d', 2.6, true);
    addWallBoard(-23.4, y + 1.85, 34.2, 4.8, 1.8, Math.PI / 2, {
      bg: '#102a24',
      accent: '#34d399',
      title: 'ANALOG, DIGITAL & MICROCONTROLLER LAB',
      lines: [
        'Vout = - (Rf / Rin) * Vin  (Inverting Op-Amp)',
        'Oscilloscope: CH1 5V/div · Timebase 2ms',
        'STM32 / Arduino / FPGA Kit Check-out Desk',
      ],
      codeMode: true,
    });
    for (const u of [-17.5, -11.5, -5.5]) {
      for (const v of [31.8, 36.6]) {
        addBox(u, y + 0.44, v, 3.2, 0.88, 1.1, darkMetalMat, { collide: true, floorY: y });
        addBox(u - 0.8, y + 1.08, v, 0.55, 0.36, 0.38, stainlessMat);
        addBox(u - 0.8, y + 1.08, v - 0.2, 0.32, 0.22, 0.02, ledBlueMat);
        addBox(u + 0.5, y + 1.02, v, 0.45, 0.24, 0.3, safetyYellowMat);
        addSeat(u, y, v - 0.9, 0, 'Press F to sit at Electronics Bench');
      }
    }

    // 5. HOD & Faculty Staff Room (SEALED 3 interior walls: v=28.5, v=41.5, u=12.4!)
    addPartitionWallAlongV(12.4, y, 28.5, 41.5, 35.0, 2.2, true, false);
    addPartitionWallAlongU(28.5, y, 12.4, 24.5, null, 0, false);
    addPartitionWallAlongU(41.5, y, 12.4, 24.5, null, 0, false);
    addRoomSign(12.24, y + 2.9, 35.0, 'FACULTY & HOD ROOM →', -Math.PI / 2, '#334155', 2.6, true);
    for (const v of [31.8, 35.2, 38.6]) {
      addComputerDesk(18.0, y, v, -Math.PI / 2, false);
    }
    addBox(23.0, y + 1.0, 35.0, 0.6, 2.0, 5.2, darkMetalMat, { collide: true, floorY: y });

    // 6. Mechanical & Robotics Workshop (SEALED u=1.8 + return caps v=51.5 & v=65.4!)
    addPartitionWallAlongV(1.8, y, 51.5, 65.4, 58.4, 2.8, false, true);
    addPartitionWallAlongU(51.5, y, -2.9, 1.8, null, 0, false);
    addPartitionWallAlongU(65.4, y, -3.4, 1.8, null, 0, false);
    addRoomSign(1.96, y + 2.9, 58.4, '← MECHANICAL WORKSHOP', Math.PI / 2, '#78350f', 2.7, true);
    addBox(-10.0, y + 0.06, 58.4, 21.0, 0.02, 0.16, safetyYellowMat);
    for (const u of [-18.0, -12.5, -7.0]) {
      addBox(u, y + 0.72, 55.0, 2.4, 1.44, 1.2, darkMetalMat, { collide: true, floorY: y });
      addBox(u, y + 1.56, 55.0, 0.8, 0.24, 0.8, safetyYellowMat);
      addBox(u, y + 0.45, 61.6, 2.4, 0.9, 1.0, woodMat, { collide: true, floorY: y });
      addBox(u + 0.6, y + 1.02, 61.6, 0.35, 0.24, 0.35, stainlessMat);
    }
    addWallBoard(-23.2, y + 1.85, 58.4, 4.6, 1.75, Math.PI / 2, {
      bg: '#1c2530',
      accent: '#fbbf24',
      title: 'WORKSHOP SAFETY & CAD TOLERANCES',
      lines: [
        '1. Safety Goggles & Apron Mandatory on Machines',
        '2. Lathe Chuck Key Check Before Power ON',
        '3. CNC Milling Zeroing Tolerance: +/- 0.02 mm',
      ],
    });

    // 7. RO Water Purifier + Fully Enclosed Gents & Ladies Washrooms
    buildDrinkingWaterAndWashrooms(y, 'G');

    // 8. Rear Wing: Civil & Survey Material Testing Lab (SEALED u=-3.6..25.6 along v=77.4!)
    addPartitionWallAlongU(77.4, y, -3.6, 25.6, 5.4, 3.2, false, true);
    addRoomSign(5.4, y + 2.9, 77.24, 'CIVIL & TESTING LAB', 0, '#3f3f46', 2.7, true);
    for (const u of [-14.0, -6.0, 2.0, 10.0]) {
      addBox(u, y + 0.46, 83.8, 2.6, 0.92, 1.4, woodMat, { collide: true, floorY: y });
      addSeat(u, y, 82.4, 0, 'Press F to sit at Civil Survey Table');
    }
    addBox(17.5, y + 1.15, 84.5, 1.4, 2.3, 1.4, darkMetalMat, { collide: true, floorY: y });
    addBox(17.5, y + 1.2, 84.5, 0.7, 1.0, 0.7, safetyYellowMat);

    for (let v = 5; v <= 74; v += 8) addCeilingFixture(5.4, cy, v, Math.PI / 2);
    for (const [lu, lv] of [[-12, 8], [-12, 34.2], [-11, 58.4], [0, 83.5], [18, 8]]) {
      addCeilingFixture(lu, cy, lv, 0);
    }
  }

  // =========================================================================
  // 1ST FLOOR (y = 3.5m) — ALL ROOMS 100% ENCLOSED
  // =========================================================================
  {
    const y = floorHeight;
    const cy = floorHeight * 2 - 0.14;

    // 1. Seminar & A/V Auditorium (Front Left sealed at u=-1.6)
    addPartitionWallAlongV(-1.6, y, 0.2, 16.2, 7.5, 2.6, true, true);
    addRoomSign(-1.44, y + 2.9, 7.5, '← SEMINAR AUDITORIUM', -Math.PI / 2, '#581c87', 2.7, true);
    addWallBoard(-23.6, y + 1.9, 8.0, 6.2, 2.1, Math.PI / 2, {
      bg: '#0f172a',
      accent: '#c084fc',
      title: 'SEMINAR AUDITORIUM · INDUSTRY TALK SERIES',
      lines: [
        'Smart Grid Systems & Embedded AI on Edge',
        'Department of Computer & Electronics Engg.',
        'Acoustic Sound System · 4K Laser Projection',
      ],
    });
    addBox(-20.5, y + 0.56, 8.0, 0.9, 1.12, 1.2, woodMat, { collide: true, floorY: y });
    for (const u of [-16.0, -12.6, -9.2, -5.8]) {
      for (const v of [4.6, 8.0, 11.4]) {
        addSeat(u, y, v, -Math.PI / 2, 'Press F to sit in Seminar Auditorium');
      }
    }

    // 2. Exam Cell & Faculty Lounge (Front Right sealed 4 sides)
    addPartitionWallAlongV(12.4, y, 0.2, 16.0, 7.5, 2.2, true, false);
    addPartitionWallAlongU(16.0, y, 12.4, 24.5, null, 0, false);
    addRoomSign(12.24, y + 2.9, 7.5, 'EXAM CELL & LOUNGE →', -Math.PI / 2, '#1e3a5f', 2.6, true);
    addRoomSign(5.4, y + 2.9, 0.8, '↑ BALCONY TERRACE', 0, '#14532d', 2.8, true);
    addBox(18.2, y + 0.4, 8.0, 1.8, 0.78, 3.2, woodMat, { collide: true, floorY: y });
    addSeat(16.3, y, 8.0, Math.PI / 2, 'Press F to sit in Exam Cell');
    addSeat(20.1, y, 8.0, -Math.PI / 2, 'Press F to sit in Exam Cell');

    // 3. Smart Lecture Hall 101 (sealed u=1.8 + caps v=28.0 & v=40.5)
    addPartitionWallAlongV(1.8, y, 28.0, 40.5, 34.2, 2.6, false, true);
    addPartitionWallAlongU(28.0, y, -1.9, 1.8, null, 0, false);
    addPartitionWallAlongU(40.5, y, -2.9, 1.8, null, 0, false);
    addRoomSign(1.96, y + 2.9, 34.2, '← LECTURE HALL 101', Math.PI / 2, '#14532d', 2.6, true);
    addWallBoard(-23.4, y + 1.85, 34.2, 5.4, 1.85, Math.PI / 2, {
      bg: '#133126',
      accent: '#fde68a',
      title: 'ENGINEERING MATHEMATICS III · LAPLACE',
      lines: [
        'L{ f"(t) } = s^2 F(s) - s f(0) - f\'(0)',
        'Fourier Transform: F(w) = integral f(t) e^(-iwt) dt',
        'Quiz on Friday · Solve Problem Set 4.2',
      ],
    });
    for (const u of [-16.0, -11.6, -7.2, -2.8]) {
      for (const v of [31.6, 36.4]) {
        addBox(u, y + 0.38, v, 1.0, 0.76, 2.4, woodMat, { collide: true, floorY: y });
        addSeat(u + 0.9, y, v - 0.5, -Math.PI / 2, 'Press F to sit in Lecture Hall 101');
        addSeat(u + 0.9, y, v + 0.5, -Math.PI / 2, 'Press F to sit in Lecture Hall 101');
      }
    }

    // 4. Network & Server Room (sealed 3 interior walls: v=28.5, v=41.5, u=12.4)
    addPartitionWallAlongV(12.4, y, 28.5, 41.5, 35.0, 2.0, true, false);
    addPartitionWallAlongU(28.5, y, 12.4, 24.5, null, 0, false);
    addPartitionWallAlongU(41.5, y, 12.4, 24.5, null, 0, false);
    addRoomSign(12.24, y + 2.9, 35.0, 'NETWORK & SERVER NOC →', -Math.PI / 2, '#0c4a6e', 2.7, true);
    for (const v of [31.2, 33.8, 36.4, 39.0]) {
      addBox(21.2, y + 1.15, v, 1.1, 2.3, 1.15, serverFrontMat, { collide: true, floorY: y });
    }
    addComputerDesk(15.8, y, 35.0, -Math.PI / 2, true);

    // 5. Applied Physics & Chemistry Lab (sealed u=1.8 + caps v=51.5 & v=65.4)
    addPartitionWallAlongV(1.8, y, 51.5, 65.4, 58.4, 2.6, true, true);
    addPartitionWallAlongU(51.5, y, -2.9, 1.8, null, 0, false);
    addPartitionWallAlongU(65.4, y, -3.4, 1.8, null, 0, false);
    addRoomSign(1.96, y + 2.9, 58.4, '← PHYSICS & CHEM LAB', Math.PI / 2, '#1e3a5f', 2.7, true);
    addWallBoard(-23.2, y + 1.85, 58.4, 4.8, 1.8, Math.PI / 2, {
      bg: '#102436',
      accent: '#7dd3fc',
      title: 'APPLIED OPTICS & ANALYTICAL CHEMISTRY LAB',
      lines: [
        'n * lambda = d * sin(theta)  (Diffraction Grating)',
        'M1 * V1 = M2 * V2  (Titration Normality)',
        'Fume Hood Exhaust Active · Wear Lab Coat',
      ],
    });
    for (const u of [-16.0, -9.5, -3.2]) {
      addBox(u, y + 0.45, 58.4, 2.8, 0.9, 1.4, darkMetalMat, { collide: true, floorY: y });
      addBox(u, y + 1.25, 58.4, 2.4, 0.7, 0.3, glassPartMat);
      addBox(u - 0.5, y + 1.05, 58.0, 0.25, 0.32, 0.25, ledBlueMat);
      addBox(u + 0.5, y + 1.05, 58.8, 0.28, 0.36, 0.28, stainlessMat);
      addSeat(u, y, 56.6, 0, 'Press F to sit at Physics/Chem Lab');
    }

    // 6. RO Water + Washrooms (1st Floor)
    buildDrinkingWaterAndWashrooms(y, '1F');

    // 7. Rear Wing: AI Lab 2 & Lecture Hall 102 (sealed along v=77.4!)
    addPartitionWallAlongU(77.4, y, -3.6, 25.6, 5.4, 3.2, false, true);
    addPartitionWallAlongV(6.2, y, 77.4, 90.0, 83.8, 2.6, true, true);
    addRoomSign(1.8, y + 2.9, 77.24, 'AI & NETWORK LAB 2', 0, '#0f3d56', 2.4, true);
    addRoomSign(14.5, y + 2.9, 77.24, 'LECTURE HALL 102', 0, '#14532d', 2.4, true);
    for (const u of [-16.0, -10.0, -4.0]) {
      for (const v of [81.2, 85.8]) {
        addComputerDesk(u, y, v, Math.PI / 2, true);
      }
    }
    for (const u of [11.0, 15.5, 20.0]) {
      addBox(u, y + 0.38, 83.8, 1.0, 0.76, 3.4, woodMat, { collide: true, floorY: y });
      addSeat(u + 0.9, y, 83.8, -Math.PI / 2, 'Press F to sit in Lecture Hall 102');
    }

    for (let v = 5; v <= 74; v += 8) addCeilingFixture(5.4, cy, v, Math.PI / 2);
    for (const [lu, lv] of [[-12, 8], [-12, 34.2], [-11, 58.4], [-9, 83.8], [15, 83.8]]) {
      addCeilingFixture(lu, cy, lv, 0);
    }
  }

  // =========================================================================
  // 2ND FLOOR (y = 7.0m) — LIBRARY, BOARDROOM, CAD STUDIO, EXAM HALL
  // =========================================================================
  {
    const y = floorHeight * 2;
    const cy = floorHeight * 3 - 0.14;

    // 1. Central Engineering Library (Front Left sealed at u=-1.6)
    addPartitionWallAlongV(-1.6, y, 0.2, 16.2, 7.2, 2.8, true, true);
    addRoomSign(-1.44, y + 2.9, 7.2, '← CENTRAL LIBRARY', -Math.PI / 2, '#6b2f1a', 2.7, true);
    addBox(-4.2, y + 0.5, 4.4, 1.1, 1.0, 2.8, woodMat, { collide: true, floorY: y });
    for (const u of [-18.5, -14.5, -10.5]) {
      addBox(u, y + 1.15, 4.8, 0.72, 2.3, 4.2, bookShelfMat, { collide: true, floorY: y });
      addBox(u, y + 1.15, 11.4, 0.72, 2.3, 3.8, bookShelfMat, { collide: true, floorY: y });
    }
    for (const [ru, rv] of [[-6.8, 11.2], [-21.2, 8.2]]) {
      addBox(ru, y + 0.38, rv, 2.2, 0.76, 1.2, woodMat, { collide: true, floorY: y });
      addBox(ru, y + 0.94, rv, 0.24, 0.32, 0.24, warmLampGlowMat);
      addSeat(ru - 0.5, y, rv - 0.9, 0, 'Press F to sit and read in Library');
      addSeat(ru + 0.5, y, rv + 0.9, Math.PI, 'Press F to sit and read in Library');
    }

    // 2. Placement & Executive Boardroom (Front Right sealed 4 sides)
    addPartitionWallAlongV(12.4, y, 0.2, 16.0, 7.5, 2.4, true, false);
    addPartitionWallAlongU(16.0, y, 12.4, 24.5, null, 0, false);
    addRoomSign(12.24, y + 2.9, 7.5, 'BOARDROOM & PLACEMENT →', -Math.PI / 2, '#1e293b', 2.7, true);
    addRoomSign(5.4, y + 2.9, 0.8, '↑ BALCONY TERRACE', 0, '#14532d', 2.8, true);
    addBox(18.5, y + 0.4, 8.0, 2.2, 0.78, 6.2, woodMat, { collide: true, floorY: y });
    for (const v of [5.8, 7.3, 8.8, 10.3]) {
      addSeat(16.7, y, v, Math.PI / 2, 'Press F to sit at Boardroom Table');
      addSeat(20.3, y, v, -Math.PI / 2, 'Press F to sit at Boardroom Table');
    }

    // 3. CAD, AutoCAD & VLSI Design Studio (sealed u=1.8 + caps v=28.0 & v=40.5)
    addPartitionWallAlongV(1.8, y, 28.0, 40.5, 34.2, 2.6, true, true);
    addPartitionWallAlongU(28.0, y, -1.9, 1.8, null, 0, false);
    addPartitionWallAlongU(40.5, y, -2.9, 1.8, null, 0, false);
    addRoomSign(1.96, y + 2.9, 34.2, '← CAD & VLSI STUDIO', Math.PI / 2, '#0f3d56', 2.6, true);
    addWallBoard(-23.4, y + 1.85, 34.2, 4.8, 1.8, Math.PI / 2, {
      bg: '#0c2340',
      accent: '#34d399',
      title: 'AUTOCAD 3D & VLSI LAYOUT STUDIO',
      lines: [
        'SolidWorks Assembly · Finite Element Stress Mesh',
        'Verilog HDL Synthesis · 45nm CMOS Layout',
        'Large-Format A0 Plotter Station at Rear',
      ],
      codeMode: true,
    });
    for (const u of [-16.5, -11.5, -6.5]) {
      for (const v of [31.8, 36.6]) {
        addComputerDesk(u, y, v, Math.PI / 2, true);
      }
    }

    // 4. Student Makerspace & 3D Printing Lab (sealed 3 interior walls: v=28.5, v=41.5, u=12.4)
    addPartitionWallAlongV(12.4, y, 28.5, 41.5, 35.0, 2.2, true, false);
    addPartitionWallAlongU(28.5, y, 12.4, 24.5, null, 0, false);
    addPartitionWallAlongU(41.5, y, 12.4, 24.5, null, 0, false);
    addRoomSign(12.24, y + 2.9, 35.0, 'INNOVATION & 3D LAB →', -Math.PI / 2, '#7c2d12', 2.7, true);
    addBox(19.0, y + 0.44, 34.8, 1.8, 0.88, 4.4, woodMat, { collide: true, floorY: y });
    for (const pv of [33.4, 36.2]) {
      addBox(19.2, y + 1.18, pv, 0.52, 0.56, 0.52, darkMetalMat);
      addBox(19.2, y + 1.05, pv, 0.34, 0.04, 0.34, ledBlueMat);
    }
    addSeat(17.2, y, 34.8, Math.PI / 2, 'Press F to sit at Makerspace Bench');

    // 5. Quiet Study & Reference Lounge (sealed u=1.8 + caps v=51.5 & v=65.4)
    addPartitionWallAlongV(1.8, y, 51.5, 65.4, 58.4, 2.6, true, true);
    addPartitionWallAlongU(51.5, y, -2.9, 1.8, null, 0, false);
    addPartitionWallAlongU(65.4, y, -3.4, 1.8, null, 0, false);
    addRoomSign(1.96, y + 2.9, 58.4, '← QUIET STUDY LOUNGE', Math.PI / 2, '#6b2f1a', 2.7, true);
    addBox(-22.8, y + 1.15, 58.4, 0.72, 2.3, 7.6, bookShelfMat, { collide: true, floorY: y });
    for (const u of [-16.0, -10.0, -4.0]) {
      addBox(u, y + 0.38, 58.4, 1.4, 0.76, 4.8, woodMat, { collide: true, floorY: y });
      addBox(u, y + 0.94, 57.0, 0.24, 0.32, 0.24, warmLampGlowMat);
      addBox(u, y + 0.94, 59.8, 0.24, 0.32, 0.24, warmLampGlowMat);
      addSeat(u + 1.0, y, 57.0, -Math.PI / 2, 'Press F to sit in Quiet Study Lounge');
      addSeat(u + 1.0, y, 59.8, -Math.PI / 2, 'Press F to sit in Quiet Study Lounge');
    }

    // 6. RO Water + Washrooms (2nd Floor)
    buildDrinkingWaterAndWashrooms(y, '2F');

    // 7. Grand Engineering Drawing & Exam Hall (Rear Wing sealed along v=77.4)
    addPartitionWallAlongU(77.4, y, -3.6, 25.6, 5.4, 3.2, false, true);
    addRoomSign(5.4, y + 2.9, 77.24, 'DRAWING & EXAM HALL', 0, '#1e3a2f', 2.7, true);
    for (const u of [-16.0, -10.0, -4.0, 2.0, 8.5, 15.0]) {
      for (const v of [81.6, 85.8]) {
        addBox(u, y + 0.42, v, 1.5, 0.82, 0.95, woodMat, { collide: true, floorY: y });
        addSeat(u, y, v - 0.85, 0, 'Press F to sit at Drawing/Exam Desk');
      }
    }

    for (let v = 5; v <= 74; v += 8) addCeilingFixture(5.4, cy, v, Math.PI / 2);
    for (const [lu, lv] of [[-12, 8], [-12, 34.2], [-11, 58.4], [1, 83.8], [18, 8]]) {
      addCeilingFixture(lu, cy, lv, 0);
    }
  }

  // --- Hardware PointLights (2 on mobile, 3 on PC; interior stays crisp via emissive bounce) ---
  const lightSpecs = lowPower
    ? [
        [0.0, 3.12, 32.0, 4.4, 6.2, 46],
        [2.0, floorHeight * 1.6 + 3.0, 46.0, 4.6, 6.4, 54],
      ]
    : [
        [-3.0, 3.12, 12.0, 4.2, 6.0, 36],
        [4.0, floorHeight + 3.12, 42.0, 4.2, 6.2, 42],
        [3.0, floorHeight * 2 + 3.12, 50.0, 4.4, 6.4, 46],
      ];
  for (const [u, yPos, v, dayI, nightI, range] of lightSpecs) {
    const light = new THREE.PointLight(0xfdf8ec, dayI, range, 1.45);
    light.position.set(u, yPos, -v);
    interiorGroup.add(light);
    ceilingLights.push({ light, dayIntensity: dayI, nightIntensity: nightI });
  }

  // Collapse ~900+ static interior meshes into ~25 batched draw calls
  batchGroupMeshes(interiorGroup, { forceNoCastShadow: true });

  const toWorldPoint = (u, y, v, lookU, lookV) => {
    const p = new THREE.Vector3(u, y, -v).applyMatrix4(interiorGroup.matrixWorld);
    const l = new THREE.Vector3(lookU, y, -lookV).applyMatrix4(interiorGroup.matrixWorld);
    return { x: p.x, y, z: p.z, lookX: l.x, lookZ: l.z };
  };

  const teleportPoints = {
    // Enter right onto the emerald main spine runner with unobstructed sightlines!
    polytechnicGround: toWorldPoint(3.4, 0, 2.2, 5.4, 18.0),
    polytechnicFirstFloor: toWorldPoint(8.5, floorHeight, 26.0, 5.4, 42.0),
    polytechnicSecondFloor: toWorldPoint(8.5, floorHeight * 2, 16.0, -10.0, 8.0),
    computerLab: toWorldPoint(-3.5, 0, 6.8, -14.0, 8.0),
  };

  const stairTransform = {
    mx: bestEdge.mx,
    mz: bestEdge.mz,
    tx: Math.cos(interiorGroup.rotation.y),
    tz: -Math.sin(interiorGroup.rotation.y),
    nx: -Math.sin(interiorGroup.rotation.y),
    nz: -Math.cos(interiorGroup.rotation.y),
  };

  function getStairElevationAt(worldX, worldZ, currentY) {
    const dx = worldX - stairTransform.mx;
    const dz = worldZ - stairTransform.mz;
    const u = dx * stairTransform.tx + dz * stairTransform.tz;
    const v = dx * stairTransform.nx + dz * stairTransform.nz;

    for (const s of stairwellHolesUV) {
      if (Math.abs(u - s.u) > s.width / 2) continue;
      const vMin = Math.min(s.vStart, s.vEnd);
      const vMax = Math.max(s.vStart, s.vEnd);
      if (v < vMin || v > vMax) continue;
      const progress = s.climbsPosV ? (v - s.vStart) / s.run : (s.vStart - v) / s.run;
      const clamped = Math.max(0, Math.min(1, progress));
      const expectedY = s.baseHeight + clamped * s.riseHeight;
      if (Math.abs(currentY - expectedY) <= 1.85) return expectedY;
    }
    return null;
  }

  const indoorBaseColor = new THREE.Color(0xfdfbf5);
  const indoorTintScratch = new THREE.Color();

  function updateLighting(nightFactor, lampColor) {
    const nf = Math.max(0, Math.min(1, nightFactor));
    indoorTintScratch.copy(indoorBaseColor).lerp(lampColor, nf * 0.22);
    const indoorTint = indoorTintScratch;

    for (const mat of ceilingPanelMats) {
      mat.emissive.copy(indoorTint);
      mat.emissiveIntensity = 1.45 + nf * 0.35;
    }
    for (const mat of ambientBounceMats) {
      const base = mat.userData.baseEmissiveIntensity ?? 0.38;
      mat.emissiveIntensity = base * (1.0 + nf * 0.22);
    }
    for (const mat of displayEmissiveMats) {
      mat.emissiveIntensity = 1.2 + nf * 0.45;
    }
    for (const { light, dayIntensity, nightIntensity } of ceilingLights) {
      light.color.copy(indoorTint);
      light.intensity = dayIntensity + nf * (nightIntensity - dayIntensity);
    }
  }

  const submissionDeskWorld = new THREE.Vector3(8.0, 0, -8.5).applyMatrix4(interiorGroup.matrixWorld);

  return {
    interiorGroup,
    slabMeshes,
    colliderBoxes,
    seats,
    floorHeights: [floorHeight, floorHeight * 2],
    teleportPoints,
    submissionDeskPos: { x: submissionDeskWorld.x, y: 0, z: submissionDeskWorld.z },
    getStairElevationAt,
    updateLighting,
  };
}
