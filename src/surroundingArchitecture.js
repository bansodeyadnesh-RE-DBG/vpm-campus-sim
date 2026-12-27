import * as THREE from 'three';

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SHOP_NAMES = [
  { title: 'SHREE SAI MEDICAL', sub: 'CHEMIST · 24 HRS', bg: '#0e3a2f', fg: '#d1fae5', glow: '#34d399' },
  { title: 'THANE XEROX & BOOK', sub: 'PRINTS · STATIONERY', bg: '#1e293b', fg: '#fef08a', glow: '#facc15' },
  { title: 'GANESH SWEETS', sub: 'MITHAI · FARSAN', bg: '#5c1a1b', fg: '#fde68a', glow: '#fbbf24' },
  { title: 'CITY BAKERY & CAFE', sub: 'FRESH PAV · SNACKS', bg: '#3b2314', fg: '#ffedd5', glow: '#fb923c' },
  { title: 'MAHALAXMI STORES', sub: 'GENERAL · DAIRY', bg: '#1e3a5f', fg: '#e0f2fe', glow: '#60a5fa' },
  { title: 'CHENDANI OPTICALS', sub: 'EYE CARE · FRAMES', bg: '#2e1f47', fg: '#f3e8ff', glow: '#c084fc' },
];

function createShopSignTexture(spec) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = spec.bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = spec.glow;
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = spec.fg;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(spec.title, 128, 25, 236);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(spec.sub, 128, 46, 236);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates realistic multi-story architectural depth on plain extruded GeoJSON
 * footprints around VPM Campus (Thane residential/commercial towers & academic wings):
 * - Horizontal floor-slab cornice bands (catch real sunlight + PCF shadows)
 * - Recessed window frames & projecting sunshade chajjas
 * - Alternating balconies with concrete parapets & dark metal railings
 * - Ground-floor entrance awnings with steel tie-rods & glowing shopfront signboards
 * - Rich rooftop clusters: stair headroom, parapets, twin Sintex tanks, solar panels, AC units
 *
 * Uses per-material InstancedMeshes to keep mobile & PC draw calls razor low!
 */
export function createSurroundingArchitectureSystem({
  buildings,
  floorHeight = 3.5,
  pointInRing,
  isMobile = false,
}) {
  const group = new THREE.Group();
  group.name = 'SurroundingArchitecture';

  const corniceTransforms = [];
  const chajjaTransforms = [];
  const balconySlabTransforms = [];
  const balconyRailTransforms = [];
  const awningTransforms = [];
  const awningPostTransforms = [];
  const tankTransforms = [];
  const tankBaseTransforms = [];
  const stairTransforms = [];
  const solarTransforms = [];
  const acTransforms = [];
  const parapetTransforms = [];
  const signEntries = [];
  const windowFrameTransforms = [];

  const awningColorList = [];
  const balconyColors = [];
  const wallTintList = [];

  const awningPalette = [
    new THREE.Color('#7f2d27'),
    new THREE.Color('#1f4e5f'),
    new THREE.Color('#2d5a3b'),
    new THREE.Color('#4a3a5e'),
    new THREE.Color('#8c4f1d'),
  ];
  const cornicePalette = [
    new THREE.Color('#d7d0c2'),
    new THREE.Color('#c8ccc4'),
    new THREE.Color('#dfd7c7'),
    new THREE.Color('#cad4de'),
  ];

  const dummy = new THREE.Object3D();
  const pushMatrix = (arr, x, y, z, ry, sx, sy, sz, rx = 0) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    arr.push(dummy.matrix.clone());
  };

  for (const b of buildings) {
    const { id, outerXZ, height, floors, hasTanks, isAcademic, isOuterCommercial, trimHex } = b;
    if (!outerXZ || outerXZ.length < 4) continue;
    const rng = makeRng(hashStr(String(id || 'bldg')));
    const trimColor = trimHex ? new THREE.Color(trimHex) : cornicePalette[Math.floor(rng() * cornicePalette.length)];
    const awningCol = awningPalette[Math.floor(rng() * awningPalette.length)];

    // Compute signed area to orient outward normals reliably (XZ plane)
    let area2 = 0;
    for (let i = 0; i < outerXZ.length - 1; i++) {
      area2 += outerXZ[i].x * outerXZ[i + 1].z - outerXZ[i + 1].x * outerXZ[i].z;
    }
    const ccw = area2 > 0;

    // Pick longest facade edge facing roughly toward origin/campus center for entrance awning + sign
    let bestEdgeIdx = -1;
    let bestEdgeScore = -Infinity;
    for (let i = 0; i < outerXZ.length - 1; i++) {
      const a = outerXZ[i];
      const c = outerXZ[i + 1];
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 6.0) continue;
      const mx = (a.x + c.x) * 0.5;
      const mz = (a.z + c.z) * 0.5;
      const nx = ccw ? dz / len : -dz / len;
      const nz = ccw ? -dx / len : dx / len;
      const toCenter = (-mx * nx + -mz * nz) / (Math.hypot(mx, mz) || 1);
      const score = len * (0.45 + Math.max(0, toCenter));
      if (score > bestEdgeScore) {
        bestEdgeScore = score;
        bestEdgeIdx = i;
      }
    }

    for (let i = 0; i < outerXZ.length - 1; i++) {
      const a = outerXZ[i];
      const c = outerXZ[i + 1];
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 2.2) continue;

      const mx = (a.x + c.x) * 0.5;
      const mz = (a.z + c.z) * 0.5;
      const nx = ccw ? dz / len : -dz / len;
      const nz = ccw ? -dx / len : dx / len;
      const ry = Math.atan2(nx, nz);
      const tx = dx / len;
      const tz = dz / len;

      // Rooftop parapet wall with overhanging coping
      pushMatrix(parapetTransforms, mx, height + 0.45, mz, ry, len + 0.25, 0.9, 0.34);
      wallTintList.push(trimColor);

      // Subtle floor-slab cornice bands (skips mobile tiny edges for lean perf)
      if (!isMobile || len >= 6.0) {
        for (let f = 1; f < floors; f++) {
          const fy = f * floorHeight;
          pushMatrix(corniceTransforms, mx + nx * 0.14, fy, mz + nz * 0.14, ry, len + 0.28, 0.2, 0.34);
        }
      }

      // Ground-floor entrance awning + glowing Thane shopfront signage on primary facade
      if (i === bestEdgeIdx && len >= 6.2) {
        const awW = Math.min(len * 0.56, isOuterCommercial ? 7.8 : 5.4);
        const awD = 2.0;
        const awY = 3.15;
        pushMatrix(
          awningTransforms,
          mx + nx * (awD * 0.5 + 0.06),
          awY,
          mz + nz * (awD * 0.5 + 0.06),
          ry,
          awW,
          0.11,
          awD,
          0.18
        );
        awningColorList.push(awningCol);

        for (const side of [-1, 1]) {
          const px = mx + tx * (awW * 0.46 * side) + nx * (awD - 0.18);
          const pz = mz + tz * (awW * 0.46 * side) + nz * (awD - 0.18);
          pushMatrix(awningPostTransforms, px, awY * 0.5 - 0.08, pz, ry, 0.11, awY - 0.18, 0.11);
        }

        // Glow signboard above awning for Thane residential/commercial buildings outside the gate
        if (isOuterCommercial && !isAcademic && signEntries.length < (isMobile ? 12 : 24)) {
          const spec = SHOP_NAMES[Math.floor(rng() * SHOP_NAMES.length)];
          signEntries.push({
            x: mx + nx * 0.26,
            y: awY + 0.62,
            z: mz + nz * 0.26,
            ry,
            w: Math.min(awW - 0.4, 5.2),
            spec,
          });
        }
      }

      // Skip fine facade relief on ultra-short segments or far background mobile sides
      if (len < 6.4) continue;
      const bays = Math.max(1, Math.min(isMobile ? 2 : 5, Math.floor((len - 2.0) / 3.2)));

      for (let bi = 0; bi < bays; bi++) {
        const u = (bi + 0.5) / bays - 0.5;
        const distAlong = u * (len - 2.2);
        const bx = mx + tx * distAlong;
        const bz = mz + tz * distAlong;

        for (let f = 1; f < floors; f++) {
          const fy = f * floorHeight;
          const placeBalcony =
            !isAcademic &&
            len >= 9.6 &&
            ((bi + f) % 2 === 0) &&
            f >= 1 &&
            !(isMobile && bi > 1);

          if (placeBalcony) {
            // Projecting residential balcony slab + side walls/railing
            const bw = 2.6;
            const bd = 1.05;
            pushMatrix(balconySlabTransforms, bx + nx * (bd * 0.5), fy + 0.09, bz + nz * (bd * 0.5), ry, bw, 0.18, bd);
            balconyColors.push(trimColor);
            pushMatrix(balconyRailTransforms, bx + nx * (bd - 0.05), fy + 0.62, bz + nz * (bd - 0.05), ry, bw, 0.92, 0.1);
          } else if (!isMobile || f % 2 === 1) {
            // Recessed dark window mullion surround + projecting chajja sunshade
            pushMatrix(chajjaTransforms, bx + nx * 0.24, fy + 2.52, bz + nz * 0.24, ry, 2.2, 0.14, 0.52);
            if (!isMobile) {
              pushMatrix(windowFrameTransforms, bx + nx * 0.07, fy + 1.62, bz + nz * 0.07, ry, 2.0, 1.56, 0.08);
            }
          }
        }
      }
    }

    // Rooftop details strictly inside footprint polygon
    let cx = 0;
    let cz = 0;
    for (const p of outerXZ) {
      cx += p.x;
      cz += p.z;
    }
    cx /= outerXZ.length;
    cz /= outerXZ.length;
    if (pointInRing?.(cx, cz, outerXZ)) {
      pushMatrix(stairTransforms, cx, height + 1.35, cz, rng() * Math.PI, 4.2, 2.7, 3.6);
      if (hasTanks || floors >= 3) {
        for (const off of [-1.1, 1.1]) {
          pushMatrix(tankBaseTransforms, cx + off, height + 2.8, cz, 0, 1.65, 0.26, 1.65);
          pushMatrix(tankTransforms, cx + off, height + 3.62, cz, 0, 0.72, 1.4, 0.72);
        }
      }
      // AC condenser units & subtle solar panels on taller Thane rooftops
      if (!isMobile && floors >= 3) {
        const acCount = rng() > 0.35 ? 2 : 1;
        for (let k = 0; k < acCount; k++) {
          const ax = cx + (rng() - 0.5) * 6.5;
          const az = cz + (rng() - 0.5) * 6.5;
          if (pointInRing(ax, az, outerXZ)) {
            pushMatrix(acTransforms, ax, height + 0.45, az, rng() * Math.PI, 0.95, 0.72, 0.52);
          }
        }
        if (floors >= 4 && rng() > 0.45) {
          const sx = cx + 3.8;
          const sz = cz - 2.4;
          if (pointInRing(sx, sz, outerXZ)) {
            pushMatrix(solarTransforms, sx, height + 0.55, sz, 0.25, 2.8, 0.08, 1.8, 0.28);
          }
        }
      }
    }
  }

  // Materials calibrated for realistic PBR contrast
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.02 });
  const corniceMat = new THREE.MeshStandardMaterial({ color: 0xd9d3c7, roughness: 0.88, metalness: 0.02 });
  const chajjaMat = new THREE.MeshStandardMaterial({ color: 0xc2bcb0, roughness: 0.9, metalness: 0.02 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.45, metalness: 0.65 });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.05 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e252e, roughness: 0.42, metalness: 0.55 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.48, metalness: 0.1 });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x182b48, roughness: 0.16, metalness: 0.75 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd7dce2, roughness: 0.65, metalness: 0.25 });

  function makeInst(geo, mat, matrices, { cast = false, receive = true, colors = null } = {}) {
    if (!matrices.length) return null;
    const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
      if (colors && colors[i]) inst.setColorAt(i, colors[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (colors && inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = cast && !isMobile;
    inst.receiveShadow = receive;
    group.add(inst);
    return inst;
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  makeInst(unitBox, concreteMat, parapetTransforms, { cast: true, colors: wallTintList });
  makeInst(unitBox, corniceMat, corniceTransforms, { cast: false });
  makeInst(unitBox, chajjaMat, chajjaTransforms, { cast: false });
  makeInst(unitBox, concreteMat, balconySlabTransforms, { cast: true, colors: balconyColors });
  makeInst(unitBox, railMat, balconyRailTransforms, { cast: false });
  makeInst(unitBox, frameMat, windowFrameTransforms, { cast: false, receive: false });
  makeInst(unitBox, awningMat, awningTransforms, { cast: true, colors: awningColorList });
  makeInst(unitBox, railMat, awningPostTransforms, { cast: false });
  makeInst(unitBox, corniceMat, stairTransforms, { cast: true });
  makeInst(unitBox, corniceMat, tankBaseTransforms, { cast: false });
  makeInst(new THREE.CylinderGeometry(1, 1, 1, 10), tankMat, tankTransforms, { cast: true });
  makeInst(unitBox, solarMat, solarTransforms, { cast: false });
  makeInst(unitBox, acMat, acTransforms, { cast: false });

  // Glowing shopfront signboards outside the campus gates (glow vividly at Dusk / Night!)
  const signMaterials = [];
  for (const s of signEntries) {
    const tex = createShopSignTexture(s.spec);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(s.spec.glow),
      emissiveMap: tex,
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.05,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(s.w, 1.05, 0.14), mat);
    sign.position.set(s.x, s.y, s.z);
    sign.rotation.y = s.ry;
    group.add(sign);
    signMaterials.push(mat);
  }

  return {
    group,
    updateLighting(nightFactor = 0) {
      const em = 0.05 + Math.min(1.5, nightFactor) * 1.15;
      for (const m of signMaterials) m.emissiveIntensity = em;
    },
  };
}
