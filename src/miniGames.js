import * as THREE from 'three';

function createSoccerBallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle seam panels
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.28)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  // Classic crisp pentagon patch pattern
  const drawPatch = (cx, cy, r) => {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };
  for (let row = 0; row < 3; row++) {
    const cy = 22 + row * 42;
    const offset = row % 2 === 1 ? 32 : 0;
    for (let cx = 16 + offset; cx < 256; cx += 64) {
      drawPatch(cx, cy, 13);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBallShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.48)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function createMiniGamesManager({
  scene,
  createAvatar,
  createNametag,
  getLocalPlayer,
  getSelfId,
  getRemotePlayers,
  getOnlineCount,
  getCampusSpots,
  resolveWorldCollisions,
  getFloorHeight,
  sendPacket,
  onTeleportToTurf,
  onTeleportToGate1,
  onFootballKick,
  onToast,
  onModalVisibilityChange,
  audio,
}) {
  // --- 3D Soccer Ball + Ground Contact Shadow ---
  const ballGeo = new THREE.SphereGeometry(0.36, 18, 14);
  const ballMat = new THREE.MeshStandardMaterial({
    map: createSoccerBallTexture(),
    roughness: 0.42,
    metalness: 0.05,
  });
  const ballMesh = new THREE.Mesh(ballGeo, ballMat);
  ballMesh.visible = false;
  scene.add(ballMesh);

  const ballShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({
      map: createBallShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.y = 0.08;
  ballShadow.visible = false;
  scene.add(ballShadow);

  const ballTarget = new THREE.Vector3(0, 0.36, 0);
  let ballVelX = 0;
  let ballVelZ = 0;
  let pitchInfo = null;

  // --- Shared Role / Team Ring Materials ---
  const ringGeo = new THREE.RingGeometry(0.56, 0.72, 20);
  ringGeo.rotateX(-Math.PI / 2);
  const blueRingMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, side: THREE.DoubleSide });
  const redRingMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
  const seekerRingMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide });
  const caughtRingMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide });
  const avatarRings = new Map(); // avatar uuid -> Mesh

  // --- Game State Mirrors ---
  let fbState = {
    phase: 'idle',
    mode: 'match',
    hostId: null,
    lobbyIds: [],
    ball: { x: 0, y: 0.36, z: 0, vx: 0, vz: 0 },
    scoreBlue: 0,
    scoreRed: 0,
    timeLeft: 120,
    teams: {},
    penalty: { round: 1, maxRounds: 3, turn: 'blue', shooterId: null, keeperId: null, shotsTakenBlue: 0, shotsTakenRed: 0 },
  };
  let hsState = {
    phase: 'idle',
    phaseEndsAt: 0,
    hostId: null,
    lobbyIds: [],
    participants: [],
    seekerIds: [],
    caughtIds: [],
    winner: null,
  };

  // --- Glowing 3D In-World Circle Lobbies ---
  const lobbyCardEl = document.getElementById('mgLobbyCard');
  const lobbyTitleEl = document.getElementById('mgLobbyTitle');
  const lobbyCountEl = document.getElementById('mgLobbyCount');
  const lobbySubEl = document.getElementById('mgLobbySub');
  const lobbyRosterEl = document.getElementById('mgLobbyRoster');
  const lobbyActionsEl = document.getElementById('mgLobbyActions');
  let activeLobbyId = null; // 'hs' | 'fb' | null
  let lastLobbySignature = '';
  const lobbyZones = [
    {
      id: 'hs',
      x: 41.2,
      z: 105.0,
      y: 0.092,
      radius: 2.35,
      colorHex: 0xf97316,
      color: '#fb923c',
      icon: '🕵️',
      label: 'Hide & Seek Lobby',
      shortLabel: 'HIDE & SEEK',
    },
    {
      id: 'fb',
      x: 73.5,
      z: 17.0,
      y: 0.092,
      radius: 2.6,
      colorHex: 0x22c55e,
      color: '#4ade80',
      icon: '⚽',
      label: 'Turf Football Lobby',
      shortLabel: 'TURF FOOTBALL',
    },
  ];
  const lobbyVisuals = [];

  function makeCurtainTexture(hex) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d');
    const col = new THREE.Color(hex);
    const r = Math.round(col.r * 255);
    const g = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);
    const grad = ctx.createLinearGradient(0, 128, 0, 0);
    grad.addColorStop(0.0, `rgba(${r},${g},${b},0.65)`);
    grad.addColorStop(0.45, `rgba(${r},${g},${b},0.22)`);
    grad.addColorStop(1.0, `rgba(${r},${g},${b},0.0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeLobbyBadgeTexture(icon, title, sub, color) {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 96;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 384, 96);
    ctx.fillStyle = 'rgba(11, 17, 30, 0.86)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 364, 76, 38);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${icon} ${title}`, 192, 42);
    ctx.fillStyle = '#fde68a';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(sub, 192, 70);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  for (const lz of lobbyZones) {
    const g = new THREE.Group();
    g.position.set(lz.x, lz.y, lz.z);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(lz.radius - 0.24, lz.radius + 0.08, 48),
      new THREE.MeshBasicMaterial({
        color: lz.colorHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;

    const innerDisc = new THREE.Mesh(
      new THREE.CircleGeometry(lz.radius - 0.24, 48),
      new THREE.MeshBasicMaterial({
        color: lz.colorHex,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    innerDisc.rotation.x = -Math.PI / 2;
    innerDisc.position.y = -0.005;

    const curtain = new THREE.Mesh(
      new THREE.CylinderGeometry(lz.radius, lz.radius, 1.45, 40, 1, true),
      new THREE.MeshBasicMaterial({
        map: makeCurtainTexture(lz.colorHex),
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    curtain.position.y = 0.72;

    const badgeTex = makeLobbyBadgeTexture(lz.icon, lz.shortLabel, 'Walk inside to join', lz.color);
    const badge = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthWrite: false })
    );
    badge.position.set(0, 2.55, 0);
    badge.scale.set(4.8, 1.2, 1);

    g.add(outerRing, innerDisc, curtain, badge);
    g.userData.noCameraCollide = true;
    scene.add(g);
    lobbyVisuals.push({ zone: lz, group: g, outerRing, innerDisc, curtain, badge });
  }

  function resolvePlayerName(pid) {
    const selfId = getSelfId();
    if (!pid || pid === selfId) return 'You';
    const rp = getRemotePlayers?.()?.get?.(pid);
    return rp?.name || 'Player';
  }

  function syncLobbyCardUI() {
    if (!lobbyCardEl) return;
    const isPlayingAny =
      hsState.phase !== 'idle' || fbState.phase !== 'idle' || Boolean(soloMode);
    if (!activeLobbyId || isPlayingAny) {
      lobbyCardEl.classList.remove('visible', 'football');
      lobbyCardEl.setAttribute('aria-hidden', 'true');
      lastLobbySignature = '';
      return;
    }

    const selfId = getSelfId();
    const isHs = activeLobbyId === 'hs';
    const st = isHs ? hsState : fbState;
    const lobbyIds = Array.isArray(st.lobbyIds) && st.lobbyIds.length > 0
      ? st.lobbyIds
      : selfId ? [selfId] : [];
    const effectiveHost = st.hostId || selfId || null;
    const isHost = !effectiveHost || effectiveHost === selfId;
    const hostName = resolvePlayerName(effectiveHost);
    const count = lobbyIds.length;
    const sig = `${activeLobbyId}|${effectiveHost}|${isHost}|${lobbyIds.join(',')}|${st.phase}`;
    if (sig === lastLobbySignature) return;
    lastLobbySignature = sig;

    lobbyCardEl.classList.add('visible');
    lobbyCardEl.classList.toggle('football', !isHs);
    lobbyCardEl.setAttribute('aria-hidden', 'false');
    if (lobbyTitleEl) lobbyTitleEl.textContent = isHs ? '🕵️ Hide & Seek Lobby' : '⚽ Turf Football Lobby';
    if (lobbyCountEl) lobbyCountEl.textContent = `${count} in circle`;
    if (lobbySubEl) {
      lobbySubEl.textContent = isHost
        ? '👑 You entered first (Host) — play vs AI bots or wait for players to join.'
        : `Joined lobby — only host ${hostName} can start.`;
    }
    if (lobbyRosterEl) {
      lobbyRosterEl.innerHTML = lobbyIds
        .map((pid) => {
          const name = resolvePlayerName(pid);
          const crown = pid === effectiveHost ? '👑 ' : '';
          return `<span class="mg-lobby-chip${pid === effectiveHost ? ' host' : ''}">${crown}${name}</span>`;
        })
        .join('');
    }
    if (lobbyActionsEl) {
      if (isHost) {
        if (isHs) {
          lobbyActionsEl.innerHTML =
            `<button id="lbHsStartBtn" class="mg-lobby-btn primary" type="button" ${count < 2 ? 'disabled' : ''}>▶ Start w/ Players (${count})</button>` +
            `<button id="lbHsBotSeekBtn" class="mg-lobby-btn bot" type="button">🤖 Seek 3 AI Bots</button>` +
            `<button id="lbHsBotHideBtn" class="mg-lobby-btn bot" type="button">🤖 Hide vs AI</button>`;
          document.getElementById('lbHsStartBtn')?.addEventListener('click', () => {
            sendPacket({ type: 'hs_start' });
          });
          document.getElementById('lbHsBotSeekBtn')?.addEventListener('click', startSoloAiHiders);
          document.getElementById('lbHsBotHideBtn')?.addEventListener('click', startSoloAiSeeker);
        } else {
          lobbyActionsEl.innerHTML =
            `<button id="lbFbMatchBtn" class="mg-lobby-btn green" type="button" ${count < 2 ? 'disabled' : ''}>⚽ Match (${count})</button>` +
            `<button id="lbFbPenBtn" class="mg-lobby-btn green" type="button" ${count < 2 ? 'disabled' : ''}>🥅 Penalties (${count})</button>` +
            `<button id="lbFbBotBtn" class="mg-lobby-btn bot" type="button">🤖 vs AI Keeper</button>`;
          document.getElementById('lbFbMatchBtn')?.addEventListener('click', () => {
            sendPacket({ type: 'fb_start', mode: 'match' });
          });
          document.getElementById('lbFbPenBtn')?.addEventListener('click', () => {
            sendPacket({ type: 'fb_start', mode: 'penalty' });
          });
          document.getElementById('lbFbBotBtn')?.addEventListener('click', startSoloAiPenalty);
        }
      } else {
        lobbyActionsEl.innerHTML = `<div class="mg-lobby-wait">Waiting for host <strong>${hostName}</strong> to start the match...</div>`;
      }
    }
  }

  let modalOpen = false;
  let bannerTimer = null;
  let kickCooldown = 0;
  let lastActionType = null; // 'kick' | 'catch' | null
  let lastCatchTargetId = null;

  // --- DOM Elements ---
  const modalEl = document.getElementById('miniGamesModal');
  const closeBtnEl = document.getElementById('mgCloseBtn');
  const openHudBtnEl = document.getElementById('mobileGamesBtn');
  const openPauseBtnEl = document.getElementById('pauseGamesBtn');
  const hudEl = document.getElementById('mgHud');
  const bannerEl = document.getElementById('mgBanner');
  const blindfoldEl = document.getElementById('hsBlindfold');
  const blindfoldTimerEl = document.getElementById('hsBlindfoldTimer');
  const actionBtnEl = document.getElementById('mgActionBtn');

  // Lobby Controls
  const fbJoinBlueBtn = document.getElementById('mgFbBlueBtn');
  const fbJoinRedBtn = document.getElementById('mgFbRedBtn');
  const fbLeaveBtn = document.getElementById('mgFbLeaveBtn');
  const fbStartMatchBtn = document.getElementById('mgFbStartMatchBtn');
  const fbStartPenaltyBtn = document.getElementById('mgFbStartPenaltyBtn');
  const fbResetBallBtn = document.getElementById('mgFbResetBallBtn');
  const fbStopBtn = document.getElementById('mgFbStopBtn');
  const fbStatusEl = document.getElementById('mgFbStatus');

  const hsJoinBtn = document.getElementById('mgHsJoinBtn');
  const hsLeaveBtn = document.getElementById('mgHsLeaveBtn');
  const hsStartBtn = document.getElementById('mgHsStartBtn');
  const hsStopBtn = document.getElementById('mgHsStopBtn');
  const hsStatusEl = document.getElementById('mgHsStatus');
  const fbAiPenaltyBtn = document.getElementById('mgFbAiPenaltyBtn');
  const hsAiSeekerBtn = document.getElementById('mgHsAiSeekerBtn');
  const hsAiHidersBtn = document.getElementById('mgHsAiHidersBtn');

  // --- Solo AI Bot State (Works offline & when playing alone!) ---
  let soloMode = null; // null | 'ai_penalty' | 'ai_seeker' | 'ai_hiders'
  const soloBots = [];
  const soloState = {
    goals: 0,
    saves: 0,
    round: 1,
    maxRounds: 5,
    phase: 'aim', // 'aim' | 'shot' | 'pause' | 'hiding' | 'seeking'
    phaseEndsAt: 0,
    ballVx: 0,
    ballVy: 0,
    ballVz: 0,
    keeperTargetLz: 0,
    keeperLz: 0,
    keeperReactionTimer: 0,
    caughtCount: 0,
  };

  function spawnSoloBot(name, color, x, z, yaw = 0, ringMat = null) {
    if (!createAvatar) return null;
    const avatar = createAvatar({ shirtColor: color, seed: name, castShadow: false });
    avatar.position.set(x, 0, z);
    avatar.rotation.y = yaw;
    if (createNametag) {
      const tag = createNametag(name, color);
      tag.position.set(0, 2.55, 0);
      avatar.add(tag);
    }
    if (ringMat) {
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.14;
      avatar.add(ring);
    }
    scene.add(avatar);
    const bot = { name, avatar, walkCycle: 0, spotIdx: 0, caught: false, x, z };
    soloBots.push(bot);
    return bot;
  }

  function clearSoloBots() {
    while (soloBots.length > 0) {
      const b = soloBots.pop();
      scene.remove(b.avatar);
      b.avatar.traverse((o) => {
        if (o.geometry && o.geometry !== ringGeo) o.geometry.dispose();
        if (o.material && o.material !== blueRingMat && o.material !== redRingMat && o.material !== seekerRingMat && o.material !== caughtRingMat) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
    }
  }

  function pitchToWorld(lx, lz) {
    const p = pitchInfo || { cx: -3.5, cz: 132.0, angle: 0, pitchLength: 52, pitchWidth: 32, goalWidth: 7.2 };
    const c = Math.cos(p.angle);
    const s = Math.sin(p.angle);
    return { x: p.cx + lx * c - lz * s, z: p.cz + lx * s + lz * c };
  }

  function worldToPitch(x, z) {
    const p = pitchInfo || { cx: -3.5, cz: 132.0, angle: 0, pitchLength: 52, pitchWidth: 32, goalWidth: 7.2 };
    const dx = x - p.cx;
    const dz = z - p.cz;
    const c = Math.cos(p.angle);
    const s = Math.sin(p.angle);
    return { lx: dx * c + dz * s, lz: -dx * s + dz * c };
  }

  function resetSoloPenaltySpot() {
    const p = pitchInfo || { cx: -3.5, cz: 132.0, angle: 0, pitchLength: 52, pitchWidth: 32, goalWidth: 7.2 };
    const spotX = Math.max(8, p.pitchLength / 2 - 9.5);
    const wp = pitchToWorld(spotX, 0);
    ballTarget.set(wp.x, 0.36, wp.z);
    ballMesh.position.copy(ballTarget);
    ballMesh.visible = true;
    ballShadow.visible = true;
    soloState.ballVx = 0;
    soloState.ballVy = 0;
    soloState.ballVz = 0;
    soloState.keeperLz = 0;
    soloState.keeperTargetLz = 0;
    soloState.keeperReactionTimer = 0;
    soloState.phase = 'aim';
    const player = getLocalPlayer();
    const pSpawn = pitchToWorld(spotX - 1.6, 0);
    player.position.set(pSpawn.x, 0, pSpawn.z);
    const goalWp = pitchToWorld(p.pitchLength / 2, 0);
    player.rotation.y = Math.atan2(goalWp.x - player.position.x, goalWp.z - player.position.z);
  }

  function stopSoloMode() {
    if (!soloMode) return;
    soloMode = null;
    clearSoloBots();
    if (fbState.phase === 'idle') {
      ballMesh.visible = false;
      ballShadow.visible = false;
    }
    if (hsState.phase === 'idle' && hudEl) hudEl.classList.remove('visible');
    renderLobby();
  }

  function startSoloAiPenalty() {
    stopSoloMode();
    sendPacket({ type: 'fb_leave' });
    sendPacket({ type: 'hs_leave' });
    soloMode = 'ai_penalty';
    soloState.goals = 0;
    soloState.saves = 0;
    soloState.round = 1;
    const p = pitchInfo || { cx: -3.5, cz: 132.0, angle: 0, pitchLength: 52, pitchWidth: 32, goalWidth: 7.2 };
    const kp = pitchToWorld(p.pitchLength / 2 - 0.85, 0);
    const spotWp = pitchToWorld(Math.max(8, p.pitchLength / 2 - 9.5), 0);
    spawnSoloBot('AI Keeper', '#ef4444', kp.x, kp.z, Math.atan2(spotWp.x - kp.x, spotWp.z - kp.z), redRingMat);
    onTeleportToTurf?.();
    resetSoloPenaltySpot();
    audio?.playWhistle?.();
    showBanner('PENALTIES vs AI KEEPER!', '#fbbf24', 2400);
    onToast?.('🥅 Walk up to the ball, aim, and press E / Kick!');
    closeModal();
  }

  function startSoloAiSeeker() {
    stopSoloMode();
    const spots = getCampusSpots?.() || [];
    if (spots.length === 0) return;
    soloMode = 'ai_seeker';
    soloState.phase = 'hiding';
    soloState.phaseEndsAt = Date.now() + 12000;
    const g1 = spots.find((s) => s.id === 'gate1') || spots[0];
    const bot = spawnSoloBot('AI Seeker', '#f43f5e', g1.x, g1.z, 0, seekerRingMat);
    if (bot) bot.spotIdx = 0;
    audio?.playWhistle?.();
    showBanner('HIDE! AI SEEKER IN 12s', '#34d399', 2600);
    onToast?.('🕵️ Run and hide! AI Seeker patrols campus after 12 s.');
    closeModal();
  }

  function startSoloAiHiders() {
    stopSoloMode();
    const spots = (getCampusSpots?.() || []).filter((s) => s.id !== 'gate1');
    const chosen = spots.slice(0, 3);
    if (chosen.length === 0) return;
    soloMode = 'ai_hiders';
    soloState.phase = 'seeking';
    soloState.caughtCount = 0;
    soloState.phaseEndsAt = Date.now() + 90000;
    const names = ['Aarav AI', 'Diya AI', 'Kabir AI'];
    const colors = ['#38bdf8', '#a855f7', '#22c55e'];
    chosen.forEach((sp, i) => {
      const pos = new THREE.Vector3(sp.x + (i - 1) * 1.6, 0, sp.z + 1.4);
      resolveWorldCollisions?.(pos, 0.75);
      if (getFloorHeight) pos.y = getFloorHeight(pos.x, pos.z, pos.y);
      const bot = spawnSoloBot(names[i], colors[i], pos.x, pos.z, Math.random() * 6.28, blueRingMat);
      if (bot) bot.avatar.position.y = pos.y;
    });
    audio?.playWhistle?.();
    showBanner('FIND 3 AI HIDERS!', '#f97316', 2600);
    onToast?.('🕵️ 3 AI Hiders hid near Campus landmarks! Press E / Catch up close.');
    closeModal();
  }

  function showBanner(text, color = '#fbbf24', duration = 2400) {
    if (!bannerEl) return;
    bannerEl.textContent = text;
    bannerEl.style.borderColor = color;
    bannerEl.style.color = color;
    bannerEl.classList.add('visible');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      bannerEl.classList.remove('visible');
    }, duration);
  }

  function openModal() {
    if (!modalEl) return;
    modalOpen = true;
    modalEl.classList.add('visible');
    modalEl.setAttribute('aria-hidden', 'false');
    renderLobby();
    onModalVisibilityChange?.(true);
  }

  function closeModal() {
    if (!modalEl) return;
    modalOpen = false;
    modalEl.classList.remove('visible');
    modalEl.setAttribute('aria-hidden', 'true');
    onModalVisibilityChange?.(false);
  }

  function setAvatarRing(avatar, mat) {
    let ring = avatarRings.get(avatar.uuid);
    if (!mat) {
      if (ring) ring.visible = false;
      return;
    }
    if (!ring) {
      ring = new THREE.Mesh(ringGeo, mat);
      ring.position.y = 0.14;
      avatar.add(ring);
      avatarRings.set(avatar.uuid, ring);
    } else if (ring.material !== mat) {
      ring.material = mat;
    }
    ring.visible = true;
  }

  function syncPlayerRingsAndNametags() {
    const selfId = getSelfId();
    const localPlayer = getLocalPlayer();
    const remotes = getRemotePlayers();
    const hideNames = areNametagsHidden();

    // Local player ring
    let localMat = null;
    if (hsState.phase !== 'idle' && hsState.seekerIds.includes(selfId)) localMat = seekerRingMat;
    else if (hsState.phase !== 'idle' && hsState.caughtIds.includes(selfId)) localMat = caughtRingMat;
    else if (fbState.phase !== 'idle') {
      const team = fbState.teams?.[selfId];
      if (team === 'blue') localMat = blueRingMat;
      else if (team === 'red') localMat = redRingMat;
    }
    setAvatarRing(localPlayer, localMat);

    // Remote players rings + Hide & Seek nametag hiding
    for (const rp of remotes.values()) {
      let rMat = null;
      if (hsState.phase !== 'idle' && hsState.seekerIds.includes(rp.id)) rMat = seekerRingMat;
      else if (hsState.phase !== 'idle' && hsState.caughtIds.includes(rp.id)) rMat = caughtRingMat;
      else if (fbState.phase !== 'idle') {
        const team = fbState.teams?.[rp.id];
        if (team === 'blue') rMat = blueRingMat;
        else if (team === 'red') rMat = redRingMat;
      }
      setAvatarRing(rp.avatar, rMat);
      if (rp.nametag) {
        rp.nametag.visible = !hideNames || hsState.caughtIds.includes(rp.id) || hsState.seekerIds.includes(rp.id);
      }
    }
  }

  function renderLobby() {
    const selfId = getSelfId();
    const online = getOnlineCount();
    const fbEntries = Object.values(fbState.teams || {});
    const bCount = fbEntries.filter((t) => t === 'blue').length;
    const rCount = fbEntries.filter((t) => t === 'red').length;
    const myTeam = fbState.teams?.[selfId] || null;
    if (fbStatusEl) {
      fbStatusEl.textContent =
        fbState.phase === 'idle'
          ? `Status: Idle · Blue ${bCount} vs Red ${rCount}${myTeam ? ` (You: ${myTeam.toUpperCase()})` : ''}`
          : `LIVE (${fbState.mode === 'penalty' ? 'Penalties' : 'Match'}) · Blue ${fbState.scoreBlue} - ${fbState.scoreRed} Red`;
    }
    if (fbStopBtn) fbStopBtn.disabled = fbState.phase === 'idle';
    if (fbResetBallBtn) fbResetBallBtn.disabled = fbState.phase === 'idle';

    const hsCount = (hsState.participants || []).length;
    const inHs = selfId && hsState.participants.includes(selfId);
    if (hsStatusEl) {
      hsStatusEl.textContent =
        soloMode === 'ai_seeker' || soloMode === 'ai_hiders'
          ? `LIVE: Solo ${soloMode === 'ai_seeker' ? 'vs AI Seeker' : 'vs 3 AI Hiders'}`
          : hsState.phase === 'idle'
            ? `Joined: ${hsCount} · Online: ${online} (Need 2+ players or play Solo AI!) ${inHs ? '· Ready!' : ''}`
            : `LIVE: ${hsState.phase.toUpperCase()} · ${hsState.caughtIds.length} caught / ${Math.max(0, hsCount - hsState.seekerIds.length)} hiders`;
    }
    if (hsStopBtn) hsStopBtn.disabled = hsState.phase === 'idle' && !soloMode;
    if (fbStopBtn) fbStopBtn.disabled = fbState.phase === 'idle' && soloMode !== 'ai_penalty';
  }

  function renderHud() {
    if (!hudEl) return;
    if (soloMode === 'ai_penalty') {
      hudEl.classList.add('visible');
      hudEl.innerHTML =
        `<span>🥅 <strong>SOLO PENALTIES</strong></span>` +
        `<span class="mg-pill blue">GOALS ${soloState.goals}</span>` +
        `<span class="mg-pill red">SAVES ${soloState.saves}</span>` +
        `<span class="mg-pill">R${soloState.round}/${soloState.maxRounds}</span>` +
        `<button id="mgStopActiveBtn" type="button">Leave</button>`;
      document.getElementById('mgStopActiveBtn')?.addEventListener('click', stopSoloMode);
      return;
    }
    if (soloMode === 'ai_seeker' || soloMode === 'ai_hiders') {
      const remain = Math.max(0, (soloState.phaseEndsAt - Date.now()) / 1000);
      hudEl.classList.add('visible');
      hudEl.innerHTML =
        (soloMode === 'ai_seeker'
          ? `<span>🕵️ <strong>VS AI SEEKER</strong></span><span class="mg-pill amber">${soloState.phase === 'hiding' ? 'HIDE' : 'SURVIVE'} ${formatClock(remain)}</span>`
          : `<span>🕵️ <strong>VS AI HIDERS</strong></span><span class="mg-pill green">${soloState.caughtCount}/${soloBots.length} CAUGHT</span><span class="mg-pill">${formatClock(remain)}</span>`) +
        `<button id="mgStopActiveBtn" type="button">Leave</button>`;
      document.getElementById('mgStopActiveBtn')?.addEventListener('click', stopSoloMode);
      return;
    }
    const selfId = getSelfId();

    if (hsState.phase !== 'idle') {
      const remain = Math.max(0, (hsState.phaseEndsAt - Date.now()) / 1000);
      const isSeeker = hsState.seekerIds.includes(selfId);
      const isCaught = hsState.caughtIds.includes(selfId);
      const role = isSeeker ? 'SEEKER' : isCaught ? 'CAUGHT' : 'HIDER';
      const totalHiders = Math.max(0, hsState.participants.length - hsState.seekerIds.length);
      const leftHiders = Math.max(0, totalHiders - hsState.caughtIds.length);

      const slowNote = !isSeeker && !isCaught && hsState.phase === 'seeking'
        ? `<span class="mg-pill amber">STEALTH SPEED</span>`
        : '';
      hudEl.classList.add('visible');
      hudEl.innerHTML =
        `<span>🕵️ <strong>HIDE & SEEK</strong></span>` +
        `<span class="mg-pill">${hsState.phase === 'hiding' ? 'HIDE' : hsState.phase === 'seeking' ? 'SEEK' : 'END'} ${formatClock(remain)}</span>` +
        `<span class="mg-pill">${leftHiders}/${totalHiders} Left</span>` +
        `<span class="mg-pill ${isSeeker ? 'red' : isCaught ? 'amber' : 'green'}">${role}</span>` +
        slowNote;

      if (blindfoldEl) {
        const showBlind = hsState.phase === 'hiding' && isSeeker;
        blindfoldEl.classList.toggle('visible', showBlind);
        if (blindfoldTimerEl && showBlind) {
          blindfoldTimerEl.textContent = `${Math.ceil(remain)}s`;
        }
      }
      return;
    }

    if (blindfoldEl) blindfoldEl.classList.remove('visible');

    if (fbState.phase !== 'idle') {
      const myTeam = fbState.teams?.[selfId];
      const tag = fbState.mode === 'penalty'
        ? `PEN R${fbState.penalty.round} · ${fbState.penalty.turn.toUpperCase()} KICK`
        : formatClock(fbState.timeLeft);
      hudEl.classList.add('visible');
      hudEl.innerHTML =
        `<span>⚽ <strong>TURF</strong></span>` +
        `<span class="mg-pill blue">BLUE ${fbState.scoreBlue}</span>` +
        `<span class="mg-pill red">RED ${fbState.scoreRed}</span>` +
        `<span class="mg-pill">${tag}</span>` +
        (myTeam && myTeam !== 'spec'
          ? `<span class="mg-pill ${myTeam}">${myTeam.toUpperCase()}</span>`
          : '');
      return;
    }

    hudEl.classList.remove('visible');
  }

  function areNametagsHidden() {
    return hsState.phase === 'hiding' || hsState.phase === 'seeking';
  }

  function isMovementLocked() {
    const selfId = getSelfId();
    return hsState.phase === 'hiding' && hsState.seekerIds.includes(selfId);
  }

  function getSpeedLimits() {
    const selfId = getSelfId();
    if (hsState.phase !== 'seeking') return null;
    if (!selfId || !hsState.participants.includes(selfId)) return null;
    if (hsState.seekerIds.includes(selfId) || hsState.caughtIds.includes(selfId)) return null;
    // Uncaught Hiders move slowly during seeking so spotting them leads to a clean catch
    return { walk: 3.8, sprint: 5.2 };
  }

  function isTeleportBlocked() {
    if (soloMode === 'ai_seeker' || soloMode === 'ai_hiders' || soloMode === 'ai_penalty') return true;
    const selfId = getSelfId();
    if (fbState.phase === 'playing' && fbState.teams?.[selfId] && fbState.teams[selfId] !== 'spec') {
      return true;
    }
    if (hsState.phase !== 'hiding' && hsState.phase !== 'seeking') return false;
    return hsState.participants.includes(selfId) && !hsState.caughtIds.includes(selfId);
  }

  function findNearbyCatchTarget() {
    const selfId = getSelfId();
    if (hsState.phase !== 'seeking' || !hsState.seekerIds.includes(selfId)) return null;
    const localPlayer = getLocalPlayer();
    const remotes = getRemotePlayers();
    let best = null;
    let bestDist = 3.0;
    for (const rp of remotes.values()) {
      if (!hsState.participants.includes(rp.id)) continue;
      if (hsState.seekerIds.includes(rp.id) || hsState.caughtIds.includes(rp.id)) continue;
      const dY = Math.abs(rp.avatar.position.y - localPlayer.position.y);
      if (dY > 1.8) continue;
      const d = Math.hypot(
        rp.avatar.position.x - localPlayer.position.x,
        rp.avatar.position.z - localPlayer.position.z
      );
      if (d < bestDist) {
        bestDist = d;
        best = rp;
      }
    }
    return best;
  }

  function findNearbySoloHider() {
    if (soloMode !== 'ai_hiders') return null;
    const lp = getLocalPlayer();
    for (const bot of soloBots) {
      if (bot.caught) continue;
      if (Math.hypot(bot.avatar.position.x - lp.position.x, bot.avatar.position.z - lp.position.z) < 3.4) {
        return bot;
      }
    }
    return null;
  }

  function tryAction() {
    // Priority 0: Solo AI Hide & Seek Catch
    const soloTarget = findNearbySoloHider();
    if (soloTarget) {
      soloTarget.caught = true;
      soloTarget.avatar.visible = false;
      soloState.caughtCount += 1;
      audio?.playCatch?.();
      showBanner(`CAUGHT ${soloTarget.name}!`, '#fbbf24', 1800);
      if (soloState.caughtCount >= soloBots.length) {
        audio?.playGoal?.();
        showBanner('ALL AI HIDERS CAUGHT! YOU WIN!', '#34d399', 3600);
        onToast?.('🏆 Victory! You found all 3 AI Hiders!');
        setTimeout(() => stopSoloMode(), 3200);
      }
      return true;
    }

    // Priority 0.5: Solo AI Penalty Kick
    if (soloMode === 'ai_penalty' && soloState.phase === 'aim' && kickCooldown <= 0) {
      const lp = getLocalPlayer();
      const d = Math.hypot(ballTarget.x - lp.position.x, ballTarget.z - lp.position.z);
      if (d < 3.6) {
        const dirX = Math.sin(lp.rotation.y);
        const dirZ = Math.cos(lp.rotation.y);
        soloState.ballVx = dirX * 22.0;
        soloState.ballVz = dirZ * 22.0;
        soloState.ballVy = 2.9;
        soloState.phase = 'shot';
        soloState.keeperReactionTimer = 0.22 + Math.random() * 0.22;
        audio?.playKick?.();
        onFootballKick?.();
        kickCooldown = 0.35;
        return true;
      }
    }

    // Priority 1: Hide & Seek Catch
    const target = findNearbyCatchTarget();
    if (target) {
      sendPacket({ type: 'hs_catch', targetId: target.id });
      onToast?.(`🎯 Tagged ${target.name}!`);
      return true;
    }
    // Priority 2: Turf Football Kick
    if (fbState.phase === 'playing' && kickCooldown <= 0) {
      const localPlayer = getLocalPlayer();
      const d = Math.hypot(ballTarget.x - localPlayer.position.x, ballTarget.z - localPlayer.position.z);
      if (d < 3.0 && Math.abs(localPlayer.position.y) < 1.8) {
        const dirX = Math.sin(localPlayer.rotation.y);
        const dirZ = Math.cos(localPlayer.rotation.y);
        const isPenalty = fbState.mode === 'penalty';
        sendPacket({
          type: 'fb_kick',
          dirX,
          dirZ,
          power: isPenalty ? 21.0 : 16.5,
          lift: isPenalty ? 3.1 : 2.6,
        });
        audio?.playKick?.();
        onFootballKick?.();
        kickCooldown = 0.25;
        return true;
      }
    }
    return false;
  }

  function handleServerMessage(msg) {
    if (!msg || typeof msg.type !== 'string') return false;

    if (msg.type === 'welcome') {
      if (pitchInfo) sendPacket({ type: 'fb_pitch', pitch: pitchInfo });
      if (msg.fbState) handleServerMessage(msg.fbState);
      if (msg.hsState) handleServerMessage(msg.hsState);
      return false; // Let multiplayer.js keep processing welcome
    }

    if (msg.type === 'fb_state') {
      fbState = msg;
      if (msg.ball) {
        ballTarget.set(msg.ball.x, msg.ball.y, msg.ball.z);
        ballVelX = msg.ball.vx || 0;
        ballVelZ = msg.ball.vz || 0;
      }
      const showBall = msg.phase !== 'idle';
      ballMesh.visible = showBall;
      ballShadow.visible = showBall;
      if (showBall && ballMesh.position.lengthSq() < 0.01) {
        ballMesh.position.copy(ballTarget);
      }
      syncPlayerRingsAndNametags();
      renderLobby();
      renderHud();
      syncLobbyCardUI();
      return true;
    }

    if (msg.type === 'fb_event') {
      if (msg.event === 'started') {
        audio?.playWhistle?.();
        showBanner(msg.mode === 'penalty' ? 'PENALTY SHOOTOUT!' : 'KICKOFF! GO!', '#38bdf8', 2200);
        onToast?.(`⚽ ${msg.by || 'Someone'} started Turf ${msg.mode === 'penalty' ? 'Penalties' : 'Football'}!`);
        if (fbState.teams?.[getSelfId()] && fbState.teams[getSelfId()] !== 'spec') {
          onTeleportToTurf?.();
        }
      } else if (msg.event === 'goal') {
        const col = msg.team === 'blue' ? '#60a5fa' : '#f87171';
        showBanner(`GOAL! ${msg.team.toUpperCase()} (${msg.scoreBlue}-${msg.scoreRed})`, col, 2400);
        audio?.playGoal?.();
        if (msg.scorer) onToast?.(`⚽ GOAL by ${msg.scorer} for ${msg.team.toUpperCase()}!`);
      } else if (msg.event === 'miss') {
        showBanner('MISSED / SAVED!', '#fbbf24', 1600);
        audio?.playTick?.();
      } else if (msg.event === 'ended') {
        const title = msg.winner === 'draw' ? `DRAW ${msg.scoreBlue}-${msg.scoreRed}` : `${msg.winner.toUpperCase()} WINS! ${msg.scoreBlue}-${msg.scoreRed}`;
        showBanner(title, '#34d399', 4000);
        audio?.playGoal?.();
        onToast?.(`🏆 Football Finished: ${title}`);
      }
      return true;
    }

    if (msg.type === 'hs_state') {
      hsState = msg;
      syncPlayerRingsAndNametags();
      renderLobby();
      renderHud();
      syncLobbyCardUI();
      return true;
    }

    if (msg.type === 'hs_event') {
      const selfId = getSelfId();
      if (msg.event === 'need_players') {
        onToast?.('🕵️ Need 2+ joined players to start Hide & Seek!');
      } else if (msg.event === 'hiding') {
        const isSeeker = hsState.seekerIds.includes(selfId);
        if (isSeeker) {
          onTeleportToGate1?.();
          showBanner('YOU ARE THE SEEKER! WAIT 25s', '#f43f5e', 3000);
        } else if (hsState.participants.includes(selfId)) {
          showBanner('HIDE NOW! (25 SECONDS)', '#34d399', 3000);
        }
        onToast?.(`🕵️ Hide & Seek started by ${msg.by || 'host'}! Nametags hidden!`);
      } else if (msg.event === 'seeking') {
        showBanner('SEEKERS RELEASED!', '#f97316', 2600);
        audio?.playTick?.();
        onToast?.('🚨 Seekers are loose across campus! Stay hidden!');
      } else if (msg.event === 'caught') {
        showBanner(`${msg.hiderName} CAUGHT!`, '#fbbf24', 2200);
        audio?.playCatch?.();
        onToast?.(`🎯 ${msg.seekerName} caught ${msg.hiderName}!`);
      } else if (msg.event === 'ended') {
        const txt = msg.winner === 'seekers' ? 'SEEKERS WIN!' : 'HIDERS WIN!';
        showBanner(txt, msg.winner === 'seekers' ? '#f43f5e' : '#34d399', 4500);
        audio?.playGoal?.();
        onToast?.(`🏆 Hide & Seek Over: ${txt}`);
      }
      return true;
    }

    return false;
  }

  function updateSoloModes(dt) {
    if (!soloMode) return;
    const lp = getLocalPlayer();

    if (soloMode === 'ai_penalty') {
      const p = pitchInfo || { cx: -3.5, cz: 132.0, angle: 0, pitchLength: 52, pitchWidth: 32, goalWidth: 7.2 };
      const halfL = p.pitchLength / 2;
      const halfG = p.goalWidth / 2;
      const keeper = soloBots[0];

      if (soloState.phase === 'shot') {
        soloState.ballVy -= 18 * dt;
        ballTarget.x += soloState.ballVx * dt;
        ballTarget.y += soloState.ballVy * dt;
        ballTarget.z += soloState.ballVz * dt;
        if (ballTarget.y <= 0.36) {
          ballTarget.y = 0.36;
          soloState.ballVy = Math.abs(soloState.ballVy) > 1.2 ? -soloState.ballVy * 0.5 : 0;
          soloState.ballVx *= Math.pow(0.65, dt);
          soloState.ballVz *= Math.pow(0.65, dt);
        }
        ballVelX = soloState.ballVx;
        ballVelZ = soloState.ballVz;

        const { lx, lz } = worldToPitch(ballTarget.x, ballTarget.z);
        if (soloState.keeperReactionTimer > 0) {
          soloState.keeperReactionTimer -= dt;
        } else {
          const mistake = Math.sin(soloState.round * 2.1) * 1.15;
          soloState.keeperTargetLz = Math.max(-halfG + 0.5, Math.min(halfG - 0.5, lz + mistake));
        }
        soloState.keeperLz = THREE.MathUtils.lerp(soloState.keeperLz, soloState.keeperTargetLz, Math.min(1, dt * 4.4));
        if (keeper) {
          const kp = pitchToWorld(halfL - 0.85, soloState.keeperLz);
          keeper.avatar.position.set(kp.x, 0, kp.z);
          keeper.avatar.userData.leftArm.rotation.x = -1.6;
          keeper.avatar.userData.rightArm.rotation.x = -1.6;
        }

        const saved = Math.abs(lx - (halfL - 0.85)) < 1.1 && Math.abs(lz - soloState.keeperLz) < 1.25 && ballTarget.y < 2.1;
        const scored = lx >= halfL - 0.15 && Math.abs(lz) < halfG - 0.1 && ballTarget.y < 2.4;
        const missed = lx >= halfL + 0.4 || Math.abs(lz) > halfG + 3.5 || Math.hypot(soloState.ballVx, soloState.ballVz) < 0.8;

        if (saved || scored || missed) {
          soloState.phase = 'pause';
          soloState.phaseEndsAt = Date.now() + 1900;
          if (scored && !saved) {
            soloState.goals += 1;
            audio?.playGoal?.();
            showBanner(`GOAL! (${soloState.goals}-${soloState.saves})`, '#34d399', 1800);
          } else {
            soloState.saves += 1;
            audio?.playWhistle?.();
            showBanner(saved ? 'AI KEEPER SAVED!' : 'WIDE / MISSED!', '#f87171', 1600);
            if (saved) {
              soloState.ballVx = -soloState.ballVx * 0.5;
              soloState.ballVz = -soloState.ballVz * 0.3;
            }
          }
        }
      } else if (soloState.phase === 'pause' && Date.now() >= soloState.phaseEndsAt) {
        if (keeper) {
          keeper.avatar.userData.leftArm.rotation.x = 0;
          keeper.avatar.userData.rightArm.rotation.x = 0;
        }
        if (soloState.round >= soloState.maxRounds) {
          const won = soloState.goals > soloState.saves;
          showBanner(won ? `YOU WIN! ${soloState.goals}-${soloState.saves}` : `FULL TIME ${soloState.goals}-${soloState.saves}`, won ? '#34d399' : '#fbbf24', 3600);
          onToast?.(`🏆 Solo Penalties finished: ${soloState.goals} goals, ${soloState.saves} saved/missed.`);
          stopSoloMode();
        } else {
          soloState.round += 1;
          resetSoloPenaltySpot();
        }
      }
      renderHud();
      return;
    }

    if (soloMode === 'ai_seeker') {
      const bot = soloBots[0];
      if (!bot) return;
      const now = Date.now();
      if (soloState.phase === 'hiding') {
        if (now >= soloState.phaseEndsAt) {
          soloState.phase = 'seeking';
          soloState.phaseEndsAt = now + 60000;
          showBanner('AI SEEKER RELEASED!', '#f43f5e', 2400);
          audio?.playWhistle?.(true);
        }
        renderHud();
        return;
      }
      if (now >= soloState.phaseEndsAt) {
        audio?.playGoal?.();
        showBanner('YOU SURVIVED! VICTORY!', '#34d399', 3600);
        onToast?.('🏆 You outlasted the AI Seeker for 60 s!');
        stopSoloMode();
        return;
      }
      const spots = getCampusSpots?.() || [];
      const distPlayer = Math.hypot(lp.position.x - bot.avatar.position.x, lp.position.z - bot.avatar.position.z);
      let tx = lp.position.x;
      let tz = lp.position.z;
      let speed = 5.4;
      if (distPlayer > 14 && spots.length > 0) {
        const sp = spots[bot.spotIdx % spots.length];
        tx = sp.x;
        tz = sp.z;
        if (Math.hypot(tx - bot.avatar.position.x, tz - bot.avatar.position.z) < 2.5) {
          bot.spotIdx = (bot.spotIdx + 1) % spots.length;
        }
      } else {
        speed = 6.9;
      }
      const dx = tx - bot.avatar.position.x;
      const dz = tz - bot.avatar.position.z;
      const len = Math.hypot(dx, dz) || 1;
      const dirX = dx / len;
      const dirZ = dz / len;
      const stepLen = speed * dt;

      const curX = bot.avatar.position.x;
      const curY = bot.avatar.position.y;
      const curZ = bot.avatar.position.z;
      const probe = new THREE.Vector3(curX + dirX * stepLen, curY, curZ + dirZ * stepLen);
      resolveWorldCollisions?.(probe, 0.65);

      const movedDirect = Math.hypot(probe.x - curX, probe.z - curZ);
      const useWallSlide = resolveWorldCollisions && (movedDirect < stepLen * 0.55 || (bot.steerCommitTimer || 0) > 0);
      if (useWallSlide) {
        if (movedDirect < stepLen * 0.55) {
          if (!bot.steerCommitTimer || bot.steerCommitTimer <= 0) {
            bot.steerSide = bot.steerSide || 1;
            bot.steerCommitTimer = 0.75;
          }
        }
        bot.steerCommitTimer = Math.max(0, (bot.steerCommitTimer || 0) - dt);
        const side = bot.steerSide || 1;
        const slideX = -dirZ * side;
        const slideZ = dirX * side;
        const tryA = new THREE.Vector3(curX + slideX * stepLen, curY, curZ + slideZ * stepLen);
        resolveWorldCollisions(tryA, 0.65);
        const distA = Math.hypot(tryA.x - curX, tryA.z - curZ);

        if (distA < stepLen * 0.35) {
          // Corner reached — flip side and re-commit!
          bot.steerSide = -side;
          bot.steerCommitTimer = 0.75;
          const tryB = new THREE.Vector3(curX - slideX * stepLen, curY, curZ - slideZ * stepLen);
          resolveWorldCollisions(tryB, 0.65);
          probe.copy(tryB);
        } else {
          probe.copy(tryA);
        }

        // Release wall-slide early once the direct path ahead opens up clearly
        if (movedDirect > stepLen * 0.85) {
          bot.steerCommitTimer = 0;
        }

        bot.stuckTimer = (bot.stuckTimer || 0) + dt;
        if (bot.stuckTimer > 4.5 && spots.length > 0) {
          bot.spotIdx = (bot.spotIdx + 1) % spots.length;
          bot.stuckTimer = 0;
          bot.steerCommitTimer = 0;
        }
      } else {
        bot.stuckTimer = 0;
      }

      const fy = getFloorHeight ? getFloorHeight(probe.x, probe.z, probe.y) : 0;
      bot.avatar.position.set(probe.x, fy, probe.z);
      const stepDx = probe.x - curX;
      const stepDz = probe.z - curZ;
      if (Math.hypot(stepDx, stepDz) > 0.002) {
        bot.avatar.rotation.y = Math.atan2(stepDx, stepDz);
      }
      bot.walkCycle += dt * 10;
      const sw = Math.sin(bot.walkCycle) * 0.6;
      bot.avatar.userData.leftLeg.rotation.x = sw;
      bot.avatar.userData.rightLeg.rotation.x = -sw;
      bot.avatar.userData.leftArm.rotation.x = -sw * 0.7;
      bot.avatar.userData.rightArm.rotation.x = sw * 0.7;
      if (distPlayer < 2.6 && Math.abs(lp.position.y) < 1.8) {
        audio?.playCatch?.();
        showBanner('AI SEEKER CAUGHT YOU!', '#f43f5e', 3400);
        onToast?.('Caught by AI Seeker — try another hiding spot!');
        stopSoloMode();
      }
      renderHud();
      return;
    }

    if (soloMode === 'ai_hiders') {
      if (Date.now() >= soloState.phaseEndsAt) {
        showBanner('TIME UP! HIDERS WIN', '#fbbf24', 3400);
        stopSoloMode();
        return;
      }
      renderHud();
    }
  }

  function update(dt) {
    if (kickCooldown > 0) kickCooldown = Math.max(0, kickCooldown - dt);
    updateSoloModes(dt);

    // Animate glowing 3D circle lobbies & auto-join / auto-leave detection
    const lp = getLocalPlayer();
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.0045);
    let insideZoneId = null;
    for (const lv of lobbyVisuals) {
      const st = lv.zone.id === 'hs' ? hsState : fbState;
      const busy = st.phase !== 'idle' || Boolean(soloMode);
      lv.group.visible = !busy;
      if (busy) continue;
      lv.outerRing.material.opacity = 0.65 + pulse * 0.32;
      lv.innerDisc.material.opacity = 0.1 + pulse * 0.11;
      lv.curtain.material.opacity = 0.48 + pulse * 0.28;
      lv.badge.position.y = 2.48 + pulse * 0.18;
      if (lp) {
        const d = Math.hypot(lp.position.x - lv.zone.x, lp.position.z - lv.zone.z);
        const thresh = activeLobbyId === lv.zone.id ? lv.zone.radius + 0.85 : lv.zone.radius + 0.18;
        if (d <= thresh && Math.abs(lp.position.y) < 1.8) {
          insideZoneId = lv.zone.id;
        }
      }
    }
    if (insideZoneId !== activeLobbyId) {
      const anyBusy = hsState.phase !== 'idle' || fbState.phase !== 'idle' || Boolean(soloMode);
      // Only leave the lobby on server while IDLE — never auto-leave when a match starts & hides the circle!
      if (!anyBusy) {
        if (activeLobbyId === 'hs') sendPacket({ type: 'hs_leave' });
        if (activeLobbyId === 'fb') sendPacket({ type: 'fb_leave' });
      }
      activeLobbyId = insideZoneId;
      if (!anyBusy) {
        if (activeLobbyId === 'hs') {
          sendPacket({ type: 'hs_join' });
          audio?.playClick?.();
        } else if (activeLobbyId === 'fb') {
          sendPacket({ type: 'fb_join' });
          audio?.playClick?.();
        }
      }
      lastLobbySignature = '';
    }
    syncLobbyCardUI();

    // Smooth soccer ball interpolation & visual rolling spin
    if (ballMesh.visible) {
      const lerpAmt = 1 - Math.exp(-15 * dt);
      ballMesh.position.lerp(ballTarget, lerpAmt);
      ballMesh.rotation.z -= ballVelX * dt * 2.2;
      ballMesh.rotation.x += ballVelZ * dt * 2.2;
      ballShadow.position.set(ballMesh.position.x, 0.085, ballMesh.position.z);
      const scale = Math.max(0.55, 1.0 - (ballMesh.position.y - 0.36) * 0.14);
      ballShadow.scale.setScalar(scale);
    }

    // Refresh timer HUD & blindfold smoothly
    if (hsState.phase !== 'idle' || fbState.phase !== 'idle') {
      renderHud();
      syncPlayerRingsAndNametags();
    }

    // Dynamic Kick / Catch action button visibility
    if (actionBtnEl) {
      const soloTarget = findNearbySoloHider();
      const target = soloTarget ? { id: 'solo', name: soloTarget.name } : findNearbyCatchTarget();
      if (target) {
        if (lastActionType !== 'catch' || lastCatchTargetId !== target.id) {
          lastActionType = 'catch';
          lastCatchTargetId = target.id;
          actionBtnEl.textContent = `🎯 Catch ${target.name} [E]`;
          actionBtnEl.classList.add('visible', 'catch');
          actionBtnEl.classList.remove('kick');
        }
      } else if (fbState.phase === 'playing' || (soloMode === 'ai_penalty' && soloState.phase === 'aim')) {
        const p = getLocalPlayer();
        const nearBall =
          Math.hypot(ballTarget.x - p.position.x, ballTarget.z - p.position.z) < 3.0 &&
          Math.abs(p.position.y) < 1.8;
        if (nearBall) {
          if (lastActionType !== 'kick') {
            lastActionType = 'kick';
            lastCatchTargetId = null;
            actionBtnEl.textContent = '⚽ Kick [E]';
            actionBtnEl.classList.add('visible', 'kick');
            actionBtnEl.classList.remove('catch');
          }
        } else if (lastActionType !== null) {
          lastActionType = null;
          actionBtnEl.classList.remove('visible', 'kick', 'catch');
        }
      } else if (lastActionType !== null) {
        lastActionType = null;
        actionBtnEl.classList.remove('visible', 'kick', 'catch');
      }
    }
  }

  // --- Wire UI Listeners ---
  openHudBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    openModal();
  });
  openPauseBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    openModal();
  });
  closeBtnEl?.addEventListener('click', closeModal);
  actionBtnEl?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    tryAction();
  });

  fbJoinBlueBtn?.addEventListener('click', () => {
    sendPacket({ type: 'fb_join', team: 'blue' });
    onTeleportToTurf?.();
    closeModal();
  });
  fbJoinRedBtn?.addEventListener('click', () => {
    sendPacket({ type: 'fb_join', team: 'red' });
    onTeleportToTurf?.();
    closeModal();
  });
  fbLeaveBtn?.addEventListener('click', () => sendPacket({ type: 'fb_leave' }));
  fbStartMatchBtn?.addEventListener('click', () => {
    sendPacket({ type: 'fb_start', mode: 'match' });
    closeModal();
  });
  fbStartPenaltyBtn?.addEventListener('click', () => {
    sendPacket({ type: 'fb_start', mode: 'penalty' });
    closeModal();
  });
  fbResetBallBtn?.addEventListener('click', () => {
    if (soloMode === 'ai_penalty') resetSoloPenaltySpot();
    else sendPacket({ type: 'fb_reset_ball' });
  });
  fbStopBtn?.addEventListener('click', () => {
    if (soloMode === 'ai_penalty') stopSoloMode();
    else sendPacket({ type: 'fb_stop' });
  });
  fbAiPenaltyBtn?.addEventListener('click', startSoloAiPenalty);

  hsJoinBtn?.addEventListener('click', () => {
    sendPacket({ type: 'hs_join' });
    onToast?.('🕵️ Joined Hide & Seek lobby!');
  });
  hsLeaveBtn?.addEventListener('click', () => {
    sendPacket({ type: 'hs_leave' });
    onToast?.('Left Hide & Seek.');
  });
  hsStartBtn?.addEventListener('click', () => {
    sendPacket({ type: 'hs_start' });
    closeModal();
  });
  hsStopBtn?.addEventListener('click', () => {
    if (soloMode === 'ai_seeker' || soloMode === 'ai_hiders') stopSoloMode();
    else sendPacket({ type: 'hs_stop' });
  });
  hsAiSeekerBtn?.addEventListener('click', startSoloAiSeeker);
  hsAiHidersBtn?.addEventListener('click', startSoloAiHiders);

  return {
    setPitchInfo: (info) => {
      pitchInfo = info;
      sendPacket({ type: 'fb_pitch', pitch: info });
    },
    setLobbyPosition: (id, x, z, y = 0.092) => {
      const zone = lobbyZones.find((l) => l.id === id);
      const vis = lobbyVisuals.find((v) => v.zone.id === id);
      if (zone) {
        zone.x = x;
        zone.z = z;
        zone.y = y;
      }
      if (vis) vis.group.position.set(x, y, z);
    },
    getLobbyZones: () => lobbyZones,
    getBallPosition: () => (ballMesh.visible ? ballMesh.position : null),
    handleServerMessage,
    update,
    tryAction,
    isMovementLocked,
    getSpeedLimits,
    isTeleportBlocked,
    areNametagsHidden,
    isHideSeekActive: () =>
      hsState.phase !== 'idle' || soloMode === 'ai_seeker' || soloMode === 'ai_hiders',
    isAnyGameActive: () =>
      hsState.phase !== 'idle' ||
      fbState.phase !== 'idle' ||
      Boolean(soloMode),
    getMaxCameraDistance: () => {
      if (hsState.phase !== 'idle' || soloMode === 'ai_seeker' || soloMode === 'ai_hiders') {
        return 15;
      }
      if (fbState.phase !== 'idle' || soloMode === 'ai_penalty') {
        return 24;
      }
      return 420;
    },
    openModal,
    closeModal,
    isModalOpen: () => modalOpen,
  };
}
