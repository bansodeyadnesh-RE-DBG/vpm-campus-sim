export function createMobileControls({
  domElement,
  teleportLocations,
  onTeleport,
  onJump,
  onSitToggle,
  onCoffee,
  onShop,
  onCycleTime,
  onToggleFreeCam,
  onOpenSettings,
  onLookDelta,
  onPinchZoom,
  isBlocked,
}) {
  const joystickEl = document.getElementById('mobileJoystick');
  const knobEl = document.getElementById('mobileJoystickKnob');
  const jumpBtnEl = document.getElementById('mobileJumpBtn');
  const sprintBtnEl = document.getElementById('mobileSprintBtn');
  const sitBtnEl = document.getElementById('mobileSitBtn');
  const coffeeBtnEl = document.getElementById('mobileCoffeeBtn');
  const shopBtnEl = document.getElementById('mobileShopBtn');
  const timeBtnEl = document.getElementById('mobileTimeBtn');
  const camBtnEl = document.getElementById('mobileCamBtn');
  const placesBtnEl = document.getElementById('mobilePlacesBtn');
  const drawerEl = document.getElementById('mobileTeleportDrawer');
  const chatBtnEl = document.getElementById('mobileChatBtn');
  const chatCornerBtnEl = document.getElementById('chatCornerBtn');
  const chatCloseBtnEl = document.getElementById('mpChatCloseBtn');
  const chatPanelEl = document.getElementById('mpChat');
  const fullscreenBtnEl = document.getElementById('mobileFullscreenBtn');
  const hideHudBtnEl = document.getElementById('mobileHideHudBtn');
  const settingsBtnEl = document.getElementById('mobileSettingsBtn');
  const restoreHudBtnEl = document.getElementById('mobileHudRestoreBtn');

  let joyPointerId = null;
  let joyX = 0;
  let joyY = 0;
  let sprintToggled = false;
  const maxRadius = 42;
  const deadzone = 0.12;

  const touchPointers = new Map();
  let lastPinchDist = null;

  // Toggle touch-device class dynamically when user interacts with touch vs desktop mouse
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') {
        document.body.classList.add('touch-device');
      } else if (e.pointerType === 'mouse' && window.innerWidth > 900) {
        document.body.classList.remove('touch-device');
      }
    },
    { passive: true }
  );

  function resetJoystick() {
    joyPointerId = null;
    joyX = 0;
    joyY = 0;
    knobEl.style.transform = 'translate(0px, 0px)';
  }

  function updateJoystickFromClient(clientX, clientY) {
    const rect = joystickEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    knobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;

    const normDist = Math.min(1, dist / maxRadius);
    if (normDist < deadzone) {
      joyX = 0;
      joyY = 0;
    } else {
      joyX = dx / maxRadius;
      joyY = dy / maxRadius;
    }
  }

  joystickEl.addEventListener('pointerdown', (e) => {
    if (isBlocked()) return;
    e.preventDefault();
    e.stopPropagation();
    joyPointerId = e.pointerId;
    try {
      joystickEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
    updateJoystickFromClient(e.clientX, e.clientY);
  });

  joystickEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    updateJoystickFromClient(e.clientX, e.clientY);
  });

  const endJoystick = (e) => {
    if (e.pointerId !== joyPointerId) return;
    resetJoystick();
  };
  joystickEl.addEventListener('pointerup', endJoystick);
  joystickEl.addEventListener('pointercancel', endJoystick);

  // Canvas touch look & pinch-to-zoom
  domElement.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || isBlocked()) return;
    touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touchPointers.size === 2) {
      const pts = Array.from(touchPointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  domElement.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || isBlocked()) return;
    const prev = touchPointers.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (touchPointers.size === 1) {
      onLookDelta(dx * 1.65, dy * 1.65);
    } else if (touchPointers.size === 2) {
      const pts = Array.from(touchPointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist && dist > 10) {
        onPinchZoom(lastPinchDist / dist);
      }
      lastPinchDist = dist;
    }
  });

  const removeTouchPointer = (e) => {
    if (e.pointerType !== 'touch') return;
    touchPointers.delete(e.pointerId);
    if (touchPointers.size < 2) lastPinchDist = null;
  };
  domElement.addEventListener('pointerup', removeTouchPointer);
  domElement.addEventListener('pointercancel', removeTouchPointer);

  // Action buttons
  jumpBtnEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isBlocked()) onJump();
  });

  sprintBtnEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sprintToggled = !sprintToggled;
    sprintBtnEl.classList.toggle('active', sprintToggled);
  });

  sitBtnEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isBlocked()) onSitToggle();
  });

  coffeeBtnEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isBlocked() && onCoffee) onCoffee();
  });

  shopBtnEl?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isBlocked() && onShop) onShop();
  });

  timeBtnEl.addEventListener('click', (e) => {
    e.stopPropagation();
    onCycleTime();
  });

  camBtnEl.addEventListener('click', (e) => {
    e.stopPropagation();
    const isFree = onToggleFreeCam();
    camBtnEl.classList.toggle('active', Boolean(isFree));
  });

  placesBtnEl.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = drawerEl.classList.toggle('open');
    placesBtnEl.classList.toggle('active', isOpen);
  });

  for (const loc of teleportLocations) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mobile-tp-btn';
    btn.textContent = loc.label;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      drawerEl.classList.remove('open');
      placesBtnEl.classList.remove('active');
      onTeleport(loc.key);
    });
    drawerEl.appendChild(btn);
  }

  function setChatOpen(open) {
    chatPanelEl?.classList.toggle('chat-open', Boolean(open));
    chatBtnEl?.classList.toggle('active', Boolean(open));
    drawerEl.classList.remove('open');
    placesBtnEl.classList.remove('active');
  }

  chatBtnEl.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = chatPanelEl.classList.contains('chat-open');
    setChatOpen(!isOpen);
  });

  chatCornerBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    setChatOpen(true);
  });

  chatCloseBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    setChatOpen(false);
    document.getElementById('mpChatInput')?.blur();
  });

  if (fullscreenBtnEl) {
    const syncFsState = () => {
      const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      fullscreenBtnEl.classList.toggle('active', active);
      fullscreenBtnEl.textContent = active ? 'Exit Full' : '⛶ Full';
    };
    document.addEventListener('fullscreenchange', syncFsState);
    document.addEventListener('webkitfullscreenchange', syncFsState);
    fullscreenBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const doc = document.documentElement;
      const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      if (isFs) {
        (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
      } else {
        const req = doc.requestFullscreen || doc.webkitRequestFullscreen;
        try {
          const res = req?.call(doc, { navigationUI: 'hide' });
          res?.catch?.(() => {});
        } catch {
          // Ignore browsers blocking fullscreen
        }
      }
    });
  }

  hideHudBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    document.body.classList.add('clean-hud');
    drawerEl.classList.remove('open');
    placesBtnEl.classList.remove('active');
  });

  restoreHudBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    document.body.classList.remove('clean-hud');
  });

  settingsBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    drawerEl.classList.remove('open');
    placesBtnEl.classList.remove('active');
    onOpenSettings?.();
  });

  // Close teleport drawer if tapping elsewhere on canvas
  domElement.addEventListener('pointerdown', () => {
    if (drawerEl.classList.contains('open')) {
      drawerEl.classList.remove('open');
      placesBtnEl.classList.remove('active');
    }
  });

  return {
    getMoveInput: () => ({
      x: joyX,
      y: joyY,
      isSprinting: sprintToggled || Math.hypot(joyX, joyY) > 0.86,
    }),
    setSitState: ({ visible, label }) => {
      sitBtnEl.classList.toggle('visible', Boolean(visible));
      if (label) sitBtnEl.textContent = label;
    },
    setCoffeeVisible: (visible) => {
      coffeeBtnEl.classList.toggle('visible', Boolean(visible));
    },
    setShopVisible: (visible) => {
      shopBtnEl?.classList.toggle('visible', Boolean(visible));
    },
    setFreeCamActive: (active) => {
      camBtnEl.classList.toggle('active', Boolean(active));
    },
    setChatOpen,
    reset: () => {
      resetJoystick();
      touchPointers.clear();
      lastPinchDist = null;
    },
  };
}
