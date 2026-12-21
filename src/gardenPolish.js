import * as THREE from 'three';

/**
 * Lush botanical courtyard garden strictly fitted INSIDE the red box right of Gate 1:
 * bounded by Outer West Wall, Gate 1 South Bridge Wall, Gate 2 North Wall, and the West Canal bank.
 * Never touches or moves any walls or gates; keeps low hedges along Gate 2's window side so players
 * inside Gate 2 tunnel enjoy a clear panoramic view of the garden, lotus planter, bollards, and river!
 */
export function createGate1RightGarden({
  uMin,
  uMax,
  vMin,
  vMax,
  fromUV,
  eastNormal,
  southNormal,
  lampPoolMat,
}) {
  const group = new THREE.Group();
  const colliders = [];
  const seats = [];
  const poolMeshes = [];

  const widthU = uMax - uMin;
  const spanV = vMax - vMin;
  if (widthU < 4.0 || spanV < 6.0) {
    return { group, colliders, seats, poolMeshes, updateLighting: () => {} };
  }

  const centerU = (uMin + uMax) * 0.5;
  const centerV = (vMin + vMax) * 0.5;
  const origin = fromUV(centerU, centerV);
  const yaw = Math.atan2(eastNormal.x, eastNormal.z);

  const root = new THREE.Group();
  root.position.set(origin.x, 0, origin.z);
  root.rotation.y = yaw;
  // In `root` local coords: +Z = East (toward canal), -Z = West (outer wall/gate),
  // +X = North (toward Gate 1? Wait: check cross product!)
  // Right-handed: yRot(yaw) maps local +Z -> (sin(yaw), cos(yaw)) = eastNormal!
  // Local +X -> (cos(yaw), -sin(yaw)) = (eastNormal.z, -eastNormal.x) = -southNormal!
  // Therefore: -X = +southNormal (toward Gate 2 wall), +X = -southNormal (toward Gate 1 wall).
  group.add(root);

  const halfV = spanV * 0.5;
  const halfU = widthU * 0.5;

  // --- Rich Mowed Emerald Lawn Texture (cached procedural CanvasTexture) ---
  const lawnCanvas = document.createElement('canvas');
  lawnCanvas.width = 256;
  lawnCanvas.height = 256;
  const lctx = lawnCanvas.getContext('2d');
  for (let i = 0; i < 8; i++) {
    lctx.fillStyle = i % 2 === 0 ? '#3f8f45' : '#37823d';
    lctx.fillRect(0, i * 32, 256, 32);
  }
  for (let i = 0; i < 2400; i++) {
    const x = (i * 89) % 256;
    const y = (i * 157) % 256;
    lctx.fillStyle = i % 3 === 0 ? 'rgba(134,239,172,0.14)' : 'rgba(20,60,28,0.14)';
    lctx.fillRect(x, y, 2, 2);
  }
  const lawnTex = new THREE.CanvasTexture(lawnCanvas);
  lawnTex.colorSpace = THREE.SRGBColorSpace;
  lawnTex.wrapS = THREE.RepeatWrapping;
  lawnTex.wrapT = THREE.RepeatWrapping;
  lawnTex.repeat.set(Math.max(2, spanV / 6), Math.max(2, widthU / 6));

  const lawnMat = new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 0.92 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xcfc7b8, roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb7afa1, roughness: 0.84 });
  const pathTileMat = new THREE.MeshStandardMaterial({ color: 0xc8b39a, roughness: 0.86 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x246b32, roughness: 0.9 });
  const hedgeTopMat = new THREE.MeshStandardMaterial({ color: 0x2e803b, roughness: 0.88 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.92 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.78 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x26313b, metalness: 0.55, roughness: 0.45 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6e767c, roughness: 0.94 });

  // 1. Manicured Lawn Slab (cleanly recessed inside walls)
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(spanV, 0.08, widthU), lawnMat);
  lawn.position.set(0, 0.04, 0);
  lawn.receiveShadow = true;
  root.add(lawn);

  // 2. Sandstone Border Curbs framing all 4 inner edges
  const cH = 0.22;
  const cW = 0.28;
  for (const sx of [-halfV + cW * 0.5, halfV - cW * 0.5]) {
    const sideCurb = new THREE.Mesh(new THREE.BoxGeometry(cW, cH, widthU), curbMat);
    sideCurb.position.set(sx, cH * 0.5, 0);
    sideCurb.receiveShadow = true;
    root.add(sideCurb);
  }
  for (const sz of [-halfU + cW * 0.5, halfU - cW * 0.5]) {
    const endCurb = new THREE.Mesh(new THREE.BoxGeometry(spanV, cH, cW), curbMat);
    endCurb.position.set(0, cH * 0.5, sz);
    endCurb.receiveShadow = true;
    root.add(endCurb);
  }

  // 3. Low Sculpted Perimeter Hedges (kept LOW ~0.42m along Gate 2 window side `-X` so sightlines stay wide open!)
  const hCountG1 = Math.max(2, Math.floor((widthU - 2.2) / 2.2));
  const hCountG2 = Math.max(2, Math.floor((widthU - 2.4) / 2.6));
  const hedgePositions = [
    // Along Gate 1 bridge wall (+X)
    ...Array.from({ length: hCountG1 }, (_, i) => ({
      x: halfV - 0.85,
      z: -halfU + 1.5 + (i / Math.max(1, hCountG1 - 1)) * (widthU - 3.0),
      w: 0.82,
      d: 1.95,
      h: 0.62,
    })),
    // Along Gate 2 window wall (-X) — deliberately LOW so players inside Gate 2 see right over it!
    ...Array.from({ length: hCountG2 }, (_, i) => ({
      x: -halfV + 0.82,
      z: -halfU + 1.6 + (i / Math.max(1, hCountG2 - 1)) * (widthU - 3.2),
      w: 0.72,
      d: 2.0,
      h: 0.42,
    })),
  ];
  for (const hp of hedgePositions) {
    const hBox = new THREE.Mesh(new THREE.BoxGeometry(hp.w, hp.h, hp.d), hedgeMat);
    hBox.position.set(hp.x, 0.08 + hp.h * 0.5, hp.z);
    hBox.castShadow = false;
    hBox.receiveShadow = true;
    const hCap = new THREE.Mesh(new THREE.BoxGeometry(hp.w - 0.08, 0.1, hp.d - 0.08), hedgeTopMat);
    hCap.position.set(hp.x, 0.08 + hp.h + 0.02, hp.z);
    root.add(hBox, hCap);
  }

  // 4. Curved Stepping-Stone Pathway & Central Circular Lotus Fountain Planter
  const centerR = Math.min(2.6, Math.min(spanV, widthU) * 0.22);
  const plazaRing = new THREE.Mesh(new THREE.CylinderGeometry(centerR + 1.25, centerR + 1.35, 0.09, 28), pathTileMat);
  plazaRing.position.set(0, 0.055, 0);
  plazaRing.receiveShadow = true;
  root.add(plazaRing);

  // Ornamental circular fountain basin with calm turquoise water + pink lotus blooms!
  const basinWall = new THREE.Mesh(
    new THREE.TorusGeometry(centerR * 0.72, 0.24, 8, 24),
    stoneMat
  );
  basinWall.rotation.x = Math.PI / 2;
  basinWall.position.set(0, 0.34, 0);
  root.add(basinWall);
  const basinBase = new THREE.Mesh(
    new THREE.CylinderGeometry(centerR * 0.72, centerR * 0.78, 0.38, 24),
    stoneMat
  );
  basinBase.position.set(0, 0.19, 0);
  root.add(basinBase);
  const basinWater = new THREE.Mesh(
    new THREE.CircleGeometry(centerR * 0.66, 22),
    new THREE.MeshStandardMaterial({ color: 0x22a6b3, roughness: 0.12, metalness: 0.35 })
  );
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.set(0, 0.39, 0);
  root.add(basinWater);
  const spoutCol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.92, 12), curbMat);
  spoutCol.position.set(0, 0.56, 0);
  const spoutBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.26, 0.2, 16), stoneMat);
  spoutBowl.position.set(0, 1.0, 0);
  const spoutWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.56, 14),
    new THREE.MeshStandardMaterial({ color: 0x67e8f9, roughness: 0.1, emissive: 0x0e7490, emissiveIntensity: 0.25 })
  );
  spoutWater.rotation.x = -Math.PI / 2;
  spoutWater.position.set(0, 1.11, 0);
  root.add(spoutCol, spoutBowl, spoutWater);

  // Floating lotus pads + pink lotus blossoms on the fountain surface
  const padMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
  const lotusMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0x831843, emissiveIntensity: 0.18, roughness: 0.6 });
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI * 0.5) + 0.35;
    const pr = centerR * 0.4;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 10), padMat);
    pad.position.set(Math.cos(a) * pr, 0.405, Math.sin(a) * pr);
    const bloom = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 6), lotusMat);
    bloom.rotation.x = Math.PI;
    bloom.position.set(Math.cos(a) * pr, 0.49, Math.sin(a) * pr);
    root.add(pad, bloom);
  }
  colliders.push({ cx: 0, cz: 0, hw: centerR * 0.78, hd: centerR * 0.78 });

  // Stepping stones leading radially across the lawn toward Gate 1, Gate 2, canal view, and West edge
  for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
    for (let d = centerR + 1.9; d < Math.min(halfV, halfU) - 0.9; d += 1.35) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.08, 10), pathTileMat);
      st.position.set(Math.cos(ang) * d, 0.058, Math.sin(ang) * d);
      st.receiveShadow = true;
      root.add(st);
    }
  }

  // 5. Decorative Wooden Garden Benches (facing central lotus fountain!)
  for (const side of [-1, 1]) {
    const bench = new THREE.Group();
    const bx = side * (centerR + 2.35);
    bench.position.set(bx, 0, -0.2);
    bench.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;

    const seatPlank = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.52), woodMat);
    seatPlank.position.set(0, 0.46, 0);
    const backRest = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.36, 0.08), woodMat);
    backRest.position.set(0, 0.74, -0.22);
    backRest.rotation.x = -0.18;
    for (const lx of [-0.68, 0.68]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.46), ironMat);
      leg.position.set(lx, 0.23, 0);
      bench.add(leg);
    }
    bench.add(seatPlank, backRest);
    root.add(bench);
    colliders.push({ cx: bx, cz: -0.2, hw: 0.36, hd: 0.92 });
  }

  // 6. Colorful Layered Flowering Shrub Clusters (Bougainvillea, Marigold, Hibiscus, Jasmine)
  const flowerColors = [0xec4899, 0xf59e0b, 0xfb7185, 0xf8fafc, 0xc084fc];
  const flowerCoords = [
    [-halfV + 2.1, -halfU + 2.2], [-halfV + 2.4, halfU - 2.3],
    [halfV - 2.2, -halfU + 2.4], [halfV - 2.3, halfU - 2.2],
    [-halfV + 2.2, 0.9], [halfV - 2.2, -0.9],
    [-2.4, halfU - 1.9], [2.4, halfU - 1.9],
    [-2.8, -halfU + 2.0], [2.8, -halfU + 2.0],
  ];
  flowerCoords.forEach(([fx, fz], idx) => {
    if (Math.abs(fx) > halfV - 1.1 || Math.abs(fz) > halfU - 1.1) return;
    const bushCol = idx % 2 === 0 ? 0x2d7a36 : 0x3b8c3e;
    const bushMat = new THREE.MeshStandardMaterial({ color: bushCol, roughness: 0.9 });
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), bushMat);
    bush.scale.set(1.15, 0.72, 1.05);
    bush.position.set(fx, 0.42, fz);
    root.add(bush);

    const fMat = new THREE.MeshStandardMaterial({
      color: flowerColors[idx % flowerColors.length],
      roughness: 0.65,
    });
    for (let k = 0; k < 5; k++) {
      const a = k * 1.25 + idx;
      const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), fMat);
      blossom.position.set(fx + Math.cos(a) * 0.44, 0.56 + (k % 2) * 0.14, fz + Math.sin(a) * 0.4);
      root.add(blossom);
    }
  });

  // 7. Decorative River Rocks along the canal bank side (+Z)
  for (let i = 0; i < 6; i++) {
    const rx = -halfV + 2.0 + (i / 5) * (spanV - 4.0);
    const rz = halfU - 1.05 - (i % 2) * 0.4;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36 + (i % 3) * 0.12, 0), rockMat);
    rock.scale.set(1.3, 0.62, 1.0);
    rock.position.set(rx, 0.2, rz);
    rock.rotation.y = i * 1.1;
    root.add(rock);
  }

  // 8. Graceful Corner Ornamental Trees (Plumeria / Flowering Canopy — leaves center river sightline open!)
  const treeSpots = [
    [halfV - 2.6, halfU - 2.8, 0xf472b6],
    [-halfV + 2.8, -halfU + 2.8, 0xfef08a],
  ];
  for (const [tx, tz, tintHex] of treeSpots) {
    if (Math.abs(tx) > halfV - 1.2 || Math.abs(tz) > halfU - 1.2) continue;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.8, 8), trunkMat);
    trunk.position.set(tx, 1.4, tz);
    trunk.rotation.z = tx > 0 ? -0.08 : 0.08;
    root.add(trunk);

    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2f8539, roughness: 0.85 });
    for (const [ox, oy, oz, r] of [
      [0, 3.1, 0, 1.35],
      [0.85, 2.75, 0.45, 0.95],
      [-0.75, 2.85, -0.4, 0.9],
      [0.15, 2.7, -0.75, 0.85],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), canopyMat);
      puff.scale.set(1.15, 0.72, 1.1);
      puff.position.set(tx + ox, oy, tz + oz);
      root.add(puff);
    }
    const accentMat = new THREE.MeshStandardMaterial({ color: tintHex, roughness: 0.65 });
    for (let k = 0; k < 5; k++) {
      const a = k * 1.25;
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), accentMat);
      fl.position.set(tx + Math.cos(a) * 1.05, 3.0 + (k % 2) * 0.25, tz + Math.sin(a) * 0.95);
      root.add(fl);
    }
    colliders.push({ cx: tx, cz: tz, hw: 0.4, hd: 0.4 });
  }

  // 9. Warm Glowing Garden Bollard Lamps (clearly visible from Gate 2's left windows at Dusk/Night!)
  const bollardBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff7e6,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.5,
    roughness: 0.3,
  });
  const bollardCoords = [
    [-halfV + 1.8, 0.0],
    [halfV - 1.8, 0.0],
    [0.0, -halfU + 1.8],
    [0.0, halfU - 1.8],
    [-halfV * 0.48, halfU - 1.9],
    [halfV * 0.48, -halfU + 1.9],
  ];
  const bollardLights = [];
  for (let i = 0; i < bollardCoords.length; i++) {
    const [bx, bz] = bollardCoords[i];
    if (Math.abs(bx) > halfV - 0.8 || Math.abs(bz) > halfU - 0.8) continue;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.95, 8), ironMat);
    post.position.set(bx, 0.48, bz);
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.22, 8), bollardBulbMat);
    bulb.position.set(bx, 0.98, bz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 8), ironMat);
    cap.position.set(bx, 1.13, bz);
    root.add(post, bulb, cap);

    if (lampPoolMat) {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), lampPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(bx, 0.11, bz);
      pool.visible = false;
      root.add(pool);
      poolMeshes.push(pool);
    }
    if (i < 2) {
      const pl = new THREE.PointLight(0xffcb78, 5, 16, 1.6);
      pl.position.set(bx, 1.25, bz);
      root.add(pl);
      bollardLights.push(pl);
    }
  }

  function updateLighting(nightFactor = 0.4) {
    const nf = Math.max(0.0, Math.min(1.4, nightFactor));
    bollardBulbMat.emissiveIntensity = 0.2 + nf * 1.9;
    for (const pl of bollardLights) {
      pl.intensity = nf * 9.0;
    }
  }
  updateLighting(0.35);

  return { group, colliders, seats, poolMeshes, updateLighting };
}
