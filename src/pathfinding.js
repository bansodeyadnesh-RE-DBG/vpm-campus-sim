/**
 * Pure-JS obstacle-avoiding A* campus pathfinder (zero Three.js dependency).
 * Rasterizes solid buildings (respecting holes), water (keeping road bridges walkable),
 * compound walls, and ground-level collider wall segments onto a compact 2D grid,
 * then runs road-weighted 8-directional A* + line-of-sight string-pulling smoothing.
 */

const CELL_BLOCKED = 0;
const CELL_OPEN = 1;
const CELL_FOOTPATH = 2;
const CELL_ROAD = 3;

const COST_OPEN = 1.0;
const COST_FOOTPATH = 0.72;
const COST_ROAD = 0.58;

function pointInRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x;
    const zi = ring[i].z ?? -ring[i].y;
    const xj = ring[j].x;
    const zj = ring[j].z ?? -ring[j].y;
    const hit = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

function distPointToSeg(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function orient2d(ax, az, bx, bz, cx, cz) {
  return (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
}

function onSegment(ax, az, bx, bz, px, pz) {
  return (
    px <= Math.max(ax, bx) + 1e-6 &&
    px >= Math.min(ax, bx) - 1e-6 &&
    pz <= Math.max(az, bz) + 1e-6 &&
    pz >= Math.min(az, bz) - 1e-6
  );
}

function segmentsIntersect(ax, az, bx, bz, cx, cz, dx, dz) {
  const d1 = orient2d(cx, cz, dx, dz, ax, az);
  const d2 = orient2d(cx, cz, dx, dz, bx, bz);
  const d3 = orient2d(ax, az, bx, bz, cx, cz);
  const d4 = orient2d(ax, az, bx, bz, dx, dz);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  if (Math.abs(d1) < 1e-6 && onSegment(cx, cz, dx, dz, ax, az)) return true;
  if (Math.abs(d2) < 1e-6 && onSegment(cx, cz, dx, dz, bx, bz)) return true;
  if (Math.abs(d3) < 1e-6 && onSegment(ax, az, bx, bz, cx, cz)) return true;
  if (Math.abs(d4) < 1e-6 && onSegment(ax, az, bx, bz, dx, dz)) return true;
  return false;
}

function normalizeRing(ring) {
  if (!Array.isArray(ring)) return [];
  return ring.map((p) => ({ x: p.x, z: p.z ?? -p.y }));
}

function computePolyBounds(ring) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of ring) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { minX, maxX, minZ, maxZ };
}

class MinHeap {
  constructor() {
    this.indices = [];
    this.scores = [];
  }
  get size() {
    return this.indices.length;
  }
  push(idx, score) {
    const i = this.indices.length;
    this.indices.push(idx);
    this.scores.push(score);
    this._siftUp(i);
  }
  pop() {
    if (this.indices.length === 0) return -1;
    const top = this.indices[0];
    const lastIdx = this.indices.pop();
    const lastScore = this.scores.pop();
    if (this.indices.length > 0) {
      this.indices[0] = lastIdx;
      this.scores[0] = lastScore;
      this._siftDown(0);
    }
    return top;
  }
  _siftUp(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.scores[p] <= this.scores[i]) break;
      this._swap(i, p);
      i = p;
    }
  }
  _siftDown(i) {
    const n = this.indices.length;
    while (true) {
      let smallest = i;
      const l = (i << 1) + 1;
      const r = l + 1;
      if (l < n && this.scores[l] < this.scores[smallest]) smallest = l;
      if (r < n && this.scores[r] < this.scores[smallest]) smallest = r;
      if (smallest === i) break;
      this._swap(i, smallest);
      i = smallest;
    }
  }
  _swap(a, b) {
    const ti = this.indices[a];
    this.indices[a] = this.indices[b];
    this.indices[b] = ti;
    const ts = this.scores[a];
    this.scores[a] = this.scores[b];
    this.scores[b] = ts;
  }
}

export function createCampusPathfinder({
  bounds = { minX: -160, maxX: 210, minZ: -180, maxZ: 200 },
  buildings = [],
  hollowBuildingIds = ['way/354226632', 'way/1482007596'],
  waters = [],
  roads = [],
  wallSegments = [],
  colliders = [],
  cellSize = 2.0,
  buildingPad = 0.85,
  wallClearance = 0.65,
} = {}) {
  const minX = Math.floor(bounds.minX / cellSize) * cellSize;
  const maxX = Math.ceil(bounds.maxX / cellSize) * cellSize;
  const minZ = Math.floor(bounds.minZ / cellSize) * cellSize;
  const maxZ = Math.ceil(bounds.maxZ / cellSize) * cellSize;

  const cols = Math.max(8, Math.ceil((maxX - minX) / cellSize));
  const rows = Math.max(8, Math.ceil((maxZ - minZ) / cellSize));
  const total = cols * rows;
  const grid = new Uint8Array(total);
  grid.fill(CELL_OPEN);

  const cellToWorld = (c, r) => ({
    x: minX + (c + 0.5) * cellSize,
    z: minZ + (r + 0.5) * cellSize,
  });

  const worldToCell = (x, z) => ({
    c: Math.max(0, Math.min(cols - 1, Math.floor((x - minX) / cellSize))),
    r: Math.max(0, Math.min(rows - 1, Math.floor((z - minZ) / cellSize))),
  });

  // Collect exact hard-blocking ground-level wall segments for zero-leak crossing checks
  const blockingSegments = [];
  const segBuckets = new Map();
  const BUCKET_SIZE = 12.0;

  function addSegToBuckets(seg) {
    const idx = blockingSegments.length;
    blockingSegments.push(seg);
    const minBX = Math.floor((Math.min(seg.ax, seg.bx) - 1.5) / BUCKET_SIZE);
    const maxBX = Math.floor((Math.max(seg.ax, seg.bx) + 1.5) / BUCKET_SIZE);
    const minBZ = Math.floor((Math.min(seg.az, seg.bz) - 1.5) / BUCKET_SIZE);
    const maxBZ = Math.floor((Math.max(seg.az, seg.bz) + 1.5) / BUCKET_SIZE);
    for (let bx = minBX; bx <= maxBX; bx++) {
      for (let bz = minBZ; bz <= maxBZ; bz++) {
        const key = `${bx},${bz}`;
        let list = segBuckets.get(key);
        if (!list) {
          list = [];
          segBuckets.set(key, list);
        }
        list.push(idx);
      }
    }
  }

  function segmentHitsWall(ax, az, bx, bz, clearance = 0) {
    const minBX = Math.floor((Math.min(ax, bx) - clearance) / BUCKET_SIZE);
    const maxBX = Math.floor((Math.max(ax, bx) + clearance) / BUCKET_SIZE);
    const minBZ = Math.floor((Math.min(az, bz) - clearance) / BUCKET_SIZE);
    const maxBZ = Math.floor((Math.max(az, bz) + clearance) / BUCKET_SIZE);
    for (let xB = minBX; xB <= maxBX; xB++) {
      for (let zB = minBZ; zB <= maxBZ; zB++) {
        const list = segBuckets.get(`${xB},${zB}`);
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const s = blockingSegments[list[k]];
          if (segmentsIntersect(ax, az, bx, bz, s.ax, s.az, s.bx, s.bz)) return true;
          if (clearance > 0) {
            if (distPointToSeg(bx, bz, s.ax, s.az, s.bx, s.bz) < clearance) return true;
          }
        }
      }
    }
    return false;
  }

  // 1. Mark roads & footpaths first so bridges over water stay walkable
  const normalizedRoads = roads.map((r) => {
    const width = Number.isFinite(r.width) ? r.width : 5.0;
    return {
      ax: r.ax,
      az: r.az,
      bx: r.bx,
      bz: r.bz,
      width,
      halfWalk: Math.max(2.0, width * 0.5 + 1.4),
      isFootpath: Boolean(r.isFootpath),
    };
  });

  function isOnRoadBridge(x, z) {
    for (const r of normalizedRoads) {
      const pad = r.halfWalk + 1.2;
      if (
        x < Math.min(r.ax, r.bx) - pad ||
        x > Math.max(r.ax, r.bx) + pad ||
        z < Math.min(r.az, r.bz) - pad ||
        z > Math.max(r.az, r.bz) + pad
      ) continue;
      if (distPointToSeg(x, z, r.ax, r.az, r.bx, r.bz) <= pad) return true;
    }
    return false;
  }

  for (const r of normalizedRoads) {
    const pad = r.halfWalk;
    const c0 = Math.max(0, Math.floor((Math.min(r.ax, r.bx) - pad - minX) / cellSize));
    const c1 = Math.min(cols - 1, Math.ceil((Math.max(r.ax, r.bx) + pad - minX) / cellSize));
    const r0 = Math.max(0, Math.floor((Math.min(r.az, r.bz) - pad - minZ) / cellSize));
    const r1 = Math.min(rows - 1, Math.ceil((Math.max(r.az, r.bz) + pad - minZ) / cellSize));
    const val = r.isFootpath ? CELL_FOOTPATH : CELL_ROAD;
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        const idx = rr * cols + cc;
        if (grid[idx] >= val) continue;
        const p = cellToWorld(cc, rr);
        if (distPointToSeg(p.x, p.z, r.ax, r.az, r.bx, r.bz) <= pad) {
          grid[idx] = val;
        }
      }
    }
  }

  // 2. Block water polygons unless a road/footpath bridge spans across
  for (const w of waters) {
    const outer = normalizeRing(w.outer);
    if (outer.length < 3) continue;
    const holes = (w.holes || []).map(normalizeRing).filter((h) => h.length >= 3);
    const wb = Number.isFinite(w.minX) ? w : computePolyBounds(outer);
    const c0 = Math.max(0, Math.floor((wb.minX - minX) / cellSize));
    const c1 = Math.min(cols - 1, Math.ceil((wb.maxX - minX) / cellSize));
    const r0 = Math.max(0, Math.floor((wb.minZ - minZ) / cellSize));
    const r1 = Math.min(rows - 1, Math.ceil((wb.maxZ - minZ) / cellSize));
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        const p = cellToWorld(cc, rr);
        if (pointInRing(p.x, p.z, outer) && !holes.some((h) => pointInRing(p.x, p.z, h))) {
          if (!isOnRoadBridge(p.x, p.z)) {
            grid[rr * cols + cc] = CELL_BLOCKED;
          }
        }
      }
    }
  }

  // 3. Block solid buildings (respecting holes & skipping hollow/enterable landmarks whose walls come from colliders)
  const hollowSet = new Set(hollowBuildingIds);
  for (const b of buildings) {
    if (hollowSet.has(b.id) || /polytechnic/i.test(b.name || '')) continue;
    const outer = normalizeRing(b.outer);
    if (outer.length < 3) continue;
    const holes = (b.holes || []).map(normalizeRing).filter((h) => h.length >= 3);
    const bb = Number.isFinite(b.minX) ? b : computePolyBounds(outer);
    const c0 = Math.max(0, Math.floor((bb.minX - buildingPad - minX) / cellSize));
    const c1 = Math.min(cols - 1, Math.ceil((bb.maxX + buildingPad - minX) / cellSize));
    const r0 = Math.max(0, Math.floor((bb.minZ - buildingPad - minZ) / cellSize));
    const r1 = Math.min(rows - 1, Math.ceil((bb.maxZ + buildingPad - minZ) / cellSize));
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        const p = cellToWorld(cc, rr);
        let blocked = pointInRing(p.x, p.z, outer) && !holes.some((h) => pointInRing(p.x, p.z, h));
        if (!blocked && buildingPad > 0) {
          for (let i = 0; i < outer.length - 1; i++) {
            const a = outer[i];
            const bt = outer[i + 1];
            if (distPointToSeg(p.x, p.z, a.x, a.z, bt.x, bt.z) < buildingPad) {
              blocked = true;
              break;
            }
          }
          if (!blocked) {
            for (const hole of holes) {
              for (let i = 0; i < hole.length - 1; i++) {
                const a = hole[i];
                const bt = hole[i + 1];
                if (distPointToSeg(p.x, p.z, a.x, a.z, bt.x, bt.z) < buildingPad) {
                  blocked = true;
                  break;
                }
              }
              if (blocked) break;
            }
          }
        }
        if (blocked) {
          grid[rr * cols + cc] = CELL_BLOCKED;
        }
      }
    }
  }

  // 4. Register compound wall segments (never leak through perimeter walls!)
  function rasterizeWallSegment(ax, az, bx, bz, clearance) {
    const segLen = Math.hypot(bx - ax, bz - az);
    if (segLen < 0.25) return;
    addSegToBuckets({ ax, az, bx, bz });
    if (clearance <= 0) return;
    const c0 = Math.max(0, Math.floor((Math.min(ax, bx) - clearance - minX) / cellSize));
    const c1 = Math.min(cols - 1, Math.ceil((Math.max(ax, bx) + clearance - minX) / cellSize));
    const r0 = Math.max(0, Math.floor((Math.min(az, bz) - clearance - minZ) / cellSize));
    const r1 = Math.min(rows - 1, Math.ceil((Math.max(az, bz) + clearance - minZ) / cellSize));
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        const p = cellToWorld(cc, rr);
        if (distPointToSeg(p.x, p.z, ax, az, bx, bz) < clearance) {
          grid[rr * cols + cc] = CELL_BLOCKED;
        }
      }
    }
  }

  for (const w of wallSegments) {
    if (!Number.isFinite(w.ax) || !Number.isFinite(w.bx)) continue;
    rasterizeWallSegment(w.ax, w.az, w.bx, w.bz, wallClearance);
  }

  // 5. Register ground-level structural collider segments (hollow Polytechnic, Cafe, Canteen, gates)
  // Ignore tiny furniture edges (< 1.5m) so doorways & seating remain approachable.
  for (const col of colliders) {
    if (col.minY != null && col.minY >= 1.8) continue;
    if (col.maxY != null && col.maxY <= 0.25) continue;
    if (!Array.isArray(col.segments)) continue;
    for (const s of col.segments) {
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
      if (len < 1.5) continue;
      rasterizeWallSegment(s.ax, s.az, s.bx, s.bz, Math.min(wallClearance, 0.55));
    }
  }

  // 8-direction neighbor offsets (cardinals + diagonals)
  const DIRS = [
    [1, 0, 1.0, false],
    [-1, 0, 1.0, false],
    [0, 1, 1.0, false],
    [0, -1, 1.0, false],
    [1, 1, Math.SQRT2, true],
    [-1, 1, Math.SQRT2, true],
    [1, -1, Math.SQRT2, true],
    [-1, -1, Math.SQRT2, true],
  ];

  function isCellWalkable(c, r) {
    if (c < 0 || c >= cols || r < 0 || r >= rows) return false;
    return grid[r * cols + c] !== CELL_BLOCKED;
  }

  function findNearestWalkable(startC, startR, maxRadius = 16) {
    if (isCellWalkable(startC, startR)) return { c: startC, r: startR };
    let best = null;
    let bestDist = Infinity;
    for (let rad = 1; rad <= maxRadius; rad++) {
      for (let dc = -rad; dc <= rad; dc++) {
        for (const dr of [-rad, rad]) {
          const nc = startC + dc;
          const nr = startR + dr;
          if (!isCellWalkable(nc, nr)) continue;
          const d = dc * dc + dr * dr;
          if (d < bestDist) {
            bestDist = d;
            best = { c: nc, r: nr };
          }
        }
      }
      for (let dr = -rad + 1; dr <= rad - 1; dr++) {
        for (const dc of [-rad, rad]) {
          const nc = startC + dc;
          const nr = startR + dr;
          if (!isCellWalkable(nc, nr)) continue;
          const d = dc * dc + dr * dr;
          if (d < bestDist) {
            bestDist = d;
            best = { c: nc, r: nr };
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  function isSegmentClear(ax, az, bx, bz) {
    if (segmentHitsWall(ax, az, bx, bz, 0.35)) return false;
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / 0.85));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = ax + (bx - ax) * t;
      const sz = az + (bz - az) * t;
      const { c, r } = worldToCell(sx, sz);
      if (grid[r * cols + c] === CELL_BLOCKED) return false;
    }
    return true;
  }

  function smoothPath(rawPts) {
    if (rawPts.length <= 2) return rawPts;
    const out = [rawPts[0]];
    let cur = 0;
    while (cur < rawPts.length - 1) {
      let next = cur + 1;
      for (let probe = rawPts.length - 1; probe > cur + 1; probe--) {
        if (isSegmentClear(rawPts[cur].x, rawPts[cur].z, rawPts[probe].x, rawPts[probe].z)) {
          next = probe;
          break;
        }
      }
      out.push(rawPts[next]);
      cur = next;
    }
    return out;
  }

  function computeLength(pts) {
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    }
    return totalLen;
  }

  // Reusable typed arrays to keep GC zero during frequent player movement updates
  const gScore = new Float32Array(total);
  const cameFrom = new Int32Array(total);
  const closed = new Uint8Array(total);

  function findPath(startX, startZ, endX, endZ) {
    const startRaw = worldToCell(startX, startZ);
    const goalRaw = worldToCell(endX, endZ);
    const s = findNearestWalkable(startRaw.c, startRaw.r, 16);
    const g = findNearestWalkable(goalRaw.c, goalRaw.r, 18);
    if (!s || !g) {
      return {
        points: [
          { x: startX, z: startZ },
          { x: endX, z: endZ },
        ],
        lengthMeters: Math.hypot(endX - startX, endZ - startZ),
        unreachable: true,
      };
    }

    const startIdx = s.r * cols + s.c;
    const goalIdx = g.r * cols + g.c;
    if (startIdx === goalIdx) {
      const pts = [
        { x: startX, z: startZ },
        { x: endX, z: endZ },
      ];
      return { points: pts, lengthMeters: computeLength(pts), unreachable: false };
    }

    // Fast direct check if completely unobstructed & short
    if (
      Math.hypot(endX - startX, endZ - startZ) < 42 &&
      isSegmentClear(startX, startZ, endX, endZ)
    ) {
      const pts = [
        { x: startX, z: startZ },
        { x: endX, z: endZ },
      ];
      return { points: pts, lengthMeters: computeLength(pts), unreachable: false };
    }

    gScore.fill(Infinity);
    cameFrom.fill(-1);
    closed.fill(0);

    const open = new MinHeap();
    gScore[startIdx] = 0;
    const h0 = Math.hypot(g.c - s.c, g.r - s.r) * COST_ROAD;
    open.push(startIdx, h0);

    let found = false;
    let bestFallbackIdx = startIdx;
    let bestFallbackH = Math.hypot(g.c - s.c, g.r - s.r);

    while (open.size > 0) {
      const curIdx = open.pop();
      if (closed[curIdx]) continue;
      if (curIdx === goalIdx) {
        found = true;
        break;
      }
      closed[curIdx] = 1;

      const cc = curIdx % cols;
      const cr = (curIdx - cc) / cols;
      const curW = cellToWorld(cc, cr);
      const curDistG = Math.hypot(g.c - cc, g.r - cr);
      if (curDistG < bestFallbackH) {
        bestFallbackH = curDistG;
        bestFallbackIdx = curIdx;
      }

      for (let d = 0; d < 8; d++) {
        const [dc, dr, stepLen, isDiag] = DIRS[d];
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = nr * cols + nc;
        if (closed[nIdx] || grid[nIdx] === CELL_BLOCKED) continue;

        // Prevent diagonal corner cutting through solid walls/buildings
        if (isDiag) {
          if (grid[cr * cols + nc] === CELL_BLOCKED || grid[nr * cols + cc] === CELL_BLOCKED) {
            continue;
          }
        }

        const nextW = cellToWorld(nc, nr);
        if (segmentHitsWall(curW.x, curW.z, nextW.x, nextW.z, 0)) continue;

        const cellKind = grid[nIdx];
        const terrainMult =
          cellKind === CELL_ROAD
            ? COST_ROAD
            : cellKind === CELL_FOOTPATH
              ? COST_FOOTPATH
              : COST_OPEN;
        const tentative = gScore[curIdx] + stepLen * terrainMult;
        if (tentative < gScore[nIdx]) {
          cameFrom[nIdx] = curIdx;
          gScore[nIdx] = tentative;
          const h = Math.hypot(g.c - nc, g.r - nr) * COST_ROAD;
          open.push(nIdx, tentative + h);
        }
      }
    }

    const endIdx = found ? goalIdx : bestFallbackIdx;
    const rawPts = [];
    let cursor = endIdx;
    let guard = 0;
    while (cursor !== -1 && guard++ < total) {
      const cc = cursor % cols;
      const cr = (cursor - cc) / cols;
      rawPts.push(cellToWorld(cc, cr));
      if (cursor === startIdx) break;
      cursor = cameFrom[cursor];
    }
    rawPts.reverse();

    // Anchor start precisely to player position (and goal if reachable & clear)
    if (rawPts.length > 0) {
      rawPts[0] = { x: startX, z: startZ };
      const goalW = cellToWorld(g.c, g.r);
      if (found) {
        if (Math.hypot(endX - goalW.x, endZ - goalW.z) < cellSize * 2.2) {
          rawPts[rawPts.length - 1] = { x: endX, z: endZ };
        }
      }
    } else {
      rawPts.push({ x: startX, z: startZ }, { x: endX, z: endZ });
    }

    const points = smoothPath(rawPts);
    return {
      points,
      lengthMeters: computeLength(points),
      unreachable: !found,
    };
  }

  return {
    findPath,
    isPointWalkable(x, z) {
      const { c, r } = worldToCell(x, z);
      return grid[r * cols + c] !== CELL_BLOCKED;
    },
    getGridStats() {
      let blocked = 0;
      let road = 0;
      let footpath = 0;
      for (let i = 0; i < total; i++) {
        if (grid[i] === CELL_BLOCKED) blocked++;
        else if (grid[i] === CELL_ROAD) road++;
        else if (grid[i] === CELL_FOOTPATH) footpath++;
      }
      return {
        cols,
        rows,
        cellSize,
        blocked,
        road,
        footpath,
        open: total - blocked - road - footpath,
        segments: blockingSegments.length,
        bounds: { minX, maxX, minZ, maxZ },
      };
    },
  };
}
