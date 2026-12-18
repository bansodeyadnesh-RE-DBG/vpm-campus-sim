import * as THREE from 'three';

const SKIN_TONES = [
  '#ffe0c8',
  '#f8cba8',
  '#eab386',
  '#c98a5b',
  '#9c6137',
  '#6d4020',
];

const HAIR_COLORS_MALE = [
  '#19171c',
  '#2f2018',
  '#4f3220',
  '#242a3d',
  '#5e3e27',
];

const HAIR_COLORS_FEMALE = [
  '#1b171d',
  '#382218',
  '#613622',
  '#8c4a2b',
  '#29253e',
  '#4a2c40',
];

const PANTS_COLORS = [
  '#1e293b',
  '#334155',
  '#28384e',
  '#3f3f46',
  '#443d34',
];

const SKIRT_COLORS = [
  '#1e293b',
  '#312e81',
  '#4c1d3d',
  '#1f3a3d',
  '#3f3f46',
];

const ACCESSORY_PASTELS = [0xf472b6, 0x38bdf8, 0xfbbf24, 0xa78bfa, 0x34d399];
const EYE_COLORS = ['#1d4ed8', '#5c3317', '#0f766e', '#4338ca', '#7c2d12'];

const faceTextureCache = new Map();
let contactShadowTexture = null;

function hashSeed(seedStr) {
  const s = String(seedStr || 'Student').trim().toLowerCase() || 'student';
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createContactShadowTexture() {
  if (contactShadowTexture) return contactShadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(10, 15, 24, 0.44)');
  grad.addColorStop(0.55, 'rgba(10, 15, 24, 0.2)');
  grad.addColorStop(1, 'rgba(10, 15, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  contactShadowTexture = tex;
  return tex;
}

/**
 * Equirectangular 512x256 face texture for SphereGeometry(r, w, h, -PI/2, 2PI).
 * Center (256, 128) aligns cleanly to +Z (front of head) with 1:1 aspect ratio.
 */
function getFaceTexture({ skinHex, eyeHex, expressionIdx, gender, blushStrength }) {
  const key = `${skinHex}|${eyeHex}|${expressionIdx}|${gender}|${blushStrength}`;
  if (faceTextureCache.has(key)) return faceTextureCache.get(key);

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, W, H);

  const cx = 256;
  const cy = 128;

  // Soft rosy cheeks (subtle on male, extra peachy-cute on female)
  const blushAlpha = gender === 'female' ? 0.34 : blushStrength ? 0.2 : 0.1;
  for (const side of [-1, 1]) {
    const bx = cx + side * 42;
    const by = cy + 20;
    const grad = ctx.createRadialGradient(bx, by, 2, bx, by, 18);
    grad.addColorStop(0, `rgba(244, 114, 132, ${blushAlpha})`);
    grad.addColorStop(1, 'rgba(244, 114, 132, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft arched eyebrows
  ctx.strokeStyle = '#231a16';
  ctx.lineWidth = gender === 'female' ? 3.2 : 4.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x0 = cx + side * 16;
    const x1 = cx + side * 38;
    const browY = cy - 26;
    ctx.beginPath();
    ctx.moveTo(x0, browY + 2);
    ctx.quadraticCurveTo((x0 + x1) / 2, browY - 4, x1, browY + (expressionIdx === 2 ? -1 : 2));
    ctx.stroke();
  }

  // Big sparkling anime/chibi eyes
  for (const side of [-1, 1]) {
    const ex = cx + side * 27;
    const ey = cy - 3;

    // Soft white sclera
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 12.5, 14.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich gradient iris
    const irisGrad = ctx.createLinearGradient(ex, ey - 11, ex, ey + 11);
    irisGrad.addColorStop(0, '#0f172a');
    irisGrad.addColorStop(0.45, eyeHex);
    irisGrad.addColorStop(1, '#93c5fd');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 1, 9.2, 11.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep pupil
    ctx.fillStyle = '#0b1120';
    ctx.beginPath();
    ctx.ellipse(ex, ey + 1.5, 4.8, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dual cute starlight eye sparkles
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 3.6, ey - 4.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 3.4, ey + 5.2, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash & cute outer wing lashes for female
    ctx.strokeStyle = '#181210';
    ctx.lineWidth = gender === 'female' ? 3.8 : 3.2;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 1, 12.6, 14.2, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    if (gender === 'female') {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ex + side * 11, ey - 6);
      ctx.lineTo(ex + side * 16, ey - 10);
      ctx.moveTo(ex + side * 12, ey - 1);
      ctx.lineTo(ex + side * 16.5, ey - 3);
      ctx.stroke();
    }
  }

  // Tiny cute nose dot/highlight
  ctx.fillStyle = 'rgba(180, 95, 75, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 14, 3.2, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute mouth expressions
  ctx.strokeStyle = '#8b3a3a';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (expressionIdx === 0) {
    // Cheerful cute open smile
    ctx.fillStyle = '#e06c75';
    ctx.moveTo(cx - 11, cy + 25);
    ctx.quadraticCurveTo(cx, cy + 37, cx + 11, cy + 25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 6, cy + 25.5, 12, 2.5);
  } else if (expressionIdx === 1) {
    // Sweet cat-like / soft smile
    ctx.moveTo(cx - 10, cy + 26);
    ctx.quadraticCurveTo(cx - 5, cy + 32, cx, cy + 27);
    ctx.quadraticCurveTo(cx + 5, cy + 32, cx + 10, cy + 26);
    ctx.stroke();
  } else {
    // Warm gentle smile
    ctx.arc(cx, cy + 22, 10, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceTextureCache.set(key, tex);
  return tex;
}

function buildCuteHairStyle(gender, styleIdx, hairMat, accentMat) {
  const hair = new THREE.Group();

  // Rounded base dome covering back & crown smoothly
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.258, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  crown.position.set(0, 0.02, -0.02);
  hair.add(crown);

  const backDrop = new THREE.Mesh(
    new THREE.SphereGeometry(0.246, 14, 10, Math.PI * 0.55, Math.PI * 0.9, 0.2, Math.PI * 0.75),
    hairMat
  );
  backDrop.position.set(0, -0.01, -0.03);
  hair.add(backDrop);

  if (gender === 'female') {
    // Soft wispy front bangs base
    for (const bx of [-0.09, 0, 0.09]) {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.09, 4, 8), hairMat);
      bang.position.set(bx, 0.145, 0.195);
      bang.rotation.set(0.22, 0, bx * 0.8);
      hair.add(bang);
    }

    if (styleIdx === 0) {
      // Long Silky Locks + Cute Pastel Hair Clips
      for (const side of [-1, 1]) {
        const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.38, 4, 8), hairMat);
        strand.position.set(side * 0.21, -0.14, 0.02);
        strand.rotation.z = side * 0.08;
        hair.add(strand);
      }
      const backCurtain = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.27, 0.42, 12, 1, false, Math.PI * 0.55, Math.PI * 0.9), hairMat);
      backCurtain.position.set(0, -0.17, -0.04);
      hair.add(backCurtain);

      // Cute twin hair clips
      for (const py of [0.16, 0.12]) {
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.024, 0.03), accentMat);
        clip.position.set(-0.14, py, 0.215);
        clip.rotation.z = -0.22;
        hair.add(clip);
      }
    } else if (styleIdx === 1) {
      // Cute Space Buns / Double Buns with Ribbons
      for (const side of [-1, 1]) {
        const tie = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 12), accentMat);
        tie.position.set(side * 0.19, 0.23, -0.02);
        tie.rotation.set(Math.PI / 2, side * 0.4, 0);
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), hairMat);
        bun.position.set(side * 0.21, 0.28, -0.02);
        const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.18, 4, 6), hairMat);
        lock.position.set(side * 0.2, -0.04, 0.08);
        hair.add(tie, bun, lock);
      }
    } else if (styleIdx === 2) {
      // Fluffy Shoulder Bob + Cute Bow Headband
      for (const side of [-1, 1]) {
        const fluff = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.2, 4, 8), hairMat);
        fluff.position.set(side * 0.21, -0.04, 0.04);
        fluff.rotation.z = side * -0.14;
        hair.add(fluff);
      }
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.022, 6, 18, Math.PI), accentMat);
      band.position.set(0, 0.05, 0.03);
      band.rotation.x = -0.25;
      const bowL = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), accentMat);
      bowL.scale.set(1.3, 0.8, 0.6);
      bowL.position.set(0.12, 0.26, 0.09);
      const bowR = bowL.clone();
      bowR.position.set(0.19, 0.24, 0.08);
      hair.add(band, bowL, bowR);
    } else {
      // High Glossy Ponytail + Scrunchie
      const scrunchie = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 6, 12), accentMat);
      scrunchie.position.set(0, 0.13, -0.24);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.3, 4, 8), hairMat);
      tail.position.set(0, -0.04, -0.29);
      tail.rotation.x = 0.28;
      for (const side of [-1, 1]) {
        const wisp = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.16, 4, 6), hairMat);
        wisp.position.set(side * 0.19, -0.02, 0.11);
        hair.add(wisp);
      }
      hair.add(scrunchie, tail);
    }
    return hair;
  }

  // --- Male Cute Styles ---
  if (styleIdx === 0) {
    // Fluffy Curtain Bangs (two-part parted bangs + fluffy top)
    for (const side of [-1, 1]) {
      const curtain = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.12, 4, 8), hairMat);
      curtain.position.set(side * 0.09, 0.145, 0.185);
      curtain.rotation.set(0.22, 0, side * -0.45);
      const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.12, 4, 6), hairMat);
      sideLock.position.set(side * 0.21, 0.04, 0.03);
      hair.add(curtain, sideLock);
    }
  } else if (styleIdx === 1) {
    // Cute Textured Comma / Quiff
    for (const [tx, ty, tz, rx, rz] of [
      [-0.03, 0.21, 0.12, -0.38, 0.2],
      [0.08, 0.19, 0.12, -0.3, -0.22],
      [0, 0.24, 0.02, -0.15, 0],
    ]) {
      const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.11, 4, 8), hairMat);
      tuft.position.set(tx, ty, tz);
      tuft.rotation.set(rx, 0, rz);
      hair.add(tuft);
    }
  } else if (styleIdx === 2) {
    // Fluffy Curly Mop
    for (const [cx, cy, cz, r] of [
      [0, 0.22, 0.06, 0.14],
      [-0.13, 0.18, 0.09, 0.12],
      [0.13, 0.18, 0.09, 0.12],
      [-0.16, 0.12, -0.06, 0.12],
      [0.16, 0.12, -0.06, 0.12],
      [0, 0.17, -0.15, 0.14],
    ]) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), hairMat);
      curl.position.set(cx, cy, cz);
      hair.add(curl);
    }
  } else {
    // Neat Side-Swept College Cut
    const sweep = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.18, 4, 8), hairMat);
    sweep.position.set(0.02, 0.18, 0.14);
    sweep.rotation.set(0.28, 0, -1.25);
    hair.add(sweep);
  }

  return hair;
}

function addAccessories(headGroup, traits, accentColor) {
  const accGroup = new THREE.Group();

  // Cute round eyeglasses or sunglasses
  if (traits.hasGlasses) {
    const frameMat = new THREE.MeshStandardMaterial({
      color: traits.sunglasses ? 0x0f172a : 0x475569,
      metalness: 0.45,
      roughness: 0.35,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: traits.sunglasses ? 0x111827 : 0xe0f2fe,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: traits.sunglasses ? 0.85 : 0.26,
    });

    for (const gx of [-0.088, 0.088]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.009, 6, 14), frameMat);
      rim.position.set(gx, -0.005, 0.238);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.052, 12), lensMat);
      lens.position.set(gx, -0.005, 0.237);
      accGroup.add(rim, lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.014), frameMat);
    bridge.position.set(0, 0.002, 0.242);
    accGroup.add(bridge);
  }

  // Cute over-ear headphones
  if (traits.hasHeadphones) {
    const phoneMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.4,
      metalness: 0.2,
    });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.258, 0.022, 6, 18, Math.PI), phoneMat);
    arc.position.set(0, 0.02, 0);
    accGroup.add(arc);

    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.045, 10), padMat);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(side * 0.245, -0.01, 0);
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), phoneMat);
      cup.scale.set(0.6, 1, 1);
      cup.position.set(side * 0.275, -0.01, 0);
      accGroup.add(pad, cup);
    }
  }

  headGroup.add(accGroup);
  return accGroup;
}

export function getTraitsForSeed(seedStr, gender = 'male') {
  const g = gender === 'female' ? 'female' : 'male';
  const h = hashSeed(seedStr);
  const hairPalette = g === 'female' ? HAIR_COLORS_FEMALE : HAIR_COLORS_MALE;
  return {
    gender: g,
    skinHex: SKIN_TONES[h % SKIN_TONES.length],
    hairHex: hairPalette[(h >>> 4) % hairPalette.length],
    pantsHex: PANTS_COLORS[(h >>> 8) % PANTS_COLORS.length],
    skirtHex: SKIRT_COLORS[(h >>> 9) % SKIRT_COLORS.length],
    eyeHex: EYE_COLORS[(h >>> 11) % EYE_COLORS.length],
    hairStyle: (h >>> 14) % 4,
    expressionIdx: (h >>> 17) % 3,
    blushStrength: ((h >>> 20) & 1) === 1,
    hasSkirt: g === 'female' && ((h >>> 22) % 4) !== 0,
    accentHex: ACCESSORY_PASTELS[(h >>> 23) % ACCESSORY_PASTELS.length],
    hasGlasses: ((h >>> 26) % 10) < 3,
    sunglasses: ((h >>> 28) % 10) < 1,
    hasHeadphones: ((h >>> 29) % 4) === 0,
  };
}

/**
 * Updates avatar traits deterministically from (seedStr, shirtColor, gender).
 */
export function applyAvatarSeed(avatar, seedStr, shirtColor, gender = 'male') {
  if (!avatar?.userData) return;
  const {
    skinMat,
    shirtMat,
    pantsMat,
    skirtMat,
    skirtMesh,
    hairMat,
    accentMat,
    faceMat,
    head,
  } = avatar.userData;

  if (shirtColor != null) shirtMat.color.set(shirtColor);

  const traits = getTraitsForSeed(seedStr, gender);
  skinMat.color.set(traits.skinHex);
  skinMat.emissive.set(traits.skinHex);
  hairMat.color.set(traits.hairHex);
  hairMat.emissive.set(traits.hairHex);
  shirtMat.emissive.copy(shirtMat.color);
  pantsMat.color.set(traits.hasSkirt ? traits.skinHex : traits.pantsHex);
  pantsMat.emissive.copy(pantsMat.color);
  if (skirtMat) {
    skirtMat.color.set(traits.skirtHex);
    skirtMat.emissive.set(traits.skirtHex);
  }
  if (skirtMesh) skirtMesh.visible = traits.hasSkirt;
  if (accentMat) accentMat.color.setHex(traits.accentHex);

  const faceTex = getFaceTexture(traits);
  faceMat.map = faceTex;
  faceMat.emissiveMap = faceTex;
  faceMat.needsUpdate = true;

  if (avatar.userData.hair) head.remove(avatar.userData.hair);
  if (avatar.userData.accessories) head.remove(avatar.userData.accessories);

  const newHair = buildCuteHairStyle(traits.gender, traits.hairStyle, hairMat, accentMat);
  head.add(newHair);
  avatar.userData.hair = newHair;

  const newAcc = addAccessories(head, traits, traits.accentHex);
  avatar.userData.accessories = newAcc;
}

/**
 * Cute rounded stylized campus avatar with Male & Female outfits, pastel accessories,
 * sparkling anime/chibi eyes, and smooth capsule limbs.
 */
export function createAvatar({
  shirtColor = 0x2563eb,
  seed = 'Student',
  gender = 'male',
  castShadow = true,
} = {}) {
  const root = new THREE.Group();
  const traits = getTraitsForSeed(seed, gender);

  const skinMat = new THREE.MeshStandardMaterial({
    color: traits.skinHex,
    emissive: new THREE.Color(traits.skinHex),
    emissiveIntensity: 0.16,
    roughness: 0.62,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtColor,
    emissive: new THREE.Color(shirtColor),
    emissiveIntensity: 0.12,
    roughness: 0.68,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xdbeafe),
    emissiveIntensity: 0.14,
    roughness: 0.72,
  });
  const pantsHex = traits.hasSkirt ? traits.skinHex : traits.pantsHex;
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsHex,
    emissive: new THREE.Color(pantsHex),
    emissiveIntensity: 0.12,
    roughness: 0.8,
  });
  const skirtMat = new THREE.MeshStandardMaterial({
    color: traits.skirtHex,
    emissive: new THREE.Color(traits.skirtHex),
    emissiveIntensity: 0.12,
    roughness: 0.72,
  });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.76 });
  const accentMat = new THREE.MeshStandardMaterial({ color: traits.accentHex, roughness: 0.5 });
  const hairMat = new THREE.MeshStandardMaterial({
    color: traits.hairHex,
    emissive: new THREE.Color(traits.hairHex),
    emissiveIntensity: 0.12,
    roughness: 0.78,
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.68 });
  const faceTex = getFaceTexture(traits);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: faceTex,
    emissiveIntensity: 0.22,
    roughness: 0.58,
  });

  // Soft contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.9),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // --- Cozy Rounded Torso ---
  const torso = new THREE.Group();
  torso.position.y = 1.1;

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.3, 4, 12), shirtMat);
  chest.scale.set(1.22, 1.0, 0.82);
  chest.castShadow = castShadow;
  torso.add(chest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.03, 6, 14), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.28, 0.01);
  torso.add(collar);

  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.04), collarMat);
  pocket.position.set(0, -0.14, 0.145);
  torso.add(pocket);

  // Cute pleated skirt (visible when Female skirt variant is active)
  const skirtMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.31, 0.3, 14), skirtMat);
  skirtMesh.position.set(0, -0.34, 0);
  skirtMesh.visible = traits.hasSkirt;
  skirtMesh.castShadow = castShadow;
  torso.add(skirtMesh);

  for (const sx of [-0.15, 0.15]) {
    const strap = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.38, 3, 6), bagMat);
    strap.scale.set(1.0, 1.0, 4.6);
    strap.position.set(sx, 0.04, -0.01);
    torso.add(strap);
  }
  root.add(torso);

  // --- Cute Rounded Mini Backpack ---
  const bag = new THREE.Group();
  bag.position.set(0, 1.12, -0.21);
  const bagMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.2, 4, 10), bagMat);
  bagMain.scale.set(1.15, 1.0, 0.72);
  bagMain.castShadow = castShadow;
  const bagPouch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.06), accentMat);
  bagPouch.position.set(0, -0.06, -0.1);
  bag.add(bagMain, bagPouch);
  root.add(bag);

  // --- Cute Smooth Rounded Head ---
  const head = new THREE.Group();
  head.position.y = 1.73;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.15, 10), skinMat);
  neck.position.set(0, -0.23, 0);
  head.add(neck);

  // Seam placed at -Z; center u=0.5, v=0.5 sits dead-center +Z!
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.245, 20, 14, -Math.PI / 2, Math.PI * 2),
    faceMat
  );
  skull.scale.set(1.05, 0.96, 0.96);
  skull.castShadow = castShadow;
  head.add(skull);

  for (const ex of [-0.25, 0.25]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), skinMat);
    ear.position.set(ex, -0.02, -0.01);
    head.add(ear);
  }

  const hair = buildCuteHairStyle(traits.gender, traits.hairStyle, hairMat, accentMat);
  head.add(hair);
  const accessories = addAccessories(head, traits, traits.accentHex);
  root.add(head);

  // --- Smooth Capsule Limbs & Rounded Sneakers ---
  function makeLeg(x) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.74, 0);

    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.4, 4, 8), pantsMat);
    legMesh.position.y = -0.28;
    legMesh.castShadow = castShadow;
    pivot.add(legMesh);

    const sockTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.092, 0.08, 10), collarMat);
    sockTrim.position.y = -0.54;
    pivot.add(sockTrim);

    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.1, 4, 8), shoeMat);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.position.set(0, -0.635, 0.035);
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.27), soleMat);
    shoeSole.position.set(0, -0.705, 0.035);
    pivot.add(shoeUpper, shoeSole);

    root.add(pivot);
    return pivot;
  }

  function makeArm(x) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.4, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.15, 4, 8), shirtMat);
    sleeve.position.y = -0.12;
    sleeve.castShadow = castShadow;

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.22, 4, 8), skinMat);
    forearm.position.y = -0.38;
    forearm.castShadow = castShadow;

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), skinMat);
    hand.position.y = -0.56;

    pivot.add(sleeve, forearm, hand);
    root.add(pivot);
    return pivot;
  }

  root.userData = {
    torso,
    bag,
    head,
    hair,
    accessories,
    shadowDisc,
    skinMat,
    shirtMat,
    pantsMat,
    skirtMat,
    skirtMesh,
    hairMat,
    accentMat,
    faceMat,
    leftLeg: makeLeg(-0.13),
    rightLeg: makeLeg(0.13),
    leftArm: makeArm(-0.31),
    rightArm: makeArm(0.31),
  };

  return root;
}

export function setAvatarSeatedPose(avatar, isSeated) {
  const { torso, bag, head, shadowDisc, leftLeg, rightLeg, leftArm, rightArm } = avatar.userData;
  torso.position.y = isSeated ? 0.88 : 1.1;
  bag.position.y = isSeated ? 0.9 : 1.12;
  head.position.y = isSeated ? 1.48 : 1.73;
  if (shadowDisc) shadowDisc.visible = !isSeated;
  leftLeg.position.y = isSeated ? 0.52 : 0.74;
  rightLeg.position.y = isSeated ? 0.52 : 0.74;
  leftLeg.rotation.x = isSeated ? -Math.PI / 2 : 0;
  rightLeg.rotation.x = isSeated ? -Math.PI / 2 : 0;
  leftArm.position.y = isSeated ? 1.08 : 1.4;
  rightArm.position.y = isSeated ? 1.08 : 1.4;
  leftArm.rotation.x = isSeated ? -0.25 : 0;
  rightArm.rotation.x = isSeated ? -0.25 : 0;
}
