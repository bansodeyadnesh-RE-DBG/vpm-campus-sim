import {
  GENDERS,
  BODY_BUILDS,
  HEIGHTS,
  SKIN_TONES,
  EYE_SHAPES,
  EYE_COLORS,
  EXPRESSIONS,
  NOSE_STYLES,
  BLUSH_LEVELS,
  MOLE_POSITIONS,
  HAIR_STYLES_SHORT,
  HAIR_STYLES_LONG,
  HAIR_COLORS,
  HIGHLIGHT_COLORS,
  TOP_STYLES,
  BOTTOM_STYLES,
  SHOE_STYLES,
  EYEWEAR_STYLES,
  HEADWEAR_STYLES,
  BACK_GEAR_STYLES,
  OUTFIT_SWATCHES,
  BOTTOM_SWATCHES,
  AVATAR_PRESETS,
  randomizeAvatarConfig,
  randomizeAvatarColors,
  sanitizeAvatarConfig,
} from './avatarConfig.js';

const TABS = [
  { id: 'presets', label: 'Presets' },
  { id: 'body', label: 'Body' },
  { id: 'face', label: 'Face' },
  { id: 'hair', label: 'Hair' },
  { id: 'outfit', label: 'Outfit' },
  { id: 'gear', label: 'Gear' },
];

/**
 * Full tabbed Avatar Creator panel controller.
 * Renders crisp swatch pickers, chip grids, toggles, starter presets, and Randomize tools.
 */
export function createAvatarCreatorUI({
  tabsEl,
  bodyEl,
  randomAllBtn,
  randomColorsBtn,
  onChange,
}) {
  let activeTab = 'presets';
  let current = sanitizeAvatarConfig(null);

  function emit(patch) {
    current = sanitizeAvatarConfig({ ...current, ...patch });
    renderBody();
    onChange?.(current);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function addSection(title) {
    const sec = el('div', 'av-section');
    sec.appendChild(el('div', 'av-sec-title', title));
    bodyEl.appendChild(sec);
    return sec;
  }

  function addChips(parent, items, activeVal, onPick, colsClass = '') {
    const grid = el('div', `av-chip-grid ${colsClass}`.trim());
    for (const item of items) {
      const btn = el('button', `av-chip${item.id === activeVal ? ' active' : ''}`, item.label);
      btn.type = 'button';
      btn.addEventListener('click', () => onPick(item.id));
      grid.appendChild(btn);
    }
    parent.appendChild(grid);
  }

  function addSwatches(parent, colors, activeHex, onPick, allowPicker = false) {
    const row = el('div', 'av-swatch-row');
    const normActive = String(activeHex || '').toLowerCase();
    for (const c of colors) {
      const hex = typeof c === 'string' ? c : c.hex;
      const label = typeof c === 'string' ? hex : c.label;
      const btn = el('button', `av-swatch${hex.toLowerCase() === normActive ? ' active' : ''}`);
      btn.type = 'button';
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.style.backgroundColor = hex;
      btn.addEventListener('click', () => onPick(hex.toLowerCase()));
      row.appendChild(btn);
    }
    if (allowPicker) {
      const picker = document.createElement('input');
      picker.type = 'color';
      picker.className = 'av-color-input';
      picker.value = /^#[0-9a-fA-F]{6}$/.test(normActive) ? normActive : '#2563eb';
      picker.addEventListener('input', (e) => {
        onPick(e.target.value.toLowerCase());
      });
      row.appendChild(picker);
    }
    parent.appendChild(row);
  }

  function addToggleRow(parent, items) {
    const row = el('div', 'av-toggle-grid');
    for (const item of items) {
      const btn = el('button', `av-chip${item.checked ? ' active' : ''}`, `${item.checked ? '✓ ' : ''}${item.label}`);
      btn.type = 'button';
      btn.addEventListener('click', () => item.onToggle(!item.checked));
      row.appendChild(btn);
    }
    parent.appendChild(row);
  }

  function renderTabs() {
    if (!tabsEl) return;
    tabsEl.innerHTML = '';
    for (const tab of TABS) {
      const btn = el('button', `av-tab${tab.id === activeTab ? ' active' : ''}`, tab.label);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        activeTab = tab.id;
        renderTabs();
        renderBody();
      });
      tabsEl.appendChild(btn);
    }
  }

  function renderBody() {
    if (!bodyEl) return;
    bodyEl.innerHTML = '';

    if (activeTab === 'presets') {
      const sec = addSection('Starter Campus Presets');
      const grid = el('div', 'av-preset-grid');
      for (const preset of AVATAR_PRESETS) {
        const card = el('button', 'av-preset-card');
        card.type = 'button';
        card.appendChild(el('span', 'av-preset-icon', preset.icon));
        card.appendChild(el('span', 'av-preset-label', preset.label));
        card.addEventListener('click', () => {
          current = sanitizeAvatarConfig(preset.config);
          renderBody();
          onChange?.(current);
        });
        grid.appendChild(card);
      }
      sec.appendChild(grid);

      const hint = el('p', 'av-tip', 'Pick a preset or fine-tune every trait across Body, Face, Hair, Outfit, and Gear tabs. Drag the 3D preview to spin!');
      bodyEl.appendChild(hint);
      return;
    }

    if (activeTab === 'body') {
      addChips(addSection('Gender / Base Presentation'), GENDERS, current.gender, (gender) => emit({ gender }), 'cols-3');
      addChips(addSection('Body Build / Silhouette'), BODY_BUILDS, current.bodyBuild, (bodyBuild) => emit({ bodyBuild }), 'cols-4');
      addChips(addSection('Height'), HEIGHTS, current.height, (height) => emit({ height }), 'cols-3');
      addSwatches(addSection('Skin Tone'), SKIN_TONES, current.skinTone, (skinTone) => emit({ skinTone }));
      return;
    }

    if (activeTab === 'face') {
      addChips(addSection('Eye Shape'), EYE_SHAPES, current.eyeShape, (eyeShape) => emit({ eyeShape }), 'cols-3');
      addSwatches(addSection('Iris Color'), EYE_COLORS, current.eyeColor, (eyeColor) => emit({ eyeColor }), true);
      addChips(addSection('Mouth & Expression'), EXPRESSIONS, current.expression, (expression) => emit({ expression }), 'cols-3');
      addChips(addSection('Nose Style'), NOSE_STYLES, current.noseStyle, (noseStyle) => emit({ noseStyle }), 'cols-4');
      addChips(addSection('Rosy Blush'), BLUSH_LEVELS, current.blush, (blush) => emit({ blush }), 'cols-3');
      addChips(addSection('Beauty Mole'), MOLE_POSITIONS, current.mole, (mole) => emit({ mole }), 'cols-4');
      addToggleRow(addSection('Face Marks & Details'), [
        { label: 'Freckles', checked: current.freckles, onToggle: (freckles) => emit({ freckles }) },
        { label: 'Bindi', checked: current.bindi, onToggle: (bindi) => emit({ bindi }) },
        { label: 'Band-Aid', checked: current.bandAid, onToggle: (bandAid) => emit({ bandAid }) },
        { label: 'Dimples', checked: current.dimples, onToggle: (dimples) => emit({ dimples }) },
      ]);
      return;
    }

    if (activeTab === 'hair') {
      addChips(addSection('Short / Masc / Unisex'), HAIR_STYLES_SHORT, current.hairStyle, (hairStyle) => emit({ hairStyle }), 'cols-2');
      addChips(addSection('Long / Fem / Unisex'), HAIR_STYLES_LONG, current.hairStyle, (hairStyle) => emit({ hairStyle }), 'cols-2');
      addSwatches(addSection('Hair Color (Natural & Campus Dyes)'), HAIR_COLORS, current.hairColor, (hairColor) => emit({ hairColor }), true);
      const hlSec = addSection('Two-Tone Highlight Tips');
      addToggleRow(hlSec, [
        { label: 'Highlights Enabled', checked: current.highlightEnabled, onToggle: (highlightEnabled) => emit({ highlightEnabled }) },
      ]);
      if (current.highlightEnabled) {
        addSwatches(hlSec, HIGHLIGHT_COLORS, current.highlightColor, (highlightColor) => emit({ highlightColor }), true);
      }
      addSwatches(addSection('Clips / Ribbon / Scrunchie / Hat Color'), HIGHLIGHT_COLORS, current.hairAccentColor, (hairAccentColor) => emit({ hairAccentColor }), true);
      return;
    }

    if (activeTab === 'outfit') {
      addChips(addSection('Top Style'), TOP_STYLES, current.topStyle, (topStyle) => emit({ topStyle }), 'cols-2');
      addChips(addSection('Bottom Style'), BOTTOM_STYLES, current.bottomStyle, (bottomStyle) => emit({ bottomStyle }), 'cols-3');
      addChips(addSection('Footwear'), SHOE_STYLES, current.shoeStyle, (shoeStyle) => emit({ shoeStyle }), 'cols-3');
      addSwatches(addSection('Top Primary Color'), OUTFIT_SWATCHES, current.topColor, (topColor) => emit({ topColor }), true);
      addSwatches(addSection('Top Secondary / Trim'), OUTFIT_SWATCHES, current.topSecondaryColor, (topSecondaryColor) => emit({ topSecondaryColor }), true);
      addSwatches(addSection('Bottom Color'), BOTTOM_SWATCHES, current.bottomColor, (bottomColor) => emit({ bottomColor }), true);
      addSwatches(addSection('Shoe Accent Color'), HIGHLIGHT_COLORS, current.shoeAccentColor, (shoeAccentColor) => emit({ shoeAccentColor }), true);
      const lanSec = addSection('VPM Campus ID Lanyard');
      addToggleRow(lanSec, [
        { label: 'ID Card Lanyard', checked: current.lanyardEnabled, onToggle: (lanyardEnabled) => emit({ lanyardEnabled }) },
      ]);
      if (current.lanyardEnabled) {
        addSwatches(lanSec, OUTFIT_SWATCHES.slice(0, 8), current.lanyardColor, (lanyardColor) => emit({ lanyardColor }), true);
      }
      return;
    }

    if (activeTab === 'gear') {
      addChips(addSection('Eyewear'), EYEWEAR_STYLES, current.eyewear, (eyewear) => emit({ eyewear }), 'cols-3');
      addChips(addSection('Headwear & Audio'), HEADWEAR_STYLES, current.headwear, (headwear) => emit({ headwear }), 'cols-2');
      addToggleRow(addSection('Wrist & Neck Accessories'), [
        { label: 'Smartwatch', checked: current.wristWatch, onToggle: (wristWatch) => emit({ wristWatch }) },
        { label: 'Friendship Band', checked: current.friendshipBand, onToggle: (friendshipBand) => emit({ friendshipBand }) },
        { label: 'Silver Chain', checked: current.silverChain, onToggle: (silverChain) => emit({ silverChain }) },
        { label: 'Thin Scarf', checked: current.thinScarf, onToggle: (thinScarf) => emit({ thinScarf }) },
      ]);
      const bgSec = addSection('Back Gear');
      addChips(bgSec, BACK_GEAR_STYLES, current.backGear, (backGear) => emit({ backGear }), 'cols-3');
      if (current.backGear !== 'none') {
        addSwatches(bgSec, ['#334155', '#1e293b', '#5c4a38', '#475569', '#1f3d35', '#e7d5be', '#7c2d12'], current.backGearColor, (backGearColor) => emit({ backGearColor }), true);
        addSwatches(bgSec, HIGHLIGHT_COLORS, current.backGearAccent, (backGearAccent) => emit({ backGearAccent }), true);
      }
    }
  }

  randomAllBtn?.addEventListener('click', () => {
    current = randomizeAvatarConfig(null);
    renderBody();
    onChange?.(current);
  });

  randomColorsBtn?.addEventListener('click', () => {
    current = randomizeAvatarColors(current);
    renderBody();
    onChange?.(current);
  });

  renderTabs();
  renderBody();

  return {
    setConfig(cfg) {
      current = sanitizeAvatarConfig(cfg);
      renderBody();
    },
    getConfig: () => ({ ...current }),
    setActiveTab(tabId) {
      if (TABS.some((t) => t.id === tabId)) {
        activeTab = tabId;
        renderTabs();
        renderBody();
      }
    },
  };
}
