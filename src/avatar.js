import * as THREE from 'three';
import {
  sanitizeAvatarConfig,
  defaultAvatarConfigFromSeed,
  HEIGHTS,
} from './avatarConfig.js';

const BUILD_PROFILES = {
  slim: { torsoX: 0.9, torsoZ: 0.88, hipX: 0.92, hipZ: 0.9, armR: 0.88, legR: 0.88 },
  average: { torsoX: 1.0, torsoZ: 1.0, hipX: 1.0, hipZ: 1.0, armR: 1.0, legR: 1.0 },
  athletic: { torsoX: 1.16, torsoZ: 1.06, hipX: 0.98, hipZ: 1.0, armR: 1.1, legR: 1.08 },
  curvy: { torsoX: 0.96, torsoZ: 1.02, hipX: 1.18, hipZ: 1.08, armR: 0.95, legR: 1.06 },
};

const faceTextureCache = new Map();
const MAX_FACE_CACHE = 40;
let contactShadowTexture = null;
let graphicTeeTexCache = new Map();

function getHeightScale(heightId) {
  const found = HEIGHTS.find((h) => h.id === heightId);
  return found ? found.scale : 1.0;
}

function createContactShadowTexture() {
  if (contactShadowTexture) return contactShadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(10, 15, 24, 0.48)');
  grad.addColorStop(0.55, 'rgba(10, 15, 24, 0.22)');
  grad.addColorStop(1, 'rgba(10, 15, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  contactShadowTexture = tex;
  return tex;
}

function getGraphicTeeTexture(primaryHex, secondaryHex) {
  const key = `${primaryHex}|${secondaryHex}`;
  if (graphicTeeTexCache.has(key)) return graphicTeeTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal varsity stripe + crisp VPM emblem on front
  ctx.fillStyle = secondaryHex;
  ctx.fillRect(0, 118, 256, 22);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, 146, 256, 6);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VPM', 128, 129);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  graphicTeeTexCache.set(key, tex);
  return tex;
}

function lightenHex(hex, amount = 0.35) {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color('#ffffff'), amount);
  return `#${c.getHexString()}`;
}

function darkenHex(hex, amount = 0.25) {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color('#0b1020'), amount);
  return `#${c.getHexString()}`;
}

/**
 * Equirectangular 512x256 stylized campus face texture.
 * Center (256, 128) aligns cleanly to +Z (front of head) with 1:1 aspect ratio.
 */
function getFaceTexture(cfg) {
  const key = [
    cfg.skinTone,
    cfg.eyeColor,
    cfg.eyeShape,
    cfg.expression,
    cfg.noseStyle,
    cfg.blush,
    cfg.freckles ? 1 : 0,
    cfg.mole,
    cfg.bindi ? 1 : 0,
    cfg.bandAid ? 1 : 0,
    cfg.dimples ? 1 : 0,
    cfg.gender,
    cfg.hairColor,
  ].join('|');

  if (faceTextureCache.has(key)) return faceTextureCache.get(key);

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Base skin with very soft vertical shading
  const skinGrad = ctx.createLinearGradient(0, 0, 0, H);
  skinGrad.addColorStop(0, lightenHex(cfg.skinTone, 0.05));
  skinGrad.addColorStop(0.65, cfg.skinTone);
  skinGrad.addColorStop(1, darkenHex(cfg.skinTone, 0.07));
  ctx.fillStyle = skinGrad;
  ctx.fillRect(0, 0, W, H);

  const cx = 256;
  const cy = 128;
  const isFem = cfg.gender === 'female';
  const browColor = darkenHex(cfg.hairColor, 0.15);

  // Rosy blush
  const blushAlpha = cfg.blush === 'off' ? 0 : cfg.blush === 'cute' ? 0.36 : 0.18;
  if (blushAlpha > 0) {
    for (const side of [-1, 1]) {
      const bx = cx + side * 42;
      const by = cy + 20;
      const grad = ctx.createRadialGradient(bx, by, 2, bx, by, 19);
      grad.addColorStop(0, `rgba(244, 114, 132, ${blushAlpha})`);
      grad.addColorStop(1, 'rgba(244, 114, 132, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, 19, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cute freckles across cheeks & nose bridge
  if (cfg.freckles) {
    ctx.fillStyle = 'rgba(130, 74, 48, 0.42)';
    const pts = [
      [-34, 14], [-40, 18], [-30, 21], [-44, 13], [-36, 24],
      [34, 14], [40, 18], [30, 21], [44, 13], [36, 24],
      [-6, 13], [5, 14],
    ];
    for (const [fx, fy] of pts) {
      ctx.beginPath();
      ctx.arc(cx + fx, cy + fy, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bindi (small crisp traditional red/maroon dot between brows)
  if (cfg.bindi) {
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.arc(cx, cy - 23, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(cx - 1, cy - 24, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = browColor;
  ctx.lineWidth = isFem ? 3.2 : 4.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x0 = cx + side * 14;
    const x1 = cx + side * 40;
    const browY = cfg.eyeShape === 'sharp' ? cy - 24 : cy - 26;
    const tilt = cfg.eyeShape === 'sharp' ? 3 : cfg.expression === 'pout' ? -2 : 0;
    ctx.beginPath();
    ctx.moveTo(x0, browY + 2 + tilt);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, browY - 4.5, x1, browY + 1 - tilt * 0.5);
    ctx.stroke();
  }

  // Eyes (5 distinct shapes!)
  const eyeHighlight = lightenHex(cfg.eyeColor, 0.55);
  for (const side of [-1, 1]) {
    const ex = cx + side * 27;
    const ey = cy - 3;

    if (cfg.eyeShape === 'crescent') {
      ctx.strokeStyle = '#181210';
      ctx.lineWidth = isFem ? 4.4 : 4.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey + 5, 11.5, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      if (isFem) {
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(ex + side * 10, ey - 2);
        ctx.lineTo(ex + side * 15.5, ey - 6.5);
        ctx.stroke();
      }
      continue;
    }

    const rx = cfg.eyeShape === 'almond' ? 13 : cfg.eyeShape === 'chill' ? 12.5 : cfg.eyeShape === 'sharp' ? 12.5 : 12.8;
    const ry = cfg.eyeShape === 'almond' ? 11 : cfg.eyeShape === 'chill' ? 9.4 : cfg.eyeShape === 'sharp' ? 10.5 : 14.8;

    // Sclera
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Clipped iris + pupil inside eye shape
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    const irisR = cfg.eyeShape === 'sparkle' ? 10.2 : 8.6;
    const irisGrad = ctx.createLinearGradient(ex, ey - irisR, ex, ey + irisR);
    irisGrad.addColorStop(0, darkenHex(cfg.eyeColor, 0.45));
    irisGrad.addColorStop(0.5, cfg.eyeColor);
    irisGrad.addColorStop(1, eyeHighlight);
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 1, irisR * 0.92, irisR * 1.06, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(ex, ey + 1, irisR * 0.45, irisR * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chill half-closed lid shadow
    if (cfg.eyeShape === 'chill') {
      ctx.fillStyle = cfg.skinTone;
      ctx.fillRect(ex - rx - 2, ey - ry - 2, rx * 2 + 4, ry * 0.65);
    }

    // Dual cute starlight catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 3.4, ey - 3.8, cfg.eyeShape === 'sparkle' ? 3.8 : 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 3.2, ey + 4.4, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Upper lash line
    ctx.strokeStyle = '#181210';
    ctx.lineWidth = isFem ? 4.0 : 3.3;
    ctx.beginPath();
    if (cfg.eyeShape === 'chill') {
      ctx.moveTo(ex - rx, ey - 2.5);
      ctx.lineTo(ex + rx, ey - 2.5);
    } else if (cfg.eyeShape === 'sharp') {
      ctx.moveTo(ex - side * rx * 0.9, ey - 3);
      ctx.quadraticCurveTo(ex, ey - ry - 2, ex + side * rx * 1.05, ey - 6);
    } else {
      ctx.ellipse(ex, ey - 0.5, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92);
    }
    ctx.stroke();

    if (isFem) {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ex + side * (rx - 1.5), ey - 4.5);
      ctx.lineTo(ex + side * (rx + 5), ey - 9.5);
      ctx.moveTo(ex + side * (rx - 0.5), ey);
      ctx.lineTo(ex + side * (rx + 4.5), ey - 2.5);
      ctx.stroke();
    }
  }

  // Nose styles (all 4!)
  const noseCol = darkenHex(cfg.skinTone, 0.24);
  if (cfg.noseStyle === 'button') {
    ctx.fillStyle = noseCol;
    ctx.globalAlpha = 0.52;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 14, 3.6, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(cx - 1.2, cy + 12.8, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (cfg.noseStyle === 'bridge') {
    ctx.strokeStyle = noseCol;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 1, cy + 4);
    ctx.quadraticCurveTo(cx - 3.5, cy + 13, cx + 2.5, cy + 15.5);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (cfg.noseStyle === 'pointed') {
    ctx.strokeStyle = noseCol;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy + 6);
    ctx.lineTo(cx - 3.5, cy + 14.5);
    ctx.lineTo(cx + 2.8, cy + 16);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    // minimal tiny dot
    ctx.fillStyle = noseCol;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(cx, cy + 13.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Mouth expressions (all 6!)
  ctx.strokeStyle = '#7f2f35';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  if (cfg.expression === 'openSmile') {
    ctx.fillStyle = '#d95f6d';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 25);
    ctx.quadraticCurveTo(cx, cy + 39, cx + 12, cy + 25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 7, cy + 25.5, 14, 3.0);
  } else if (cfg.expression === 'laugh') {
    ctx.fillStyle = '#be3e52';
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy + 23);
    ctx.quadraticCurveTo(cx, cy + 44, cx + 15, cy + 23);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 34, 7, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 9, cy + 23.5, 18, 3.4);
  } else if (cfg.expression === 'catSmirk') {
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 26);
    ctx.quadraticCurveTo(cx - 5, cy + 32, cx, cy + 27);
    ctx.quadraticCurveTo(cx + 5, cy + 32, cx + 10, cy + 26);
    ctx.stroke();
  } else if (cfg.expression === 'neutral') {
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy + 27);
    ctx.quadraticCurveTo(cx, cy + 28.5, cx + 9, cy + 26);
    ctx.stroke();
  } else if (cfg.expression === 'pout') {
    ctx.beginPath();
    ctx.arc(cx, cy + 32, 7.5, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244, 114, 132, 0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 28.5, 5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // gentle
    ctx.beginPath();
    ctx.arc(cx, cy + 21, 10.5, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  }

  // Cute dimples
  if (cfg.dimples) {
    ctx.strokeStyle = 'rgba(130, 58, 52, 0.45)';
    ctx.lineWidth = 2.0;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + side * 16, cy + 25.5, 3.6, side < 0 ? 0.65 * Math.PI : -0.35 * Math.PI, side < 0 ? 1.35 * Math.PI : 0.35 * Math.PI);
      ctx.stroke();
    }
  }

  // Beauty mole
  if (cfg.mole && cfg.mole !== 'none') {
    ctx.fillStyle = '#331d14';
    const [mx, my] = cfg.mole === 'leftCheek'
      ? [cx - 32, cy + 22]
      : cfg.mole === 'rightCheek'
        ? [cx + 32, cy + 22]
        : [cx + 22, cy + 12];
    ctx.beginPath();
    ctx.arc(mx, my, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Playful cheek band-aid
  if (cfg.bandAid) {
    ctx.save();
    ctx.translate(cx - 36, cy + 19);
    ctx.rotate(-0.22);
    ctx.fillStyle = '#fde2c4';
    ctx.strokeStyle = '#c49670';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-12, -5.5, 24, 11, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5cfa8';
    ctx.fillRect(-5, -4, 10, 8);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (faceTextureCache.size >= MAX_FACE_CACHE) {
    const oldestKey = faceTextureCache.keys().next().value;
    faceTextureCache.get(oldestKey)?.dispose?.();
    faceTextureCache.delete(oldestKey);
  }
  faceTextureCache.set(key, tex);
  return tex;
}

function disposeTempGroup(group) {
  if (!group) return;
  group.traverse((obj) => {
    if (obj.geometry && !obj.geometry.userData?.shared) {
      obj.geometry.dispose();
    }
    if (obj.material && !obj.material.userData?.shared) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => !m.userData?.shared && m.dispose());
      else obj.material.dispose();
    }
  });
}

function markShared(mat) {
  mat.userData.shared = true;
  return mat;
}

// =========================================================================
// 16 SCULPTED HAIRSTYLES (fit tightly around the rounded skull — zero gaps!)
// =========================================================================
function buildHairGroup(cfg, hairMat, highlightMat, accentMat) {
  const g = new THREE.Group();
  const hlMat = cfg.highlightEnabled ? highlightMat : hairMat;
  const style = cfg.hairStyle;

  // Smooth fitted base crown (high enough to reveal eyebrows & eyes completely!)
  const crownCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.264, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.50),
    hairMat
  );
  crownCap.scale.set(1.06, 0.99, 1.0);
  crownCap.position.set(0, 0.025, -0.02);
  crownCap.rotation.x = -0.34;
  g.add(crownCap);

  // Full sculpted BACK dome covering TRUE -Z (from crown down to nape — NEVER touches cheeks/face!)
  // SphereGeometry tilted backward wraps cleanly behind the ears (zero z-fighting on face!).
  const backShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.262, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hairMat
  );
  backShell.scale.set(1.06, 0.98, 1.0);
  backShell.position.set(0, 0.0, -0.026);
  backShell.rotation.x = -1.32;
  g.add(backShell);

  const addBangStrand = (x, y, z, rx, rz, r = 0.052, len = 0.095, mat = hairMat) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    g.add(m);
  };

  if (style === 'curtain') {
    for (const side of [-1, 1]) {
      addBangStrand(side * 0.115, 0.185, 0.17, 0.24, side * -0.52, 0.056, 0.11, side === 1 ? hlMat : hairMat);
      addBangStrand(side * 0.228, 0.03, -0.01, 0.06, side * 0.1, 0.048, 0.13);
    }
    const topL = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), hairMat);
    topL.position.set(-0.075, 0.23, 0.03);
    const topR = topL.clone();
    topR.position.x = 0.075;
    g.add(topL, topR);
  } else if (style === 'quiff') {
    addBangStrand(-0.02, 0.235, 0.12, -0.5, 0.22, 0.068, 0.11, hlMat);
    addBangStrand(0.08, 0.225, 0.1, -0.35, -0.25, 0.06, 0.1);
    addBangStrand(0, 0.26, 0.01, -0.15, 0, 0.072, 0.12);
    for (const side of [-1, 1]) addBangStrand(side * 0.228, 0.04, -0.01, 0, side * 0.1, 0.038, 0.1);
  } else if (style === 'curlyMop') {
    const curls = [
      [0, 0.24, 0.05, 0.115], [-0.11, 0.21, 0.09, 0.1], [0.11, 0.21, 0.09, 0.1],
      [-0.19, 0.14, -0.01, 0.095], [0.19, 0.14, -0.01, 0.095], [0, 0.19, -0.14, 0.12],
      [-0.12, 0.12, -0.16, 0.108], [0.12, 0.12, -0.16, 0.108], [-0.04, 0.21, 0.155, 0.075],
      [0.06, 0.20, 0.16, 0.072],
    ];
    curls.forEach(([x, y, z, r], i) => {
      const c = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), i === 9 ? hlMat : hairMat);
      c.position.set(x, y, z);
      g.add(c);
    });
  } else if (style === 'sideSwept') {
    const sweep = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.19, 4, 8), hairMat);
    sweep.position.set(0.02, 0.205, 0.14);
    sweep.rotation.set(0.32, 0, -1.24);
    const hl = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.12, 4, 6), hlMat);
    hl.position.set(0.09, 0.19, 0.175);
    hl.rotation.set(0.3, 0, -1.15);
    g.add(sweep, hl);
  } else if (style === 'buzz') {
    // Sleek close-cropped silhouette — base cap only + crisp hairline ridge
    const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.012, 6, 18, Math.PI), hairMat);
    ridge.position.set(0, 0.155, 0.03);
    ridge.rotation.x = Math.PI * 0.42;
    g.add(ridge);
  } else if (style === 'messySpiky') {
    const spikes = [
      [0, 0.285, 0.05, -0.35, 0], [-0.11, 0.265, 0.08, -0.4, 0.45],
      [0.11, 0.265, 0.08, -0.4, -0.45], [-0.07, 0.25, 0.145, -0.75, 0.28],
      [0.08, 0.25, 0.145, -0.7, -0.3], [0, 0.27, -0.07, 0.35, 0],
      [-0.14, 0.23, -0.04, 0.2, 0.65], [0.14, 0.23, -0.04, 0.2, -0.65],
    ];
    spikes.forEach(([x, y, z, rx, rz], i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 7), i === 3 || i === 4 ? hlMat : hairMat);
      cone.position.set(x, y, z);
      cone.rotation.set(rx, 0, rz);
      g.add(cone);
    });
  } else if (style === 'wolfCut') {
    for (const side of [-1, 1]) {
      addBangStrand(side * 0.11, 0.185, 0.175, 0.22, side * -0.48, 0.05, 0.11, side === -1 ? hlMat : hairMat);
      addBangStrand(side * 0.235, -0.03, -0.02, 0.1, side * 0.22, 0.055, 0.22);
      addBangStrand(side * 0.215, -0.14, -0.12, 0.18, side * 0.3, 0.052, 0.18, hlMat);
    }
    const mullet = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.18, 4, 8), hairMat);
    mullet.scale.set(1.45, 1, 0.72);
    mullet.position.set(0, -0.18, -0.2);
    mullet.rotation.x = 0.24;
    g.add(mullet);
  } else if (style === 'taperFade') {
    crownCap.scale.set(1.03, 1.0, 0.96);
    backShell.scale.set(1.01, 0.8, 0.96);
    const crop = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.18, 4, 10), hairMat);
    crop.scale.set(1.25, 0.85, 0.95);
    crop.position.set(0, 0.225, 0.06);
    crop.rotation.z = Math.PI / 2;
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 0.055), hlMat);
    line.position.set(0, 0.205, 0.165);
    g.add(crop, line);
  } else {
    // --- Long / Fem / Unisex Styles (soft wispy bangs above brow line + smooth locks) ---
    for (const [bx, by, rz, mat] of [
      [-0.11, 0.182, -0.35, hairMat],
      [0, 0.20, 0.0, hairMat],
      [0.11, 0.182, 0.35, hlMat],
    ]) {
      addBangStrand(bx, by, 0.18, 0.24, rz, 0.048, 0.095, mat);
    }

    if (style === 'longStraight') {
      for (const side of [-1, 1]) {
        addBangStrand(side * 0.215, -0.16, 0.02, 0, side * 0.06, 0.068, 0.42);
      }
      const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.36, 4, 12), hairMat);
      back.scale.set(1.3, 1, 0.56);
      back.position.set(0, -0.21, -0.155);
      g.add(back);
      const tips = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.1, 4, 10), hlMat);
      tips.scale.set(1.35, 1, 0.52);
      tips.position.set(0, -0.44, -0.16);
      tips.rotation.z = Math.PI / 2;
      g.add(tips);
      // Twin pastel hair clips
      for (const py of [0.165, 0.125]) {
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.024, 0.03), accentMat);
        clip.position.set(-0.145, py, 0.218);
        clip.rotation.z = -0.22;
        g.add(clip);
      }
    } else if (style === 'ponytail') {
      const scrunchie = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.026, 6, 14), accentMat);
      scrunchie.position.set(0, 0.14, -0.235);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.3, 4, 10), hairMat);
      tail.position.set(0, -0.05, -0.29);
      tail.rotation.x = 0.28;
      const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), hlMat);
      tailTip.position.set(0, -0.22, -0.34);
      for (const side of [-1, 1]) addBangStrand(side * 0.2, -0.03, 0.1, 0.06, side * 0.08, 0.038, 0.17);
      g.add(scrunchie, tail, tailTip);
    } else if (style === 'spaceBuns') {
      for (const side of [-1, 1]) {
        const tie = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.02, 6, 12), accentMat);
        tie.position.set(side * 0.19, 0.225, -0.02);
        tie.rotation.set(Math.PI / 2, side * 0.38, 0);
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), hairMat);
        bun.position.set(side * 0.215, 0.285, -0.02);
        const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.19, 4, 8), side === 1 ? hlMat : hairMat);
        lock.position.set(side * 0.205, -0.05, 0.085);
        g.add(tie, bun, lock);
      }
    } else if (style === 'bobHeadband') {
      for (const side of [-1, 1]) {
        const bob = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.21, 4, 8), hairMat);
        bob.position.set(side * 0.218, -0.045, 0.035);
        bob.rotation.z = side * -0.12;
        g.add(bob);
      }
      const backBob = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.16, 4, 10), hlMat);
      backBob.scale.set(1.28, 1, 0.58);
      backBob.position.set(0, -0.11, -0.155);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.258, 0.022, 6, 20, Math.PI), accentMat);
      band.position.set(0, 0.06, 0.03);
      band.rotation.x = -0.25;
      g.add(backBob, band);
    } else if (style === 'halfUp') {
      const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.32, 4, 10), hairMat);
      back.scale.set(1.28, 1, 0.56);
      back.position.set(0, -0.18, -0.155);
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.038, 0.04), accentMat);
      clip.position.set(0, 0.12, -0.25);
      const puff = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.2, 4, 8), hlMat);
      puff.position.set(0, 0.0, -0.285);
      puff.rotation.x = 0.25;
      for (const side of [-1, 1]) addBangStrand(side * 0.215, -0.12, 0.02, 0, side * 0.07, 0.06, 0.34);
      g.add(back, clip, puff);
    } else if (style === 'braids') {
      for (const side of [-1, 1]) {
        for (let b = 0; b < 5; b++) {
          const seg = new THREE.Mesh(
            new THREE.SphereGeometry(0.056 - b * 0.004, 8, 8),
            b === 4 ? hlMat : hairMat
          );
          seg.position.set(side * (0.22 + b * 0.008), -0.02 - b * 0.085, 0.03 + b * 0.018);
          g.add(seg);
        }
        const tie = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.012, 6, 10), accentMat);
        tie.position.set(side * 0.25, -0.39, 0.1);
        tie.rotation.x = Math.PI / 2;
        g.add(tie);
      }
    } else if (style === 'wavyLayered') {
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const wave = new THREE.Mesh(new THREE.SphereGeometry(0.084 - k * 0.008, 10, 8), k === 2 ? hlMat : hairMat);
          wave.position.set(side * (0.215 + (k % 2 ? 0.022 : -0.005)), -0.02 - k * 0.14, 0.01 - k * 0.02);
          g.add(wave);
        }
      }
      const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.36, 4, 10), hairMat);
      back.scale.set(1.32, 1, 0.58);
      back.position.set(0, -0.2, -0.155);
      g.add(back);
    } else if (style === 'topBun') {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.024, 6, 14), accentMat);
      tie.position.set(0, 0.255, -0.04);
      tie.rotation.x = Math.PI / 2;
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), hairMat);
      bun.position.set(0, 0.32, -0.04);
      const stray = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.1, 4, 6), hlMat);
      stray.position.set(0.08, 0.36, -0.02);
      stray.rotation.z = -0.65;
      for (const side of [-1, 1]) addBangStrand(side * 0.2, -0.02, 0.09, 0.05, side * 0.08, 0.034, 0.16);
      g.add(tie, bun, stray);
    }
  }

  return g;
}

function buildEyewearGroup(style) {
  const g = new THREE.Group();
  if (!style || style === 'none') return g;
  const isDark = style === 'sunglasses' || style === 'aviators';
  const frameMat = new THREE.MeshStandardMaterial({
    color: style === 'roundWire' || style === 'aviators' ? 0xcbd5e1 : 0x1e293b,
    metalness: style === 'roundWire' || style === 'aviators' ? 0.72 : 0.25,
    roughness: 0.3,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x0f172a : 0xe0f2fe,
    metalness: isDark ? 0.45 : 0.1,
    roughness: 0.12,
    transparent: true,
    opacity: isDark ? 0.86 : 0.14,
    depthWrite: false,
  });

  for (const side of [-1, 1]) {
    const gx = side * 0.092;
    if (style === 'roundWire') {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 18), frameMat);
      rim.position.set(gx, 0.005, 0.258);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.056, 16), lensMat);
      lens.position.set(gx, 0.005, 0.256);
      g.add(rim, lens);
    } else if (style === 'aviators') {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.008, 6, 16), frameMat);
      rim.scale.set(1.08, 0.92, 1);
      rim.position.set(gx, -0.002, 0.258);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.058, 16), lensMat);
      lens.scale.set(1.08, 0.92, 1);
      lens.position.set(gx, -0.002, 0.256);
      g.add(rim, lens);
    } else {
      // squareNerd or sunglasses
      const w = 0.128;
      const h = style === 'sunglasses' ? 0.088 : 0.098;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.014, 0.018), frameMat);
      top.position.set(gx, h / 2 + 0.005, 0.258);
      const bot = top.clone();
      bot.position.y = -h / 2 + 0.005;
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.014, h, 0.018), frameMat);
      l.position.set(gx - w / 2, 0.005, 0.258);
      const r = l.clone();
      r.position.x = gx + w / 2;
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.014, h - 0.014), lensMat);
      lens.position.set(gx, 0.005, 0.256);
      g.add(top, bot, l, r, lens);
    }

    // Temple arms tucked back toward ears
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.24), frameMat);
    temple.position.set(side * 0.16, 0.012, 0.138);
    temple.rotation.y = side * -0.34;
    g.add(temple);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.014), frameMat);
  bridge.position.set(0, 0.016, 0.262);
  g.add(bridge);
  if (style === 'aviators') {
    const browBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.009, 0.012), frameMat);
    browBar.position.set(0, 0.052, 0.262);
    g.add(browBar);
  }
  return g;
}

function buildHeadwearGroup(cfg, accentMat, secondaryMat) {
  const g = new THREE.Group();
  const style = cfg.headwear;
  if (!style || style === 'none' || style === 'headphonesNeck') return g;

  const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  if (style === 'headphonesEars') {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.022, 6, 20, Math.PI), accentMat);
    arc.position.set(0, 0.025, 0);
    g.add(arc);
    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.045, 12), padMat);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(side * 0.258, -0.015, 0);
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), accentMat);
      cup.scale.set(0.6, 1, 1);
      cup.position.set(side * 0.288, -0.015, 0);
      g.add(pad, cup);
    }
  } else if (style === 'baseballCap') {
    const capMat = new THREE.MeshStandardMaterial({ color: cfg.hairAccentColor, roughness: 0.72 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.272, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      capMat
    );
    crown.scale.set(1.06, 0.94, 1.03);
    crown.position.set(0, 0.055, -0.005);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.275, 0.026, 18, 1, false, -Math.PI * 0.36, Math.PI * 0.72), secondaryMat);
    brim.position.set(0, 0.072, 0.14);
    brim.rotation.x = 0.08;
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), secondaryMat);
    btn.position.set(0, 0.31, -0.005);
    g.add(crown, brim, btn);
  } else if (style === 'bucketHat') {
    const hatMat = new THREE.MeshStandardMaterial({ color: cfg.hairAccentColor, roughness: 0.85 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.265, 0.18, 16), hatMat);
    top.position.set(0, 0.21, 0);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.39, 0.09, 20, 1, true), hatMat);
    brim.material.side = THREE.DoubleSide;
    brim.position.set(0, 0.115, 0);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.258, 0.012, 6, 20), secondaryMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.set(0, 0.15, 0);
    g.add(top, brim, stripe);
  } else if (style === 'beanie') {
    const knitMat = new THREE.MeshStandardMaterial({ color: cfg.hairAccentColor, roughness: 0.94 });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.276, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      knitMat
    );
    dome.scale.set(1.06, 1.05, 1.03);
    dome.position.set(0, 0.04, -0.01);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.042, 8, 22), knitMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.088, 0);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), secondaryMat);
    pom.position.set(0, 0.34, -0.04);
    g.add(dome, cuff, pom);
  } else if (style === 'hairBow') {
    const bowL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), accentMat);
    bowL.scale.set(1.35, 0.78, 0.55);
    bowL.position.set(0.11, 0.255, 0.11);
    bowL.rotation.z = 0.25;
    const bowR = bowL.clone();
    bowR.position.set(0.20, 0.23, 0.09);
    bowR.rotation.z = -0.35;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), secondaryMat);
    knot.position.set(0.155, 0.244, 0.112);
    g.add(bowL, bowR, knot);
  } else if (style === 'bandana') {
    const bandMat = new THREE.MeshStandardMaterial({ color: cfg.hairAccentColor, roughness: 0.8 });
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.262, 0.028, 6, 22), bandMat);
    wrap.rotation.x = Math.PI / 2 + 0.14;
    wrap.position.set(0, 0.12, 0);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), bandMat);
    knot.position.set(0, 0.1, -0.268);
    const tailL = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.11, 5), bandMat);
    tailL.position.set(-0.035, 0.04, -0.285);
    tailL.rotation.set(0.25, 0, -0.3);
    const tailR = tailL.clone();
    tailR.position.x = 0.035;
    tailR.rotation.z = 0.3;
    g.add(wrap, knot, tailL, tailR);
  }
  return g;
}

// =========================================================================
// SCULPTED BACK GEAR (DEFAULT BACKPACK HAS CURVED POCKET + ZIPPER + BOTTLE!)
// =========================================================================
function buildBackGearGroup(cfg, torsoZScale, chestHalfW) {
  const g = new THREE.Group();
  const style = cfg.backGear;
  if (!style || style === 'none') return g;

  const packMat = new THREE.MeshStandardMaterial({ color: cfg.backGearColor, roughness: 0.78 });
  const baseMat = new THREE.MeshStandardMaterial({ color: darkenHex(cfg.backGearColor, 0.42), roughness: 0.88 });
  const accMat = new THREE.MeshStandardMaterial({ color: cfg.backGearAccent, roughness: 0.55 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 });

  const backZ = -0.19 * torsoZScale;

  // Shoulder straps anchored snugly over top shoulders & curving down torso front/back
  const addShoulderStraps = (mat, spread = 0.145) => {
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(
        new THREE.TorusGeometry(0.165, 0.022, 6, 16, Math.PI * 1.15),
        mat
      );
      strap.position.set(side * spread, 1.24, -0.02);
      strap.rotation.set(0, Math.PI / 2, -0.15);
      strap.scale.set(1.0, 1.38, 0.88);
      g.add(strap);
    }
  };

  if (style === 'backpack') {
    addShoulderStraps(baseMat, chestHalfW * 0.68);
    const pack = new THREE.Group();
    pack.position.set(0, 1.12, backZ - 0.075);

    // Sculpted rounded main pack body
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.21, 5, 14), packMat);
    body.scale.set(1.18, 1.0, 0.68);
    pack.add(body);

    // Dark padded protective base
    const bottomPad = new THREE.Mesh(new THREE.CapsuleGeometry(0.148, 0.08, 4, 12), baseMat);
    bottomPad.scale.set(1.15, 0.62, 0.72);
    bottomPad.rotation.z = Math.PI / 2;
    bottomPad.position.set(0, -0.175, 0);
    pack.add(bottomPad);

    // Curved front zippered pocket (no flat rectangular slab!)
    const frontPocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.12, 5, 12), accMat);
    frontPocket.scale.set(1.08, 0.86, 0.56);
    frontPocket.rotation.z = Math.PI / 2;
    frontPocket.position.set(0, -0.065, -0.105);
    pack.add(frontPocket);

    // Metallic zipper bar + pull tab across pocket
    const zipBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.018), metalMat);
    zipBar.position.set(0, -0.01, -0.152);
    const zipPull = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.04, 0.016), metalMat);
    zipPull.position.set(0.06, -0.03, -0.16);
    pack.add(zipBar, zipPull);

    // Top carry handle loop
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12, Math.PI), baseMat);
    handle.position.set(0, 0.245, 0.01);
    pack.add(handle);

    // Side mesh pocket + cute mini water bottle with cap!
    const meshPocket = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.12, 10), baseMat);
    meshPocket.position.set(0.195, -0.09, -0.01);
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.22, transparent: true, opacity: 0.82 })
    );
    bottle.position.set(0.195, 0.0, -0.01);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.035, 8), accMat);
    cap.position.set(0.195, 0.095, -0.01);
    pack.add(meshPocket, bottle, cap);

    g.add(pack);
  } else if (style === 'messenger') {
    // Crossbody strap diagonally across chest & back (snug to torso!)
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.018, 6, 22), baseMat);
    strap.position.set(0.01, 1.09, 0);
    strap.rotation.set(0.05, 0.15, -0.62);
    strap.scale.set(0.76, 1.22, 0.72);
    g.add(strap);

    const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.16, 4, 10), packMat);
    bag.scale.set(1.0, 0.82, 0.5);
    bag.position.set(0.14, 0.94, backZ - 0.04);
    const flap = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.08, 4, 10), accMat);
    flap.scale.set(1.02, 0.65, 0.53);
    flap.position.set(0.14, 0.99, backZ - 0.062);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.02), metalMat);
    clasp.position.set(0.14, 0.935, backZ - 0.118);
    g.add(bag, flap, clasp);
  } else if (style === 'tote') {
    const tote = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 0.11), packMat);
    tote.position.set(0.22, 0.97, -0.06);
    tote.rotation.z = 0.08;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.045, 0.114), accMat);
    band.position.set(0.22, 1.05, -0.06);
    band.rotation.z = 0.08;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 6, 14, Math.PI), accMat);
    loop.position.set(0.21, 1.15, -0.03);
    loop.rotation.y = Math.PI / 2;
    loop.scale.set(1, 1.55, 1);
    g.add(tote, band, loop);
  } else if (style === 'gymBag') {
    addShoulderStraps(accMat, chestHalfW * 0.72);
    const sack = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.24, 5, 12), packMat);
    sack.scale.set(1.1, 1.0, 0.62);
    sack.position.set(0, 1.09, backZ - 0.06);
    const cinch = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.016, 6, 14), accMat);
    cinch.rotation.x = Math.PI / 2;
    cinch.position.set(0, 1.25, backZ - 0.06);
    g.add(sack, cinch);
  }

  return g;
}

// =========================================================================
// REBUILD FULL AVATAR ANATOMY FOR CURRENT CONFIG (CONNECTED, ZERO GAPS!)
// =========================================================================
function rebuildAvatarFromConfig(root, cfg) {
  const {
    bodyRoot,
    torso,
    head,
    skinMat,
    shirtMat,
    secondaryMat,
    pantsMat,
    hairMat,
    highlightMat,
    accentMat,
    faceMat,
    castShadow,
  } = root.userData;

  const build = BUILD_PROFILES[cfg.bodyBuild] || BUILD_PROFILES.average;
  const hScale = getHeightScale(cfg.height);
  bodyRoot.scale.setScalar(hScale);

  // Sync shared materials
  skinMat.color.set(cfg.skinTone);
  skinMat.emissive.set(cfg.skinTone);
  hairMat.color.set(cfg.hairColor);
  hairMat.emissive.set(cfg.hairColor);
  highlightMat.color.set(cfg.highlightColor);
  highlightMat.emissive.set(cfg.highlightColor);
  accentMat.color.set(cfg.hairAccentColor);
  secondaryMat.color.set(cfg.topSecondaryColor);
  secondaryMat.emissive.set(cfg.topSecondaryColor);

  if (cfg.topStyle === 'graphicTee') {
    const tex = getGraphicTeeTexture(cfg.topColor, cfg.topSecondaryColor);
    shirtMat.map = tex;
    shirtMat.color.set('#ffffff');
    shirtMat.emissive.set(cfg.topColor);
    shirtMat.emissiveIntensity = 0.08;
  } else {
    shirtMat.map = null;
    shirtMat.color.set(cfg.topColor);
    shirtMat.emissive.set(cfg.topColor);
    shirtMat.emissiveIntensity = 0.12;
  }
  shirtMat.needsUpdate = true;

  const legsShowSkin = cfg.bottomStyle === 'pleatedSkirt' || cfg.bottomStyle === 'shorts';
  pantsMat.color.set(cfg.bottomColor);
  pantsMat.emissive.set(cfg.bottomColor);

  // Face CanvasTexture
  const faceTex = getFaceTexture(cfg);
  faceMat.map = faceTex;
  faceMat.emissiveMap = faceTex;
  faceMat.needsUpdate = true;

  // Rescue externally attached held items (e.g. coffee cup / snack / stationery on rightArm)
  const rescuedRightArmChildren = [];
  if (root.userData.rightArm) {
    for (const ch of [...root.userData.rightArm.children]) {
      if (!ch.userData?.avPart) {
        root.userData.rightArm.remove(ch);
        rescuedRightArmChildren.push(ch);
      }
    }
  }

  // Clean previous dynamic sub-groups
  for (const key of ['torsoDynamic', 'pelvisDynamic', 'backGearGroup', 'headDynamic', 'neckDynamic', 'leftLeg', 'rightLeg', 'leftArm', 'rightArm']) {
    const old = root.userData[key];
    if (old) {
      old.parent?.remove(old);
      disposeTempGroup(old);
      root.userData[key] = null;
    }
  }

  // --- Torso (y = 1.12, solidly overlaps pelvis at 0.76 and neck at 1.48!) ---
  const chestHalfW = 0.188 * build.torsoX * 1.18;
  const torsoDyn = new THREE.Group();

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.188, 0.34, 6, 16), shirtMat);
  chest.scale.set(build.torsoX * 1.18, 1.0, build.torsoZ * 0.86);
  chest.castShadow = castShadow;
  torsoDyn.add(chest);

  // Smooth rounded collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.028, 6, 18), secondaryMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.295, 0.01);
  torsoDyn.add(collar);

  // Top Style Details (all 7!)
  if (cfg.topStyle === 'polo') {
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.16, 0.03), secondaryMat);
    placket.position.set(0, 0.17, 0.155 * build.torsoZ);
    torsoDyn.add(placket);
    for (const by of [0.21, 0.15]) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), pantsMat);
      btn.position.set(0, by, 0.174 * build.torsoZ);
      torsoDyn.add(btn);
    }
  } else if (cfg.topStyle === 'flannel') {
    // Open overshirt over inner secondary tee!
    const innerTee = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.32, 4, 12), secondaryMat);
    innerTee.scale.set(0.84, 1.0, build.torsoZ * 1.06);
    innerTee.position.set(0, 0.0, 0.045 * build.torsoZ);
    torsoDyn.add(innerTee);
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.04), shirtMat);
      lapel.position.set(side * 0.095, -0.02, 0.145 * build.torsoZ);
      lapel.rotation.z = side * -0.05;
      torsoDyn.add(lapel);
    }
  } else if (cfg.topStyle === 'hoodie') {
    // Soft draped hood resting on upper back + kangaroo pocket + drawstrings!
    const hood = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.12, 4, 10), shirtMat);
    hood.scale.set(1.12, 0.85, 0.72);
    hood.position.set(0, 0.25, -0.14 * build.torsoZ);
    hood.rotation.x = 0.52;
    const pocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.165, 4, 10), shirtMat);
    pocket.rotation.z = Math.PI / 2;
    pocket.scale.set(1, 1, 0.42);
    pocket.position.set(0, -0.175, 0.155 * build.torsoZ);
    for (const sx of [-0.055, 0.055]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), secondaryMat);
      cord.position.set(sx, 0.16, 0.168 * build.torsoZ);
      torsoDyn.add(cord);
    }
    torsoDyn.add(hood, pocket);
  } else if (cfg.topStyle === 'varsity') {
    // Striped bottom rib hem + varsity badge
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.175 * build.torsoX * 1.12, 0.026, 6, 18), secondaryMat);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1, 0.76, 1);
    hem.position.set(0, -0.24, 0);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), secondaryMat);
    badge.position.set(0.09, 0.11, 0.168 * build.torsoZ);
    torsoDyn.add(hem, badge);
  } else if (cfg.topStyle === 'kurti') {
    // Longer flared tunic draped smoothly past hips!
    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.185 * build.torsoX * 1.08, 0.255 * build.hipX, 0.34, 16), shirtMat);
    tunic.scale.set(1, 1, 0.86);
    tunic.position.set(0, -0.35, 0);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.245 * build.hipX, 0.014, 6, 18), secondaryMat);
    trim.rotation.x = Math.PI / 2;
    trim.scale.set(1, 0.85, 1);
    trim.position.set(0, -0.51, 0);
    torsoDyn.add(tunic, trim);
  }

  // College ID Card Lanyard (VPM Campus Touch!)
  if (cfg.lanyardEnabled) {
    const lanMat = new THREE.MeshStandardMaterial({ color: cfg.lanyardColor, roughness: 0.65 });
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.28, 0.012), lanMat);
      strap.position.set(side * 0.055, 0.16, 0.162 * build.torsoZ);
      strap.rotation.set(-0.18, 0, side * -0.36);
      torsoDyn.add(strap);
    }
    const idCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.096, 0.012),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
    );
    idCard.position.set(0, 0.0, 0.182 * build.torsoZ);
    const idTop = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.022, 0.014), lanMat);
    idTop.position.set(0, 0.036, 0.183 * build.torsoZ);
    torsoDyn.add(idCard, idTop);
  }

  torso.add(torsoDyn);
  root.userData.torsoDynamic = torsoDyn;

  // --- Pelvis / Hips (sleek fitted waist bridging torso bottom & BOTH hip sockets — ZERO GAP!) ---
  const pelvisDyn = new THREE.Group();
  pelvisDyn.position.set(0, 0.79, 0);
  const hipBlock = new THREE.Mesh(new THREE.CapsuleGeometry(0.126, 0.135, 5, 14), pantsMat);
  hipBlock.rotation.z = Math.PI / 2;
  hipBlock.scale.set(0.88, build.hipX * 0.92, build.hipZ * 0.86);
  hipBlock.castShadow = castShadow;
  pelvisDyn.add(hipBlock);

  // Subtle fitted waist seam / belt accent
  if (cfg.bottomStyle !== 'pleatedSkirt' && cfg.topStyle !== 'kurti') {
    const belt = new THREE.Mesh(
      new THREE.TorusGeometry(0.168 * build.hipX * 0.96, 0.015, 6, 18),
      new THREE.MeshStandardMaterial({ color: darkenHex(cfg.bottomColor, 0.4), roughness: 0.7 })
    );
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1, build.hipZ * 0.82, 1);
    belt.position.set(0, 0.085, 0);
    pelvisDyn.add(belt);
  }

  if (cfg.bottomStyle === 'pleatedSkirt') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * build.hipX, 0.30 * build.hipX, 0.32, 16), pantsMat);
    skirt.position.set(0, -0.02, 0);
    skirt.scale.set(1, 1, 0.88);
    skirt.castShadow = castShadow;
    // Crisp pleat accent ribs angled radially flush along the skirt flare
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const pHolder = new THREE.Group();
      pHolder.rotation.y = ang;
      const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.29, 0.014), secondaryMat);
      pleat.position.set(0, -0.02, 0.238 * build.hipZ * 0.96);
      pleat.rotation.x = -0.34;
      pHolder.add(pleat);
      pelvisDyn.add(pHolder);
    }
    pelvisDyn.add(skirt);
  }
  bodyRoot.add(pelvisDyn);
  root.userData.pelvisDynamic = pelvisDyn;

  // --- Neck Accessories (Headphones on Neck / Silver Chain / Thin Scarf) ---
  const neckDyn = new THREE.Group();
  neckDyn.position.set(0, 1.46, 0.02);
  if (cfg.headwear === 'headphonesNeck') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.02, 6, 16), accentMat);
    band.rotation.x = Math.PI / 2 + 0.22;
    band.position.set(0, 0.0, 0.01);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), accentMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.135, -0.015, 0.08);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.048, 10), padMat);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(side * 0.125, -0.015, 0.08);
      neckDyn.add(cup, pad);
    }
    neckDyn.add(band);
  }
  if (cfg.silverChain) {
    const chain = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.008, 6, 18),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.18 })
    );
    chain.rotation.x = Math.PI / 2 + 0.35;
    chain.position.set(0, -0.04, 0.03);
    neckDyn.add(chain);
  }
  if (cfg.thinScarf) {
    const scarfMat = new THREE.MeshStandardMaterial({ color: cfg.hairAccentColor, roughness: 0.88 });
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.038, 6, 18), scarfMat);
    wrap.rotation.x = Math.PI / 2 + 0.1;
    wrap.position.set(0, 0.0, 0.01);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.28, 0.025), scarfMat);
    tail.position.set(0.07, -0.14, 0.155);
    tail.rotation.set(-0.2, 0.1, -0.08);
    neckDyn.add(wrap, tail);
  }
  bodyRoot.add(neckDyn);
  root.userData.neckDynamic = neckDyn;

  // --- Back Gear (sculpted default backpack + 3 alt bags!) ---
  const backGearGroup = buildBackGearGroup(cfg, build.torsoZ, chestHalfW);
  bodyRoot.add(backGearGroup);
  root.userData.backGearGroup = backGearGroup;

  // --- Head Extras (Hair, Eyewear, Headwear) ---
  const headDyn = new THREE.Group();
  headDyn.add(buildHairGroup(cfg, hairMat, highlightMat, accentMat));
  headDyn.add(buildEyewearGroup(cfg.eyewear));
  headDyn.add(buildHeadwearGroup(cfg, accentMat, secondaryMat));
  head.add(headDyn);
  root.userData.headDynamic = headDyn;

  // --- Connected Legs (socketed firmly at y = 0.72 inside pelvis!) ---
  const shoeAccentMat = new THREE.MeshStandardMaterial({ color: cfg.shoeAccentColor, roughness: 0.45 });
  const soleWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const shoeDarkMat = new THREE.MeshStandardMaterial({ color: cfg.shoeStyle === 'loafers' ? 0x3b2a20 : 0x1e293b, roughness: 0.65 });

  function makeLeg(side) {
    const x = side * 0.115 * build.hipX;
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.72, 0);

    const r = 0.088 * build.legR;
    // Upper thigh socket overlaps cleanly inside pelvis!
    const socket = new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 10, 8), legsShowSkin ? pantsMat : pantsMat);
    socket.position.set(0, 0.02, 0);
    pivot.add(socket);

    if (cfg.bottomStyle === 'shorts') {
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(r * 1.04, 0.18, 4, 10), pantsMat);
      upper.position.y = -0.14;
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.84, 0.25, 4, 10), skinMat);
      lower.position.y = -0.4;
      pivot.add(upper, lower);
    } else if (cfg.bottomStyle === 'pleatedSkirt') {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.86, 0.44, 4, 10), skinMat);
      leg.position.y = -0.28;
      pivot.add(leg);
    } else {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(r, 0.44, 5, 10), pantsMat);
      leg.position.y = -0.28;
      leg.castShadow = castShadow;
      pivot.add(leg);

      if (cfg.bottomStyle === 'cargo') {
        const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.11), pantsMat);
        pocket.position.set(side * (r + 0.01), -0.18, 0.01);
        pivot.add(pocket);
      } else if (cfg.bottomStyle === 'joggers') {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.46, 0.028), secondaryMat);
        stripe.position.set(side * (r - 0.002), -0.28, 0);
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(r * 0.88, 0.018, 6, 12), secondaryMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = -0.52;
        pivot.add(stripe, cuff);
      }
    }

    // Footwear (all 5 styles! Sole bottom rests exactly at y = -0.72 -> world 0.00!)
    if (cfg.shoeStyle === 'sandals') {
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.11, 4, 8), skinMat);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(0, -0.635, 0.032);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.04, 0.245), shoeDarkMat);
      sole.position.set(0, -0.70, 0.032);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.026, 0.045), shoeAccentMat);
      strap.position.set(0, -0.59, 0.06);
      pivot.add(foot, sole, strap);
    } else if (cfg.shoeStyle === 'loafers') {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.11, 4, 8), shoeDarkMat);
      body.rotation.x = Math.PI / 2;
      body.scale.set(1, 1, 0.72);
      body.position.set(0, -0.65, 0.04);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.036, 0.25), soleWhiteMat);
      sole.position.set(0, -0.702, 0.038);
      pivot.add(body, sole);
    } else {
      // Chunky Sneakers / High-Tops / Runners
      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.9, r * 0.94, cfg.shoeStyle === 'highTops' ? 0.13 : 0.08, 12),
        cfg.shoeStyle === 'highTops' ? shoeAccentMat : soleWhiteMat
      );
      sock.position.y = cfg.shoeStyle === 'highTops' ? -0.53 : -0.545;
      const upper = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.084, 0.105, 4, 10),
        cfg.shoeStyle === 'runners' ? shoeDarkMat : soleWhiteMat
      );
      upper.rotation.x = Math.PI / 2;
      upper.position.set(0, -0.625, 0.036);
      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.076, 8, 6), shoeAccentMat);
      toeCap.scale.set(1.06, 0.56, 0.75);
      toeCap.position.set(0, -0.65, 0.118);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.056, 0.275), soleWhiteMat);
      sole.position.set(0, -0.692, 0.038);
      const heel = new THREE.Mesh(new THREE.BoxGeometry(0.192, 0.025, 0.09), shoeAccentMat);
      heel.position.set(0, -0.665, -0.055);
      pivot.add(sock, upper, toeCap, sole, heel);
    }

    bodyRoot.add(pivot);
    return pivot;
  }

  // --- Connected Arms (socketed directly INSIDE torso shoulder flanks — ZERO floating gap!) ---
  const longSleeve = cfg.topStyle === 'hoodie' || cfg.topStyle === 'flannel' || cfg.topStyle === 'varsity';
  const sleeveMat = cfg.topStyle === 'varsity' ? secondaryMat : shirtMat;

  function makeArm(side) {
    // Anchored firmly inside the torso flank so rotating/swinging NEVER exposes a gap
    const shoulderX = side * (chestHalfW * 0.94);
    const pivot = new THREE.Group();
    pivot.position.set(shoulderX, 1.385, 0);

    const ar = build.armR;
    // Rounded shoulder joint ball spanning deep inside torso
    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.088 * ar, 12, 10), sleeveMat);
    shoulderBall.castShadow = castShadow;
    pivot.add(shoulderBall);

    const sleeveLen = longSleeve ? 0.34 : 0.16;
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.072 * ar, sleeveLen, 4, 10), sleeveMat);
    sleeve.position.set(side * 0.015, -0.06 - sleeveLen * 0.5, 0);
    sleeve.rotation.z = side * 0.06;
    sleeve.castShadow = castShadow;
    pivot.add(sleeve);

    if (longSleeve) {
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.066 * ar, 0.016, 6, 12), cfg.topStyle === 'varsity' ? shirtMat : secondaryMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(side * 0.025, -0.43, 0);
      pivot.add(cuff);
    } else {
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.058 * ar, 0.23, 4, 10), skinMat);
      forearm.position.set(side * 0.025, -0.34, 0);
      forearm.castShadow = castShadow;
      pivot.add(forearm);
    }

    // Wrist & Neckwear Details on wrists!
    if (side === -1 && cfg.wristWatch) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.062 * ar, 0.012, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(side * 0.025, -0.445, 0);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, 0.036, 0.024),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.35 })
      );
      screen.position.set(side * 0.025, -0.445, 0.056 * ar);
      pivot.add(band, screen);
    }
    if (side === 1 && cfg.friendshipBand) {
      const fBand = new THREE.Mesh(new THREE.TorusGeometry(0.06 * ar, 0.012, 6, 12), accentMat);
      fBand.rotation.x = Math.PI / 2;
      fBand.position.set(side * 0.025, -0.44, 0);
      pivot.add(fBand);
    }

    // Sculpted rounded hand + tiny thumb
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.066 * ar, 10, 8), skinMat);
    hand.position.set(side * 0.028, -0.515, 0.008);
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.026 * ar, 6, 6), skinMat);
    thumb.position.set(side * -0.025, -0.50, 0.044);
    pivot.add(hand, thumb);

    for (const ch of pivot.children) ch.userData.avPart = true;
    bodyRoot.add(pivot);
    return pivot;
  }

  root.userData.leftLeg = makeLeg(-1);
  root.userData.rightLeg = makeLeg(1);
  root.userData.leftArm = makeArm(-1);
  root.userData.rightArm = makeArm(1);
  for (const ch of rescuedRightArmChildren) {
    root.userData.rightArm.add(ch);
  }
  root.userData.avatarConfig = cfg;
}

/**
 * Updates avatar appearance from full `avatarConfig` (or falls back deterministically to seed/shirtColor/gender).
 */
export function applyAvatarSeed(avatar, seedStr, shirtColor, gender = 'male', avatarConfig = null) {
  if (!avatar?.userData) return;
  const cfg = avatarConfig
    ? sanitizeAvatarConfig(avatarConfig, seedStr, shirtColor, gender)
    : defaultAvatarConfigFromSeed(seedStr, shirtColor, gender);
  rebuildAvatarFromConfig(avatar, cfg);
}

/**
 * Creates a Stylized Campus Toy / Chibi-Light 3D avatar with connected anatomy,
 * expressive cached CanvasTexture face, 16 sculpted hairstyles, 7 tops, 6 bottoms,
 * 5 footwear styles, eyewear, headwear, wrist/neck gear, and sculpted backpack!
 */
export function createAvatar({
  shirtColor = 0x2563eb,
  seed = 'Student',
  gender = 'male',
  avatarConfig = null,
  castShadow = true,
} = {}) {
  const root = new THREE.Group();
  const cfg = avatarConfig
    ? sanitizeAvatarConfig(avatarConfig, seed, shirtColor, gender)
    : defaultAvatarConfigFromSeed(seed, shirtColor, gender);

  const skinMat = markShared(new THREE.MeshStandardMaterial({
    color: cfg.skinTone,
    emissive: new THREE.Color(cfg.skinTone),
    emissiveIntensity: 0.16,
    roughness: 0.6,
  }));
  const shirtMat = markShared(new THREE.MeshStandardMaterial({
    color: cfg.topColor,
    emissive: new THREE.Color(cfg.topColor),
    emissiveIntensity: 0.12,
    roughness: 0.68,
  }));
  const secondaryMat = markShared(new THREE.MeshStandardMaterial({
    color: cfg.topSecondaryColor,
    emissive: new THREE.Color(cfg.topSecondaryColor),
    emissiveIntensity: 0.1,
    roughness: 0.72,
  }));
  const pantsMat = markShared(new THREE.MeshStandardMaterial({
    color: cfg.bottomColor,
    emissive: new THREE.Color(cfg.bottomColor),
    emissiveIntensity: 0.1,
    roughness: 0.8,
  }));
  const accentMat = markShared(new THREE.MeshStandardMaterial({
    color: cfg.hairAccentColor,
    roughness: 0.48,
  }));
  const hairMat = markShared(new THREE.MeshStandardMaterial({
    color: cfg.hairColor,
    emissive: new THREE.Color(cfg.hairColor),
    emissiveIntensity: 0.12,
    roughness: 0.74,
  }));
  const highlightMat = markShared(new THREE.MeshStandardMaterial({
    color: cfg.highlightColor,
    emissive: new THREE.Color(cfg.highlightColor),
    emissiveIntensity: 0.12,
    roughness: 0.6,
  }));
  const faceTex = getFaceTexture(cfg);
  const faceMat = markShared(new THREE.MeshStandardMaterial({
    map: faceTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: faceTex,
    emissiveIntensity: 0.22,
    roughness: 0.56,
  }));

  // Soft grounded contact shadow decal (stays flush on y = 0.025 unscaled)
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const torso = new THREE.Group();
  torso.position.y = 1.12;
  bodyRoot.add(torso);

  const head = new THREE.Group();
  head.position.y = 1.72;

  // Solid neck joining torso collar cleanly into skull base
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.098, 0.22, 12), skinMat);
  neck.position.set(0, -0.22, 0);
  head.add(neck);

  // Seam placed at -Z; center u=0.5, v=0.5 sits dead-center +Z!
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.252, 24, 16, -Math.PI / 2, Math.PI * 2),
    faceMat
  );
  skull.scale.set(1.06, 0.97, 0.97);
  skull.castShadow = castShadow;
  head.add(skull);

  for (const ex of [-0.258, 0.258]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    ear.position.set(ex, -0.02, -0.01);
    head.add(ear);
  }
  bodyRoot.add(head);

  root.userData = {
    bodyRoot,
    torso,
    head,
    bag: { position: { y: 1.12 } }, // Kept for legacy references
    shadowDisc,
    skinMat,
    shirtMat,
    secondaryMat,
    pantsMat,
    hairMat,
    highlightMat,
    accentMat,
    faceMat,
    castShadow,
    torsoDynamic: null,
    pelvisDynamic: null,
    backGearGroup: null,
    headDynamic: null,
    neckDynamic: null,
    leftLeg: null,
    rightLeg: null,
    leftArm: null,
    rightArm: null,
    avatarConfig: cfg,
  };

  rebuildAvatarFromConfig(root, cfg);
  return root;
}

export function setAvatarSeatedPose(avatar, isSeated) {
  const u = avatar?.userData;
  if (!u) return;
  const dy = isSeated ? -0.22 : 0;
  u.torso.position.y = 1.12 + dy;
  u.head.position.y = 1.72 + dy;
  if (u.pelvisDynamic) u.pelvisDynamic.position.y = 0.78 + dy;
  if (u.neckDynamic) u.neckDynamic.position.y = 1.46 + dy;
  if (u.backGearGroup) u.backGearGroup.position.y = dy;
  if (u.shadowDisc) u.shadowDisc.visible = !isSeated;
  if (u.leftLeg && u.rightLeg) {
    u.leftLeg.position.y = 0.72 + dy;
    u.rightLeg.position.y = 0.72 + dy;
    u.leftLeg.rotation.x = isSeated ? -Math.PI / 2 : 0;
    u.rightLeg.rotation.x = isSeated ? -Math.PI / 2 : 0;
  }
  if (u.leftArm && u.rightArm) {
    u.leftArm.position.y = 1.385 + dy;
    u.rightArm.position.y = 1.385 + dy;
    u.leftArm.rotation.x = isSeated ? -0.28 : 0;
    u.rightArm.rotation.x = isSeated ? -0.28 : 0;
  }
}
