import * as THREE from 'three';

const SKIN_TONES = [
  '#f6d2b5',
  '#eac096',
  '#d8a373',
  '#b97d4d',
  '#8d5524',
  '#623818',
];

const HAIR_COLORS = [
  '#171516',
  '#2d1d14',
  '#4a2c18',
  '#6c3d20',
  '#1e2436',
];

const PANTS_COLORS = [
  '#1e293b',
  '#334155',
  '#2c3e50',
  '#3f3f46',
  '#4b4237',
];

const EYE_COLORS = ['#1e293b', '#452b16', '#1e40af', '#14532d'];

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

function getFaceTexture({ skinHex, eyeHex, expressionIdx, blush, stubble }) {
  const key = `${skinHex}|${eyeHex}|${expressionIdx}|${blush ? 1 : 0}|${stubble ? 1 : 0}`;
  if (faceTextureCache.has(key)) return faceTextureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Skin base
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle forehead & chin shading for depth
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  ctx.fillRect(0, 108, 128, 20);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(14, 10, 100, 18);

  // Cheek blush or subtle jaw stubble
  if (blush) {
    ctx.fillStyle = 'rgba(239, 108, 108, 0.24)';
    ctx.beginPath();
    ctx.arc(30, 78, 11, 0, Math.PI * 2);
    ctx.arc(98, 78, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  if (stubble) {
    ctx.fillStyle = 'rgba(24, 20, 18, 0.16)';
    ctx.fillRect(18, 92, 92, 30);
  }

  // Eyebrows
  ctx.strokeStyle = '#1c1614';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  const browLift = expressionIdx === 1 ? -3 : 0;
  for (const [x0, x1, tilt] of [
    [24, 46, expressionIdx === 2 ? 2 : -1],
    [82, 104, expressionIdx === 2 ? -2 : 1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0, 40 + browLift - tilt);
    ctx.quadraticCurveTo((x0 + x1) / 2, 36 + browLift, x1, 40 + browLift + tilt);
    ctx.stroke();
  }

  // Crisp expressive eyes with white sclera, iris, pupil, and bright catchlights
  for (const ex of [36, 92]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, 58, 10.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = eyeHex;
    ctx.beginPath();
    ctx.ellipse(ex, 59, 6.8, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex, 59.5, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Bright eye highlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 2.6, 55.2, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 2.4, 62.5, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash line
    ctx.strokeStyle = '#181412';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ex, 58, 10.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  // Subtle nose bridge accent
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.beginPath();
  ctx.ellipse(64, 76, 4.5, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Smile / Grin / Smirk
  ctx.strokeStyle = '#4a2118';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  if (expressionIdx === 0 || expressionIdx === 3) {
    // Open cheerful smile
    ctx.fillStyle = '#7c2d23';
    ctx.moveTo(46, 91);
    ctx.quadraticCurveTo(64, 108, 82, 91);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(52, 92, 24, 4.5);
  } else if (expressionIdx === 1) {
    // Friendly curved smile
    ctx.arc(64, 88, 15, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else {
    // Confident slight smirk
    ctx.moveTo(50, 94);
    ctx.quadraticCurveTo(66, 101, 80, 90);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceTextureCache.set(key, tex);
  return tex;
}

function buildHairStyle(styleIdx, hairMat, accentMat) {
  const hair = new THREE.Group();

  // Base skull cap (cleanly sits on top & back of head)
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.43), hairMat);
  topCap.position.set(0, 0.21, -0.01);
  const backCap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.1), hairMat);
  backCap.position.set(0, 0.04, -0.19);
  hair.add(topCap, backCap);

  if (styleIdx === 0) {
    // Side-Part Waves
    const wave = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.26), hairMat);
    wave.position.set(0.02, 0.24, 0.08);
    wave.rotation.z = -0.12;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.22), hairMat);
    sideL.position.set(-0.21, 0.08, -0.04);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.22), hairMat);
    sideR.position.set(0.21, 0.08, -0.04);
    hair.add(wave, sideL, sideR);
  } else if (styleIdx === 1) {
    // Spiky Quiff / Pompadour
    for (const [tx, ty, tz, rx, rz] of [
      [0, 0.28, 0.11, -0.45, 0],
      [-0.12, 0.26, 0.07, -0.35, 0.25],
      [0.12, 0.26, 0.07, -0.35, -0.25],
    ]) {
      const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.2), hairMat);
      tuft.position.set(tx, ty, tz);
      tuft.rotation.set(rx, 0, rz);
      hair.add(tuft);
    }
  } else if (styleIdx === 2) {
    // Curly / Textured Crown
    for (const [cx, cy, cz, r] of [
      [0, 0.27, 0.04, 0.16],
      [-0.14, 0.24, 0.06, 0.13],
      [0.14, 0.24, 0.06, 0.13],
      [-0.16, 0.18, -0.1, 0.13],
      [0.16, 0.18, -0.1, 0.13],
      [0, 0.22, -0.16, 0.15],
    ]) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), hairMat);
      puff.position.set(cx, cy, cz);
      hair.add(puff);
    }
  } else if (styleIdx === 3) {
    // Long Shoulder Flow / Bob
    for (const sx of [-0.21, 0.21]) {
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.24), hairMat);
      lock.position.set(sx, -0.02, -0.03);
      hair.add(lock);
    }
    const backFlow = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 0.12), hairMat);
    backFlow.position.set(0, -0.1, -0.18);
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.1), hairMat);
    bangs.position.set(0, 0.17, 0.17);
    hair.add(backFlow, bangs);
  } else if (styleIdx === 4) {
    // Topknot / High Bun + Band
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), accentMat);
    band.position.set(0, 0.27, -0.06);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), hairMat);
    bun.position.set(0, 0.35, -0.06);
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.07, 0.12), hairMat);
    fringe.position.set(0, 0.19, 0.16);
    hair.add(band, bun, fringe);
  } else {
    // Swept Back Ponytail
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), accentMat);
    tie.position.set(0, 0.1, -0.25);
    tie.rotation.x = Math.PI / 2;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.38, 0.12), hairMat);
    tail.position.set(0, -0.05, -0.29);
    tail.rotation.x = 0.2;
    const sideFringe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.14), hairMat);
    sideFringe.position.set(0, 0.19, 0.14);
    sideFringe.rotation.z = 0.1;
    hair.add(tie, tail, sideFringe);
  }

  return hair;
}

function addAccessories(headGroup, traits, accentColor) {
  const accGroup = new THREE.Group();

  // Stylish Eyeglasses / Sunglasses
  if (traits.hasGlasses) {
    const frameMat = new THREE.MeshStandardMaterial({
      color: traits.sunglasses ? 0x0f172a : 0x334155,
      metalness: 0.45,
      roughness: 0.35,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: traits.sunglasses ? 0x111827 : 0xdbeafe,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: traits.sunglasses ? 0.88 : 0.32,
    });

    for (const gx of [-0.1, 0.1]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.025), frameMat);
      rim.position.set(gx, 0.02, 0.218);
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.075), lensMat);
      lens.position.set(gx, 0.02, 0.232);
      accGroup.add(rim, lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.022, 0.02), frameMat);
    bridge.position.set(0, 0.03, 0.218);
    accGroup.add(bridge);
  }

  // Over-ear Campus Headphones
  if (traits.hasHeadphones) {
    const phoneMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.45,
      metalness: 0.2,
    });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.026, 6, 16, Math.PI), phoneMat);
    arc.position.set(0, 0.04, 0);
    accGroup.add(arc);

    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 10), padMat);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(side * 0.235, 0.01, 0);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.04, 10), phoneMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.265, 0.01, 0);
      accGroup.add(pad, cup);
    }
  }

  headGroup.add(accGroup);
  return accGroup;
}

export function getTraitsForSeed(seedStr) {
  const h = hashSeed(seedStr);
  return {
    skinHex: SKIN_TONES[h % SKIN_TONES.length],
    hairHex: HAIR_COLORS[(h >>> 4) % HAIR_COLORS.length],
    pantsHex: PANTS_COLORS[(h >>> 8) % PANTS_COLORS.length],
    eyeHex: EYE_COLORS[(h >>> 11) % EYE_COLORS.length],
    hairStyle: (h >>> 14) % 6,
    expressionIdx: (h >>> 17) % 4,
    blush: ((h >>> 20) & 1) === 1,
    stubble: ((h >>> 21) % 5) === 0,
    hasGlasses: ((h >>> 24) % 10) < 4,
    sunglasses: ((h >>> 27) % 10) < 2,
    hasHeadphones: ((h >>> 29) % 4) === 0,
  };
}

/**
 * Rebuilds hair, face, skin, pants & accessories deterministically from a player's name seed
 * while preserving the avatar's root & limb pivots so multiplayer/local updates are seamless.
 */
export function applyAvatarSeed(avatar, seedStr, shirtColor) {
  if (!avatar?.userData) return;
  const {
    skinMat,
    shirtMat,
    pantsMat,
    hairMat,
    bagAccentMat,
    faceMat,
    head,
  } = avatar.userData;

  if (shirtColor != null) shirtMat.color.set(shirtColor);

  const traits = getTraitsForSeed(seedStr);
  skinMat.color.set(traits.skinHex);
  hairMat.color.set(traits.hairHex);
  pantsMat.color.set(traits.pantsHex);

  faceMat.map = getFaceTexture(traits);
  faceMat.needsUpdate = true;

  if (avatar.userData.hair) {
    head.remove(avatar.userData.hair);
  }
  if (avatar.userData.accessories) {
    head.remove(avatar.userData.accessories);
  }

  const newHair = buildHairStyle(traits.hairStyle, hairMat, bagAccentMat);
  head.add(newHair);
  avatar.userData.hair = newHair;

  const newAcc = addAccessories(head, traits, shirtMat.color.getHex());
  avatar.userData.accessories = newAcc;
}

/**
 * Stylized expressive campus avatar with face, hair, neck, backpack, two-tone sleeves & sneakers,
 * plus unique deterministic traits per player name.
 */
export function createAvatar({ shirtColor = 0x2563eb, seed = 'Student', castShadow = true } = {}) {
  const root = new THREE.Group();
  const traits = getTraitsForSeed(seed);

  const skinMat = new THREE.MeshStandardMaterial({ color: traits.skinHex, roughness: 0.68 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: traits.pantsHex, roughness: 0.84 });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x273244, roughness: 0.78 });
  const bagAccentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: traits.hairHex, roughness: 0.86 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: getFaceTexture(traits),
    roughness: 0.62,
  });

  // Soft contact shadow disc on floor (grounds avatars nicely even on mobile without shadow maps!)
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.92),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // --- Torso Group (hoodie/shirt + collar + shoulder straps + backpack) ---
  const torso = new THREE.Group();
  torso.position.y = 1.12;

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.68, 0.31), shirtMat);
  chest.castShadow = castShadow;
  torso.add(chest);

  // Collar trim + inner tee triangle
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.07, 10), collarMat);
  collar.position.set(0, 0.35, 0.01);
  torso.add(collar);

  // Front hoodie pocket
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.04), shirtMat);
  pocket.position.set(0, -0.18, 0.165);
  torso.add(pocket);

  // Waist belt trim
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.06, 0.32), bagMat);
  belt.position.set(0, -0.32, 0);
  torso.add(belt);

  // Shoulder backpack straps wrapping torso cleanly
  for (const sx of [-0.17, 0.17]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.34), bagMat);
    strap.position.set(sx, 0.05, 0.01);
    torso.add(strap);
  }
  root.add(torso);

  // --- Detailed Campus Backpack ---
  const bag = new THREE.Group();
  bag.position.set(0, 1.14, -0.24);
  const bagMain = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.18), bagMat);
  bagMain.castShadow = castShadow;
  const bagPouch = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.06), bagMat);
  bagPouch.position.set(0, -0.08, -0.1);
  const bagStripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.07), bagAccentMat);
  bagStripe.position.set(0, 0.05, -0.1);
  const bagHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.06), bagMat);
  bagHandle.position.set(0, 0.27, 0.02);
  bag.add(bagMain, bagPouch, bagStripe, bagHandle);
  root.add(bag);

  // --- Structured Head Group (neck + ears + painted face + hair + accessories) ---
  const head = new THREE.Group();
  head.position.y = 1.76;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 10), skinMat);
  neck.position.set(0, -0.24, 0);
  head.add(neck);

  const headMaterials = [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat];
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.4), headMaterials);
  skull.castShadow = castShadow;
  head.add(skull);

  for (const ex of [-0.22, 0.22]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.07), skinMat);
    ear.position.set(ex, -0.01, -0.01);
    head.add(ear);
  }

  const hair = buildHairStyle(traits.hairStyle, hairMat, bagAccentMat);
  head.add(hair);
  const accessories = addAccessories(head, traits, shirtMat.color.getHex());
  root.add(head);

  // --- Articulated Limbs (Legs + Sneakers, Two-tone Sleeved Arms + Hands) ---
  function makeLeg(x) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.75, 0);

    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.58, 0.22), pantsMat);
    legMesh.position.y = -0.29;
    legMesh.castShadow = castShadow;
    pivot.add(legMesh);

    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.28), shoeMat);
    shoeUpper.position.set(0, -0.635, 0.025);
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.06, 0.3), soleMat);
    shoeSole.position.set(0, -0.715, 0.03);
    pivot.add(shoeUpper, shoeSole);

    root.add(pivot);
    return pivot;
  }

  function makeArm(x) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.44, 0);

    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.2), shirtMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = castShadow;

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.3, 0.16), skinMat);
    forearm.position.y = -0.43;
    forearm.castShadow = castShadow;

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), skinMat);
    hand.position.y = -0.61;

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
    hairMat,
    bagAccentMat,
    faceMat,
    leftLeg: makeLeg(-0.15),
    rightLeg: makeLeg(0.15),
    leftArm: makeArm(-0.39),
    rightArm: makeArm(0.39),
  };

  return root;
}

export function setAvatarSeatedPose(avatar, isSeated) {
  const { torso, bag, head, shadowDisc, leftLeg, rightLeg, leftArm, rightArm } = avatar.userData;
  torso.position.y = isSeated ? 0.9 : 1.12;
  bag.position.y = isSeated ? 0.92 : 1.14;
  head.position.y = isSeated ? 1.5 : 1.76;
  if (shadowDisc) shadowDisc.visible = !isSeated;
  leftLeg.position.y = isSeated ? 0.52 : 0.75;
  rightLeg.position.y = isSeated ? 0.52 : 0.75;
  leftLeg.rotation.x = isSeated ? -Math.PI / 2 : 0;
  rightLeg.rotation.x = isSeated ? -Math.PI / 2 : 0;
  leftArm.position.y = isSeated ? 1.1 : 1.44;
  rightArm.position.y = isSeated ? 1.1 : 1.44;
  leftArm.rotation.x = isSeated ? -0.25 : 0;
  rightArm.rotation.x = isSeated ? -0.25 : 0;
}
