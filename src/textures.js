import * as THREE from 'three';
import {
  getHydratedTextureImage,
  queueCanvasTextureForCache,
} from './textureCache.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

let textureAnisotropy = 4;

export function setTextureAnisotropy(val) {
  textureAnisotropy = Math.max(1, val);
}

function configureTexture(tex, repeatX = 1, repeatY = 1, isColor = true) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = textureAnisotropy;
  return tex;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  return configureTexture(new THREE.CanvasTexture(canvas), repeatX, repeatY, isColor);
}

function createFromCacheOrDraw(cacheKey, w, h, repeatX, repeatY, isColor, drawFn) {
  const cachedImg = getHydratedTextureImage(cacheKey);
  if (cachedImg) {
    const tex = configureTexture(new THREE.Texture(cachedImg), repeatX, repeatY, isColor);
    tex.needsUpdate = true;
    return tex;
  }
  const { canvas, ctx } = makeCanvas(w, h);
  drawFn(ctx);
  queueCanvasTextureForCache(cacheKey, canvas);
  return finalizeTexture(canvas, repeatX, repeatY, isColor);
}

export function createFacadeTextures(palette) {
  const keyBase = `facade:${palette.wall}:${palette.trim}:${palette.chajja}:${palette.mullion}:${palette.glass}`;
  const cachedMap = getHydratedTextureImage(`${keyBase}:map`);
  const cachedEm = getHydratedTextureImage(`${keyBase}:em`);
  if (cachedMap && cachedEm) {
    const map = configureTexture(new THREE.Texture(cachedMap), 1, 1, true);
    const emissiveMap = configureTexture(new THREE.Texture(cachedEm), 1, 1, true);
    map.needsUpdate = true;
    emissiveMap.needsUpdate = true;
    return { map, emissiveMap };
  }

  const { canvas, ctx } = makeCanvas(256, 256);
  const { canvas: emCanvas, ctx: emCtx } = makeCanvas(256, 256);

  ctx.fillStyle = palette.wall;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.025)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 4, 4);
  }

  ctx.fillStyle = palette.trim;
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(238, 0, 18, 256);
  ctx.fillRect(0, 0, 256, 24);
  ctx.fillRect(0, 240, 256, 16);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(0, 24, 256, 6);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fillRect(34, 66, 188, 12);
  ctx.fillStyle = palette.chajja;
  ctx.fillRect(30, 54, 196, 14);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(30, 54, 196, 3);

  const wx = 38, wy = 72, ww = 180, wh = 108;
  ctx.fillStyle = palette.mullion;
  ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

  const glassGrad = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
  glassGrad.addColorStop(0, palette.glass);
  glassGrad.addColorStop(0.55, '#6488a3');
  glassGrad.addColorStop(1, '#1e3346');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(wx, wy, ww, wh);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(wx + 18, wy);
  ctx.lineTo(wx + 55, wy);
  ctx.lineTo(wx + 10, wy + wh);
  ctx.lineTo(wx, wy + wh);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.mullion;
  ctx.fillRect(wx + ww / 3 - 3, wy, 6, wh);
  ctx.fillRect(wx + (2 * ww) / 3 - 3, wy, 6, wh);
  ctx.fillRect(wx, wy + 28, ww, 5);

  ctx.fillStyle = palette.chajja;
  ctx.fillRect(wx - 8, wy + wh + 2, ww + 16, 10);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
  ctx.fillRect(36, wy + wh + 18, 184, 34);

  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 256, 256);
  emCtx.fillStyle = '#fde68a';
  emCtx.fillRect(wx + 4, wy + 34, ww / 3 - 8, wh - 38);
  emCtx.fillRect(wx + ww / 3 + 4, wy + 34, ww / 3 - 8, wh - 38);
  emCtx.fillStyle = '#f59e0b';
  emCtx.fillRect(wx + (2 * ww) / 3 + 4, wy + 34, ww / 3 - 8, wh - 38);

  queueCanvasTextureForCache(`${keyBase}:map`, canvas);
  queueCanvasTextureForCache(`${keyBase}:em`, emCanvas);

  return {
    map: finalizeTexture(canvas, 1, 1, true),
    emissiveMap: finalizeTexture(emCanvas, 1, 1, true),
  };
}

export function createPolytechnicFacadeTextures(palette) {
  const keyBase = `polyFacade_v2:${palette.wall}:${palette.mullion}:${palette.glass}:${palette.trim}`;
  const cachedMap = getHydratedTextureImage(`${keyBase}:map`);
  const cachedEm = getHydratedTextureImage(`${keyBase}:em`);
  if (cachedMap && cachedEm) {
    const map = configureTexture(new THREE.Texture(cachedMap), 1, 1, true);
    const emissiveMap = configureTexture(new THREE.Texture(cachedEm), 1, 1, true);
    map.needsUpdate = true;
    emissiveMap.needsUpdate = true;
    return { map, emissiveMap };
  }

  const { canvas, ctx } = makeCanvas(256, 256);
  const { canvas: emissiveCanvas, ctx: emissiveCtx } = makeCanvas(256, 256);

  // Warm cream-ivory stucco wall matching the real Polytechnic building (1 floor per tile)
  ctx.fillStyle = palette.wall;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle plaster micro-grain for close-up sharpness
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.02)' : 'rgba(255,255,255,0.025)';
    ctx.fillRect((i * 73) % 256, (i * 139) % 256, 3, 2);
  }

  // Subtle top overhanging cream balcony/parapet band
  ctx.fillStyle = '#f5f2e4';
  ctx.fillRect(0, 0, 256, 68);
  ctx.fillStyle = 'rgba(20, 26, 22, 0.18)';
  ctx.fillRect(0, 68, 256, 8);

  // Deep recessed gallery/window band
  ctx.fillStyle = 'rgba(26, 34, 30, 0.25)';
  ctx.fillRect(0, 76, 256, 152);

  // Emissive map starts pitch-black so mullions and walls never glow neon orange
  emissiveCtx.fillStyle = '#000000';
  emissiveCtx.fillRect(0, 0, 256, 256);

  // Two crisp subdivided window/corridor bays per 3.2m horizontal tile
  for (let col = 0; col < 2; col++) {
    const x = 14 + col * 124;
    ctx.fillStyle = palette.mullion;
    ctx.fillRect(x, 82, 102, 134);

    // Subtle reflective architectural glass gradient
    const g = ctx.createLinearGradient(x + 5, 87, x + 97, 211);
    g.addColorStop(0, '#3a4b52');
    g.addColorStop(0.5, palette.glass);
    g.addColorStop(1, '#1b2427');
    ctx.fillStyle = g;
    ctx.fillRect(x + 5, 87, 92, 124);

    // Crisp glass reflection streak
    ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.beginPath();
    ctx.moveTo(x + 12, 87);
    ctx.lineTo(x + 30, 87);
    ctx.lineTo(x + 12, 211);
    ctx.lineTo(x + 5, 211);
    ctx.closePath();
    ctx.fill();

    // Horizontal & vertical mullions matching real corridor/classroom windows
    ctx.fillStyle = palette.mullion;
    ctx.fillRect(x + 35, 87, 4, 124);
    ctx.fillRect(x + 65, 87, 4, 124);
    ctx.fillRect(x + 5, 126, 92, 5);
    ctx.fillRect(x + 5, 169, 92, 4);

    // Soft warm-ivory interior room glow strictly inside the window panes (mullions stay dark!)
    const paneCols = [
      [x + 7, 26],
      [x + 41, 22],
      [x + 71, 24],
    ];
    const paneRows = [
      [89, 35, col === 0 ? 0.85 : 0.48],
      [133, 34, col === 0 ? 0.92 : 0.56],
      [175, 34, col === 0 ? 0.35 : 0.25],
    ];
    for (const [py, ph, strength] of paneRows) {
      const eg = emissiveCtx.createLinearGradient(0, py, 0, py + ph);
      eg.addColorStop(0, `rgba(255, 232, 184, ${strength.toFixed(2)})`);
      eg.addColorStop(1, `rgba(235, 192, 122, ${(strength * 0.55).toFixed(2)})`);
      emissiveCtx.fillStyle = eg;
      for (const [px, pw] of paneCols) {
        emissiveCtx.fillRect(px, py, pw, ph);
      }
    }
  }

  // Lower spandrel sill
  ctx.fillStyle = palette.trim;
  ctx.fillRect(0, 228, 256, 28);

  queueCanvasTextureForCache(`${keyBase}:map`, canvas);
  queueCanvasTextureForCache(`${keyBase}:em`, emissiveCanvas);

  return {
    map: finalizeTexture(canvas, 1, 1, true),
    emissiveMap: finalizeTexture(emissiveCanvas, 1, 1, true),
  };
}

export function createRoofTexture(baseColor = '#94a3b8') {
  return createFromCacheOrDraw(`roof:${baseColor}`, 256, 256, 1, 1, true, (ctx) => {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.09)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.03)';
      ctx.fillRect((i * 59) % 256, (i * 101) % 256, 6, 6);
    }
  });
}

export function createGroundTexture() {
  return createFromCacheOrDraw('ground_v3', 512, 512, 280, 280, true, (ctx) => {
    // Clean smooth large-format courtyard stone-concrete slabs (zero blurry blotches!)
    const slabs = [
      [0, 0, '#bcc2c6'],
      [256, 0, '#c0c6ca'],
      [0, 256, '#c1c6c9'],
      [256, 256, '#b9c0c4'],
    ];
    for (const [sx, sy, col] of slabs) {
      ctx.fillStyle = col;
      ctx.fillRect(sx, sy, 256, 256);
    }

    // Subtle brushed architectural stone grain (ultra-fine, never blotchy!)
    for (let i = 0; i < 6500; i++) {
      const x = (i * 197 + (i >> 4) * 31) % 512;
      const y = (i * 313 + (i >> 3) * 19) % 512;
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(65, 76, 88, 0.04)';
      ctx.fillRect(x, y, i % 6 === 0 ? 2 : 1, 1);
    }

    // Crisp ultra-subtle expansion joints (2x2 clean architectural pavers)
    ctx.strokeStyle = 'rgba(84, 94, 106, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 1); ctx.lineTo(512, 1);
    ctx.moveTo(0, 256); ctx.lineTo(512, 256);
    ctx.moveTo(1, 0); ctx.lineTo(1, 512);
    ctx.moveTo(256, 0); ctx.lineTo(256, 512);
    ctx.stroke();

    // Subtle bright chamfer highlight alongside each joint for soft depth
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 3); ctx.lineTo(512, 3);
    ctx.moveTo(0, 258); ctx.lineTo(512, 258);
    ctx.moveTo(3, 0); ctx.lineTo(3, 512);
    ctx.moveTo(258, 0); ctx.lineTo(258, 512);
    ctx.stroke();
  });
}

export function createTurfTexture() {
  return createFromCacheOrDraw('turf', 512, 512, 0.04, 0.04, true, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#5ea853' : '#539949';
      ctx.fillRect(0, i * 64, 512, 64);
    }
    for (let i = 0; i < 2000; i++) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.fillRect((i * 89) % 512, (i * 179) % 512, 3, 3);
    }
  });
}

export function createSportsTurfTexture() {
  return createFromCacheOrDraw('sportsTurf', 512, 512, 0.018, 0.018, true, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#4f9e48' : '#438e3f';
      ctx.fillRect(0, i * 64, 512, 64);
    }

    ctx.globalAlpha = 0.12;
    ctx.fillStyle = '#d8efbd';
    for (let y = 0; y < 512; y += 16) {
      ctx.fillRect(0, y, 512, 3);
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < 2200; i++) {
      const x = (i * 83) % 512;
      const y = (i * 191) % 512;
      ctx.fillStyle = i % 3 === 0
        ? 'rgba(35, 103, 43, 0.24)'
        : 'rgba(190, 224, 155, 0.16)';
      ctx.fillRect(x, y, 2 + (i % 4), 2);
    }
  });
}

export function createWaterTexture() {
  return createFromCacheOrDraw('water', 512, 512, 0.03, 0.03, true, (ctx) => {
    ctx.fillStyle = '#cbeeff';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 220; i++) {
      const x = (i * 97) % 512;
      const y = (i * 149) % 512;
      const w = 36 + (i % 45);
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(255, 255, 255, 0.28)' : 'rgba(56, 130, 175, 0.2)';
      ctx.beginPath();
      ctx.ellipse(x, y, w, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function createWaterNormalTexture() {
  const size = 256;
  return createFromCacheOrDraw('waterNormal', size, size, 0.045, 0.045, false, (ctx) => {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const tau = Math.PI * 2;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        // Seamless periodic wave derivatives for crisp water ripples
        const dx =
          Math.cos(tau * (u * 3 + v * 2)) * 0.28 +
          Math.cos(tau * (u * 7 - v * 4)) * 0.16 +
          Math.cos(tau * (u * 11 + v * 9)) * 0.08;
        const dy =
          Math.sin(tau * (v * 4 - u * 2)) * 0.28 +
          Math.sin(tau * (v * 6 + u * 5)) * 0.16 +
          Math.sin(tau * (v * 13 - u * 7)) * 0.08;

        const nx = -dx;
        const ny = -dy;
        const nz = 1.0;
        const invLen = 1 / Math.hypot(nx, ny, nz);

        const idx = (y * size + x) * 4;
        data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
  });
}

export function createLampGlowTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 250, 230, 0.95)');
  grad.addColorStop(0.25, 'rgba(255, 210, 130, 0.55)');
  grad.addColorStop(0.6, 'rgba(255, 170, 75, 0.16)');
  grad.addColorStop(1, 'rgba(255, 150, 50, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoadTexture() {
  return createFromCacheOrDraw('road_v2', 256, 256, 1, 1, true, (ctx) => {
    ctx.fillStyle = '#3a3d42';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle soft shoulder darkening so road edges blend into concrete curbs cleanly
    const shoulder = ctx.createLinearGradient(0, 0, 0, 256);
    shoulder.addColorStop(0.0, 'rgba(20, 22, 26, 0.34)');
    shoulder.addColorStop(0.1, 'rgba(20, 22, 26, 0.0)');
    shoulder.addColorStop(0.28, 'rgba(18, 20, 24, 0.12)');
    shoulder.addColorStop(0.42, 'rgba(18, 20, 24, 0.0)');
    shoulder.addColorStop(0.58, 'rgba(18, 20, 24, 0.0)');
    shoulder.addColorStop(0.72, 'rgba(18, 20, 24, 0.12)');
    shoulder.addColorStop(0.9, 'rgba(20, 22, 26, 0.0)');
    shoulder.addColorStop(1.0, 'rgba(20, 22, 26, 0.34)');
    ctx.fillStyle = shoulder;
    ctx.fillRect(0, 0, 256, 256);

    // Fine organic tarmac grain (no hard edge lines that slice across intersections)
    for (let i = 0; i < 2200; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 256;
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(255, 252, 245, 0.032)'
          : i % 3 === 1
            ? 'rgba(0, 0, 0, 0.055)'
            : 'rgba(180, 184, 190, 0.025)';
      ctx.fillRect(x, y, 2, 2);
    }
  });
}

export function createFootpathTexture() {
  return createFromCacheOrDraw('footpath', 256, 256, 1, 1, true, (ctx) => {
    ctx.fillStyle = '#736c65';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle terracotta-stone edge borders along both sides of the footpath
    ctx.fillStyle = '#8b5748';
    ctx.fillRect(0, 0, 256, 24);
    ctx.fillRect(0, 232, 256, 24);

    // Interlocking stone paver blocks across the central walkway
    const rows = 8;
    const cols = 4;
    const rowH = (232 - 24) / rows;
    const colW = 256 / cols;
    const tones = ['#b5aba0', '#a99f94', '#bfb5aa', '#9f968b'];

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const tone = tones[(r * 5 + c * 7 + 16) % tones.length];
        ctx.fillStyle = tone;
        ctx.fillRect(c * colW + offset + 2, 24 + r * rowH + 2, colW - 4, rowH - 4);
        ctx.fillStyle = 'rgba(255, 250, 240, 0.14)';
        ctx.fillRect(c * colW + offset + 2, 24 + r * rowH + 2, colW - 4, 2);
      }
    }
  });
}

export function createBoundaryWallTexture() {
  return createFromCacheOrDraw('boundaryWall', 256, 256, 1, 1, true, (ctx) => {
    ctx.fillStyle = '#dcd4c4';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 1100; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(60, 58, 50, 0.06)' : 'rgba(255, 255, 255, 0.04)';
      ctx.fillRect((i * 67) % 256, (i * 113) % 256, 6, 8);
    }

    ctx.fillStyle = 'rgba(15, 23, 42, 0.07)';
    for (let y = 32; y < 208; y += 36) {
      ctx.fillRect(0, y, 256, 2);
    }

    ctx.fillStyle = '#6f6c64';
    ctx.fillRect(0, 206, 256, 50);
    ctx.fillStyle = 'rgba(30, 41, 35, 0.16)';
    ctx.fillRect(0, 194, 256, 14);

    ctx.fillStyle = '#b9b09f';
    ctx.fillRect(0, 0, 256, 22);
  });
}

export function createLabelSprite(text) {
  const { canvas, ctx } = makeCanvas(512, 96);
  ctx.font = 'bold 28px system-ui, sans-serif';
  const metrics = ctx.measureText(text);
  const pillW = Math.min(490, Math.max(180, metrics.width + 44));
  const x = (512 - pillW) / 2;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.beginPath();
  ctx.roundRect(x, 18, pillW, 56, 28);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 46, pillW - 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(16, 3, 1);
  return sprite;
}

export function createPlayerNametag(text, accentColor = '#38bdf8') {
  const { canvas, ctx } = makeCanvas(384, 72);
  ctx.font = 'bold 26px system-ui, sans-serif';
  const safeText = String(text || 'Student').slice(0, 20);
  const metrics = ctx.measureText(safeText);
  const pillW = Math.min(368, Math.max(120, metrics.width + 64));
  const x = (384 - pillW) / 2;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.beginPath();
  ctx.roundRect(x, 12, pillW, 48, 24);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(x + 24, 36, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(safeText, x + 40, 36, pillW - 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.9, 0.56, 1);
  return sprite;
}

export function createBrickTexture(baseHex = '#965442', mortarHex = '#cbbba8', rx = 3, ry = 2) {
  return createFromCacheOrDraw(`brick:${baseHex}:${mortarHex}`, 256, 256, rx, ry, true, (ctx) => {
    ctx.fillStyle = mortarHex;
    ctx.fillRect(0, 0, 256, 256);

    const rows = 16;
    const cols = 8;
    const rowH = 256 / rows;
    const colW = 256 / cols;
    const shades = [baseHex, '#8a4b3a', '#a15e4b', '#7f4435', '#9a5846'];

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = shades[(r * 7 + c * 13 + 20) % shades.length];
        ctx.fillStyle = shade;
        ctx.fillRect(c * colW + offset + 1.5, r * rowH + 1.5, colW - 3, rowH - 3);
        ctx.fillStyle = 'rgba(255, 240, 225, 0.05)';
        ctx.fillRect(c * colW + offset + 1.5, r * rowH + 1.5, colW - 3, 2);
      }
    }
  });
}

export function createTerracottaRoofTexture(rx = 5, ry = 3) {
  return createFromCacheOrDraw('terracotta', 256, 256, rx, ry, true, (ctx) => {
    ctx.fillStyle = '#9b4834';
    ctx.fillRect(0, 0, 256, 256);

    const cols = 12;
    const rows = 10;
    const w = 256 / cols;
    const h = 256 / rows;
    const tones = ['#a34e39', '#944330', '#ad5741', '#8b3e2c'];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = tones[(r * 5 + c * 3) % tones.length];
        ctx.fillRect(c * w + 1, r * h + 1, w - 1.5, h - 2.5);
        ctx.fillStyle = 'rgba(255, 230, 205, 0.1)';
        ctx.fillRect(c * w + 1.5, r * h + 1, w * 0.32, h - 3);
        ctx.fillStyle = 'rgba(20, 10, 5, 0.18)';
        ctx.fillRect(c * w, (r + 1) * h - 2, w, 2);
      }
    }
  });
}

export function createStripedAwningTexture(colorA = '#6d2e26', colorB = '#efe6d8', rx = 4, ry = 1) {
  return createFromCacheOrDraw(`awning:${colorA}:${colorB}`, 256, 128, rx, ry, true, (ctx) => {
    const stripes = 12;
    const sw = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
      ctx.fillRect(i * sw, 0, sw, 128);
    }
    ctx.fillStyle = 'rgba(24, 16, 12, 0.22)';
    ctx.fillRect(0, 114, 256, 14);
  });
}

export function createWoodPlankTexture(rx = 3, ry = 3) {
  return createFromCacheOrDraw('woodPlank', 256, 256, rx, ry, true, (ctx) => {
    const planks = 12;
    const ph = 256 / planks;
    const tones = ['#6b472f', '#775138', '#5e3d28', '#7e583e'];

    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = tones[i % tones.length];
      ctx.fillRect(0, i * ph, 256, ph - 1.5);
      ctx.fillStyle = 'rgba(20, 12, 6, 0.28)';
      ctx.fillRect(0, (i + 1) * ph - 1.5, 256, 1.5);
      ctx.fillStyle = 'rgba(255, 228, 196, 0.04)';
      ctx.fillRect(0, i * ph + 2, 256, 3);
    }
  });
}

export function createSignBannerTexture({ title, subtitle, bg = '#2b1a14', border = '#f59e0b', accent = '#fde68a' }) {
  const { canvas, ctx } = makeCanvas(512, 160);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent;
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText(title, 256, subtitle ? 64 : 80, 460);

  if (subtitle) {
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(subtitle, 256, 114, 460);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createChalkboardMenuTexture(title, items) {
  const { canvas, ctx } = makeCanvas(512, 288);
  ctx.fillStyle = '#1e2824';
  ctx.fillRect(0, 0, 512, 288);
  ctx.strokeStyle = '#7c5338';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 274);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(title, 256, 48);

  ctx.strokeStyle = 'rgba(253, 230, 138, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(70, 68);
  ctx.lineTo(442, 68);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '21px system-ui, sans-serif';
  items.forEach(([label, price], idx) => {
    const y = 104 + idx * 36;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(label, 48, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(price, 464, y);
    ctx.textAlign = 'left';
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
