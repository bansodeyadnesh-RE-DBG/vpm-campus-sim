/**
 * Campus Mini-Map & Fast-Travel Directory driven by real Jnanadweepa campus.geojson footprints.
 * Toggle expanded map with N key; compact radar stays clickable when HUD is shown.
 */
export function createMinimapSystem({
  getPlayerPose,
  getRemotePlayers,
  getQuestMarkers,
  onFastTravel,
  onModalVisibilityChange,
  audio,
}) {
  const modalEl = document.getElementById('minimapModal');
  const canvasEl = document.getElementById('minimapCanvas');
  const pinsListEl = document.getElementById('minimapPinsList');
  const closeBtnEl = document.getElementById('minimapCloseBtn');
  const openHudBtnEl = document.getElementById('mobileMapBtn');
  const radarEl = document.getElementById('miniRadar');
  const radarCanvasEl = document.getElementById('miniRadarCanvas');

  let isOpen = false;
  let campusData = {
    buildings: [],
    waters: [],
    greens: [],
    roads: [],
    pins: [],
    bounds: { minX: -140, maxX: 190, minZ: -170, maxZ: 190 },
  };
  let staticCanvas = null;
  let lastDrawAt = 0;

  function computeBounds(buildings, waters, greens, pins) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const include = (x, z) => {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    };
    for (const p of pins) include(p.x, p.z);
    for (const b of buildings) {
      if (Math.abs(b.cx) < 280 && Math.abs(b.cz) < 280) {
        for (const pt of b.outer || []) include(pt.x, pt.z ?? -pt.y);
      }
    }
    for (const g of greens) {
      if (Math.abs(g.cx) < 260 && Math.abs(g.cz) < 260) {
        for (const pt of g.outer || []) include(pt.x, pt.z ?? -pt.y);
      }
    }
    for (const w of waters) {
      for (const pt of w.outer || []) {
        if (Math.abs(pt.x) < 320 && Math.abs(pt.z ?? -pt.y) < 320) {
          include(pt.x, pt.z ?? -pt.y);
        }
      }
    }
    if (!Number.isFinite(minX)) return { minX: -140, maxX: 190, minZ: -170, maxZ: 190 };
    const pad = 22;
    return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
  }

  function worldToMap(x, z, w, h, b = campusData.bounds) {
    const spanX = Math.max(10, b.maxX - b.minX);
    const spanZ = Math.max(10, b.maxZ - b.minZ);
    const scale = Math.min((w - 24) / spanX, (h - 24) / spanZ);
    const ox = (w - spanX * scale) / 2;
    const oy = (h - spanZ * scale) / 2;
    return {
      mx: ox + (x - b.minX) * scale,
      my: oy + (z - b.minZ) * scale,
      scale,
    };
  }

  function drawPoly(ctx, pts, w, h, fill, stroke) {
    if (!pts || pts.length < 3) return;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = pts[i].x;
      const pz = pts[i].z ?? -pts[i].y;
      const { mx, my } = worldToMap(px, pz, w, h);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function bakeStaticLayer() {
    staticCanvas = document.createElement('canvas');
    staticCanvas.width = 560;
    staticCanvas.height = 460;
    const ctx = staticCanvas.getContext('2d');
    const w = staticCanvas.width;
    const h = staticCanvas.height;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let gx = 40; gx < w; gx += 40) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (let gy = 40; gy < h; gy += 40) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    // Water / creek
    for (const water of campusData.waters) {
      drawPoly(ctx, water.outer, w, h, 'rgba(14, 116, 144, 0.58)', 'rgba(56, 189, 248, 0.45)');
    }
    // Greens & Sports Turf
    for (const green of campusData.greens) {
      const isTurf = /^turf$/i.test((green.name || '').trim());
      drawPoly(
        ctx,
        green.outer,
        w,
        h,
        isTurf ? 'rgba(22, 163, 74, 0.72)' : 'rgba(21, 128, 61, 0.35)',
        isTurf ? '#86efac' : null
      );
    }
    // Roads
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const road of campusData.roads) {
      if (!road || road.length < 2) continue;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let i = 0; i < road.length; i++) {
        const { mx, my } = worldToMap(road[i].x, road[i].z, w, h);
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      }
      ctx.stroke();
    }
    // Buildings
    for (const b of campusData.buildings) {
      const isPoly = /polytechnic|i\.?t\.?\s*centre/i.test(b.name || '');
      drawPoly(
        ctx,
        b.outer,
        w,
        h,
        isPoly ? 'rgba(251, 191, 36, 0.5)' : 'rgba(71, 85, 105, 0.85)',
        isPoly ? '#fde68a' : 'rgba(148, 163, 184, 0.5)'
      );
    }

    // North indicator
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('N ↑', w - 12, 20);
  }

  function renderPinsList() {
    if (!pinsListEl) return;
    pinsListEl.innerHTML = '';
    for (const pin of campusData.pins) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-pin-btn';
      btn.innerHTML = `<span>${pin.icon || '📍'}</span><span>${pin.label}</span>`;
      btn.addEventListener('click', () => {
        audio?.playClick?.();
        const ok = onFastTravel?.(pin);
        if (ok !== false) close();
      });
      pinsListEl.appendChild(btn);
    }
  }

  function drawDynamicCanvas(canvas, showLabels = true) {
    if (!canvas || !staticCanvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(staticCanvas, 0, 0, w, h);

    // Quest beacons (pulsing gold)
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.006);
    const quests = getQuestMarkers?.() || [];
    for (const qm of quests) {
      const { mx, my } = worldToMap(qm.x, qm.z, w, h);
      ctx.beginPath();
      ctx.arc(mx, my, showLabels ? 9 + pulse * 5 : 4 + pulse * 2.5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.4 + pulse * 0.55})`;
      ctx.lineWidth = showLabels ? 2.2 : 1.5;
      ctx.stroke();
    }

    // Fast-travel landmark pins
    for (const pin of campusData.pins) {
      const { mx, my } = worldToMap(pin.x, pin.z, w, h);
      ctx.beginPath();
      ctx.arc(mx, my, showLabels ? 5 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = pin.color || '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (showLabels) {
        const offsets = {
          gate1: { dx: -4, dy: -10, align: 'right' },
          polytechnic: { dx: -6, dy: -10, align: 'center' },
          turf: { dx: 8, dy: -10, align: 'left' },
          stationery: { dx: -10, dy: 14, align: 'right' },
          canteen: { dx: 0, dy: -10, align: 'center' },
          creekside: { dx: 10, dy: 14, align: 'left' },
          cafe: { dx: 0, dy: 15, align: 'center' },
        };
        const off = offsets[pin.id] || { dx: 0, dy: -9, align: 'center' };
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = off.align;
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
        ctx.strokeText(pin.label, mx + off.dx, my + off.dy);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(pin.label, mx + off.dx, my + off.dy);
      }
    }

    // Online friends
    const remotes = getRemotePlayers?.();
    if (remotes) {
      for (const rp of remotes.values()) {
        const { mx, my } = worldToMap(rp.avatar.position.x, rp.avatar.position.z, w, h);
        ctx.beginPath();
        ctx.arc(mx, my, showLabels ? 5.2 : 2.8, 0, Math.PI * 2);
        ctx.fillStyle = rp.shirtColor || '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        if (showLabels) {
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(rp.name, mx, my + 14);
        }
      }
    }

    // Local player directional arrow
    const pose = getPlayerPose?.();
    if (pose) {
      const { mx, my } = worldToMap(pose.x, pose.z, w, h);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.atan2(Math.sin(pose.yaw), -Math.cos(pose.yaw)));
      const s = showLabels ? 7.5 : 4.5;
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.25);
      ctx.lineTo(s * 0.85, s * 0.9);
      ctx.lineTo(0, s * 0.45);
      ctx.lineTo(-s * 0.85, s * 0.9);
      ctx.closePath();
      ctx.fillStyle = '#22c55e';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  function open() {
    if (!modalEl) return;
    isOpen = true;
    modalEl.classList.add('visible');
    modalEl.setAttribute('aria-hidden', 'false');
    audio?.playClick?.();
    renderPinsList();
    drawDynamicCanvas(canvasEl, true);
    onModalVisibilityChange?.(true);
  }

  function close() {
    if (!modalEl) return;
    isOpen = false;
    modalEl.classList.remove('visible');
    modalEl.setAttribute('aria-hidden', 'true');
    onModalVisibilityChange?.(false);
  }

  function toggle() {
    if (isOpen) close();
    else open();
  }

  // Click directly on the big map canvas to fast-travel to the nearest landmark pin
  canvasEl?.addEventListener('click', (e) => {
    const rect = canvasEl.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvasEl.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvasEl.height;
    let best = null;
    let bestDist = 30;
    for (const pin of campusData.pins) {
      const { mx, my } = worldToMap(pin.x, pin.z, canvasEl.width, canvasEl.height);
      const d = Math.hypot(mx - cx, my - cy);
      if (d < bestDist) {
        bestDist = d;
        best = pin;
      }
    }
    if (best) {
      audio?.playClick?.();
      const ok = onFastTravel?.(best);
      if (ok !== false) close();
    }
  });

  closeBtnEl?.addEventListener('click', close);
  openHudBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggle();
  });
  radarEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    open();
  });

  return {
    setCampusData({ buildings = [], waters = [], greens = [], roads = [], pins = [] }) {
      campusData = {
        buildings,
        waters,
        greens,
        roads,
        pins,
        bounds: computeBounds(buildings, waters, greens, pins),
      };
      bakeStaticLayer();
      renderPinsList();
      drawDynamicCanvas(radarCanvasEl, false);
      if (isOpen) drawDynamicCanvas(canvasEl, true);
    },
    update() {
      const now = performance.now();
      if (now - lastDrawAt < 110) return;
      lastDrawAt = now;
      if (isOpen) drawDynamicCanvas(canvasEl, true);
      if (radarEl && !document.body.classList.contains('clean-hud')) {
        drawDynamicCanvas(radarCanvasEl, false);
      }
    },
    open,
    close,
    toggle,
    isOpen: () => isOpen,
  };
}
