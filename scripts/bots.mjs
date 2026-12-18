import * as THREE from 'three';
import { WebSocket } from 'ws';

// Minimal DOM shim so bistroLandmarks can compute exact Cafe world geometry & seats in Node
if (!globalThis.document) {
  globalThis.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 0,
        font: '',
        textAlign: '',
        textBaseline: '',
        globalAlpha: 1,
        fillRect() {},
        strokeRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        stroke() {},
        fill() {},
        arc() {},
        roundRect() {},
        closePath() {},
        measureText: () => ({ width: 50 }),
        fillText() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
        ellipse() {},
      }),
    }),
  };
}

const { createCanteenAndCafe } = await import('../src/bistroLandmarks.js');

const WS_URL = process.env.WS_URL || 'ws://127.0.0.1:3000/ws';
const COMPUTER_LAB_SEAT_COUNT = 20;

const bistro = createCanteenAndCafe({ createAvatar: () => new THREE.Group() });
const cafe = bistro.cafe;
cafe.group.updateMatrixWorld(true);

const toCafeWorld = (lx, ly, lz) => {
  const v = new THREE.Vector3(lx, ly, lz).applyMatrix4(cafe.group.matrixWorld);
  return { x: v.x, y: v.y, z: v.z };
};

const approachPath = toCafeWorld(0, 0, -14.5);
const patioEntry = toCafeWorld(0, 0.14, -8.8);
const cafeDoorway = toCafeWorld(0, 0.14, -5.0);
const counterYaws = cafe.group.rotation.y;

const BOT_CONFIGS = [
  {
    name: 'Aarav-Bot',
    shirtColor: '#16a34a',
    startOffset: { x: -2.2, z: -2.0 },
    counterOffsetX: -1.1,
    drink: 'Cappuccino',
    cafeSeatIndices: [1, 3, 12],
    seatLabel: 'outdoor patio table',
  },
  {
    name: 'Diya-Bot',
    shirtColor: '#dc2626',
    startOffset: { x: 0.4, z: -3.5 },
    counterOffsetX: 0.0,
    drink: 'Iced Cold Coffee',
    cafeSeatIndices: [9, 8, 10],
    seatLabel: 'espresso bar stool',
  },
  {
    name: 'Rohan-Bot',
    shirtColor: '#d97706',
    startOffset: { x: 2.6, z: -1.5 },
    counterOffsetX: 1.1,
    drink: 'Hot Americano',
    cafeSeatIndices: [12, 15, 5],
    seatLabel: 'indoor bistro table',
  },
];

const botIds = new Set();

function startBot(cfg, index) {
  const pos = {
    x: approachPath.x + cfg.startOffset.x,
    y: 0,
    z: approachPath.z + cfg.startOffset.z,
    yaw: 0,
  };
  let selfId = null;
  let hasCoffee = false;
  let isSeated = false;
  let seatIndex = -1;
  let seatPickCursor = 0;

  const counterSpot = toCafeWorld(cfg.counterOffsetX, 0.14, 1.25);

  const getSeatTarget = () => {
    const localIdx = cfg.cafeSeatIndices[seatPickCursor % cfg.cafeSeatIndices.length];
    const seat = cafe.seats[localIdx];
    return { seat, globalIndex: COMPUTER_LAB_SEAT_COUNT + localIdx };
  };

  let targetSeat = getSeatTarget();

  // Waypoint state machine: walk_patio -> walk_door -> walk_counter -> order -> walk_seat -> seated -> wander
  let phase = 'walk_patio';
  let waitTimer = 0;
  let seatTimer = 0;
  let announcedWelcome = false;

  const ws = new WebSocket(WS_URL);

  function send(payload) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function sendState(isMoving, isSprinting = false) {
    send({
      type: 'state',
      x: pos.x,
      y: pos.y,
      z: pos.z,
      yaw: pos.yaw,
      isMoving,
      isSprinting,
      isSeated,
      seatIndex,
      hasCoffee,
    });
  }

  function moveToward(tx, ty, tz, speed, dt) {
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= speed * dt + 0.08) {
      pos.x = tx;
      pos.y = ty;
      pos.z = tz;
      return true;
    }
    pos.x += (dx / dist) * speed * dt;
    pos.z += (dz / dist) * speed * dt;
    pos.y += (ty - pos.y) * Math.min(1, dt * 8);
    pos.yaw = Math.atan2(dx, dz);
    return false;
  }

  ws.on('open', () => {
    send({
      type: 'join',
      name: cfg.name,
      shirtColor: cfg.shirtColor,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      yaw: pos.yaw,
    });
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'welcome') {
      selfId = msg.id;
      botIds.add(selfId);
      if (!announcedWelcome) {
        announcedWelcome = true;
        setTimeout(() => {
          send({
            type: 'chat',
            text: `Heading into Campus Cafe to grab a ${cfg.drink}!`,
          });
        }, 400 + index * 450);
      }
      return;
    }

    if (msg.type === 'chat' && msg.id !== selfId && !botIds.has(msg.id)) {
      const lower = (msg.text || '').toLowerCase();
      if (lower.includes('come') || lower.includes('cafe') || lower.includes('tp')) {
        isSeated = false;
        seatIndex = -1;
        targetSeat = getSeatTarget();
        phase = hasCoffee ? 'walk_seat' : 'walk_counter';
        setTimeout(() => {
          send({
            type: 'chat',
            text: `At Campus Cafe near (${Math.round(pos.x)}, ${Math.round(pos.z)})!`,
          });
        }, 200 + index * 200);
      } else if (lower.includes('where') || lower.includes('loc')) {
        setTimeout(() => {
          send({
            type: 'chat',
            text: `${isSeated ? 'Sitting at' : 'Walking in'} Campus Cafe (${Math.round(pos.x)}, ${Math.round(pos.z)})`,
          });
        }, 150 + index * 200);
      }
    }
  });

  const dt = 0.06;
  const interval = setInterval(() => {
    if (ws.readyState !== WebSocket.OPEN || !selfId) return;

    if (phase === 'walk_patio') {
      if (moveToward(patioEntry.x + cfg.startOffset.x * 0.4, 0.14, patioEntry.z, 5.2, dt)) {
        phase = 'walk_door';
      }
      sendState(true, false);
      return;
    }

    if (phase === 'walk_door') {
      if (moveToward(cafeDoorway.x + cfg.counterOffsetX * 0.35, 0.14, cafeDoorway.z, 4.6, dt)) {
        phase = 'walk_counter';
      }
      sendState(true, false);
      return;
    }

    if (phase === 'walk_counter') {
      if (moveToward(counterSpot.x, counterSpot.y, counterSpot.z, 4.2, dt)) {
        pos.yaw = counterYaws;
        phase = 'order_wait';
        waitTimer = 1.6 + index * 0.7;
      }
      sendState(true, false);
      return;
    }

    if (phase === 'order_wait') {
      waitTimer -= dt;
      if (waitTimer <= 0) {
        if (!hasCoffee) {
          hasCoffee = true;
          send({
            type: 'chat',
            text: `Got my ${cfg.drink} from Barista Kabir! Going to sit at the ${cfg.seatLabel}.`,
          });
        }
        targetSeat = getSeatTarget();
        phase = targetSeat.globalIndex >= COMPUTER_LAB_SEAT_COUNT + 8 ? 'walk_seat' : 'exit_to_patio_seat';
      }
      sendState(false, false);
      return;
    }

    if (phase === 'exit_to_patio_seat') {
      if (moveToward(cafeDoorway.x, 0.14, cafeDoorway.z - 0.6, 4.2, dt)) {
        phase = 'walk_seat';
      }
      sendState(true, false);
      return;
    }

    if (phase === 'walk_seat') {
      const s = targetSeat.seat;
      if (moveToward(s.x, s.y, s.z, 4.0, dt)) {
        pos.yaw = s.rotation;
        isSeated = true;
        seatIndex = targetSeat.globalIndex;
        seatTimer = 22 + index * 6;
        phase = 'seated';
        send({
          type: 'chat',
          text: `Seated at (${Math.round(pos.x)}, ${Math.round(pos.z)}) enjoying my ${cfg.drink}!`,
        });
      }
      sendState(!isSeated, false);
      return;
    }

    if (phase === 'seated') {
      seatTimer -= dt;
      if (seatTimer <= 0) {
        // Stand up briefly, walk to counter or another Cafe seat so the scene stays lively
        const s = targetSeat.seat;
        isSeated = false;
        seatIndex = -1;
        pos.x = s.x - Math.sin(s.rotation) * 0.75;
        pos.z = s.z - Math.cos(s.rotation) * 0.75;
        seatPickCursor += 1;
        targetSeat = getSeatTarget();
        phase = targetSeat.globalIndex < COMPUTER_LAB_SEAT_COUNT + 8 && pos.z > cafeDoorway.z
          ? 'exit_to_patio_seat'
          : 'walk_seat';
      }
      sendState(false, false);
    }
  }, 60);

  ws.on('close', () => {
    clearInterval(interval);
    if (selfId) botIds.delete(selfId);
  });

  ws.on('error', (err) => {
    console.error(`[${cfg.name}] Error:`, err.message);
  });
}

console.log(`[Cafe AI Agents] Launching ${BOT_CONFIGS.length} agents toward Campus Cafe at ${WS_URL}...`);
BOT_CONFIGS.forEach((cfg, idx) => startBot(cfg, idx));
