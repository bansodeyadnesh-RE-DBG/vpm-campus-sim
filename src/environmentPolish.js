import * as THREE from 'three';
import { batchGroupMeshes } from './meshBatcher.js';

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds an aesthetic paved courtyard plaza linking Cafe & Canteen
 * with planters, ornamental trees, sittable wooden benches, and night garden bollards.
 */
export function createCourtyardPlaza({
  cafePt,
  canteenPt,
  lampPoolMat,
  lampBulbMat,
  isPointBlocked,
}) {
  const group = new THREE.Group();
  const colliders = [];
  const seats = [];
  const poolMeshes = [];

  const dx = canteenPt.x - cafePt.x;
  const dz = canteenPt.z - cafePt.z;
  const dist = Math.hypot(dx, dz) || 1;
  const ux = dx / dist;
  const uz = dz / dist;
  const nx = -uz;
  const nz = ux;
  const angleY = Math.atan2(ux, uz);

  // Midpoint plaza node cleanly centered between Cafe and Canteen
  const mx = (cafePt.x + canteenPt.x) * 0.5;
  const mz = (cafePt.z + canteenPt.z) * 0.5;

  const paverMat = new THREE.MeshStandardMaterial({ color: 0x9e9588, roughness: 0.9 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x6f685f, roughness: 0.92 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.95 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x264d24, roughness: 0.9 });
  const leafMid = new THREE.MeshStandardMaterial({ color: 0x356b2e, roughness: 0.88 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b462b, roughness: 0.78 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, metalness: 0.6, roughness: 0.45 });

  // Connecting walkway ribbon (Cafe <-> Canteen) — slightly raised above ground plaza to prevent Z-fighting
  const walkLen = Math.max(12, dist - 26);
  const walkway = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.06, walkLen), paverMat);
  walkway.position.set(mx, 0.035, mz);
  walkway.rotation.y = angleY;
  walkway.receiveShadow = true;
  group.add(walkway);

  // Central octagonal/circular courtyard apron
  const apron = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.8, 0.075, 24), paverMat);
  apron.position.set(mx, 0.04, mz);
  apron.receiveShadow = true;
  group.add(apron);

  const ringCurb = new THREE.Mesh(new THREE.TorusGeometry(11.4, 0.16, 6, 28), curbMat);
  ringCurb.rotation.x = Math.PI / 2;
  ringCurb.position.set(mx, 0.09, mz);
  group.add(ringCurb);

  // Central planter island with sculptural multi-tier campus tree
  const islandCurb = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.9, 0.42, 18), curbMat);
  islandCurb.position.set(mx, 0.21, mz);
  islandCurb.castShadow = true;
  islandCurb.receiveShadow = true;
  group.add(islandCurb);

  const islandSoil = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.45, 0.44, 16), soilMat);
  islandSoil.position.set(mx, 0.22, mz);
  group.add(islandSoil);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 3.2, 8), trunkMat);
  trunk.position.set(mx, 1.85, mz);
  trunk.castShadow = true;
  group.add(trunk);

  const canopySpecs = [
    [0, 4.1, 0, 2.05, leafDark],
    [-1.0, 3.6, 0.8, 1.35, leafMid],
    [1.1, 3.55, -0.7, 1.3, leafMid],
    [0.2, 4.9, 0.25, 1.4, leafMid],
  ];
  for (const [ox, oy, oz, r, mat] of canopySpecs) {
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
    b.position.set(mx + ox, oy, mz + oz);
    b.castShadow = true;
    group.add(b);
  }
  colliders.push({ cx: mx, cz: mz, hw: 2.85, hd: 2.85 });

  // Flanking shrub planters along the promenade
  for (const side of [-1, 1]) {
    const px = mx + nx * side * 6.8;
    const pz = mz + nz * side * 6.8;
    if (isPointBlocked?.(px, pz, 2.5)) continue;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.46, 5.2), curbMat);
    box.position.set(px, 0.23, pz);
    box.rotation.y = angleY;
    box.receiveShadow = true;
    group.add(box);
    for (const off of [-1.6, 0, 1.6]) {
      const bx = px + ux * off;
      const bz = pz + uz * off;
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 1), off === 0 ? leafMid : leafDark);
      bush.position.set(bx, 0.78, bz);
      bush.scale.set(1.0, 0.78, 1.0);
      group.add(bush);
    }
    colliders.push({ cx: px, cz: pz, hw: 2.0, hd: 2.0 });
  }

  // 4 Wooden Courtyard Benches (sittable with F!)
  for (let i = 0; i < 4; i++) {
    const a = angleY + (i * Math.PI) / 2 + Math.PI / 4;
    const bx = mx + Math.sin(a) * 8.2;
    const bz = mz + Math.cos(a) * 8.2;
    if (isPointBlocked?.(bx, bz, 1.4)) continue;

    const bench = new THREE.Group();
    bench.position.set(bx, 0, bz);
    bench.rotation.y = a + Math.PI; // Face inward toward central tree island

    const seatPlank = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.56), woodMat);
    seatPlank.position.set(0, 0.48, 0);
    seatPlank.castShadow = true;
    bench.add(seatPlank);
    const backRest = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.46, 0.08), woodMat);
    backRest.position.set(0, 0.82, -0.25);
    bench.add(backRest);
    for (const lx of [-0.82, 0.82]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.48), metalMat);
      leg.position.set(lx, 0.24, 0);
      bench.add(leg);
    }
    group.add(bench);
    colliders.push({ cx: bx, cz: bz, hw: 0.95, hd: 0.95 });

    seats.push({
      x: bx,
      y: 0.08,
      z: bz,
      rotation: a + Math.PI,
      standOffset: 1.5,
      prompt: 'Press F to relax on the courtyard bench',
    });
  }

  // 4 Warm Garden Bollard Lamps with Ground Pools for Night Horror Contrast
  for (const side of [-1, 1]) {
    for (const along of [-10.0, 10.0]) {
      const lx = mx + ux * along + nx * side * 4.2;
      const lz = mz + uz * along + nz * side * 4.2;
      if (isPointBlocked?.(lx, lz, 1.2)) continue;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.15, 8), metalMat);
      post.position.set(lx, 0.58, lz);
      group.add(post);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 8), lampBulbMat);
      cap.position.set(lx, 1.2, lz);
      group.add(cap);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.06, 8), metalMat);
      top.position.set(lx, 1.32, lz);
      group.add(top);

      if (lampPoolMat) {
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.5), lampPoolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(lx, 0.09, lz);
        pool.visible = false;
        pool.userData.noBatch = true;
        group.add(pool);
        poolMeshes.push(pool);
      }
    }
  }

  batchGroupMeshes(group, { forceNoCastShadow: false });
  return { group, colliders, seats, poolMeshes };
}

/**
 * Adds lush instanced creek-bank mangroves & distant Thane skyline silhouette towers
 * across the water so Creekside never looks out onto a bare flat grey void.
 */
export function createCreekHorizonPolish({ eastShorePts, eastNormal }) {
  const group = new THREE.Group();
  const rand = seededRand(202612);

  if (!eastShorePts || eastShorePts.length < 2) return { group, skylineLightsMat: null };

  // 1. Lush mangrove & coastal shrub cluster along outer edge of Thane Creek shoreline
  const bankPoints = [];
  for (let i = 0; i < eastShorePts.length - 1; i++) {
    const a = eastShorePts[i];
    const b = eastShorePts[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.floor(len / 9));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      // Leave panoramic Thane Creek view open along the pergola promenade & SE bend (-116 < z < 80)
      if (z > -116 && z < 80) continue;
      // Outside the compound wall right by water edge
      bankPoints.push({ x: x + eastNormal.x * (3.2 + rand() * 3.8), z: z + eastNormal.z * (3.2 + rand() * 3.8), s: 0.9 + rand() * 0.9 });
      if (rand() > 0.4) {
        bankPoints.push({ x: x + eastNormal.x * (6.2 + rand() * 4.5), z: z + eastNormal.z * (6.2 + rand() * 4.5), s: 0.65 + rand() * 0.7 });
      }
    }
  }

  const foliageGeo = new THREE.DodecahedronGeometry(1.75, 1);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x264b2a, roughness: 0.94 });
  const bushInst = new THREE.InstancedMesh(foliageGeo, foliageMat, bankPoints.length);
  const dummy = new THREE.Object3D();
  bankPoints.forEach((p, idx) => {
    dummy.position.set(p.x, 0.75 * p.s, p.z);
    dummy.rotation.set(rand() * 0.4, rand() * 6.28, rand() * 0.4);
    dummy.scale.set(1.25 * p.s, 0.85 * p.s, 1.25 * p.s);
    dummy.updateMatrix();
    bushInst.setMatrixAt(idx, dummy.matrix);
  });
  bushInst.receiveShadow = false;
  bushInst.castShadow = false;
  group.add(bushInst);

  // 2. Opposite far-bank lush treeline + distant Thane/Airoli skyline anchored right beyond the water
  const midPt = eastShorePts[Math.floor(eastShorePts.length / 2)];
  const tangentX = -eastNormal.z;
  const tangentZ = eastNormal.x;
  const farShoreDist = 115;
  const horizonBaseX = midPt.x + eastNormal.x * farShoreDist;
  const horizonBaseZ = midPt.z + eastNormal.z * farShoreDist;

  // Wide green embankment covering the bare flat grey ground behind Thane Creek
  const farBank = new THREE.Mesh(
    new THREE.BoxGeometry(190, 2.2, 960),
    new THREE.MeshStandardMaterial({ color: 0x2a402c, roughness: 0.96 })
  );
  farBank.position.set(horizonBaseX + eastNormal.x * 90, 0.25, horizonBaseZ + eastNormal.z * 90);
  farBank.rotation.y = Math.atan2(tangentX, tangentZ);
  group.add(farBank);

  // Lush far-bank tree ridge masking the ground plane edge naturally
  const farTreeCount = 58;
  const farTreeInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(4.2, 1),
    new THREE.MeshStandardMaterial({ color: 0x284b2a, roughness: 0.94 }),
    farTreeCount
  );
  for (let i = 0; i < farTreeCount; i++) {
    const along = (i - farTreeCount / 2) * 14 + (rand() - 0.5) * 10;
    const depth = rand() * 34;
    const sc = 0.8 + rand() * 0.9;
    dummy.position.set(
      horizonBaseX + tangentX * along + eastNormal.x * depth,
      2.4 * sc,
      horizonBaseZ + tangentZ * along + eastNormal.z * depth
    );
    dummy.rotation.set(rand() * 0.3, rand() * 6.28, rand() * 0.3);
    dummy.scale.set(1.35 * sc, 0.9 * sc, 1.35 * sc);
    dummy.updateMatrix();
    farTreeInst.setMatrixAt(i, dummy.matrix);
  }
  group.add(farTreeInst);

  // Subtle low-rise apartment skyline silhouettes (Thane/Airoli scale, 12–34 m tall)
  const towerCount = 28;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const skylineMat = new THREE.MeshStandardMaterial({
    color: 0x5c6878,
    roughness: 0.94,
    metalness: 0.05,
  });
  const towerInst = new THREE.InstancedMesh(towerGeo, skylineMat, towerCount);

  const winCount = 44;
  const skylineLightsMat = new THREE.MeshBasicMaterial({ color: 0xffd28c });
  const winInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.4, 1.4), skylineLightsMat);

  let winIdx = 0;
  for (let i = 0; i < towerCount; i++) {
    const along = (i - towerCount / 2) * 24 + (rand() - 0.5) * 14;
    const depth = 48 + rand() * 62;
    const w = 13 + rand() * 14;
    const d = 12 + rand() * 14;
    const h = 11 + rand() * 23;
    const tx = horizonBaseX + tangentX * along + eastNormal.x * depth;
    const tz = horizonBaseZ + tangentZ * along + eastNormal.z * depth;
    dummy.position.set(tx, h / 2, tz);
    dummy.rotation.set(0, rand() * 0.18, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);

    if (winIdx < winCount && h > 16) {
      const wy = 6 + rand() * (h - 9);
      dummy.position.set(tx - eastNormal.x * (w * 0.52), wy, tz - eastNormal.z * (d * 0.52));
      dummy.rotation.set(0, Math.atan2(-eastNormal.x, -eastNormal.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      winInst.setMatrixAt(winIdx++, dummy.matrix);
    }
  }
  winInst.count = winIdx;
  group.add(towerInst, winInst);

  return { group, skylineLightsMat };
}
