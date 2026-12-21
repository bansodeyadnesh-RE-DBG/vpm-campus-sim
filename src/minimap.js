/**
 * Campus Mini-Map, Zoomed Live Radar & Fast-Travel Directory driven by campus.geojson.
 * - Corner radar (#miniRadar) stays zoomed in & centered on the player as they move.
 * - Clicking anywhere on the expanded map (N) drops a waypoint marker with an animated
 *   glittery path from the player (drawn on both radar, map, and in the 3D world).
 */
export function createMinimapSystem({
  getPlayerPose,
  getRemotePlayers,
  getQuestMarkers,
  onFastTravel,
  onWaypointChange,
  onModalVisibilityChange,
  audio,
}) {
  const modalEl = document.getElementById('minimapModal');
  const canvasEl = document.getElementById('minimapCanvas');
  const pinsListEl = document.getElementById('minimapPinsList');
  const clearWpBtnEl = document.getElementById('minimapClearWpBtn');
  const wpStatusEl = document.getElementById('minimapWpStatus');
  const closeBtnEl = document.getElementById('minimapCloseBtn');
  const openHudBtnEl = document.getElementById('mobileMapBtn');
  const radarEl = document.getElementById('miniRadar');
  const radarCanvasEl = document.getElementById('miniRadarCanvas');

  const STATIC_W = 1120;
  const STATIC_H = 920;
  const RADAR_ZOOM_SPAN_X = 116; // World meters visible across the 142px radar box!

  let isOpen = false;
  let waypoint = null; // { x, z, label } | null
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

  function getTransform(w, h, b = campusData.bounds) {
    const spanX = Math.max(10, b.maxX - b.minX);
    const spanZ = Math.max(10, b.maxZ - b.minZ);
    const scale = Math.min((w - 24) / spanX, (h - 24) / spanZ);
    const ox = (w - spanX * scale) / 2;
    const oy = (h - spanZ * scale) / 2;
    return { scale, ox, oy, bounds: b };
  }

  function worldToMap(x, z, w, h, b = campusData.bounds) {
    const { scale, ox, oy } = getTransform(w, h, b);
    return {
      mx: ox + (x - b.minX) * scale,
      my: oy + (z - b.minZ) * scale,
      scale,
    };
  }

  function mapToWorld(mx, my, w, h, b = campusData.bounds) {
    const { scale, ox, oy } = getTransform(w, h, b);
    return {
      x: b.minX + (mx - ox) / scale,
      z: b.minZ + (my - oy) / scale,
    };
  }

  function drawPoly(ctx, pts, w, h, fill, stroke, lineW = 1.5) {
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
      ctx.lineWidth = lineW;
      ctx.stroke();
    }
  }

  function bakeStaticLayer() {
    staticCanvas = document.createElement('canvas');
    staticCanvas.width = STATIC_W;
    staticCanvas.height = STATIC_H;
    const ctx = staticCanvas.getContext('2d');
    const w = STATIC_W;
    const h = STATIC_H;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1.5;
    for (let gx = 80; gx < w; gx += 80) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (let gy = 80; gy < h; gy += 80) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    // Water / creek
    for (const water of campusData.waters) {
      drawPoly(ctx, water.outer, w, h, 'rgba(14, 116, 144, 0.62)', 'rgba(56, 189, 248, 0.5)', 2);
    }
    // Greens & Sports Turf
    for (const green of campusData.greens) {
      const isTurf = /^turf$/i.test((green.name || '').trim());
      drawPoly(
        ctx,
        green.outer,
        w,
        h,
        isTurf ? 'rgba(22, 163, 74, 0.78)' : 'rgba(21, 128, 61, 0.36)',
        isTurf ? '#86efac' : null,
        2
      );
    }
    // Roads
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const road of campusData.roads) {
      if (!road || road.length < 2) continue;
      ctx.lineWidth = 6.2;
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
        isPoly ? 'rgba(251, 191, 36, 0.52)' : 'rgba(71, 85, 105, 0.88)',
        isPoly ? '#fde68a' : 'rgba(148, 163, 184, 0.55)',
        2
      );
    }

    // North indicator on full map
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('N ↑', w - 24, 40);
  }

  function syncWaypointUI() {
    if (clearWpBtnEl) clearWpBtnEl.disabled = !waypoint;
    if (wpStatusEl) {
      if (!waypoint) {
        wpStatusEl.textContent = 'Click anywhere on the map to place a glittery path marker.';
      } else {
        const pose = getPlayerPose?.();
        const dist = pose ? Math.round(Math.hypot(waypoint.x - pose.x, waypoint.z - pose.z)) : 0;
        wpStatusEl.textContent = `Target: ${waypoint.label} (${dist} m away)`;
      }
    }
  }

  function setWaypoint(wp, notify = true) {
    waypoint = wp ? { x: wp.x, z: wp.z, label: wp.label || `(${Math.round(wp.x)}, ${Math.round(wp.z)})` } : null;
    syncWaypointUI();
    if (notify) onWaypointChange?.(waypoint);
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

  /**
   * Renders an animated glittery glowing path + sparkles between two projected 2D points.
   */
  function drawGlitteryPath(ctx, x1, y1, x2, y2, isRadar = false) {
    const t = performance.now() * 0.001;
    const distPx = Math.hypot(x2 - x1, y2 - y1);
    if (distPx < 3) return;

    ctx.save();
    // Outer soft golden/cyan glow ribbon
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.34)';
    ctx.lineWidth = isRadar ? 6 : 8;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Animated marching glittery dash core
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = isRadar ? 2.2 : 3.0;
    ctx.setLineDash(isRadar ? [5, 6] : [8, 9]);
    ctx.lineDashOffset = -t * 34;
    ctx.stroke();
    ctx.setLineDash([]);

    // Travelling sparkle stars along the path
    const sparkleCount = Math.max(3, Math.min(12, Math.floor(distPx / (isRadar ? 18 : 28))));
    for (let i = 0; i < sparkleCount; i++) {
      const phase = ((i / sparkleCount) + t * 0.42) % 1;
      const sx = x1 + (x2 - x1) * phase;
      const sy = y1 + (y2 - y1) * phase;
      const tw = 0.45 + 0.55 * Math.sin(t * 9 + i * 2.1);
      const r = (isRadar ? 1.8 : 2.8) * (0.6 + tw * 0.65);

      ctx.fillStyle = i % 2 === 0
        ? `rgba(255, 255, 255, ${0.55 + tw * 0.45})`
        : `rgba(56, 189, 248, ${0.55 + tw * 0.45})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWaypointMarker(ctx, mx, my, label, isRadar = false) {
    const t = performance.now() * 0.005;
    const pulse = 0.55 + 0.45 * Math.sin(t);
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, (isRadar ? 6 : 10) + pulse * (isRadar ? 3.5 : 5), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(254, 240, 138, ${0.4 + pulse * 0.55})`;
    ctx.lineWidth = isRadar ? 1.8 : 2.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(mx, my, isRadar ? 4 : 6, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (!isRadar && label) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
      ctx.strokeText(`🎯 ${label}`, mx, my - 13);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(`🎯 ${label}`, mx, my - 13);
    }
    ctx.restore();
  }

  function drawPlayerArrow(ctx, mx, my, yaw, size) {
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.atan2(Math.sin(yaw), -Math.cos(yaw)));
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.25);
    ctx.lineTo(size * 0.85, size * 0.9);
    ctx.lineTo(0, size * 0.45);
    ctx.lineTo(-size * 0.85, size * 0.9);
    ctx.closePath();
    ctx.fillStyle = '#22c55e';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // --- Full Expanded Map (N key) ---
  function drawFullMap() {
    if (!canvasEl || !staticCanvas) return;
    const ctx = canvasEl.getContext('2d');
    const w = canvasEl.width;
    const h = canvasEl.height;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(staticCanvas, 0, 0, w, h);

    // Quest beacons (pulsing gold)
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.006);
    const quests = getQuestMarkers?.() || [];
    for (const qm of quests) {
      const { mx, my } = worldToMap(qm.x, qm.z, w, h);
      ctx.beginPath();
      ctx.arc(mx, my, 9 + pulse * 5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.4 + pulse * 0.55})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Landmark pins
    for (const pin of campusData.pins) {
      const { mx, my } = worldToMap(pin.x, pin.z, w, h);
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fillStyle = pin.color || '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();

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

    const pose = getPlayerPose?.();
    if (waypoint && pose) {
      const p1 = worldToMap(pose.x, pose.z, w, h);
      const p2 = worldToMap(waypoint.x, waypoint.z, w, h);
      drawGlitteryPath(ctx, p1.mx, p1.my, p2.mx, p2.my, false);
      drawWaypointMarker(ctx, p2.mx, p2.my, waypoint.label, false);
    }

    // Online friends
    const remotes = getRemotePlayers?.();
    if (remotes) {
      for (const rp of remotes.values()) {
        const { mx, my } = worldToMap(rp.avatar.position.x, rp.avatar.position.z, w, h);
        ctx.beginPath();
        ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = rp.shirtColor || '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(rp.name, mx, my + 14);
      }
    }

    if (pose) {
      const { mx, my } = worldToMap(pose.x, pose.z, w, h);
      drawPlayerArrow(ctx, mx, my, pose.yaw, 7.5);
    }
    syncWaypointUI();
  }

  // --- Zoomed Player-Centered Corner Radar (#miniRadar, fixed box size) ---
  function drawZoomedRadar() {
    if (!radarCanvasEl || !staticCanvas) return;
    const ctx = radarCanvasEl.getContext('2d');
    const w = radarCanvasEl.width;
    const h = radarCanvasEl.height;
    const pose = getPlayerPose?.() || { x: 0, z: 0, yaw: 0 };

    const { scale: staticScale, ox: staticOx, oy: staticOy } = getTransform(STATIC_W, STATIC_H);
    const cropW = Math.min(STATIC_W, RADAR_ZOOM_SPAN_X * staticScale);
    const cropH = cropW * (h / w);

    const playerStaticX = staticOx + (pose.x - campusData.bounds.minX) * staticScale;
    const playerStaticY = staticOy + (pose.z - campusData.bounds.minZ) * staticScale;
    const sx = Math.max(0, Math.min(STATIC_W - cropW, playerStaticX - cropW / 2));
    const sy = Math.max(0, Math.min(STATIC_H - cropH, playerStaticY - cropH / 2));

    const worldToRadar = (wx, wz) => {
      const px = staticOx + (wx - campusData.bounds.minX) * staticScale;
      const py = staticOy + (wz - campusData.bounds.minZ) * staticScale;
      return {
        rx: ((px - sx) / cropW) * w,
        ry: ((py - sy) / cropH) * h,
      };
    };

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(staticCanvas, sx, sy, cropW, cropH, 0, 0, w, h);

    // Subtle zoom compass badge top-right
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('N ↑', w - 6, 12);

    // Quest rings
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.006);
    for (const qm of getQuestMarkers?.() || []) {
      const { rx, ry } = worldToRadar(qm.x, qm.z);
      if (rx < -12 || rx > w + 12 || ry < -12 || ry > h + 12) continue;
      ctx.beginPath();
      ctx.arc(rx, ry, 5 + pulse * 3, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.45 + pulse * 0.5})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Landmark pins
    for (const pin of campusData.pins) {
      const { rx, ry } = worldToRadar(pin.x, pin.z);
      if (rx < -8 || rx > w + 8 || ry < -8 || ry > h + 8) continue;
      ctx.beginPath();
      ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = pin.color || '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    const pSelf = worldToRadar(pose.x, pose.z);

    // Glittery path to waypoint (clamped edge indicator when target is off-radar)
    if (waypoint) {
      const pTarget = worldToRadar(waypoint.x, waypoint.z);
      const clampedX = Math.max(8, Math.min(w - 8, pTarget.rx));
      const clampedY = Math.max(8, Math.min(h - 8, pTarget.ry));
      drawGlitteryPath(ctx, pSelf.rx, pSelf.ry, clampedX, clampedY, true);
      if (pTarget.rx === clampedX && pTarget.ry === clampedY) {
        drawWaypointMarker(ctx, pTarget.rx, pTarget.ry, '', true);
      } else {
        // Off-screen target glow dot at edge
        ctx.beginPath();
        ctx.arc(clampedX, clampedY, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#facc15';
        ctx.fill();
      }
      const dist = Math.round(Math.hypot(waypoint.x - pose.x, waypoint.z - pose.z));
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 9.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(2,6,23,0.9)';
      ctx.lineWidth = 2.6;
      ctx.strokeText(`${dist}m`, 6, 12);
      ctx.fillText(`${dist}m`, 6, 12);
    }

    // Online friends
    const remotes = getRemotePlayers?.();
    if (remotes) {
      for (const rp of remotes.values()) {
        const { rx, ry } = worldToRadar(rp.avatar.position.x, rp.avatar.position.z);
        if (rx < -6 || rx > w + 6 || ry < -6 || ry > h + 6) continue;
        ctx.beginPath();
        ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = rp.shirtColor || '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Local player arrow
    drawPlayerArrow(ctx, pSelf.rx, pSelf.ry, pose.yaw, 5.2);
  }

  function open() {
    if (!modalEl) return;
    isOpen = true;
    modalEl.classList.add('visible');
    modalEl.setAttribute('aria-hidden', 'false');
    audio?.playClick?.();
    renderPinsList();
    syncWaypointUI();
    drawFullMap();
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

  // Click anywhere on the map to drop/move a glittery waypoint target!
  canvasEl?.addEventListener('click', (e) => {
    const rect = canvasEl.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvasEl.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvasEl.height;

    // Snap neatly to landmark label if clicked right on a pin dot
    let snapPin = null;
    let bestDist = 14;
    for (const pin of campusData.pins) {
      const { mx, my } = worldToMap(pin.x, pin.z, canvasEl.width, canvasEl.height);
      const d = Math.hypot(mx - cx, my - cy);
      if (d < bestDist) {
        bestDist = d;
        snapPin = pin;
      }
    }
    if (snapPin) {
      setWaypoint({ x: snapPin.x, z: snapPin.z, label: snapPin.label });
    } else {
      const worldPt = mapToWorld(cx, cy, canvasEl.width, canvasEl.height);
      setWaypoint({ x: worldPt.x, z: worldPt.z, label: `Pin (${Math.round(worldPt.x)}, ${Math.round(worldPt.z)})` });
    }
    audio?.playClick?.();
    drawFullMap();
  });

  canvasEl?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    setWaypoint(null);
    audio?.playClick?.();
    drawFullMap();
  });

  clearWpBtnEl?.addEventListener('click', () => {
    setWaypoint(null);
    audio?.playClick?.();
    drawFullMap();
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
      syncWaypointUI();
      drawZoomedRadar();
      if (isOpen) drawFullMap();
    },
    update() {
      const now = performance.now();
      if (now - lastDrawAt < 48) return;
      lastDrawAt = now;
      if (isOpen) drawFullMap();
      if (radarEl && !document.body.classList.contains('clean-hud')) {
        drawZoomedRadar();
      }
    },
    getWaypoint: () => waypoint,
    clearWaypoint: (notify = true) => setWaypoint(null, notify),
    setWaypoint,
    open,
    close,
    toggle,
    isOpen: () => isOpen,
  };
}
