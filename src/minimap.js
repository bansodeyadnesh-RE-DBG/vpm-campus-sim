/**
 * Interactive Open-World Campus Map, Zoomed Live Radar & Smart Route Directory.
 * - Corner radar (#miniRadar) stays zoomed in & centered on the player as they move.
 * - Expanded map (N) supports scroll-wheel zoom (1x-5x toward cursor), drag-to-pan,
 *   vector-sharp rendering at any zoom level, and a corner Fast Travel dropdown.
 * - Uses obstacle-avoiding A* pathfinding to draw a smart glittery polyline around
 *   buildings, walls, and water on the map, corner radar, and 3D world trail.
 */
export function createMinimapSystem({
  getPlayerPose,
  getRemotePlayers,
  getQuestMarkers,
  getGameLobbies,
  shouldHideOtherPlayers,
  isMobile = false,
  onFastTravel,
  onWaypointChange,
  onRouteUpdate,
  onModalVisibilityChange,
  audio,
}) {
  const modalEl = document.getElementById('minimapModal');
  const stageEl = document.getElementById('minimapStage');
  const canvasEl = document.getElementById('minimapCanvas');
  const pinsListEl = document.getElementById('minimapPinsList');
  const fastTravelBtnEl = document.getElementById('minimapFastTravelBtn');
  const fastTravelMenuEl = document.getElementById('minimapFastTravelMenu');
  const clearWpBtnEl = document.getElementById('minimapClearWpBtn');
  const wpStatusEl = document.getElementById('minimapWpStatus');
  const closeBtnEl = document.getElementById('minimapCloseBtn');
  const zoomInBtnEl = document.getElementById('minimapZoomInBtn');
  const zoomOutBtnEl = document.getElementById('minimapZoomOutBtn');
  const zoomResetBtnEl = document.getElementById('minimapZoomResetBtn');
  const zoomLabelEl = document.getElementById('minimapZoomLabel');
  const openHudBtnEl = document.getElementById('mobileMapBtn');
  const radarEl = document.getElementById('miniRadar');
  const radarCanvasEl = document.getElementById('miniRadarCanvas');

  const STATIC_W = 1120;
  const STATIC_H = 920;
  const RADAR_ZOOM_SPAN_X = 116; // World meters visible across the 142px radar box
  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 5.0;

  let isOpen = false;
  let ftMenuOpen = false;
  let pathfinder = null;
  let waypoint = null; // { x, z, label } | null
  let routePoints = []; // [{ x, z }, ...]
  let routeLengthMeters = 0;
  let routeUnreachable = false;
  let lastRouteOrigin = null; // { x, z }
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

  // Interactive zoom & pan camera state (world coordinates at center of full map)
  let mapZoom = 1.0;
  let viewCenterX = 25;
  let viewCenterZ = 10;
  let mapCssW = 1120;
  let mapCssH = 660;
  let mapDpr = 1;

  // Pointer drag state (keeps pan vs click cleanly separated)
  let activePointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMovedDist = 0;
  let dragOriginCenterX = 0;
  let dragOriginCenterZ = 0;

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

  function resetView() {
    const b = campusData.bounds;
    mapZoom = 1.0;
    viewCenterX = (b.minX + b.maxX) * 0.5;
    viewCenterZ = (b.minZ + b.maxZ) * 0.5;
    clampViewCenter();
    updateZoomUI();
  }

  function getStaticTransform(w, h, b = campusData.bounds) {
    const spanX = Math.max(10, b.maxX - b.minX);
    const spanZ = Math.max(10, b.maxZ - b.minZ);
    const scale = Math.min((w - 24) / spanX, (h - 24) / spanZ);
    const ox = (w - spanX * scale) / 2;
    const oy = (h - spanZ * scale) / 2;
    return { scale, ox, oy, bounds: b };
  }

  function getFullMapTransform() {
    const b = campusData.bounds;
    const spanX = Math.max(10, b.maxX - b.minX);
    const spanZ = Math.max(10, b.maxZ - b.minZ);
    const baseScale = Math.min((mapCssW - 36) / spanX, (mapCssH - 36) / spanZ);
    const scale = baseScale * mapZoom;
    return {
      scale,
      baseScale,
      cx: mapCssW * 0.5,
      cy: mapCssH * 0.5,
    };
  }

  function clampViewCenter() {
    const b = campusData.bounds;
    const { scale } = getFullMapTransform();
    const halfViewW = (mapCssW * 0.5) / Math.max(0.01, scale);
    const halfViewH = (mapCssH * 0.5) / Math.max(0.01, scale);
    const margin = 35;
    const worldMinX = b.minX - margin;
    const worldMaxX = b.maxX + margin;
    const worldMinZ = b.minZ - margin;
    const worldMaxZ = b.maxZ + margin;

    if (halfViewW * 2 >= worldMaxX - worldMinX) {
      viewCenterX = (b.minX + b.maxX) * 0.5;
    } else {
      viewCenterX = Math.max(worldMinX + halfViewW, Math.min(worldMaxX - halfViewW, viewCenterX));
    }
    if (halfViewH * 2 >= worldMaxZ - worldMinZ) {
      viewCenterZ = (b.minZ + b.maxZ) * 0.5;
    } else {
      viewCenterZ = Math.max(worldMinZ + halfViewH, Math.min(worldMaxZ - halfViewH, viewCenterZ));
    }
  }

  function worldToFullMap(wx, wz) {
    const { scale, cx, cy } = getFullMapTransform();
    return {
      mx: cx + (wx - viewCenterX) * scale,
      my: cy + (wz - viewCenterZ) * scale,
      scale,
    };
  }

  function fullMapToWorld(mx, my) {
    const { scale, cx, cy } = getFullMapTransform();
    return {
      x: viewCenterX + (mx - cx) / scale,
      z: viewCenterZ + (my - cy) / scale,
    };
  }

  function updateZoomUI() {
    if (zoomLabelEl) zoomLabelEl.textContent = `${mapZoom.toFixed(1)}×`;
    if (zoomOutBtnEl) zoomOutBtnEl.disabled = mapZoom <= MIN_ZOOM + 0.01;
    if (zoomInBtnEl) zoomInBtnEl.disabled = mapZoom >= MAX_ZOOM - 0.01;
  }

  function setZoomAtPoint(nextZoom, screenX = mapCssW * 0.5, screenY = mapCssH * 0.5) {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    if (Math.abs(clamped - mapZoom) < 1e-4) return;
    const beforeWorld = fullMapToWorld(screenX, screenY);
    mapZoom = clamped;
    const { scale, cx, cy } = getFullMapTransform();
    viewCenterX = beforeWorld.x - (screenX - cx) / scale;
    viewCenterZ = beforeWorld.z - (screenY - cy) / scale;
    clampViewCenter();
    updateZoomUI();
    drawFullMap();
  }

  function setFastTravelMenuOpen(open) {
    ftMenuOpen = Boolean(open);
    if (fastTravelMenuEl) fastTravelMenuEl.classList.toggle('open', ftMenuOpen);
    if (fastTravelBtnEl) {
      fastTravelBtnEl.setAttribute('aria-expanded', ftMenuOpen ? 'true' : 'false');
      fastTravelBtnEl.textContent = ftMenuOpen ? '⚡ Fast Travel ▴' : '⚡ Fast Travel ▾';
    }
  }

  function syncCanvasResolution() {
    if (!canvasEl || !stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;
    mapDpr = Math.min(2, window.devicePixelRatio || 1);
    mapCssW = Math.round(rect.width);
    mapCssH = Math.round(rect.height);
    const backingW = Math.round(mapCssW * mapDpr);
    const backingH = Math.round(mapCssH * mapDpr);
    if (canvasEl.width !== backingW || canvasEl.height !== backingH) {
      canvasEl.width = backingW;
      canvasEl.height = backingH;
    }
    clampViewCenter();
  }

  function drawPoly(ctx, pts, holes, projectFn, fill, stroke, lineW = 1.5) {
    if (!pts || pts.length < 3) return;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = pts[i].x;
      const pz = pts[i].z ?? -pts[i].y;
      const { mx, my } = projectFn(px, pz);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.closePath();
    if (Array.isArray(holes)) {
      for (const hole of holes) {
        if (!hole || hole.length < 3) continue;
        for (let i = 0; i < hole.length; i++) {
          const px = hole[i].x;
          const pz = hole[i].z ?? -hole[i].y;
          const { mx, my } = projectFn(px, pz);
          if (i === 0) ctx.moveTo(mx, my);
          else ctx.lineTo(mx, my);
        }
        ctx.closePath();
      }
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill('evenodd');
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
    const { scale, ox, oy, bounds } = getStaticTransform(w, h);
    const projectStatic = (wx, wz) => ({
      mx: ox + (wx - bounds.minX) * scale,
      my: oy + (wz - bounds.minZ) * scale,
    });

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1.5;
    for (let gx = 80; gx < w; gx += 80) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (let gy = 80; gy < h; gy += 80) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    for (const water of campusData.waters) {
      drawPoly(ctx, water.outer, water.holes, projectStatic, 'rgba(14, 116, 144, 0.62)', 'rgba(56, 189, 248, 0.5)', 2);
    }
    for (const green of campusData.greens) {
      const isTurf = /^turf$/i.test((green.name || '').trim());
      drawPoly(
        ctx,
        green.outer,
        green.holes,
        projectStatic,
        isTurf ? 'rgba(22, 163, 74, 0.78)' : 'rgba(21, 128, 61, 0.36)',
        isTurf ? '#86efac' : null,
        2
      );
    }
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6.2;
    for (const road of campusData.roads) {
      if (!road || road.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < road.length; i++) {
        const { mx, my } = projectStatic(road[i].x, road[i].z);
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      }
      ctx.stroke();
    }
    for (const b of campusData.buildings) {
      const isPoly = /polytechnic|i\.?t\.?\s*centre/i.test(b.name || '');
      drawPoly(
        ctx,
        b.outer,
        b.holes,
        projectStatic,
        isPoly ? 'rgba(251, 191, 36, 0.52)' : 'rgba(71, 85, 105, 0.88)',
        isPoly ? '#fde68a' : 'rgba(148, 163, 184, 0.55)',
        2
      );
    }
  }

  function recomputeRoute(force = false) {
    if (!waypoint) {
      routePoints = [];
      routeLengthMeters = 0;
      routeUnreachable = false;
      lastRouteOrigin = null;
      return;
    }
    const pose = getPlayerPose?.();
    if (!pose) return;
    if (
      !force &&
      lastRouteOrigin &&
      Math.hypot(pose.x - lastRouteOrigin.x, pose.z - lastRouteOrigin.z) < 2.6 &&
      routePoints.length >= 2
    ) {
      // Continuously anchor start vertex to live player position without re-running A*
      routePoints[0] = { x: pose.x, z: pose.z };
      return;
    }

    lastRouteOrigin = { x: pose.x, z: pose.z };
    if (pathfinder?.findPath) {
      const res = pathfinder.findPath(pose.x, pose.z, waypoint.x, waypoint.z);
      routePoints = Array.isArray(res?.points) && res.points.length >= 2
        ? res.points.map((p) => ({ x: p.x, z: p.z }))
        : [{ x: pose.x, z: pose.z }, { x: waypoint.x, z: waypoint.z }];
      routeLengthMeters = Number.isFinite(res?.lengthMeters)
        ? res.lengthMeters
        : Math.hypot(waypoint.x - pose.x, waypoint.z - pose.z);
      routeUnreachable = Boolean(res?.unreachable);
    } else {
      routePoints = [{ x: pose.x, z: pose.z }, { x: waypoint.x, z: waypoint.z }];
      routeLengthMeters = Math.hypot(waypoint.x - pose.x, waypoint.z - pose.z);
      routeUnreachable = false;
    }
    onRouteUpdate?.(routePoints, routeLengthMeters);
  }

  function syncWaypointUI() {
    if (clearWpBtnEl) clearWpBtnEl.disabled = !waypoint;
    if (wpStatusEl) {
      if (!waypoint) {
        wpStatusEl.textContent = 'Click map to mark a smart route';
      } else {
        const dist = Math.round(routeLengthMeters || 0);
        const suffix = routeUnreachable ? ' (nearest path)' : '';
        wpStatusEl.textContent = `🎯 ${waypoint.label} · ${dist} m${suffix}`;
      }
    }
  }

  function setWaypoint(wp, notify = true) {
    waypoint = wp
      ? { x: wp.x, z: wp.z, label: wp.label || `(${Math.round(wp.x)}, ${Math.round(wp.z)})` }
      : null;
    recomputeRoute(true);
    syncWaypointUI();
    if (notify) {
      onWaypointChange?.(
        waypoint ? { ...waypoint, path: routePoints, lengthMeters: routeLengthMeters } : null
      );
    }
  }

  function renderPinsList() {
    if (!pinsListEl) return;
    pinsListEl.innerHTML = '';
    for (const pin of campusData.pins) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-pin-btn';
      btn.setAttribute('role', 'menuitem');
      btn.innerHTML = `<span>${pin.icon || '📍'}</span><span>${pin.label}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audio?.playClick?.();
        const ok = onFastTravel?.(pin);
        setFastTravelMenuOpen(false);
        if (ok !== false) close();
      });
      pinsListEl.appendChild(btn);
    }
  }

  /**
   * Renders an animated glittery glowing path + sparkles along a multi-point 2D polyline.
   */
  function drawGlitteryPolyline(ctx, pts, isRadar = false) {
    if (!pts || pts.length < 2) return;
    const t = performance.now() * 0.001;

    const cum = [0];
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      cum.push(totalLen);
    }
    if (totalLen < 3) return;

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer soft golden/cyan glow ribbon
    tracePath();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.34)';
    ctx.lineWidth = isRadar ? 5.5 : 8.5;
    ctx.stroke();

    // Crisp marching dash core
    tracePath();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = isRadar ? 2.1 : 3.2;
    ctx.setLineDash(isRadar ? [5, 5] : [9, 8]);
    ctx.lineDashOffset = -t * 36;
    ctx.stroke();
    ctx.setLineDash([]);

    // Small turn arrows along longer full-map routes so direction reads instantly
    if (!isRadar && totalLen > 45) {
      const arrowSpacing = 54;
      for (let dist = 28; dist < totalLen - 18; dist += arrowSpacing) {
        let segIdx = 0;
        while (segIdx < cum.length - 2 && cum[segIdx + 1] < dist) segIdx++;
        const segLen = Math.max(1e-4, cum[segIdx + 1] - cum[segIdx]);
        const frac = (dist - cum[segIdx]) / segLen;
        const a = pts[segIdx];
        const b = pts[segIdx + 1];
        const px = a.x + (b.x - a.x) * frac;
        const py = a.y + (b.y - a.y) * frac;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(4.5, 0);
        ctx.lineTo(-3.2, -3.4);
        ctx.lineTo(-1.8, 0);
        ctx.lineTo(-3.2, 3.4);
        ctx.closePath();
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.restore();
      }
    }

    // Travelling sparkle stars distributed evenly by cumulative arc length
    const sparkleCount = Math.max(3, Math.min(isRadar ? 10 : 20, Math.floor(totalLen / (isRadar ? 18 : 26))));
    for (let i = 0; i < sparkleCount; i++) {
      const phase = ((i / sparkleCount) + t * 0.35) % 1;
      const targetD = phase * totalLen;
      let segIdx = 0;
      while (segIdx < cum.length - 2 && cum[segIdx + 1] < targetD) segIdx++;
      const segLen = Math.max(1e-4, cum[segIdx + 1] - cum[segIdx]);
      const frac = (targetD - cum[segIdx]) / segLen;
      const sx = pts[segIdx].x + (pts[segIdx + 1].x - pts[segIdx].x) * frac;
      const sy = pts[segIdx].y + (pts[segIdx + 1].y - pts[segIdx].y) * frac;
      const tw = 0.45 + 0.55 * Math.sin(t * 9 + i * 2.1);
      const r = (isRadar ? 1.8 : 2.9) * (0.6 + tw * 0.65);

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
    ctx.arc(mx, my, (isRadar ? 6 : 10) + pulse * (isRadar ? 3.5 : 5.5), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(254, 240, 138, ${0.4 + pulse * 0.55})`;
    ctx.lineWidth = isRadar ? 1.8 : 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(mx, my, isRadar ? 4 : 6.2, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (!isRadar && label) {
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.94)';
      ctx.strokeText(`🎯 ${label}`, mx, my - 14);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(`🎯 ${label}`, mx, my - 14);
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

  // --- Full Interactive Open-World Map (N key) ---
  function drawFullMap() {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    const w = mapCssW;
    const h = mapCssH;

    ctx.save();
    ctx.setTransform(mapDpr, 0, 0, mapDpr, 0, 0);

    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Dynamic world-locked grid (zooms naturally with the map!)
    const { scale } = getFullMapTransform();
    const gridStepM = mapZoom >= 2.6 ? 20 : 40;
    const tl = fullMapToWorld(0, 0);
    const br = fullMapToWorld(w, h);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    const gxStart = Math.floor(tl.x / gridStepM) * gridStepM;
    for (let gx = gxStart; gx <= br.x; gx += gridStepM) {
      const sx = worldToFullMap(gx, 0).mx;
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
    }
    const gzStart = Math.floor(tl.z / gridStepM) * gridStepM;
    for (let gz = gzStart; gz <= br.z; gz += gridStepM) {
      const sy = worldToFullMap(0, gz).my;
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
    }

    // Vector-crisp geometry layers (razor-sharp up to 5x zoom!)
    for (const water of campusData.waters) {
      drawPoly(ctx, water.outer, water.holes, worldToFullMap, 'rgba(14, 116, 144, 0.62)', 'rgba(56, 189, 248, 0.45)', 1.2);
    }
    for (const green of campusData.greens) {
      const isTurf = /^turf$/i.test((green.name || '').trim());
      drawPoly(
        ctx,
        green.outer,
        green.holes,
        worldToFullMap,
        isTurf ? 'rgba(22, 163, 74, 0.78)' : 'rgba(21, 128, 61, 0.36)',
        isTurf ? '#86efac' : null,
        1.4
      );
    }

    ctx.strokeStyle = 'rgba(203, 213, 225, 0.6)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.4, Math.min(11, scale * 2.1));
    for (const road of campusData.roads) {
      if (!road || road.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < road.length; i++) {
        const { mx, my } = worldToFullMap(road[i].x, road[i].z);
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      }
      ctx.stroke();
    }

    for (const b of campusData.buildings) {
      const isPoly = /polytechnic|i\.?t\.?\s*centre/i.test(b.name || '');
      drawPoly(
        ctx,
        b.outer,
        b.holes,
        worldToFullMap,
        isPoly ? 'rgba(251, 191, 36, 0.54)' : 'rgba(71, 85, 105, 0.9)',
        isPoly ? '#fde68a' : 'rgba(148, 163, 184, 0.55)',
        1.15
      );
    }

    // Quest beacons
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.006);
    for (const qm of getQuestMarkers?.() || []) {
      const { mx, my } = worldToFullMap(qm.x, qm.z);
      ctx.beginPath();
      ctx.arc(mx, my, 9 + pulse * 5, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.42 + pulse * 0.55})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Landmark pins (skip duplicate label if active waypoint is snapped to this exact pin!)
    for (const pin of campusData.pins) {
      const { mx, my } = worldToFullMap(pin.x, pin.z);
      ctx.beginPath();
      ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = pin.color || '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      const wpSnappedToPin =
        waypoint &&
        waypoint.label === pin.label &&
        Math.hypot(waypoint.x - pin.x, waypoint.z - pin.z) < 2.5;
      if (wpSnappedToPin) continue;

      const offsets = {
        gate1: { dx: -8, dy: -10, align: 'right' },
        polytechnic: { dx: -4, dy: -11, align: 'center' },
        turf: { dx: 9, dy: -10, align: 'left' },
        stationery: { dx: -10, dy: 14, align: 'right' },
        canteen: { dx: 0, dy: -11, align: 'center' },
        creekside: { dx: 10, dy: 14, align: 'left' },
        cafe: { dx: 0, dy: 16, align: 'center' },
      };
      const off = offsets[pin.id] || { dx: 0, dy: -10, align: 'center' };
      ctx.font = 'bold 11.5px system-ui, sans-serif';
      ctx.textAlign = off.align;
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
      ctx.strokeText(pin.label, mx + off.dx, my + off.dy);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(pin.label, mx + off.dx, my + off.dy);
    }

    // Smart obstacle-avoiding glittery route
    const pose = getPlayerPose?.();
    if (waypoint && pose) {
      recomputeRoute(false);
      const projected = routePoints.map((p) => {
        const pt = worldToFullMap(p.x, p.z);
        return { x: pt.mx, y: pt.my };
      });
      drawGlitteryPolyline(ctx, projected, false);
      const pTarget = worldToFullMap(waypoint.x, waypoint.z);
      drawWaypointMarker(ctx, pTarget.mx, pTarget.my, waypoint.label, false);
    }

    // Glowing mini-game circle lobbies on the expanded map
    const lobbyPulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.005);
    for (const lb of getGameLobbies?.() || []) {
      const { mx, my } = worldToFullMap(lb.x, lb.z);
      const col = lb.color || '#fb923c';
      ctx.save();
      ctx.beginPath();
      ctx.arc(mx, my, 10 + lobbyPulse * 6, 0, Math.PI * 2);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.4 + lobbyPulse * 0.5;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(mx, my, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lb.icon || '🎮', mx, my + 4);
      ctx.font = 'bold 9.5px system-ui, sans-serif';
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = 'rgba(2,6,23,0.92)';
      ctx.lineWidth = 3;
      const shortTag = lb.id === 'hs' ? 'Hide & Seek' : 'Football';
      const labelY = lb.id === 'hs' ? my + 20 : my - 13;
      ctx.strokeText(shortTag, mx, labelY);
      ctx.fillText(shortTag, mx, labelY);
      ctx.restore();
    }

    // Online friends (hidden during Hide & Seek so seekers cannot cheat!)
    const hideOthers = Boolean(shouldHideOtherPlayers?.());
    const remotes = hideOthers ? null : getRemotePlayers?.();
    if (remotes) {
      for (const rp of remotes.values()) {
        const { mx, my } = worldToFullMap(rp.avatar.position.x, rp.avatar.position.z);
        ctx.beginPath();
        ctx.arc(mx, my, 5.4, 0, Math.PI * 2);
        ctx.fillStyle = rp.shirtColor || '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '10.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(rp.name, mx, my + 15);
      }
    }
    if (hideOthers) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(mapCssW * 0.5 - 122, 10, 244, 24);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1;
      ctx.strokeRect(mapCssW * 0.5 - 122, 10, 244, 24);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🕵️ Players hidden during Hide & Seek', mapCssW * 0.5, 26);
    }

    // Local player arrow
    if (pose) {
      const { mx, my } = worldToFullMap(pose.x, pose.z);
      drawPlayerArrow(ctx, mx, my, pose.yaw, 8.2);
    }

    // North compass badge in top-left corner inside the map viewport
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(10, 10, 42, 24);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, 42, 24);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N ↑', 31, 26);

    ctx.restore();
    syncWaypointUI();
  }

  // --- Zoomed Player-Centered Corner Radar (#miniRadar, fixed box size) ---
  function drawZoomedRadar() {
    if (!radarCanvasEl || !staticCanvas) return;
    const ctx = radarCanvasEl.getContext('2d');
    const w = radarCanvasEl.width;
    const h = radarCanvasEl.height;
    const pose = getPlayerPose?.() || { x: 0, z: 0, yaw: 0 };

    const { scale: staticScale, ox: staticOx, oy: staticOy } = getStaticTransform(STATIC_W, STATIC_H);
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

    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('N ↑', w - 6, 12);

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

    // Highlighted glowing mini-game lobby circles on corner radar
    for (const lb of getGameLobbies?.() || []) {
      const { rx, ry } = worldToRadar(lb.x, lb.z);
      if (rx < -14 || rx > w + 14 || ry < -14 || ry > h + 14) continue;
      const col = lb.color || '#fb923c';
      ctx.save();
      ctx.beginPath();
      ctx.arc(rx, ry, 6.2 + pulse * 3.8, 0, Math.PI * 2);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.48 + pulse * 0.48;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx, ry, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.42;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lb.icon || '🎮', rx, ry + 3);
      ctx.restore();
    }

    const pSelf = worldToRadar(pose.x, pose.z);

    if (waypoint) {
      recomputeRoute(false);
      const pts = routePoints.map((p) => {
        const rp = worldToRadar(p.x, p.z);
        return { x: rp.rx, y: rp.ry };
      });
      ctx.save();
      ctx.beginPath();
      ctx.rect(2, 2, w - 4, h - 4);
      ctx.clip();
      drawGlitteryPolyline(ctx, pts, true);
      ctx.restore();

      const pTarget = worldToRadar(waypoint.x, waypoint.z);
      const clampedX = Math.max(8, Math.min(w - 8, pTarget.rx));
      const clampedY = Math.max(8, Math.min(h - 8, pTarget.ry));
      if (pTarget.rx === clampedX && pTarget.ry === clampedY) {
        drawWaypointMarker(ctx, pTarget.rx, pTarget.ry, '', true);
      } else {
        ctx.beginPath();
        ctx.arc(clampedX, clampedY, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#facc15';
        ctx.fill();
      }
      const dist = Math.round(routeLengthMeters || Math.hypot(waypoint.x - pose.x, waypoint.z - pose.z));
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 9.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(2,6,23,0.9)';
      ctx.lineWidth = 2.6;
      ctx.strokeText(`${dist}m`, 6, 12);
      ctx.fillText(`${dist}m`, 6, 12);
    }

    const hideOthers = Boolean(shouldHideOtherPlayers?.());
    const remotes = hideOthers ? null : getRemotePlayers?.();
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
    if (hideOthers) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      ctx.fillRect(4, h - 18, 56, 14);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 8.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('🕵 Hidden', 8, h - 8);
    }

    drawPlayerArrow(ctx, pSelf.rx, pSelf.ry, pose.yaw, 5.2);
  }

  function open() {
    if (!modalEl) return;
    isOpen = true;
    setFastTravelMenuOpen(false);
    modalEl.classList.add('visible');
    modalEl.setAttribute('aria-hidden', 'false');
    audio?.playClick?.();
    renderPinsList();
    syncCanvasResolution();
    // Gently keep previous zoom, or center initially around full campus
    if (mapZoom <= 1.001) resetView();
    recomputeRoute(true);
    syncWaypointUI();
    updateZoomUI();
    drawFullMap();
    onModalVisibilityChange?.(true);
  }

  function close() {
    if (!modalEl) return;
    isOpen = false;
    setFastTravelMenuOpen(false);
    activePointerId = null;
    canvasEl?.classList.remove('is-dragging');
    modalEl.classList.remove('visible');
    modalEl.setAttribute('aria-hidden', 'true');
    onModalVisibilityChange?.(false);
  }

  function toggle() {
    if (isOpen) close();
    else open();
  }

  function placeWaypointAtScreenPoint(screenX, screenY) {
    let snapPin = null;
    let bestDist = 18;
    for (const pin of campusData.pins) {
      const { mx, my } = worldToFullMap(pin.x, pin.z);
      const d = Math.hypot(mx - screenX, my - screenY);
      if (d < bestDist) {
        bestDist = d;
        snapPin = pin;
      }
    }
    if (snapPin) {
      setWaypoint({ x: snapPin.x, z: snapPin.z, label: snapPin.label });
    } else {
      const worldPt = fullMapToWorld(screenX, screenY);
      setWaypoint({
        x: worldPt.x,
        z: worldPt.z,
        label: `Pin (${Math.round(worldPt.x)}, ${Math.round(worldPt.z)})`,
      });
    }
    audio?.playClick?.();
    drawFullMap();
  }

  // --- Interactive Zoom (scroll wheel) & Drag-to-Pan ---
  canvasEl?.addEventListener(
    'wheel',
    (e) => {
      if (!isOpen) return;
      e.preventDefault();
      const rect = canvasEl.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      setZoomAtPoint(mapZoom * factor, sx, sy);
    },
    { passive: false }
  );

  canvasEl?.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    setFastTravelMenuOpen(false);
    activePointerId = e.pointerId;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragMovedDist = 0;
    dragOriginCenterX = viewCenterX;
    dragOriginCenterZ = viewCenterZ;
    canvasEl.setPointerCapture?.(e.pointerId);
    canvasEl.classList.add('is-dragging');
  });

  canvasEl?.addEventListener('pointermove', (e) => {
    if (activePointerId !== e.pointerId) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    dragMovedDist = Math.max(dragMovedDist, Math.hypot(dx, dy));
    if (dragMovedDist >= 4) {
      const { scale } = getFullMapTransform();
      viewCenterX = dragOriginCenterX - dx / scale;
      viewCenterZ = dragOriginCenterZ - dy / scale;
      clampViewCenter();
      drawFullMap();
    }
  });

  function finishPointer(e) {
    if (activePointerId !== e.pointerId) return;
    activePointerId = null;
    canvasEl?.releasePointerCapture?.(e.pointerId);
    canvasEl?.classList.remove('is-dragging');
    // Treat as waypoint placement click only if user didn't drag-pan
    if (dragMovedDist < 6) {
      const rect = canvasEl.getBoundingClientRect();
      placeWaypointAtScreenPoint(e.clientX - rect.left, e.clientY - rect.top);
    }
  }

  canvasEl?.addEventListener('pointerup', finishPointer);
  canvasEl?.addEventListener('pointercancel', (e) => {
    if (activePointerId === e.pointerId) {
      activePointerId = null;
      canvasEl?.classList.remove('is-dragging');
    }
  });

  canvasEl?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    setWaypoint(null);
    audio?.playClick?.();
    drawFullMap();
  });

  fastTravelBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    audio?.playClick?.();
    setFastTravelMenuOpen(!ftMenuOpen);
  });

  modalEl?.addEventListener('click', (e) => {
    if (ftMenuOpen && !fastTravelMenuEl?.contains(e.target) && e.target !== fastTravelBtnEl) {
      setFastTravelMenuOpen(false);
    }
  });

  zoomInBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    audio?.playClick?.();
    setZoomAtPoint(mapZoom * 1.35);
  });
  zoomOutBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    audio?.playClick?.();
    setZoomAtPoint(mapZoom / 1.35);
  });
  zoomResetBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    audio?.playClick?.();
    resetView();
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

  if (typeof ResizeObserver !== 'undefined' && stageEl) {
    const ro = new ResizeObserver(() => {
      if (!isOpen) return;
      syncCanvasResolution();
      drawFullMap();
    });
    ro.observe(stageEl);
  }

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
      resetView();
      bakeStaticLayer();
      renderPinsList();
      syncWaypointUI();
      drawZoomedRadar();
      if (isOpen) {
        syncCanvasResolution();
        drawFullMap();
      }
    },
    setPathfinder(pf) {
      pathfinder = pf;
      if (waypoint) {
        recomputeRoute(true);
        syncWaypointUI();
        onRouteUpdate?.(routePoints, routeLengthMeters);
        if (isOpen) drawFullMap();
        drawZoomedRadar();
      }
    },
    update() {
      const now = performance.now();
      const minInterval = isOpen ? 50 : isMobile ? 140 : 100;
      if (now - lastDrawAt < minInterval) return;
      lastDrawAt = now;
      if (isOpen) drawFullMap();
      if (radarEl && !document.body.classList.contains('modal-open')) {
        drawZoomedRadar();
      }
    },
    handleEscape() {
      if (ftMenuOpen) {
        setFastTravelMenuOpen(false);
        return true;
      }
      if (isOpen) {
        close();
        return true;
      }
      return false;
    },
    getWaypoint: () => waypoint,
    getRoutePoints: () => routePoints,
    getRouteLength: () => routeLengthMeters,
    getZoom: () => mapZoom,
    clearWaypoint: (notify = true) => setWaypoint(null, notify),
    setWaypoint,
    open,
    close,
    toggle,
    isOpen: () => isOpen,
  };
}
