/**
 * Shared pure-JS avatar schema, palettes, presets, randomization, and sanitizer.
 * Imported by both browser UI/3D renderer and Node WebSocket server (zero Three.js deps).
 */

export const GENDERS = [
  { id: 'male', label: '♂ Male' },
  { id: 'female', label: '♀ Female' },
  { id: 'unisex', label: '⚧ Unisex' },
];

export const BODY_BUILDS = [
  { id: 'slim', label: 'Slim' },
  { id: 'average', label: 'Average' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'curvy', label: 'Curvy' },
];

export const HEIGHTS = [
  { id: 'short', label: 'Short', scale: 0.94 },
  { id: 'average', label: 'Average', scale: 1.0 },
  { id: 'tall', label: 'Tall', scale: 1.06 },
];

export const SKIN_TONES = [
  '#ffead8',
  '#fde0c7',
  '#f5cba8',
  '#ebb990',
  '#dca172',
  '#c88859',
  '#ad6e42',
  '#8f552f',
  '#704020',
  '#563018',
];

export const EYE_SHAPES = [
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'almond', label: 'Almond' },
  { id: 'chill', label: 'Chill' },
  { id: 'crescent', label: 'Happy Arc' },
  { id: 'sharp', label: 'Sharp' },
];

export const EYE_COLORS = [
  '#2c1a10',
  '#5e3418',
  '#855320',
  '#5a7242',
  '#111827',
  '#1d4ed8',
  '#0f766e',
  '#6d28d9',
];

export const EXPRESSIONS = [
  { id: 'openSmile', label: 'Big Smile' },
  { id: 'gentle', label: 'Gentle' },
  { id: 'catSmirk', label: 'Cat / Smirk' },
  { id: 'neutral', label: 'Chill' },
  { id: 'laugh', label: 'Laugh' },
  { id: 'pout', label: 'Pout' },
];

export const NOSE_STYLES = [
  { id: 'button', label: 'Button' },
  { id: 'bridge', label: 'Soft Bridge' },
  { id: 'pointed', label: 'Pointed' },
  { id: 'minimal', label: 'Minimal' },
];

export const BLUSH_LEVELS = [
  { id: 'off', label: 'Off' },
  { id: 'subtle', label: 'Subtle' },
  { id: 'cute', label: 'Cute' },
];

export const MOLE_POSITIONS = [
  { id: 'none', label: 'None' },
  { id: 'leftCheek', label: 'Left Cheek' },
  { id: 'rightCheek', label: 'Right Cheek' },
  { id: 'underEye', label: 'Under Eye' },
];

export const HAIR_STYLES_SHORT = [
  { id: 'curtain', label: 'Curtain Bangs' },
  { id: 'quiff', label: 'Textured Quiff' },
  { id: 'curlyMop', label: 'Curly Mop' },
  { id: 'sideSwept', label: 'Side-Swept' },
  { id: 'buzz', label: 'Buzz Cut' },
  { id: 'messySpiky', label: 'Messy Spiky' },
  { id: 'wolfCut', label: 'Wolf Cut' },
  { id: 'taperFade', label: 'Taper Fade' },
];

export const HAIR_STYLES_LONG = [
  { id: 'longStraight', label: 'Long Straight' },
  { id: 'ponytail', label: 'High Ponytail' },
  { id: 'spaceBuns', label: 'Space Buns' },
  { id: 'bobHeadband', label: 'Bob + Band' },
  { id: 'halfUp', label: 'Half-Up' },
  { id: 'braids', label: 'Long Braids' },
  { id: 'wavyLayered', label: 'Wavy Layered' },
  { id: 'topBun', label: 'Messy Top Bun' },
];

export const ALL_HAIR_STYLES = [...HAIR_STYLES_SHORT, ...HAIR_STYLES_LONG];

export const HAIR_COLORS = [
  { hex: '#18151b', label: 'Jet Black' },
  { hex: '#2f1f17', label: 'Espresso' },
  { hex: '#593524', label: 'Chestnut' },
  { hex: '#7c3621', label: 'Auburn' },
  { hex: '#9c6838', label: 'Honey Brown' },
  { hex: '#6b7280', label: 'Ash Grey' },
  { hex: '#6e1d36', label: 'Burgundy' },
  { hex: '#1e2f5e', label: 'Midnight Blue' },
  { hex: '#c77a93', label: 'Dusty Pink' },
  { hex: '#8b77bd', label: 'Lavender' },
];

export const HIGHLIGHT_COLORS = [
  '#f472b6',
  '#38bdf8',
  '#fbbf24',
  '#a78bfa',
  '#34d399',
  '#fb7185',
  '#fde68a',
  '#f8fafc',
];

export const TOP_STYLES = [
  { id: 'crew', label: 'Crew Tee' },
  { id: 'polo', label: 'Polo Shirt' },
  { id: 'flannel', label: 'Flannel Over Tee' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'varsity', label: 'Varsity Jacket' },
  { id: 'kurti', label: 'Kurti / Tunic' },
  { id: 'graphicTee', label: 'Graphic Tee' },
];

export const BOTTOM_STYLES = [
  { id: 'jeans', label: 'Straight Jeans' },
  { id: 'joggers', label: 'Joggers' },
  { id: 'cargo', label: 'Cargo Pants' },
  { id: 'pleatedSkirt', label: 'Pleated Skirt' },
  { id: 'shorts', label: 'Shorts' },
  { id: 'chinos', label: 'Chinos' },
];

export const SHOE_STYLES = [
  { id: 'sneakers', label: 'Chunky Sneakers' },
  { id: 'highTops', label: 'High-Tops' },
  { id: 'runners', label: 'Sport Runners' },
  { id: 'loafers', label: 'Loafers / Flats' },
  { id: 'sandals', label: 'Sandals' },
];

export const EYEWEAR_STYLES = [
  { id: 'none', label: 'None' },
  { id: 'roundWire', label: 'Round Wire' },
  { id: 'squareNerd', label: 'Square Glasses' },
  { id: 'sunglasses', label: 'Sunglasses' },
  { id: 'aviators', label: 'Aviators' },
];

export const HEADWEAR_STYLES = [
  { id: 'none', label: 'None' },
  { id: 'headphonesEars', label: 'Headphones (Ears)' },
  { id: 'headphonesNeck', label: 'Headphones (Neck)' },
  { id: 'baseballCap', label: 'Baseball Cap' },
  { id: 'bucketHat', label: 'Bucket Hat' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'hairBow', label: 'Hair Bow' },
  { id: 'bandana', label: 'Bandana' },
];

export const BACK_GEAR_STYLES = [
  { id: 'backpack', label: 'Backpack' },
  { id: 'messenger', label: 'Messenger Sling' },
  { id: 'tote', label: 'Mini Tote' },
  { id: 'gymBag', label: 'Gym Bag' },
  { id: 'none', label: 'None' },
];

export const OUTFIT_SWATCHES = [
  '#2563eb',
  '#16a34a',
  '#dc2626',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#334155',
  '#f8fafc',
  '#1e293b',
  '#f472b6',
  '#0f766e',
];

export const BOTTOM_SWATCHES = [
  '#1e293b',
  '#2d4363',
  '#334155',
  '#3f3f46',
  '#5c4a38',
  '#1f3d35',
  '#4c1d3d',
  '#64748b',
];

export const AVATAR_PRESETS = [
  {
    id: 'techNerd',
    label: 'Tech Nerd',
    icon: '💻',
    config: {
      gender: 'male',
      bodyBuild: 'slim',
      height: 'average',
      skinTone: '#ebb990',
      eyeShape: 'almond',
      eyeColor: '#2c1a10',
      expression: 'gentle',
      noseStyle: 'bridge',
      blush: 'off',
      freckles: false,
      mole: 'none',
      bindi: false,
      bandAid: false,
      dimples: false,
      hairStyle: 'curtain',
      hairColor: '#18151b',
      highlightEnabled: false,
      highlightColor: '#38bdf8',
      hairAccentColor: '#38bdf8',
      topStyle: 'hoodie',
      bottomStyle: 'jeans',
      shoeStyle: 'sneakers',
      topColor: '#1e3a5f',
      topSecondaryColor: '#e2e8f0',
      bottomColor: '#1e293b',
      shoeAccentColor: '#38bdf8',
      lanyardEnabled: true,
      lanyardColor: '#2563eb',
      eyewear: 'squareNerd',
      headwear: 'headphonesNeck',
      backGear: 'backpack',
      backGearColor: '#334155',
      backGearAccent: '#38bdf8',
      wristWatch: true,
      friendshipBand: false,
      silverChain: false,
      thinScarf: false,
    },
  },
  {
    id: 'cafeAesthetic',
    label: 'Cafe Aesthetic',
    icon: '☕',
    config: {
      gender: 'female',
      bodyBuild: 'curvy',
      height: 'average',
      skinTone: '#f5cba8',
      eyeShape: 'sparkle',
      eyeColor: '#5e3418',
      expression: 'catSmirk',
      noseStyle: 'button',
      blush: 'cute',
      freckles: true,
      mole: 'underEye',
      bindi: false,
      bandAid: false,
      dimples: true,
      hairStyle: 'wavyLayered',
      hairColor: '#593524',
      highlightEnabled: true,
      highlightColor: '#fde68a',
      hairAccentColor: '#f472b6',
      topStyle: 'flannel',
      bottomStyle: 'pleatedSkirt',
      shoeStyle: 'loafers',
      topColor: '#8c4a32',
      topSecondaryColor: '#fef3c7',
      bottomColor: '#3f3f46',
      shoeAccentColor: '#d97706',
      lanyardEnabled: true,
      lanyardColor: '#db2777',
      eyewear: 'roundWire',
      headwear: 'none',
      backGear: 'tote',
      backGearColor: '#e7d5be',
      backGearAccent: '#92400e',
      wristWatch: false,
      friendshipBand: true,
      silverChain: true,
      thinScarf: false,
    },
  },
  {
    id: 'skater',
    label: 'Skater',
    icon: '🛹',
    config: {
      gender: 'unisex',
      bodyBuild: 'average',
      height: 'tall',
      skinTone: '#c88859',
      eyeShape: 'chill',
      eyeColor: '#111827',
      expression: 'openSmile',
      noseStyle: 'minimal',
      blush: 'subtle',
      freckles: false,
      mole: 'leftCheek',
      bindi: false,
      bandAid: true,
      dimples: false,
      hairStyle: 'wolfCut',
      hairColor: '#18151b',
      highlightEnabled: true,
      highlightColor: '#34d399',
      hairAccentColor: '#34d399',
      topStyle: 'graphicTee',
      bottomStyle: 'cargo',
      shoeStyle: 'highTops',
      topColor: '#1e293b',
      topSecondaryColor: '#34d399',
      bottomColor: '#3f4b3b',
      shoeAccentColor: '#f8fafc',
      lanyardEnabled: false,
      lanyardColor: '#16a34a',
      eyewear: 'sunglasses',
      headwear: 'beanie',
      backGear: 'backpack',
      backGearColor: '#1f2937',
      backGearAccent: '#10b981',
      wristWatch: true,
      friendshipBand: true,
      silverChain: true,
      thinScarf: false,
    },
  },
  {
    id: 'artStudent',
    label: 'Art Student',
    icon: '🎨',
    config: {
      gender: 'female',
      bodyBuild: 'slim',
      height: 'short',
      skinTone: '#dca172',
      eyeShape: 'crescent',
      eyeColor: '#0f766e',
      expression: 'laugh',
      noseStyle: 'button',
      blush: 'cute',
      freckles: false,
      mole: 'none',
      bindi: true,
      bandAid: false,
      dimples: true,
      hairStyle: 'spaceBuns',
      hairColor: '#6e1d36',
      highlightEnabled: true,
      highlightColor: '#f472b6',
      hairAccentColor: '#fbbf24',
      topStyle: 'kurti',
      bottomStyle: 'jeans',
      shoeStyle: 'sandals',
      topColor: '#db2777',
      topSecondaryColor: '#fef08a',
      bottomColor: '#2d4363',
      shoeAccentColor: '#fbbf24',
      lanyardEnabled: true,
      lanyardColor: '#7c3aed',
      eyewear: 'roundWire',
      headwear: 'none',
      backGear: 'messenger',
      backGearColor: '#5c4a38',
      backGearAccent: '#fbbf24',
      wristWatch: false,
      friendshipBand: true,
      silverChain: false,
      thinScarf: true,
    },
  },
  {
    id: 'sportsCaptain',
    label: 'Sports Captain',
    icon: '⚽',
    config: {
      gender: 'male',
      bodyBuild: 'athletic',
      height: 'tall',
      skinTone: '#ad6e42',
      eyeShape: 'sharp',
      eyeColor: '#2c1a10',
      expression: 'openSmile',
      noseStyle: 'pointed',
      blush: 'off',
      freckles: false,
      mole: 'none',
      bindi: false,
      bandAid: false,
      dimples: false,
      hairStyle: 'messySpiky',
      hairColor: '#18151b',
      highlightEnabled: false,
      highlightColor: '#fbbf24',
      hairAccentColor: '#ef4444',
      topStyle: 'varsity',
      bottomStyle: 'joggers',
      shoeStyle: 'runners',
      topColor: '#dc2626',
      topSecondaryColor: '#f8fafc',
      bottomColor: '#1e293b',
      shoeAccentColor: '#dc2626',
      lanyardEnabled: false,
      lanyardColor: '#dc2626',
      eyewear: 'none',
      headwear: 'baseballCap',
      backGear: 'gymBag',
      backGearColor: '#1e293b',
      backGearAccent: '#dc2626',
      wristWatch: true,
      friendshipBand: false,
      silverChain: false,
      thinScarf: false,
    },
  },
  {
    id: 'minimalist',
    label: 'Minimalist',
    icon: '✨',
    config: {
      gender: 'unisex',
      bodyBuild: 'average',
      height: 'average',
      skinTone: '#fde0c7',
      eyeShape: 'almond',
      eyeColor: '#5a7242',
      expression: 'neutral',
      noseStyle: 'minimal',
      blush: 'subtle',
      freckles: false,
      mole: 'rightCheek',
      bindi: false,
      bandAid: false,
      dimples: false,
      hairStyle: 'bobHeadband',
      hairColor: '#2f1f17',
      highlightEnabled: false,
      highlightColor: '#f8fafc',
      hairAccentColor: '#cbd5e1',
      topStyle: 'polo',
      bottomStyle: 'chinos',
      shoeStyle: 'sneakers',
      topColor: '#0f766e',
      topSecondaryColor: '#f8fafc',
      bottomColor: '#5c4a38',
      shoeAccentColor: '#0f766e',
      lanyardEnabled: true,
      lanyardColor: '#0f766e',
      eyewear: 'none',
      headwear: 'headphonesEars',
      backGear: 'backpack',
      backGearColor: '#334155',
      backGearAccent: '#0f766e',
      wristWatch: true,
      friendshipBand: false,
      silverChain: false,
      thinScarf: false,
    },
  },
];

const ID_SETS = {
  gender: new Set(GENDERS.map((x) => x.id)),
  bodyBuild: new Set(BODY_BUILDS.map((x) => x.id)),
  height: new Set(HEIGHTS.map((x) => x.id)),
  eyeShape: new Set(EYE_SHAPES.map((x) => x.id)),
  expression: new Set(EXPRESSIONS.map((x) => x.id)),
  noseStyle: new Set(NOSE_STYLES.map((x) => x.id)),
  blush: new Set(BLUSH_LEVELS.map((x) => x.id)),
  mole: new Set(MOLE_POSITIONS.map((x) => x.id)),
  hairStyle: new Set(ALL_HAIR_STYLES.map((x) => x.id)),
  topStyle: new Set(TOP_STYLES.map((x) => x.id)),
  bottomStyle: new Set(BOTTOM_STYLES.map((x) => x.id)),
  shoeStyle: new Set(SHOE_STYLES.map((x) => x.id)),
  eyewear: new Set(EYEWEAR_STYLES.map((x) => x.id)),
  headwear: new Set(HEADWEAR_STYLES.map((x) => x.id)),
  backGear: new Set(BACK_GEAR_STYLES.map((x) => x.id)),
};

function pickHex(val, fallback) {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim().toLowerCase();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return `#${(val & 0xffffff).toString(16).padStart(6, '0')}`;
  }
  return fallback;
}

function pickEnum(val, set, fallback) {
  return typeof val === 'string' && set.has(val) ? val : fallback;
}

export function hashAvatarSeed(seedStr) {
  const s = String(seedStr || 'Student').trim().toLowerCase() || 'student';
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function defaultAvatarConfigFromSeed(
  seedStr = 'Student',
  shirtColor = '#2563eb',
  gender = 'male'
) {
  const g = ID_SETS.gender.has(gender) ? gender : 'male';
  const h = hashAvatarSeed(seedStr);
  const topHex = pickHex(shirtColor, '#2563eb');
  const isFem = g === 'female';
  const isUni = g === 'unisex';
  const hairList = isFem
    ? HAIR_STYLES_LONG
    : isUni
      ? ALL_HAIR_STYLES
      : HAIR_STYLES_SHORT;
  const hairHex = HAIR_COLORS[(h >>> 4) % 6].hex;
  const accentHex = HIGHLIGHT_COLORS[(h >>> 8) % HIGHLIGHT_COLORS.length];
  const topPool = isFem
    ? ['crew', 'hoodie', 'kurti', 'flannel', 'polo', 'graphicTee']
    : ['hoodie', 'crew', 'polo', 'flannel', 'varsity', 'graphicTee'];
  const bottomPool = isFem
    ? ['jeans', 'pleatedSkirt', 'joggers', 'cargo', 'chinos']
    : ['jeans', 'joggers', 'cargo', 'shorts', 'chinos'];

  return {
    gender: g,
    bodyBuild: BODY_BUILDS[(h >>> 2) % BODY_BUILDS.length].id,
    height: 'average',
    skinTone: SKIN_TONES[h % SKIN_TONES.length],
    eyeShape: EYE_SHAPES[(h >>> 6) % EYE_SHAPES.length].id,
    eyeColor: EYE_COLORS[(h >>> 10) % EYE_COLORS.length],
    expression: EXPRESSIONS[(h >>> 12) % EXPRESSIONS.length].id,
    noseStyle: NOSE_STYLES[(h >>> 14) % NOSE_STYLES.length].id,
    blush: isFem ? 'cute' : ((h >>> 16) & 1) ? 'subtle' : 'off',
    freckles: (h >>> 17) % 6 === 0,
    mole: (h >>> 18) % 5 === 0 ? MOLE_POSITIONS[1 + ((h >>> 19) % 3)].id : 'none',
    bindi: isFem && (h >>> 20) % 5 === 0,
    bandAid: (h >>> 21) % 10 === 0,
    dimples: (h >>> 22) % 3 === 0,
    hairStyle: hairList[(h >>> 11) % hairList.length].id,
    hairColor: hairHex,
    highlightEnabled: (h >>> 23) % 4 === 0,
    highlightColor: accentHex,
    hairAccentColor: accentHex,
    topStyle: topPool[(h >>> 15) % topPool.length],
    bottomStyle: bottomPool[(h >>> 13) % bottomPool.length],
    shoeStyle: SHOE_STYLES[(h >>> 24) % SHOE_STYLES.length].id,
    topColor: topHex,
    topSecondaryColor: '#f8fafc',
    bottomColor: BOTTOM_SWATCHES[(h >>> 7) % BOTTOM_SWATCHES.length],
    shoeAccentColor: accentHex,
    lanyardEnabled: (h >>> 25) % 3 !== 0,
    lanyardColor: '#2563eb',
    eyewear: (h >>> 26) % 4 === 0 ? EYEWEAR_STYLES[1 + ((h >>> 27) % 3)].id : 'none',
    headwear: (h >>> 28) % 5 === 0 ? 'headphonesEars' : (h >>> 28) % 7 === 0 ? 'headphonesNeck' : 'none',
    backGear: 'backpack',
    backGearColor: '#334155',
    backGearAccent: accentHex,
    wristWatch: (h >>> 29) % 2 === 0,
    friendshipBand: (h >>> 30) % 3 === 0,
    silverChain: (h >>> 31) % 4 === 0,
    thinScarf: false,
  };
}

export function sanitizeAvatarConfig(
  raw,
  fallbackSeed = 'Student',
  fallbackColor = '#2563eb',
  fallbackGender = 'male'
) {
  const base = defaultAvatarConfigFromSeed(fallbackSeed, fallbackColor, fallbackGender);
  if (!raw || typeof raw !== 'object') return base;
  return {
    gender: pickEnum(raw.gender, ID_SETS.gender, base.gender),
    bodyBuild: pickEnum(raw.bodyBuild, ID_SETS.bodyBuild, base.bodyBuild),
    height: pickEnum(raw.height, ID_SETS.height, base.height),
    skinTone: pickHex(raw.skinTone, base.skinTone),
    eyeShape: pickEnum(raw.eyeShape, ID_SETS.eyeShape, base.eyeShape),
    eyeColor: pickHex(raw.eyeColor, base.eyeColor),
    expression: pickEnum(raw.expression, ID_SETS.expression, base.expression),
    noseStyle: pickEnum(raw.noseStyle, ID_SETS.noseStyle, base.noseStyle),
    blush: pickEnum(raw.blush, ID_SETS.blush, base.blush),
    freckles: Boolean(raw.freckles),
    mole: pickEnum(raw.mole, ID_SETS.mole, base.mole),
    bindi: Boolean(raw.bindi),
    bandAid: Boolean(raw.bandAid),
    dimples: Boolean(raw.dimples),
    hairStyle: pickEnum(raw.hairStyle, ID_SETS.hairStyle, base.hairStyle),
    hairColor: pickHex(raw.hairColor, base.hairColor),
    highlightEnabled: Boolean(raw.highlightEnabled),
    highlightColor: pickHex(raw.highlightColor, base.highlightColor),
    hairAccentColor: pickHex(raw.hairAccentColor, base.hairAccentColor),
    topStyle: pickEnum(raw.topStyle, ID_SETS.topStyle, base.topStyle),
    bottomStyle: pickEnum(raw.bottomStyle, ID_SETS.bottomStyle, base.bottomStyle),
    shoeStyle: pickEnum(raw.shoeStyle, ID_SETS.shoeStyle, base.shoeStyle),
    topColor: pickHex(raw.topColor, base.topColor),
    topSecondaryColor: pickHex(raw.topSecondaryColor, base.topSecondaryColor),
    bottomColor: pickHex(raw.bottomColor, base.bottomColor),
    shoeAccentColor: pickHex(raw.shoeAccentColor, base.shoeAccentColor),
    lanyardEnabled: raw.lanyardEnabled === undefined ? base.lanyardEnabled : Boolean(raw.lanyardEnabled),
    lanyardColor: pickHex(raw.lanyardColor, base.lanyardColor),
    eyewear: pickEnum(raw.eyewear, ID_SETS.eyewear, base.eyewear),
    headwear: pickEnum(raw.headwear, ID_SETS.headwear, base.headwear),
    backGear: pickEnum(raw.backGear, ID_SETS.backGear, 'backpack'),
    backGearColor: pickHex(raw.backGearColor, base.backGearColor),
    backGearAccent: pickHex(raw.backGearAccent, base.backGearAccent),
    wristWatch: Boolean(raw.wristWatch),
    friendshipBand: Boolean(raw.friendshipBand),
    silverChain: Boolean(raw.silverChain),
    thinScarf: Boolean(raw.thinScarf),
  };
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomizeAvatarConfig(genderHint = null) {
  const gender = genderHint && ID_SETS.gender.has(genderHint)
    ? genderHint
    : pickRandom(GENDERS).id;
  const hairPool = gender === 'female'
    ? HAIR_STYLES_LONG
    : gender === 'male'
      ? HAIR_STYLES_SHORT
      : ALL_HAIR_STYLES;
  const accent = pickRandom(HIGHLIGHT_COLORS);
  const topHex = pickRandom(OUTFIT_SWATCHES);
  const bottomHex = pickRandom(BOTTOM_SWATCHES);

  return sanitizeAvatarConfig({
    gender,
    bodyBuild: pickRandom(BODY_BUILDS).id,
    height: pickRandom(HEIGHTS).id,
    skinTone: pickRandom(SKIN_TONES),
    eyeShape: pickRandom(EYE_SHAPES).id,
    eyeColor: pickRandom(EYE_COLORS),
    expression: pickRandom(EXPRESSIONS).id,
    noseStyle: pickRandom(NOSE_STYLES).id,
    blush: pickRandom(BLUSH_LEVELS).id,
    freckles: Math.random() < 0.3,
    mole: Math.random() < 0.35 ? pickRandom(MOLE_POSITIONS).id : 'none',
    bindi: gender === 'female' ? Math.random() < 0.25 : false,
    bandAid: Math.random() < 0.16,
    dimples: Math.random() < 0.4,
    hairStyle: pickRandom(hairPool).id,
    hairColor: pickRandom(HAIR_COLORS).hex,
    highlightEnabled: Math.random() < 0.38,
    highlightColor: accent,
    hairAccentColor: accent,
    topStyle: pickRandom(TOP_STYLES).id,
    bottomStyle: pickRandom(
      gender === 'male' ? BOTTOM_STYLES.filter((b) => b.id !== 'pleatedSkirt') : BOTTOM_STYLES
    ).id,
    shoeStyle: pickRandom(SHOE_STYLES).id,
    topColor: topHex,
    topSecondaryColor: Math.random() < 0.65 ? '#f8fafc' : pickRandom(OUTFIT_SWATCHES),
    bottomColor: bottomHex,
    shoeAccentColor: accent,
    lanyardEnabled: Math.random() < 0.72,
    lanyardColor: pickRandom(OUTFIT_SWATCHES.slice(0, 7)),
    eyewear: Math.random() < 0.45 ? pickRandom(EYEWEAR_STYLES).id : 'none',
    headwear: Math.random() < 0.48 ? pickRandom(HEADWEAR_STYLES).id : 'none',
    backGear: Math.random() < 0.85 ? pickRandom(BACK_GEAR_STYLES.slice(0, 4)).id : 'none',
    backGearColor: pickRandom(['#334155', '#1e293b', '#5c4a38', '#475569', '#2b3a4a']),
    backGearAccent: accent,
    wristWatch: Math.random() < 0.55,
    friendshipBand: Math.random() < 0.4,
    silverChain: Math.random() < 0.3,
    thinScarf: Math.random() < 0.2,
  });
}

export function randomizeAvatarColors(cfg) {
  const accent = pickRandom(HIGHLIGHT_COLORS);
  return sanitizeAvatarConfig({
    ...cfg,
    topColor: pickRandom(OUTFIT_SWATCHES),
    topSecondaryColor: Math.random() < 0.55 ? '#f8fafc' : pickRandom(HIGHLIGHT_COLORS),
    bottomColor: pickRandom(BOTTOM_SWATCHES),
    shoeAccentColor: accent,
    hairColor: pickRandom(HAIR_COLORS).hex,
    highlightColor: accent,
    hairAccentColor: accent,
    lanyardColor: pickRandom(OUTFIT_SWATCHES.slice(0, 7)),
    backGearColor: pickRandom(['#334155', '#1e293b', '#5c4a38', '#475569', '#2b3a4a', '#1f3d35']),
    backGearAccent: accent,
  });
}

export function avatarConfigKey(cfg) {
  if (!cfg) return '';
  return JSON.stringify(cfg);
}
