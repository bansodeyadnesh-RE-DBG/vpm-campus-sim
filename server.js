import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { sanitizeAvatarConfig } from './src/avatarConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 3000;

const SHIRT_COLORS = [
  '#2563eb',
  '#16a34a',
  '#dc2626',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#475569',
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
};

const players = new Map();
const sockets = new Map();
const chatHistory = [];
const MAX_CHAT_HISTORY = 25;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 100;
let currentTimeIndex = 0;

// =========================================================================
// MULTIPLAYER MINI-GAMES: 1) Turf Football  &  2) Campus Hide & Seek
// =========================================================================
const DEFAULT_PITCH = {
  cx: -3.5,
  cz: 132.0,
  angle: 0,
  pitchLength: 52,
  pitchWidth: 32,
  goalWidth: 7.2,
};

const football = {
  phase: 'idle', // 'idle' | 'playing' | 'goal_pause' | 'ended'
  mode: 'match', // 'match' | 'penalty'
  pitch: { ...DEFAULT_PITCH },
  ball: { x: 0, y: 0.36, z: 0, vx: 0, vy: 0, vz: 0 },
  scoreBlue: 0,
  scoreRed: 0,
  timeLeft: 120,
  roundEndsAt: 0,
  pauseUntil: 0,
  players: new Map(), // id -> 'blue' | 'red' | 'spec'
  lobbyOrder: [], // ordered player ids in the Turf circle lobby
  hostId: null, // first player inside lobby becomes host
  lastKickerId: null,
  kickGraceUntil: 0,
  penalty: {
    round: 1,
    maxRounds: 3,
    turn: 'blue', // team currently shooting
    shooterId: null,
    keeperId: null,
    shotsTakenBlue: 0,
    shotsTakenRed: 0,
    shotClockEndsAt: 0,
    orderIdxBlue: 0,
    orderIdxRed: 0,
  },
  intervalId: null,
  lastTickAt: 0,
};

const hideSeek = {
  phase: 'idle', // 'idle' | 'hiding' | 'seeking' | 'ended'
  phaseEndsAt: 0,
  participants: new Set(),
  lobbyOrder: [], // ordered player ids in the Hide & Seek circle lobby
  hostId: null, // first player inside lobby becomes host
  seekerIds: new Set(),
  caughtIds: new Set(),
  winner: null, // 'seekers' | 'hiders' | null
  timerId: null,
};

function toPitchLocal(x, z) {
  const dx = x - football.pitch.cx;
  const dz = z - football.pitch.cz;
  const c = Math.cos(football.pitch.angle);
  const s = Math.sin(football.pitch.angle);
  // Inverse of Three.js rotation.y = -angle (matches markings group in main.js)
  return { lx: dx * c + dz * s, lz: -dx * s + dz * c };
}

function fromPitchLocal(lx, lz) {
  const c = Math.cos(football.pitch.angle);
  const s = Math.sin(football.pitch.angle);
  return {
    x: football.pitch.cx + lx * c - lz * s,
    z: football.pitch.cz + lx * s + lz * c,
  };
}

function resetFootballBall(lx = 0, lz = 0) {
  const wp = fromPitchLocal(lx, lz);
  football.ball.x = wp.x;
  football.ball.y = 0.36;
  football.ball.z = wp.z;
  football.ball.vx = 0;
  football.ball.vy = 0;
  football.ball.vz = 0;
  football.lastKickerId = null;
}

function getTeamIds(team) {
  const ids = [];
  for (const [id, t] of football.players.entries()) {
    if (t === team && players.has(id)) ids.push(id);
  }
  return ids;
}

function pickPenaltyTurn() {
  const blueIds = getTeamIds('blue');
  const redIds = getTeamIds('red');
  const shootTeam = football.penalty.turn;
  const attackers = shootTeam === 'blue' ? blueIds : redIds;
  const defenders = shootTeam === 'blue' ? redIds : blueIds;

  if (shootTeam === 'blue') {
    football.penalty.shooterId = attackers.length ? attackers[football.penalty.orderIdxBlue++ % attackers.length] : null;
    football.penalty.keeperId = defenders.length ? defenders[football.penalty.orderIdxRed % defenders.length] : null;
  } else {
    football.penalty.shooterId = attackers.length ? attackers[football.penalty.orderIdxRed++ % attackers.length] : null;
    football.penalty.keeperId = defenders.length ? defenders[football.penalty.orderIdxBlue % defenders.length] : null;
  }
  const dir = shootTeam === 'blue' ? 1 : -1;
  const spotX = dir * Math.max(8, football.pitch.pitchLength / 2 - 9.5);
  resetFootballBall(spotX, 0);
  football.penalty.shotClockEndsAt = Date.now() + 18000;
}

function syncLobbyHost(game) {
  game.lobbyOrder = game.lobbyOrder.filter((pid) => players.has(pid));
  game.hostId = game.lobbyOrder[0] || null;
}

function joinLobby(game, id) {
  if (!game.lobbyOrder.includes(id)) game.lobbyOrder.push(id);
  syncLobbyHost(game);
}

function leaveLobby(game, id) {
  game.lobbyOrder = game.lobbyOrder.filter((pid) => pid !== id);
  syncLobbyHost(game);
}

function buildFootballSnapshot() {
  syncLobbyHost(football);
  const teams = {};
  for (const [id, team] of football.players.entries()) {
    if (players.has(id)) teams[id] = team;
  }
  return {
    type: 'fb_state',
    phase: football.phase,
    mode: football.mode,
    hostId: football.hostId,
    lobbyIds: [...football.lobbyOrder],
    ball: {
      x: Number(football.ball.x.toFixed(2)),
      y: Number(football.ball.y.toFixed(2)),
      z: Number(football.ball.z.toFixed(2)),
      vx: Number(football.ball.vx.toFixed(2)),
      vz: Number(football.ball.vz.toFixed(2)),
    },
    scoreBlue: football.scoreBlue,
    scoreRed: football.scoreRed,
    timeLeft: Math.max(0, Math.ceil(football.timeLeft)),
    teams,
    penalty: {
      round: football.penalty.round,
      maxRounds: football.penalty.maxRounds,
      turn: football.penalty.turn,
      shooterId: football.penalty.shooterId,
      keeperId: football.penalty.keeperId,
      shotsTakenBlue: football.penalty.shotsTakenBlue,
      shotsTakenRed: football.penalty.shotsTakenRed,
    },
  };
}

function broadcastFootballState() {
  broadcast(buildFootballSnapshot());
}

function stopFootballLoop() {
  if (football.intervalId) {
    clearInterval(football.intervalId);
    football.intervalId = null;
  }
}

function finishFootballMatch(reason = 'time') {
  football.phase = 'ended';
  stopFootballLoop();
  const winner =
    football.scoreBlue > football.scoreRed
      ? 'blue'
      : football.scoreRed > football.scoreBlue
        ? 'red'
        : 'draw';
  broadcast({
    type: 'fb_event',
    event: 'ended',
    winner,
    scoreBlue: football.scoreBlue,
    scoreRed: football.scoreRed,
    reason,
  });
  broadcastFootballState();
  setTimeout(() => {
    if (football.phase === 'ended') {
      football.phase = 'idle';
      resetFootballBall(0, 0);
      broadcastFootballState();
    }
  }, 6000);
}

function advancePenaltyAfterShot(scored) {
  if (football.penalty.turn === 'blue') {
    football.penalty.shotsTakenBlue += 1;
    football.penalty.turn = 'red';
  } else {
    football.penalty.shotsTakenRed += 1;
    football.penalty.turn = 'blue';
    football.penalty.round += 1;
  }
  const doneBase =
    football.penalty.shotsTakenBlue >= football.penalty.maxRounds &&
    football.penalty.shotsTakenRed >= football.penalty.maxRounds;
  const balanced = football.penalty.shotsTakenBlue === football.penalty.shotsTakenRed;

  if (doneBase && balanced && football.scoreBlue !== football.scoreRed) {
    finishFootballMatch('penalty');
    return;
  }
  football.phase = 'goal_pause';
  football.pauseUntil = Date.now() + (scored ? 2200 : 1600);
  broadcastFootballState();
}

function startFootballLoop() {
  stopFootballLoop();
  football.lastTickAt = Date.now();
  football.intervalId = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.12, (now - football.lastTickAt) / 1000);
    football.lastTickAt = now;

    if (football.phase === 'idle' || football.phase === 'ended') {
      stopFootballLoop();
      return;
    }

    if (football.phase === 'goal_pause') {
      if (now >= football.pauseUntil) {
        football.phase = 'playing';
        if (football.mode === 'penalty') {
          pickPenaltyTurn();
        } else {
          resetFootballBall(0, 0);
        }
        broadcastFootballState();
      }
      return;
    }

    // Match timer countdown
    if (football.mode === 'match') {
      football.timeLeft = Math.max(0, (football.roundEndsAt - now) / 1000);
      if (football.timeLeft <= 0) {
        finishFootballMatch('time');
        return;
      }
    } else if (now >= football.penalty.shotClockEndsAt) {
      broadcast({ type: 'fb_event', event: 'miss', team: football.penalty.turn });
      advancePenaltyAfterShot(false);
      return;
    }

    // Authoritative light dribble push when players walk/sprint into the ball
    const ball = football.ball;
    for (const [id, p] of players.entries()) {
      if (!football.players.has(id) || football.players.get(id) === 'spec') continue;
      if (id === football.lastKickerId && now < football.kickGraceUntil) continue;
      if (p.y > 1.8) continue;
      const dx = ball.x - p.x;
      const dz = ball.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.1 && dist > 0.01 && ball.y < 1.25) {
        const push = p.isSprinting ? 7.8 : p.isMoving ? 4.8 : 2.2;
        const nx = dx / dist;
        const nz = dz / dist;
        ball.vx = ball.vx * 0.45 + nx * push;
        ball.vz = ball.vz * 0.45 + nz * push;
        football.lastKickerId = id;
      }
    }

    // Ball physics integration
    ball.vy -= 18.0 * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;

    if (ball.y <= 0.36) {
      ball.y = 0.36;
      if (Math.abs(ball.vy) > 1.4) {
        ball.vy = -ball.vy * 0.56;
      } else {
        ball.vy = 0;
      }
      const friction = Math.pow(0.58, dt);
      ball.vx *= friction;
      ball.vz *= friction;
    } else {
      const drag = Math.pow(0.86, dt);
      ball.vx *= drag;
      ball.vz *= drag;
    }

    // Pitch bounds & goal detection
    const { lx, lz } = toPitchLocal(ball.x, ball.z);
    const halfL = football.pitch.pitchLength / 2;
    const halfW = football.pitch.pitchWidth / 2;
    const halfG = football.pitch.goalWidth / 2;
    const inGoalMouth = Math.abs(lz) < halfG - 0.1 && ball.y < 2.3;

    let scoredTeam = null;
    if (lx > halfL - 0.2 && inGoalMouth) {
      scoredTeam = 'blue'; // Blue attacks +X end
    } else if (lx < -halfL + 0.2 && inGoalMouth) {
      scoredTeam = 'red'; // Red attacks -X end
    }

    if (scoredTeam) {
      if (scoredTeam === 'blue') football.scoreBlue += 1;
      else football.scoreRed += 1;
      const scorer = football.lastKickerId ? players.get(football.lastKickerId) : null;
      broadcast({
        type: 'fb_event',
        event: 'goal',
        team: scoredTeam,
        scorer: scorer?.name || '',
        scoreBlue: football.scoreBlue,
        scoreRed: football.scoreRed,
      });
      if (football.mode === 'penalty') {
        advancePenaltyAfterShot(true);
      } else {
        football.phase = 'goal_pause';
        football.pauseUntil = now + 2200;
        broadcastFootballState();
      }
      return;
    }

    // Rebound off perimeter walls if not inside goal mouth
    let clamped = false;
    let nlx = lx;
    let nlz = lz;
    const c = Math.cos(football.pitch.angle);
    const s = Math.sin(football.pitch.angle);
    let lvX = ball.vx * c + ball.vz * s;
    let lvZ = -ball.vx * s + ball.vz * c;

    if (nlx > halfL - 0.36) {
      nlx = halfL - 0.36;
      lvX = -Math.abs(lvX) * 0.65;
      clamped = true;
    } else if (nlx < -halfL + 0.36) {
      nlx = -halfL + 0.36;
      lvX = Math.abs(lvX) * 0.65;
      clamped = true;
    }
    if (nlz > halfW - 0.36) {
      nlz = halfW - 0.36;
      lvZ = -Math.abs(lvZ) * 0.65;
      clamped = true;
    } else if (nlz < -halfW + 0.36) {
      nlz = -halfW + 0.36;
      lvZ = Math.abs(lvZ) * 0.65;
      clamped = true;
    }
    if (clamped) {
      const wp = fromPitchLocal(nlx, nlz);
      ball.x = wp.x;
      ball.z = wp.z;
      ball.vx = lvX * c - lvZ * s;
      ball.vz = lvX * s + lvZ * c;
      if (football.mode === 'penalty' && Math.abs(nlx) >= halfL - 0.45) {
        broadcast({ type: 'fb_event', event: 'miss', team: football.penalty.turn });
        advancePenaltyAfterShot(false);
        return;
      }
    }

    broadcastFootballState();
  }, 83); // ~12 Hz, ultra-lightweight JSON (~100 B/tick)
}

function buildHideSeekSnapshot() {
  syncLobbyHost(hideSeek);
  return {
    type: 'hs_state',
    phase: hideSeek.phase,
    phaseEndsAt: hideSeek.phaseEndsAt,
    hostId: hideSeek.hostId,
    lobbyIds: [...hideSeek.lobbyOrder],
    participants: Array.from(hideSeek.participants).filter((id) => players.has(id)),
    seekerIds: Array.from(hideSeek.seekerIds).filter((id) => players.has(id)),
    caughtIds: Array.from(hideSeek.caughtIds).filter((id) => players.has(id)),
    winner: hideSeek.winner,
  };
}

function broadcastHideSeekState() {
  broadcast(buildHideSeekSnapshot());
}

function clearHideSeekTimer() {
  if (hideSeek.timerId) {
    clearTimeout(hideSeek.timerId);
    hideSeek.timerId = null;
  }
}

function endHideSeekRound(winner) {
  clearHideSeekTimer();
  hideSeek.phase = 'ended';
  hideSeek.winner = winner;
  hideSeek.phaseEndsAt = Date.now() + 6500;
  broadcast({ type: 'hs_event', event: 'ended', winner });
  broadcastHideSeekState();
  hideSeek.timerId = setTimeout(() => {
    hideSeek.phase = 'idle';
    hideSeek.seekerIds.clear();
    hideSeek.caughtIds.clear();
    hideSeek.winner = null;
    hideSeek.phaseEndsAt = 0;
    broadcastHideSeekState();
  }, 6500);
}

function checkHideSeekAllCaught() {
  if (hideSeek.phase !== 'seeking') return;
  let remainingHiders = 0;
  for (const id of hideSeek.participants) {
    if (!players.has(id)) continue;
    if (hideSeek.seekerIds.has(id)) continue;
    if (!hideSeek.caughtIds.has(id)) remainingHiders += 1;
  }
  if (remainingHiders === 0) {
    endHideSeekRound('seekers');
  }
}

function sanitizeName(raw, fallbackId) {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 20);
  return cleaned || `Student-${fallbackId.slice(0, 4).toUpperCase()}`;
}

function sanitizeColor(raw, indexHint = 0) {
  const str = String(raw ?? '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(str)) return str.toLowerCase();
  return SHIRT_COLORS[indexHint % SHIRT_COLORS.length];
}

const VALID_HELD_ITEMS = new Set(['', 'coffee', 'print', 'notebook', 'sheets', 'dairy', 'wafer', 'torch']);
const VALID_EMOTES = new Set(['wave', 'sit', 'cheer', 'sip']);

function sanitizeHeldItem(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  return VALID_HELD_ITEMS.has(s) ? s : '';
}

function sanitizeEmote(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  return VALID_EMOTES.has(s) ? s : '';
}

function sanitizeGender(raw) {
  return raw === 'female' ? 'female' : raw === 'unisex' ? 'unisex' : 'male';
}

function clampCoord(val, min = -2000, max = 2000, fallback = 0) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sendJson(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(payload, excludeId = null) {
  const serialized = JSON.stringify(payload);
  for (const [id, client] of sockets.entries()) {
    if (id !== excludeId && client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

const COMPRESSIBLE_EXTS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.webmanifest',
  '.geojson',
  '.svg',
]);
const staticAssetCache = new Map();

function getCachedStaticFile(filePath, ext) {
  const stat = fs.statSync(filePath);
  const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
  const existing = staticAssetCache.get(filePath);
  if (existing && existing.etag === etag) return existing;

  const raw = fs.readFileSync(filePath);
  const gzipped = COMPRESSIBLE_EXTS.has(ext) && raw.length >= 1024 ? zlib.gzipSync(raw) : null;
  const entry = { etag, raw, gzipped };
  staticAssetCache.set(filePath, entry);
  return entry;
}

function serveStatic(req, res) {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/health') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(
      JSON.stringify({
        ok: true,
        players: players.size,
        uptime: Math.round(process.uptime()),
      })
    );
    return;
  }

  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('VPM Campus Multiplayer WebSocket server is running. Build frontend with "npm run build".');
    return;
  }

  const relativePath = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath).replace(/^\/+/, '');
  const resolved = path.resolve(DIST_DIR, relativePath);

  if (!resolved.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let filePath = resolved;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback to index.html for unknown routes without file extensions
    if (!path.extname(relativePath)) {
      filePath = path.join(DIST_DIR, 'index.html');
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
  const normalizedRel = path.relative(DIST_DIR, filePath).replace(/\\/g, '/');
  const cacheControl =
    ext === '.html' || normalizedRel === 'sw.js' || normalizedRel === 'asset-manifest.json'
      ? 'no-cache'
      : normalizedRel.startsWith('assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=86400';

  const entry = getCachedStaticFile(filePath, ext);
  const headers = {
    'Content-Type': mimeType,
    'Cache-Control': cacheControl,
    ETag: entry.etag,
  };

  if (entry.gzipped) {
    headers['Vary'] = 'Accept-Encoding';
  }

  if (req.headers['if-none-match'] === entry.etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (entry.gzipped && /\bgzip\b/i.test(acceptEncoding)) {
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = entry.gzipped.length;
    res.writeHead(200, headers);
    res.end(entry.gzipped);
    return;
  }

  headers['Content-Length'] = entry.raw.length;
  res.writeHead(200, headers);
  res.end(entry.raw);
}

const server = http.createServer(serveStatic);
const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 4096,
});

server.on('upgrade', (req, socket, head) => {
  const pathname = (req.url || '/').split('?')[0];
  if (pathname !== '/ws' && pathname !== '/') {
    socket.destroy();
    return;
  }

  if (players.size >= MAX_PLAYERS) {
    socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (ws) => {
  const id = randomUUID().slice(0, 8);
  let joined = false;
  let lastChatAt = 0;
  let lastThrowAt = 0;
  let lastEmoteAt = 0;

  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      const safeName = sanitizeName(msg.name, id);
      const safeColor = sanitizeColor(msg.shirtColor, players.size);
      const safeGender = sanitizeGender(msg.gender);
      const avatarConfig = sanitizeAvatarConfig(msg.avatarConfig, safeName, safeColor, safeGender);
      const player = {
        id,
        name: safeName,
        shirtColor: avatarConfig.topColor,
        gender: avatarConfig.gender,
        avatarConfig,
        x: clampCoord(msg.x, -2000, 2000, 0),
        y: clampCoord(msg.y, -50, 200, 0),
        z: clampCoord(msg.z, -2000, 2000, 0),
        yaw: clampCoord(msg.yaw, -100, 100, 0),
        isMoving: false,
        isSprinting: false,
        isSeated: false,
        seatIndex: Number.isInteger(msg.seatIndex) ? msg.seatIndex : -1,
        hasCoffee: false,
        heldItem: '',
      };

      const isNew = !joined;
      joined = true;
      players.set(id, player);
      sockets.set(id, ws);

      if (isNew) {
        sendJson(ws, {
          type: 'welcome',
          id,
          players: Array.from(players.values()),
          chatHistory,
          timeIndex: currentTimeIndex,
          fbState: buildFootballSnapshot(),
          hsState: buildHideSeekSnapshot(),
        });
        broadcast({ type: 'player_joined', player }, id);
      } else {
        broadcast({ type: 'player_updated', player }, id);
      }
      return;
    }

    if (!joined) return;
    const player = players.get(id);
    if (!player) return;

    if (msg.type === 'profile') {
      player.name = sanitizeName(msg.name, id);
      const safeColor = sanitizeColor(msg.shirtColor, 0);
      const safeGender = sanitizeGender(msg.gender);
      player.avatarConfig = sanitizeAvatarConfig(msg.avatarConfig, player.name, safeColor, safeGender);
      player.shirtColor = player.avatarConfig.topColor;
      player.gender = player.avatarConfig.gender;
      broadcast({ type: 'player_updated', player }, id);
      sendJson(ws, { type: 'player_updated', player });
      return;
    }

    if (msg.type === 'state') {
      player.x = clampCoord(msg.x, -2000, 2000, player.x);
      player.y = clampCoord(msg.y, -50, 200, player.y);
      player.z = clampCoord(msg.z, -2000, 2000, player.z);
      player.yaw = clampCoord(msg.yaw, -100, 100, player.yaw);
      player.isMoving = Boolean(msg.isMoving);
      player.isSprinting = Boolean(msg.isSprinting);
      player.isSeated = Boolean(msg.isSeated);
      player.seatIndex = Number.isInteger(msg.seatIndex) ? msg.seatIndex : -1;
      const incomingHeld = sanitizeHeldItem(msg.heldItem);
      player.hasCoffee = Boolean(msg.hasCoffee) || incomingHeld === 'coffee';
      player.heldItem = incomingHeld || (player.hasCoffee ? 'coffee' : '');

      broadcast(
        {
          type: 'state',
          id,
          x: player.x,
          y: player.y,
          z: player.z,
          yaw: player.yaw,
          isMoving: player.isMoving,
          isSprinting: player.isSprinting,
          isSeated: player.isSeated,
          seatIndex: player.seatIndex,
          hasCoffee: player.hasCoffee,
          heldItem: player.heldItem,
        },
        id
      );
      return;
    }

    if (msg.type === 'item_throw') {
      const now = Date.now();
      if (now - lastThrowAt < 220) return;
      const itemId = sanitizeHeldItem(msg.itemId);
      if (!itemId) return;
      lastThrowAt = now;
      broadcast(
        {
          type: 'item_throw',
          id,
          itemId,
          x: clampCoord(msg.x, -2000, 2000, player.x),
          y: clampCoord(msg.y, -50, 200, player.y + 1.35),
          z: clampCoord(msg.z, -2000, 2000, player.z),
          yaw: clampCoord(msg.yaw, -100, 100, player.yaw),
        },
        id
      );
      return;
    }

    if (msg.type === 'emote') {
      const now = Date.now();
      if (now - lastEmoteAt < 450) return;
      const emote = sanitizeEmote(msg.emote);
      if (!emote) return;
      lastEmoteAt = now;
      broadcast({ type: 'emote', id, emote }, id);
      return;
    }

    if (msg.type === 'time') {
      const idx = Number(msg.timeIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx > 10) return;
      currentTimeIndex = idx;
      broadcast(
        {
          type: 'time',
          timeIndex: currentTimeIndex,
          by: player.name,
        },
        id
      );
      return;
    }

    if (msg.type === 'chat') {
      const now = Date.now();
      if (now - lastChatAt < 350) return;
      const text = String(msg.text ?? '')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim()
        .slice(0, 240);
      if (!text) return;
      lastChatAt = now;

      const chatEntry = {
        type: 'chat',
        id,
        name: player.name,
        shirtColor: player.shirtColor,
        text,
        ts: now,
      };
      chatHistory.push(chatEntry);
      if (chatHistory.length > MAX_CHAT_HISTORY) {
        chatHistory.shift();
      }
      broadcast(chatEntry);
      return;
    }

    // --- Turf Football & Penalty Shootout Events ---
    if (msg.type === 'fb_pitch' && msg.pitch) {
      if (football.phase === 'idle') {
        football.pitch = {
          cx: clampCoord(msg.pitch.cx, -600, 600, DEFAULT_PITCH.cx),
          cz: clampCoord(msg.pitch.cz, -600, 600, DEFAULT_PITCH.cz),
          angle: clampCoord(msg.pitch.angle, -10, 10, 0),
          pitchLength: clampCoord(msg.pitch.pitchLength, 20, 90, DEFAULT_PITCH.pitchLength),
          pitchWidth: clampCoord(msg.pitch.pitchWidth, 14, 60, DEFAULT_PITCH.pitchWidth),
          goalWidth: clampCoord(msg.pitch.goalWidth, 4, 12, DEFAULT_PITCH.goalWidth),
        };
        resetFootballBall(0, 0);
      }
      return;
    }

    if (msg.type === 'fb_join') {
      joinLobby(football, id);
      const requested = msg.team === 'blue' || msg.team === 'red' || msg.team === 'spec' ? msg.team : null;
      if (requested) {
        football.players.set(id, requested);
      } else {
        const bCount = getTeamIds('blue').length;
        const rCount = getTeamIds('red').length;
        football.players.set(id, bCount <= rCount ? 'blue' : 'red');
      }
      broadcastFootballState();
      return;
    }

    if (msg.type === 'fb_leave') {
      if (football.phase !== 'idle' && !msg.force) {
        leaveLobby(football, id);
        return;
      }
      football.players.delete(id);
      leaveLobby(football, id);
      broadcastFootballState();
      return;
    }

    if (msg.type === 'fb_start') {
      syncLobbyHost(football);
      if (football.hostId && football.hostId !== id) {
        sendJson(ws, { type: 'fb_event', event: 'not_host', hostId: football.hostId });
        return;
      }
      joinLobby(football, id);
      if (!football.players.has(id)) {
        const bCount = getTeamIds('blue').length;
        const rCount = getTeamIds('red').length;
        football.players.set(id, bCount <= rCount ? 'blue' : 'red');
      }
      // Evenly balance all players currently waiting inside the Turf lobby circle
      const lobbyIds = football.lobbyOrder.filter((pid) => players.has(pid));
      lobbyIds.forEach((pid, idx) => {
        football.players.set(pid, idx % 2 === 0 ? 'blue' : 'red');
      });
      football.mode = msg.mode === 'penalty' ? 'penalty' : 'match';
      football.scoreBlue = 0;
      football.scoreRed = 0;
      football.phase = 'playing';
      football.timeLeft = 120;
      football.roundEndsAt = Date.now() + 120000;
      if (football.mode === 'penalty') {
        football.penalty.round = 1;
        football.penalty.turn = 'blue';
        football.penalty.shotsTakenBlue = 0;
        football.penalty.shotsTakenRed = 0;
        football.penalty.orderIdxBlue = 0;
        football.penalty.orderIdxRed = 0;
        pickPenaltyTurn();
      } else {
        resetFootballBall(0, 0);
      }
      broadcast({ type: 'fb_event', event: 'started', mode: football.mode, by: player.name });
      broadcastFootballState();
      startFootballLoop();
      return;
    }

    if (msg.type === 'fb_stop') {
      stopFootballLoop();
      football.phase = 'idle';
      football.scoreBlue = 0;
      football.scoreRed = 0;
      resetFootballBall(0, 0);
      broadcastFootballState();
      return;
    }

    if (msg.type === 'fb_reset_ball') {
      if (football.phase === 'playing' || football.phase === 'goal_pause') {
        if (football.mode === 'penalty') pickPenaltyTurn();
        else resetFootballBall(0, 0);
        broadcastFootballState();
      }
      return;
    }

    if (msg.type === 'fb_kick') {
      if (football.phase !== 'playing') return;
      const dist = Math.hypot(football.ball.x - player.x, football.ball.z - player.z);
      if (dist > 3.2 || Math.abs(player.y) > 2.2) return;
      const dx = clampCoord(msg.dirX, -2, 2, 0);
      const dz = clampCoord(msg.dirZ, -2, 2, 1);
      const len = Math.hypot(dx, dz) || 1;
      const power = clampCoord(msg.power, 4, 24, 16);
      football.ball.vx = (dx / len) * power;
      football.ball.vz = (dz / len) * power;
      football.ball.vy = Math.max(football.ball.vy, clampCoord(msg.lift, 0, 8, 2.8));
      football.lastKickerId = id;
      football.kickGraceUntil = Date.now() + 280;
      broadcast({ type: 'fb_event', event: 'kick', by: player.name });
      return;
    }

    // --- Campus Hide & Seek Events ---
    if (msg.type === 'hs_join') {
      hideSeek.participants.add(id);
      joinLobby(hideSeek, id);
      broadcastHideSeekState();
      return;
    }

    if (msg.type === 'hs_leave') {
      // Ignore accidental circle-exit packets emitted while an active round is running
      if (hideSeek.phase !== 'idle' && !msg.force) {
        leaveLobby(hideSeek, id);
        return;
      }
      hideSeek.participants.delete(id);
      hideSeek.seekerIds.delete(id);
      hideSeek.caughtIds.delete(id);
      leaveLobby(hideSeek, id);
      checkHideSeekAllCaught();
      broadcastHideSeekState();
      return;
    }

    if (msg.type === 'hs_start') {
      syncLobbyHost(hideSeek);
      if (hideSeek.hostId && hideSeek.hostId !== id) {
        sendJson(ws, { type: 'hs_event', event: 'not_host', hostId: hideSeek.hostId });
        return;
      }
      hideSeek.participants.add(id);
      joinLobby(hideSeek, id);
      const activeIds = hideSeek.lobbyOrder.filter((pid) => players.has(pid));
      if (activeIds.length < 2) {
        sendJson(ws, { type: 'hs_event', event: 'need_players', count: activeIds.length });
        return;
      }
      clearHideSeekTimer();
      hideSeek.seekerIds.clear();
      hideSeek.caughtIds.clear();
      hideSeek.winner = null;

      // Shuffle and pick 1 seeker for 2-4 players, 2 seekers for 5+ players
      const shuffled = [...activeIds].sort(() => Math.random() - 0.5);
      const seekerCount = shuffled.length >= 5 ? 2 : 1;
      for (let i = 0; i < seekerCount; i++) hideSeek.seekerIds.add(shuffled[i]);

      hideSeek.phase = 'hiding';
      hideSeek.phaseEndsAt = Date.now() + 25000;
      broadcast({ type: 'hs_event', event: 'hiding', by: player.name });
      broadcastHideSeekState();

      hideSeek.timerId = setTimeout(() => {
        if (hideSeek.phase !== 'hiding') return;
        hideSeek.phase = 'seeking';
        hideSeek.phaseEndsAt = Date.now() + 150000;
        broadcast({ type: 'hs_event', event: 'seeking' });
        broadcastHideSeekState();
        hideSeek.timerId = setTimeout(() => {
          if (hideSeek.phase === 'seeking') endHideSeekRound('hiders');
        }, 150000);
      }, 25000);
      return;
    }

    if (msg.type === 'hs_stop') {
      clearHideSeekTimer();
      hideSeek.phase = 'idle';
      hideSeek.seekerIds.clear();
      hideSeek.caughtIds.clear();
      hideSeek.winner = null;
      hideSeek.phaseEndsAt = 0;
      broadcastHideSeekState();
      return;
    }

    if (msg.type === 'hs_catch') {
      if (hideSeek.phase !== 'seeking') return;
      if (!hideSeek.seekerIds.has(id)) return;
      const targetId = String(msg.targetId || '');
      const target = players.get(targetId);
      if (!target || !hideSeek.participants.has(targetId)) return;
      if (hideSeek.seekerIds.has(targetId) || hideSeek.caughtIds.has(targetId)) return;

      const dXZ = Math.hypot(target.x - player.x, target.z - player.z);
      const dY = Math.abs(target.y - player.y);
      if (dXZ > 3.2 || dY > 1.8) return;

      hideSeek.caughtIds.add(targetId);
      broadcast({
        type: 'hs_event',
        event: 'caught',
        seekerName: player.name,
        hiderName: target.name,
        targetId,
      });
      broadcastHideSeekState();
      checkHideSeekAllCaught();
      return;
    }
  });

  ws.on('close', () => {
    sockets.delete(id);
    const wasInFb = football.players.delete(id) || football.lobbyOrder.includes(id);
    leaveLobby(football, id);
    const wasInHs = hideSeek.participants.delete(id) || hideSeek.lobbyOrder.includes(id);
    hideSeek.seekerIds.delete(id);
    hideSeek.caughtIds.delete(id);
    leaveLobby(hideSeek, id);
    if (players.delete(id)) {
      broadcast({ type: 'player_left', id });
      if (wasInFb) broadcastFootballState();
      if (wasInHs) {
        if (hideSeek.phase !== 'idle') checkHideSeekAllCaught();
        broadcastHideSeekState();
      }
    }
  });
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);

wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, () => {
  console.log(`[Campus Server] Listening on http://localhost:${PORT} (WebSocket at /ws)`);
});
