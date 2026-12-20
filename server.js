import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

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

function sanitizeGender(raw) {
  return raw === 'female' ? 'female' : 'male';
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
      const player = {
        id,
        name: sanitizeName(msg.name, id),
        shirtColor: sanitizeColor(msg.shirtColor, players.size),
        gender: sanitizeGender(msg.gender),
        x: clampCoord(msg.x, -2000, 2000, 0),
        y: clampCoord(msg.y, -50, 200, 0),
        z: clampCoord(msg.z, -2000, 2000, 0),
        yaw: clampCoord(msg.yaw, -100, 100, 0),
        isMoving: false,
        isSprinting: false,
        isSeated: false,
        seatIndex: Number.isInteger(msg.seatIndex) ? msg.seatIndex : -1,
        hasCoffee: false,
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
      player.shirtColor = sanitizeColor(msg.shirtColor, 0);
      player.gender = sanitizeGender(msg.gender);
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
      player.hasCoffee = Boolean(msg.hasCoffee);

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
        },
        id
      );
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
    }
  });

  ws.on('close', () => {
    sockets.delete(id);
    if (players.delete(id)) {
      broadcast({ type: 'player_left', id });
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
