import * as THREE from 'three';
import { createPlayerNametag } from './textures.js';
import {
  sanitizeAvatarConfig,
  defaultAvatarConfigFromSeed,
  avatarConfigKey,
} from './avatarConfig.js';
import { createAvatarPreview } from './avatarPreview.js';
import { createAvatarCreatorUI } from './avatarCreatorUI.js';

const PRESET_SHIRT_COLORS = [
  '#2563eb',
  '#16a34a',
  '#dc2626',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#db2777',
  '#475569',
];

const STORAGE_NAME_KEY = 'vpm_campus_player_name';
const STORAGE_COLOR_KEY = 'vpm_campus_shirt_color';
const STORAGE_GENDER_KEY = 'vpm_campus_player_gender';
const STORAGE_AVATAR_CONFIG_KEY = 'vpm_campus_avatar_config_v1';
const STORAGE_AVATAR_LOCK_KEY = 'vpm_campus_avatar_seed_lock_v1';
const STORAGE_FLOATING_CHAT_KEY = 'vpm_campus_floating_chat_v1';
const STATE_SEND_INTERVAL_MS = 55;
const KEEPALIVE_INTERVAL_MS = 1500;
const MAX_CHAT_MESSAGES = 50;
const MAX_FLOATING_MESSAGES = 5;

function safeGetStorage(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage restriction errors in sandboxed webviews
  }
}

function getWebSocketCandidates() {
  const configured = import.meta.env?.VITE_WS_URL;
  if (configured) return [configured];
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const primary = `${protocol}//${window.location.host}/ws`;
  // In Vite dev (port 5173), fall back directly to port 3000 if proxy isn't active
  if (window.location.port === '5173') {
    return [primary, `${protocol}//${window.location.hostname}:3000/ws`];
  }
  return [primary];
}

function disposeMeshTree(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

function disposeAvatarResources(avatar, nametag) {
  disposeMeshTree(avatar);
  if (nametag?.material) {
    if (nametag.material.map) nametag.material.map.dispose();
    nametag.material.dispose();
  }
}

export function createMultiplayerManager({
  scene,
  createAvatar,
  applyAvatarSeed,
  createCoffeeCup,
  createHeldItem,
  onRemoteThrow,
  onRemoteEmote,
  setAvatarSeatedPose,
  getLocalState,
  onLocalProfileChange,
  onTimeSync,
  onModalVisibilityChange,
  onChatFocusRequest,
  onChatBlurRequest,
  onCustomMessage,
}) {
  const remotePlayers = new Map();
  let ws = null;
  let selfId = null;
  let hasEnteredCampus = false;
  let isModalOpen = true;
  let reconnectAttempts = 0;
  let reconnectTimer = null;
  let connectTimer = null;
  let wsCandidateIndex = 0;
  let lastStateSentAt = 0;
  let lastSentKey = '';
  let connectionState = 'connecting';

  const rawSavedName = safeGetStorage(STORAGE_NAME_KEY) || '';
  const rawSavedColor = safeGetStorage(STORAGE_COLOR_KEY) || '';
  const savedName = rawSavedName.trim().slice(0, 20);
  const savedColor = /^#[0-9a-fA-F]{6}$/.test(rawSavedColor)
    ? rawSavedColor.toLowerCase()
    : PRESET_SHIRT_COLORS[Math.floor(Math.random() * PRESET_SHIRT_COLORS.length)];

  const savedGenderRaw = safeGetStorage(STORAGE_GENDER_KEY);
  const savedGender = savedGenderRaw === 'female' ? 'female' : savedGenderRaw === 'unisex' ? 'unisex' : 'male';
  const defaultName = savedName || `Student-${Math.floor(100 + Math.random() * 900)}`;

  let savedAvatarConfig = null;
  try {
    const rawCfg = safeGetStorage(STORAGE_AVATAR_CONFIG_KEY);
    if (rawCfg) savedAvatarConfig = JSON.parse(rawCfg);
  } catch {
    savedAvatarConfig = null;
  }
  const initialAvatarConfig = savedAvatarConfig
    ? sanitizeAvatarConfig(savedAvatarConfig, defaultName, savedColor, savedGender)
    : defaultAvatarConfigFromSeed(defaultName, savedColor, savedGender);

  const localProfile = {
    name: defaultName,
    shirtColor: initialAvatarConfig.topColor,
    gender: initialAvatarConfig.gender,
    avatarConfig: initialAvatarConfig,
  };
  let draftConfig = { ...initialAvatarConfig };
  let seedLocked = safeGetStorage(STORAGE_AVATAR_LOCK_KEY) !== '0';

  // DOM references
  const modalEl = document.getElementById('mpJoinModal');
  const modalTitleEl = document.getElementById('mpJoinTitle');
  const joinFormEl = document.getElementById('mpJoinForm');
  const nameInputEl = document.getElementById('mpNameInput');
  const joinButtonEl = document.getElementById('mpJoinButton');
  const seedLockEl = document.getElementById('avSeedLockToggle');
  const previewCanvasEl = document.getElementById('avatarPreviewCanvas');
  const previewFallbackEl = document.getElementById('avatarPreviewFallback');
  const zoomBodyBtnEl = document.getElementById('avZoomBodyBtn');
  const zoomFaceBtnEl = document.getElementById('avZoomFaceBtn');
  const spinFrontBtnEl = document.getElementById('avSpinFrontBtn');
  const spinBackBtnEl = document.getElementById('avSpinBackBtn');

  const avatarPreview = createAvatarPreview(previewCanvasEl, previewFallbackEl);
  const creatorUI = createAvatarCreatorUI({
    tabsEl: document.getElementById('avatarCreatorTabs'),
    bodyEl: document.getElementById('avatarCreatorBody'),
    randomAllBtn: document.getElementById('avRandomAllBtn'),
    randomColorsBtn: document.getElementById('avRandomColorsBtn'),
    onChange: (nextCfg) => {
      draftConfig = nextCfg;
      avatarPreview.update(draftConfig, nameInputEl.value.trim() || localProfile.name);
    },
  });

  if (seedLockEl) {
    seedLockEl.checked = seedLocked;
    seedLockEl.addEventListener('change', () => {
      seedLocked = Boolean(seedLockEl.checked);
      safeSetStorage(STORAGE_AVATAR_LOCK_KEY, seedLocked ? '1' : '0');
    });
  }

  zoomBodyBtnEl?.addEventListener('click', () => {
    avatarPreview.setZoomMode('body');
    zoomBodyBtnEl.classList.add('active');
    zoomFaceBtnEl?.classList.remove('active');
  });
  zoomFaceBtnEl?.addEventListener('click', () => {
    avatarPreview.setZoomMode('face');
    zoomFaceBtnEl.classList.add('active');
    zoomBodyBtnEl?.classList.remove('active');
  });
  spinFrontBtnEl?.addEventListener('click', () => avatarPreview.setAngle(0.15));
  spinBackBtnEl?.addEventListener('click', () => avatarPreview.setAngle(Math.PI - 0.15));

  nameInputEl?.addEventListener('input', () => {
    if (!seedLocked) {
      draftConfig = defaultAvatarConfigFromSeed(
        nameInputEl.value.trim() || 'Student',
        draftConfig.topColor,
        draftConfig.gender
      );
      creatorUI.setConfig(draftConfig);
      avatarPreview.update(draftConfig, nameInputEl.value.trim() || 'Student');
    }
  });

  const statusDotEl = document.getElementById('mpStatusDot');
  const statusTextEl = document.getElementById('mpStatusText');
  const toggleRosterBtnEl = document.getElementById('mpToggleRosterBtn');
  const playerListEl = document.getElementById('mpPlayerList');

  const chatMessagesEl = document.getElementById('mpChatMessages');
  const chatFormEl = document.getElementById('mpChatForm');
  const chatInputEl = document.getElementById('mpChatInput');
  const floatingChatFeedEl = document.getElementById('floatingChatFeed');
  const floatingChatToggleEl = document.getElementById('settingFloatingChat');

  let floatingChatEnabled = safeGetStorage(STORAGE_FLOATING_CHAT_KEY) !== '0';
  function applyFloatingChatSetting() {
    document.body.classList.toggle('floating-chat-off', !floatingChatEnabled);
    if (floatingChatToggleEl) floatingChatToggleEl.checked = floatingChatEnabled;
    if (!floatingChatEnabled && floatingChatFeedEl) floatingChatFeedEl.innerHTML = '';
  }
  applyFloatingChatSetting();
  floatingChatToggleEl?.addEventListener('change', () => {
    floatingChatEnabled = Boolean(floatingChatToggleEl.checked);
    safeSetStorage(STORAGE_FLOATING_CHAT_KEY, floatingChatEnabled ? '1' : '0');
    applyFloatingChatSetting();
  });

  let rosterExpanded = window.innerWidth > 900;
  toggleRosterBtnEl.textContent = rosterExpanded ? 'Hide' : 'Show';

  function renderColorSwatches() {
    // Handled by tabbed avatarCreatorUI
  }

  function setSelectedGender(gender) {
    const g = gender === 'female' ? 'female' : gender === 'unisex' ? 'unisex' : 'male';
    localProfile.gender = g;
    draftConfig = sanitizeAvatarConfig({ ...draftConfig, gender: g });
    creatorUI.setConfig(draftConfig);
  }

  function setSelectedColor(hex) {
    const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toLowerCase() : PRESET_SHIRT_COLORS[0];
    localProfile.shirtColor = normalized;
    draftConfig = sanitizeAvatarConfig({ ...draftConfig, topColor: normalized });
    creatorUI.setConfig(draftConfig);
  }

  function rgbToHex(rgb) {
    const match = rgb.match(/\d+/g);
    if (!match || match.length < 3) return '';
    return (
      '#' +
      match
        .slice(0, 3)
        .map((n) => Number(n).toString(16).padStart(2, '0'))
        .join('')
    );
  }

  function updateStatusUI() {
    const totalOnline = connectionState === 'connected' ? remotePlayers.size + 1 : 0;
    statusDotEl.dataset.state = connectionState;
    if (connectionState === 'connected') {
      statusTextEl.textContent = `${totalOnline} Online`;
    } else if (connectionState === 'connecting') {
      statusTextEl.textContent = 'Connecting...';
    } else {
      statusTextEl.textContent = 'Offline (Solo)';
    }

    playerListEl.innerHTML = '';
    if (!rosterExpanded) {
      playerListEl.style.display = 'none';
      return;
    }
    playerListEl.style.display = 'flex';

    const entries = [
      {
        name: `${localProfile.name} (You)`,
        shirtColor: localProfile.shirtColor,
        isSelf: true,
      },
      ...Array.from(remotePlayers.values()).map((rp) => ({
        name: rp.name,
        shirtColor: rp.shirtColor,
        isSelf: false,
      })),
    ];

    for (const entry of entries) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'mp-player-dot';
      dot.style.backgroundColor = entry.shirtColor;
      const label = document.createElement('span');
      label.textContent = entry.name;
      if (entry.isSelf) label.classList.add('mp-self');
      li.append(dot, label);
      playerListEl.appendChild(li);
    }

    if (connectionState !== 'connected' && remotePlayers.size === 0) {
      const hint = document.createElement('li');
      hint.className = 'mp-empty-hint';
      hint.style.cssText = 'color:#94a3b8;font-style:italic;font-size:10.5px;margin-top:2px;';
      hint.textContent =
        connectionState === 'connecting'
          ? 'Connecting to campus server...'
          : 'Solo mode — messages stay local';
      playerListEl.appendChild(hint);
    }
  }

  function appendChatLine({ name, shirtColor, text, isSystem = false }) {
    const row = document.createElement('div');
    row.className = isSystem ? 'mp-chat-line system' : 'mp-chat-line';
    if (isSystem) {
      row.textContent = text;
    } else {
      const author = document.createElement('span');
      author.className = 'mp-chat-author';
      author.style.color = shirtColor || '#93c5fd';
      author.textContent = `${name}: `;
      const body = document.createElement('span');
      body.textContent = text;
      row.append(author, body);
    }
    chatMessagesEl.appendChild(row);
    while (chatMessagesEl.children.length > MAX_CHAT_MESSAGES) {
      chatMessagesEl.removeChild(chatMessagesEl.firstChild);
    }
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;

    // Mirror non-system chat messages to transparent left-middle feed (shown when chat is closed)
    if (!isSystem && floatingChatEnabled && floatingChatFeedEl) {
      const fRow = document.createElement('div');
      fRow.className = 'floating-chat-line';
      const author = document.createElement('span');
      author.className = 'floating-chat-author';
      author.style.color = shirtColor || '#93c5fd';
      author.textContent = `${name}: `;
      const body = document.createElement('span');
      body.textContent = text;
      fRow.append(author, body);
      floatingChatFeedEl.appendChild(fRow);
      while (floatingChatFeedEl.children.length > MAX_FLOATING_MESSAGES) {
        floatingChatFeedEl.removeChild(floatingChatFeedEl.firstChild);
      }
      setTimeout(() => fRow.classList.add('fading'), 13000);
      setTimeout(() => fRow.remove(), 14000);
    }
  }

  function upsertRemotePlayer(data) {
    if (!data || !data.id || data.id === selfId) return;

    let rp = remotePlayers.get(data.id);
    const incomingGender = data.gender === 'female' ? 'female' : data.gender === 'unisex' ? 'unisex' : 'male';
    const incomingCfg = sanitizeAvatarConfig(data.avatarConfig, data.name, data.shirtColor, incomingGender);
    const incomingKey = avatarConfigKey(incomingCfg);
    if (!rp) {
      const avatar = createAvatar({
        shirtColor: incomingCfg.topColor,
        seed: data.name,
        gender: incomingCfg.gender,
        avatarConfig: incomingCfg,
      });
      avatar.position.set(data.x ?? 0, data.y ?? 0, data.z ?? 0);
      avatar.rotation.y = data.yaw ?? 0;

      const nametag = createPlayerNametag(data.name, incomingCfg.topColor);
      nametag.position.set(0, data.isSeated ? 2.25 : 2.55, 0);
      avatar.add(nametag);
      scene.add(avatar);

      rp = {
        id: data.id,
        name: data.name,
        shirtColor: incomingCfg.topColor,
        gender: incomingCfg.gender,
        avatarConfigKey: incomingKey,
        avatar,
        nametag,
        targetX: data.x ?? 0,
        targetY: data.y ?? 0,
        targetZ: data.z ?? 0,
        targetYaw: data.yaw ?? 0,
        isMoving: Boolean(data.isMoving),
        isSprinting: Boolean(data.isSprinting),
        isSeated: Boolean(data.isSeated),
        appliedSeated: Boolean(data.isSeated),
        seatIndex: Number.isInteger(data.seatIndex) ? data.seatIndex : -1,
        hasCoffee: Boolean(data.hasCoffee),
        heldItem: typeof data.heldItem === 'string' && data.heldItem ? data.heldItem : (data.hasCoffee ? 'coffee' : ''),
        appliedHeldItem: '',
        heldMesh: null,
        walkCycle: 0,
      };
      syncRemoteHeldMesh(rp);
      setAvatarSeatedPose(avatar, rp.isSeated);
      remotePlayers.set(data.id, rp);
      updateStatusUI();
      return;
    }

    const profileChanged =
      rp.name !== data.name ||
      rp.shirtColor !== incomingCfg.topColor ||
      rp.gender !== incomingCfg.gender ||
      rp.avatarConfigKey !== incomingKey;
    rp.name = data.name;
    rp.shirtColor = incomingCfg.topColor;
    rp.gender = incomingCfg.gender;
    rp.avatarConfigKey = incomingKey;
    if (profileChanged) {
      if (applyAvatarSeed) {
        applyAvatarSeed(rp.avatar, data.name, incomingCfg.topColor, incomingCfg.gender, incomingCfg);
      } else {
        rp.avatar.userData.shirtMat.color.set(incomingCfg.topColor);
      }
      rp.avatar.remove(rp.nametag);
      if (rp.nametag.material) {
        if (rp.nametag.material.map) rp.nametag.material.map.dispose();
        rp.nametag.material.dispose();
      }
      rp.nametag = createPlayerNametag(data.name, incomingCfg.topColor);
      rp.nametag.position.set(0, rp.isSeated ? 2.25 : 2.55, 0);
      rp.avatar.add(rp.nametag);
    }
    updateStatusUI();
  }

  function syncRemoteHeldMesh(rp) {
    const desired = rp.heldItem || (rp.hasCoffee ? 'coffee' : '');
    if (desired === rp.appliedHeldItem) return;
    if (rp.heldMesh) {
      rp.avatar.userData.rightArm.remove(rp.heldMesh);
      disposeMeshTree(rp.heldMesh);
      rp.heldMesh = null;
    }
    rp.appliedHeldItem = desired;
    if (!desired) return;
    const factory = createHeldItem || (desired === 'coffee' ? createCoffeeCup : null);
    if (!factory) return;
    const mesh = factory(desired);
    if (!mesh) return;
    if (desired === 'coffee') {
      mesh.position.set(0, -0.66, 0.14);
      mesh.rotation.x = Math.PI / 6;
    } else if (desired === 'torch') {
      mesh.position.set(0, -0.6, 0.14);
      mesh.rotation.x = Math.PI / 2; // exact collinear alignment with parent rightArm (-Y axis)!
    } else {
      mesh.position.set(0, -0.62, 0.13);
    }
    rp.avatar.userData.rightArm.add(mesh);
    rp.heldMesh = mesh;
  }

  function removeRemotePlayer(id) {
    const rp = remotePlayers.get(id);
    if (!rp) return;
    scene.remove(rp.avatar);
    disposeAvatarResources(rp.avatar, rp.nametag);
    remotePlayers.delete(id);
    appendChatLine({ text: `${rp.name} left the campus`, isSystem: true });
    updateStatusUI();
  }

  function clearAllRemotePlayers() {
    for (const rp of remotePlayers.values()) {
      scene.remove(rp.avatar);
      disposeAvatarResources(rp.avatar, rp.nametag);
    }
    remotePlayers.clear();
  }

  function sendPacket(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function sendJoinOrProfile(isInitial = false) {
    const state = getLocalState();
    sendPacket({
      type: isInitial ? 'join' : 'profile',
      name: localProfile.name,
      shirtColor: localProfile.shirtColor,
      gender: localProfile.gender,
      avatarConfig: localProfile.avatarConfig,
      ...state,
    });
  }

  function connect() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (connectTimer) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    connectionState = 'connecting';
    updateStatusUI();

    const candidates = getWebSocketCandidates();
    const targetUrl = candidates[wsCandidateIndex % candidates.length];
    let socket;
    try {
      socket = new WebSocket(targetUrl);
      ws = socket;
    } catch {
      wsCandidateIndex += 1;
      scheduleReconnect();
      return;
    }

    connectTimer = setTimeout(() => {
      connectTimer = null;
      if (socket.readyState === WebSocket.CONNECTING) {
        socket.close();
      }
    }, 3500);

    socket.addEventListener('open', () => {
      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
      reconnectAttempts = 0;
      connectionState = 'connected';
      sendJoinOrProfile(true);
      updateStatusUI();
    });

    socket.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'welcome') {
        selfId = msg.id;
        clearAllRemotePlayers();
        if (Array.isArray(msg.players)) {
          for (const p of msg.players) {
            if (p.id === selfId) {
              localProfile.name = p.name;
              localProfile.avatarConfig = sanitizeAvatarConfig(
                p.avatarConfig,
                p.name,
                p.shirtColor,
                p.gender
              );
              localProfile.shirtColor = localProfile.avatarConfig.topColor;
              localProfile.gender = localProfile.avatarConfig.gender;
              onLocalProfileChange(localProfile);
            } else {
              upsertRemotePlayer(p);
            }
          }
        }
        chatMessagesEl.innerHTML = '';
        if (Array.isArray(msg.chatHistory)) {
          for (const entry of msg.chatHistory) {
            appendChatLine(entry);
          }
        }
        if (Number.isInteger(msg.timeIndex) && onTimeSync) {
          onTimeSync(msg.timeIndex, true);
        }
        if (onCustomMessage) onCustomMessage(msg);
        appendChatLine({ text: 'Connected to campus multiplayer.', isSystem: true });
        updateStatusUI();
        return;
      }

      if (msg.type === 'player_joined') {
        if (msg.player && msg.player.id !== selfId) {
          upsertRemotePlayer(msg.player);
          appendChatLine({ text: `${msg.player.name} joined the campus`, isSystem: true });
        }
        return;
      }

      if (msg.type === 'player_updated') {
        if (msg.player && msg.player.id !== selfId) {
          upsertRemotePlayer(msg.player);
        }
        return;
      }

      if (msg.type === 'player_left') {
        removeRemotePlayer(msg.id);
        return;
      }

      if (msg.type === 'state') {
        const rp = remotePlayers.get(msg.id);
        if (!rp) return;
        rp.targetX = msg.x;
        rp.targetY = msg.y;
        rp.targetZ = msg.z;
        rp.targetYaw = msg.yaw;
        rp.isMoving = Boolean(msg.isMoving);
        rp.isSprinting = Boolean(msg.isSprinting);
        rp.isSeated = Boolean(msg.isSeated);
        rp.seatIndex = Number.isInteger(msg.seatIndex) ? msg.seatIndex : -1;
        rp.hasCoffee = Boolean(msg.hasCoffee);
        rp.heldItem = typeof msg.heldItem === 'string' && msg.heldItem ? msg.heldItem : (msg.hasCoffee ? 'coffee' : '');
        return;
      }

      if (msg.type === 'item_throw') {
        if (msg.id !== selfId && onRemoteThrow) onRemoteThrow(msg);
        return;
      }

      if (msg.type === 'emote') {
        if (msg.id !== selfId) {
          const rp = remotePlayers.get(msg.id);
          if (rp) {
            rp.emote = String(msg.emote || '');
            rp.emoteTimer = 2.2;
          }
          onRemoteEmote?.(msg);
        }
        return;
      }

      if (msg.type === 'chat') {
        appendChatLine(msg);
        return;
      }

      if (msg.type === 'time' && Number.isInteger(msg.timeIndex)) {
        if (onTimeSync) onTimeSync(msg.timeIndex, false);
        appendChatLine({
          text: `${msg.by || 'Someone'} changed campus time.`,
          isSystem: true,
        });
        return;
      }

      if (onCustomMessage) onCustomMessage(msg);
    });

    socket.addEventListener('close', () => {
      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
      if (ws === socket) ws = null;
      selfId = null;
      clearAllRemotePlayers();
      connectionState = 'offline';
      updateStatusUI();
      wsCandidateIndex += 1;
      scheduleReconnect();
    });

    socket.addEventListener('error', () => {
      // Close handler triggers reconnect cleanly
    });
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    const delay = Math.min(12000, 1000 * Math.pow(1.6, reconnectAttempts));
    reconnectAttempts += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  }

  function openModal(isEditing = false) {
    isModalOpen = true;
    modalTitleEl.textContent = isEditing ? 'Customize Avatar' : 'Create Your Avatar';
    joinButtonEl.textContent = isEditing ? 'Save Changes' : 'Enter Campus';
    nameInputEl.value = localProfile.name;
    draftConfig = sanitizeAvatarConfig(
      localProfile.avatarConfig,
      localProfile.name,
      localProfile.shirtColor,
      localProfile.gender
    );
    creatorUI.setConfig(draftConfig);
    modalEl.classList.add('visible');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    avatarPreview.setZoomMode('body');
    zoomBodyBtnEl?.classList.add('active');
    zoomFaceBtnEl?.classList.remove('active');
    avatarPreview.open(draftConfig, localProfile.name);
    onModalVisibilityChange(true);
    if (!window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
      setTimeout(() => nameInputEl.focus(), 0);
    }
  }

  function closeModal() {
    isModalOpen = false;
    avatarPreview.close();
    modalEl.classList.remove('visible');
    modalEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    onModalVisibilityChange(false);
  }

  joinFormEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const cleaned = nameInputEl.value.trim().slice(0, 20);
    if (cleaned) localProfile.name = cleaned;
    localProfile.avatarConfig = sanitizeAvatarConfig(
      draftConfig,
      localProfile.name,
      draftConfig.topColor,
      draftConfig.gender
    );
    localProfile.shirtColor = localProfile.avatarConfig.topColor;
    localProfile.gender = localProfile.avatarConfig.gender;
    safeSetStorage(STORAGE_NAME_KEY, localProfile.name);
    safeSetStorage(STORAGE_COLOR_KEY, localProfile.shirtColor);
    safeSetStorage(STORAGE_GENDER_KEY, localProfile.gender);
    safeSetStorage(STORAGE_AVATAR_CONFIG_KEY, JSON.stringify(localProfile.avatarConfig));
    onLocalProfileChange(localProfile);
    closeModal();
    if (!hasEnteredCampus) {
      hasEnteredCampus = true;
      // Enter clean fullscreen automatically on touch phones when entering campus (best-effort)
      if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
        const doc = document.documentElement;
        try {
          (doc.requestFullscreen || doc.webkitRequestFullscreen)?.call(doc, { navigationUI: 'hide' })?.catch?.(() => {});
        } catch {}
      }
      connect();
    } else {
      sendJoinOrProfile(false);
    }
    updateStatusUI();
  });

  window.addEventListener('resize', () => {
    if (isModalOpen) avatarPreview.resize();
  });

  toggleRosterBtnEl.addEventListener('click', () => {
    rosterExpanded = !rosterExpanded;
    toggleRosterBtnEl.textContent = rosterExpanded ? 'Hide' : 'Show';
    updateStatusUI();
  });

  chatFormEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInputEl.value.trim().slice(0, 240);
    if (text) {
      if (connectionState === 'connected') {
        sendPacket({ type: 'chat', text });
      } else {
        appendChatLine({
          name: localProfile.name,
          shirtColor: localProfile.shirtColor,
          text,
        });
      }
      chatInputEl.value = '';
    } else {
      chatInputEl.blur();
    }
  });

  chatInputEl.addEventListener('focus', () => {
    onChatFocusRequest();
  });

  chatInputEl.addEventListener('blur', () => {
    onChatBlurRequest();
  });

  chatInputEl.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      chatInputEl.blur();
    }
  });

  function syncLocalState(force = false) {
    if (!hasEnteredCampus || connectionState !== 'connected') return;
    const now = performance.now();
    const state = getLocalState();
    const heldItem = state.heldItem || (state.hasCoffee ? 'coffee' : '');
    const key = `${state.x.toFixed(2)},${state.y.toFixed(2)},${state.z.toFixed(2)},${state.yaw.toFixed(2)},${state.isMoving ? 1 : 0},${state.isSprinting ? 1 : 0},${state.isSeated ? 1 : 0},${state.seatIndex},${state.hasCoffee ? 1 : 0},${heldItem}`;

    if (!force) {
      if (now - lastStateSentAt < STATE_SEND_INTERVAL_MS) return;
      if (key === lastSentKey && now - lastStateSentAt < KEEPALIVE_INTERVAL_MS) return;
    }

    lastStateSentAt = now;
    lastSentKey = key;
    sendPacket({
      type: 'state',
      ...state,
      heldItem,
    });
  }

  function update(dt) {
    syncLocalState(false);

    const posLerp = 1 - Math.exp(-14 * dt);
    const rotLerp = 1 - Math.exp(-16 * dt);

    for (const rp of remotePlayers.values()) {
      rp.avatar.position.x = THREE.MathUtils.lerp(rp.avatar.position.x, rp.targetX, posLerp);
      rp.avatar.position.y = THREE.MathUtils.lerp(rp.avatar.position.y, rp.targetY, posLerp);
      rp.avatar.position.z = THREE.MathUtils.lerp(rp.avatar.position.z, rp.targetZ, posLerp);

      let diff = ((rp.targetYaw - rp.avatar.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      rp.avatar.rotation.y += diff * rotLerp;

      if (rp.appliedSeated !== rp.isSeated) {
        rp.appliedSeated = rp.isSeated;
        setAvatarSeatedPose(rp.avatar, rp.isSeated);
        rp.nametag.position.y = rp.isSeated ? 2.18 : 2.48;
      }

      syncRemoteHeldMesh(rp);

      if (rp.emoteTimer > 0) {
        rp.emoteTimer = Math.max(0, rp.emoteTimer - dt);
        if (rp.emote === 'wave') {
          rp.avatar.userData.rightArm.rotation.x = -2.35;
          rp.avatar.userData.rightArm.rotation.z = Math.sin(rp.emoteTimer * 12) * 0.35;
        } else if (rp.emote === 'cheer') {
          rp.avatar.userData.leftArm.rotation.x = -2.6;
          rp.avatar.userData.rightArm.rotation.x = -2.6;
          rp.avatar.position.y = rp.targetY + Math.abs(Math.sin(rp.emoteTimer * 7)) * 0.32;
        } else if (rp.emote === 'sip') {
          rp.avatar.userData.rightArm.rotation.x = -1.45 * Math.sin((rp.emoteTimer / 2.2) * Math.PI);
        }
        if (rp.emoteTimer <= 0) {
          rp.avatar.userData.rightArm.rotation.z = 0;
          rp.emote = '';
        }
      } else if (!rp.isSeated && rp.isMoving) {
        rp.walkCycle += dt * (rp.isSprinting ? 14 : 9);
        const swing = Math.sin(rp.walkCycle) * (rp.isSprinting ? 0.75 : 0.45);
        rp.avatar.userData.leftLeg.rotation.x = swing;
        rp.avatar.userData.rightLeg.rotation.x = -swing;
        rp.avatar.userData.leftArm.rotation.x = -swing * 0.8;
        rp.avatar.userData.rightArm.rotation.x = swing * 0.8;
      } else if (!rp.isSeated) {
        rp.avatar.userData.leftLeg.rotation.x *= 0.8;
        rp.avatar.userData.rightLeg.rotation.x *= 0.8;
        rp.avatar.userData.leftArm.rotation.x *= 0.8;
        rp.avatar.userData.rightArm.rotation.x *= 0.8;
      }
    }
  }

  function getSeatOccupant(seatIndex) {
    if (seatIndex < 0) return null;
    for (const rp of remotePlayers.values()) {
      if (rp.isSeated && rp.seatIndex === seatIndex) {
        return rp;
      }
    }
    return null;
  }

  // Initialize modal on startup
  onLocalProfileChange(localProfile);
  appendChatLine({
    text: 'Playing solo until connected — press Enter to chat locally or wait for friends online.',
    isSystem: true,
  });
  openModal(false);

  return {
    update,
    syncNow: () => syncLocalState(true),
    sendTimeChange: (timeIndex) => {
      if (hasEnteredCampus && connectionState === 'connected') {
        sendPacket({ type: 'time', timeIndex });
      }
    },
    sendItemThrow: (payload) => {
      if (hasEnteredCampus && connectionState === 'connected') {
        sendPacket({ type: 'item_throw', ...payload });
      }
    },
    sendEmote: (emote) => {
      if (hasEnteredCampus && connectionState === 'connected') {
        sendPacket({ type: 'emote', emote });
      }
    },
    openProfileEditor: () => openModal(true),
    focusChat: () => chatInputEl.focus(),
    isModalOpen: () => isModalOpen,
    isChatFocused: () => document.activeElement === chatInputEl,
    getSeatOccupant,
    sendPacket,
    getSelfId: () => selfId,
    getRemotePlayers: () => remotePlayers,
    getOnlineCount: () => (connectionState === 'connected' ? remotePlayers.size + 1 : 0),
  };
}
