import * as THREE from 'three';

function disposeTree(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => {
          if (!m.userData?.shared) m.dispose();
        });
      } else if (!obj.material.userData?.shared) {
        obj.material.dispose();
      }
    }
  });
}

function buildHandGeometry(skinMat, sleeveMat, cuffMat, side, { longSleeve, hasWatch, hasBand, accentHex }) {
  const armGroup = new THREE.Group();

  // Forearm / sleeve barrel running back (+Z) into wrist/hand at origin (0,0,0)
  if (longSleeve) {
    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.056, 0.34, 6, 12),
      sleeveMat
    );
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, -0.012, 0.22);
    armGroup.add(sleeve);

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.052, 0.014, 8, 16),
      cuffMat
    );
    cuff.position.set(0, -0.008, 0.048);
    armGroup.add(cuff);

    const wrist = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.046, 0.06, 12),
      skinMat
    );
    wrist.rotation.x = Math.PI / 2;
    wrist.position.set(0, -0.004, 0.022);
    armGroup.add(wrist);
  } else {
    // Short-sleeve cuff visible at bottom edge + smooth bare forearm
    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.044, 0.27, 6, 12),
      skinMat
    );
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, -0.008, 0.16);
    armGroup.add(forearm);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.058, 0.19, 14),
      sleeveMat
    );
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, -0.014, 0.34);
    armGroup.add(sleeve);
  }

  // Optional smartwatch (left wrist) or friendship band (right wrist) matching avatar.js
  if (side === -1 && hasWatch) {
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.009, 6, 14), bandMat);
    band.position.set(0, -0.005, 0.036);
    const dialMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.48,
      roughness: 0.25,
      metalness: 0.4,
    });
    const dial = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.018, 0.032), dialMat);
    dial.position.set(0, 0.044, 0.036);
    armGroup.add(band, dial);
  }
  if (side === 1 && hasBand) {
    const bandCol = accentHex || '#f59e0b';
    const bandMat = new THREE.MeshStandardMaterial({
      color: bandCol,
      emissive: bandCol,
      emissiveIntensity: 0.14,
      roughness: 0.55,
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.009, 6, 14), bandMat);
    band.position.set(0, -0.005, 0.036);
    armGroup.add(band);
  }

  // Stylized palm (soft rounded campus-toy hand — friendly, crisp Roblox/Minecraft feel)
  const palm = new THREE.Mesh(
    new THREE.BoxGeometry(0.088, 0.056, 0.095),
    skinMat
  );
  palm.position.set(0, 0, -0.036);
  armGroup.add(palm);

  // Soft knuckle rounding across front edge
  const knuckle = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.025, 0.046, 5, 10),
    skinMat
  );
  knuckle.rotation.z = Math.PI / 2;
  knuckle.position.set(0, 0.002, -0.082);
  armGroup.add(knuckle);

  // 4 gently curved fingers
  const fingerLens = [0.056, 0.068, 0.064, 0.05];
  const fingerXs = side === 1 ? [-0.03, -0.01, 0.01, 0.03] : [0.03, 0.01, -0.01, -0.03];
  for (let i = 0; i < 4; i++) {
    const len = fingerLens[i];
    const f = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0105, len * 0.55, 4, 8),
      skinMat
    );
    f.rotation.x = Math.PI / 2 - 0.34;
    f.position.set(fingerXs[i], -0.008, -0.096 - len * 0.22);
    armGroup.add(f);
  }

  // Opposing thumb pointing inward/forward
  const thumb = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.013, 0.04, 4, 8),
    skinMat
  );
  thumb.position.set(-side * 0.05, 0.006, -0.044);
  thumb.rotation.set(Math.PI / 2 - 0.15, 0, side * 0.52);
  armGroup.add(thumb);

  // Item mount socket positioned cleanly inside the right hand palm
  const itemMount = new THREE.Group();
  itemMount.position.set(-side * 0.01, 0.024, -0.072);
  armGroup.add(itemMount);

  return { armGroup, itemMount };
}

function createSoftBeamTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext('2d');
  // CylinderGeometry UV: v=1 (y=0) is top (narrow lens end), v=0 (y=128) is bottom (far end)
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0.0, 'rgba(255, 250, 224, 0.95)');
  g.addColorStop(0.18, 'rgba(255, 245, 205, 0.56)');
  g.addColorStop(0.55, 'rgba(255, 240, 190, 0.16)');
  g.addColorStop(0.84, 'rgba(255, 236, 180, 0.035)');
  g.addColorStop(1.0, 'rgba(255, 236, 180, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createFirstPersonHands({ fov = 55, aspect = 16 / 9 } = {}) {
  const fpScene = new THREE.Scene();
  const fpCamera = new THREE.PerspectiveCamera(fov, aspect, 0.05, 16);
  fpCamera.position.set(0, 0, 0);

  // Lights synced dynamically from the campus scene every frame
  const fpHemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.0);
  const fpSun = new THREE.DirectionalLight(0xfff1d6, 1.4);
  fpSun.position.set(2, 4, 2);
  const fpFill = new THREE.DirectionalLight(0xe0ecff, 0.65);
  fpFill.position.set(-1.4, 1.2, 2.8);
  // Local warm rim right in front of the right-hand torch lens when shining at night!
  const fpTorchBounce = new THREE.PointLight(0xfff1cc, 0, 1.9, 2.0);
  fpTorchBounce.position.set(0.22, -0.02, -0.76);
  fpScene.add(fpHemi, fpSun, fpFill, fpTorchBounce);

  // Shared arm materials (kept marked shared so disposeTree won't drop them)
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6b89c,
    roughness: 0.6,
    metalness: 0.02,
  });
  skinMat.userData.shared = true;

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.72,
    metalness: 0.02,
  });
  sleeveMat.userData.shared = true;

  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x1e40af,
    roughness: 0.7,
    metalness: 0.02,
  });
  cuffMat.userData.shared = true;

  // Soft volumetric beam cone with smooth radial fadeout (ZERO hard circular end cutoff!)
  const fpBeamTex = createSoftBeamTexture();
  const fpBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3cf,
    map: fpBeamTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  fpBeamMat.userData.shared = true;

  const rigRoot = new THREE.Group();
  fpScene.add(rigRoot);

  let leftArm = null;
  let rightArm = null;
  let rightItemMount = null;
  let heldItemId = '';
  let heldItemMesh = null;
  let fpTorchCone = null;
  let lastBuildKey = '';
  let lastItemCreator = null;

  let currentAvatarCfg = {
    skinTone: '#e6b89c',
    topColor: '#3b82f6',
    topSecondaryColor: '#1e40af',
    topStyle: 'crew',
    wristWatch: false,
    friendshipBand: false,
    accentColor: '#f59e0b',
  };

  function rebuildArms(cfg) {
    const longSleeve =
      cfg.topStyle === 'hoodie' ||
      cfg.topStyle === 'flannel' ||
      cfg.topStyle === 'varsity';
    const key = `${longSleeve ? 1 : 0}|${cfg.wristWatch ? 1 : 0}|${cfg.friendshipBand ? 1 : 0}|${cfg.accentColor || ''}|${cfg.topStyle || ''}`;

    skinMat.color.set(cfg.skinTone || '#e6b89c');
    skinMat.emissive.set(cfg.skinTone || '#e6b89c');
    skinMat.emissiveIntensity = 0.08;

    const primarySleeve = cfg.topStyle === 'varsity' ? (cfg.topSecondaryColor || '#1e40af') : (cfg.topColor || '#3b82f6');
    const cuffColor = cfg.topStyle === 'varsity' ? (cfg.topColor || '#3b82f6') : (cfg.topSecondaryColor || '#1e40af');
    sleeveMat.color.set(primarySleeve);
    sleeveMat.emissive.set(primarySleeve);
    sleeveMat.emissiveIntensity = 0.06;
    cuffMat.color.set(cuffColor);

    if (key === lastBuildKey && leftArm && rightArm) return;
    lastBuildKey = key;

    // Detach existing item safely before rebuilding arms
    if (rightItemMount && heldItemMesh) {
      rightItemMount.remove(heldItemMesh);
    }
    if (leftArm) {
      rigRoot.remove(leftArm);
      disposeTree(leftArm);
    }
    if (rightArm) {
      rigRoot.remove(rightArm);
      disposeTree(rightArm);
    }

    const buildOpts = {
      longSleeve,
      hasWatch: Boolean(cfg.wristWatch),
      hasBand: Boolean(cfg.friendshipBand),
      accentHex: cfg.accentColor || '#f59e0b',
    };
    const leftBuilt = buildHandGeometry(skinMat, sleeveMat, cuffMat, -1, buildOpts);
    const rightBuilt = buildHandGeometry(skinMat, sleeveMat, cuffMat, 1, buildOpts);
    leftArm = leftBuilt.armGroup;
    rightArm = rightBuilt.armGroup;
    rightItemMount = rightBuilt.itemMount;
    rigRoot.add(leftArm, rightArm);

    if (heldItemMesh) {
      rightItemMount.add(heldItemMesh);
    }
  }

  rebuildArms(currentAvatarCfg);

  function setAvatarConfig(cfg) {
    if (!cfg) return;
    currentAvatarCfg = { ...currentAvatarCfg, ...cfg };
    rebuildArms(currentAvatarCfg);
  }

  function applyItemTransform(mesh, id) {
    // Base grip pose inside right hand palm (camera looks along -Z)
    if (id === 'torch') {
      const s = 0.82;
      mesh.position.set(0.0, 0.022, -0.055);
      // Local mesh cylinder in createHeldItemMesh faces +Z -> rotate PI around Y so lens faces straight -Z!
      mesh.rotation.set(0, Math.PI, 0);
      mesh.scale.setScalar(s);
      // Hide world cone inside fpScene (we draw a silky fading volumetric cone right on fpTorchCone!)
      if (mesh.userData?.beamCone) mesh.userData.beamCone.visible = false;
      if (!fpTorchCone) {
        const coneGeo = new THREE.CylinderGeometry(0.036, 0.86, 4.8, 18, 1, true);
        fpTorchCone = new THREE.Mesh(coneGeo, fpBeamMat);
        fpTorchCone.rotation.x = Math.PI / 2;
        fpTorchCone.position.set(0, 0.022, -2.605);
        rightItemMount.add(fpTorchCone);
      }
      fpTorchCone.visible = true;
    } else {
      if (fpTorchCone) fpTorchCone.visible = false;
      if (id === 'coffee') {
        mesh.position.set(-0.012, 0.028, -0.044);
        mesh.rotation.set(-0.14, 0.36, 0.08);
        mesh.scale.setScalar(0.62);
      } else if (id === 'notebook') {
        mesh.position.set(-0.016, 0.032, -0.044);
        mesh.rotation.set(-0.55, -0.42, 0.2);
        mesh.scale.setScalar(0.62);
      } else if (id === 'sheets') {
        mesh.position.set(-0.01, 0.042, -0.052);
        mesh.rotation.set(-0.42, 0.18, 0.24);
        mesh.scale.setScalar(0.74);
      } else if (id === 'dairy' || id === 'wafer') {
        mesh.position.set(-0.01, 0.026, -0.038);
        mesh.rotation.set(-0.5, 0.22, -0.16);
        mesh.scale.setScalar(0.8);
      } else {
        // Print stack / fallback
        mesh.position.set(-0.018, 0.036, -0.04);
        mesh.rotation.set(-0.58, -0.25, 0.16);
        mesh.scale.setScalar(0.72);
      }
    }
  }

  let equipPop = 1.0;

  function setHeldItem(itemId, createItemFn) {
    if (createItemFn) lastItemCreator = createItemFn;
    const nextId = itemId || '';
    if (nextId === heldItemId) return;
    heldItemId = nextId;

    if (heldItemMesh && rightItemMount) {
      rightItemMount.remove(heldItemMesh);
      disposeTree(heldItemMesh);
      heldItemMesh = null;
    }
    if (fpTorchCone && rightItemMount && nextId !== 'torch') {
      fpTorchCone.visible = false;
    }

    if (nextId && lastItemCreator) {
      const mesh = lastItemCreator(nextId);
      if (mesh) {
        heldItemMesh = mesh;
        rightItemMount.add(mesh);
        applyItemTransform(mesh, nextId);
      }
    }
    // Equip pop-up animation when swapping items (Minecraft/Roblox style)
    equipPop = 0.0;
  }

  // Procedural animation state
  let bobPhase = 0;
  let idleTime = 0;
  let moveBlend = 0;
  let sprintBlend = 0;
  let swingTimer = 0;
  let swingDuration = 0.34;
  let swayX = 0;
  let swayY = 0;
  let landDip = 0;
  let wasAirborne = false;
  let prevVelY = 0;

  const camBobOut = { camY: 0, camRoll: 0, camPitch: 0 };
  const tmpSunDir = new THREE.Vector3();

  function triggerSwing(duration = 0.32) {
    swingDuration = Math.max(0.18, duration);
    swingTimer = swingDuration;
  }

  function resize(width, height, fovDeg = fpCamera.fov) {
    fpCamera.aspect = Math.max(0.25, width / Math.max(1, height));
    if (fovDeg) fpCamera.fov = fovDeg;
    fpCamera.updateProjectionMatrix();
  }

  function syncLighting({
    sunColor,
    sunIntensity = 1.2,
    sunWorldDir,
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity = 0.85,
    nightFactor = 0,
    torchActive = false,
    rainIntensity = 0,
  }) {
    // Keep hands cleanly readable across all times of day (subtle eye adaptation at Night)
    const nightFloor = 0.28;
    if (hemiSkyColor) fpHemi.color.copy(hemiSkyColor);
    if (hemiGroundColor) fpHemi.groundColor.copy(hemiGroundColor);
    fpHemi.intensity = Math.max(nightFloor, hemiIntensity * (1.0 - nightFactor * 0.2) + nightFactor * 0.16);

    if (sunColor) fpSun.color.copy(sunColor);
    fpSun.intensity = Math.max(0.28, sunIntensity * (0.9 - rainIntensity * 0.3));
    if (sunWorldDir) {
      tmpSunDir.copy(sunWorldDir).normalize().multiplyScalar(4);
      fpSun.position.set(tmpSunDir.x, Math.max(1.2, tmpSunDir.y + 1.4), Math.max(1.6, tmpSunDir.z + 2.0));
    }

    fpFill.intensity = THREE.MathUtils.lerp(0.68, 0.3, nightFactor);

    // Realistic close-range torch bounce illuminating right fingers + metal bezel at night!
    const torchStrength = torchActive ? THREE.MathUtils.lerp(0.45, 1.85, Math.max(nightFactor, rainIntensity * 0.45)) : 0;
    fpTorchBounce.intensity = torchStrength;
    fpBeamMat.opacity = torchActive ? THREE.MathUtils.lerp(0.05, 0.24, Math.max(nightFactor, rainIntensity * 0.42)) : 0;
  }

  function update(
    dt,
    {
      isMoving = false,
      isSprinting = false,
      isSeated = false,
      onGround = true,
      velocityY = 0,
      lookDeltaX = 0,
      lookDeltaY = 0,
      isMobile = false,
    } = {}
  ) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    idleTime += safeDt;

    // Smooth blend weights for natural transitions between idle / walk / sprint
    const kMove = 1 - Math.exp(-11 * safeDt);
    moveBlend = THREE.MathUtils.lerp(moveBlend, isMoving && !isSeated ? 1 : 0, kMove);
    sprintBlend = THREE.MathUtils.lerp(sprintBlend, isMoving && isSprinting && !isSeated ? 1 : 0, kMove);

    // Advance stride phase faster when sprinting
    const baseRate = isMoving && !isSeated ? THREE.MathUtils.lerp(9.2, 14.5, sprintBlend) : 1.5;
    bobPhase += safeDt * baseRate;

    // Smooth equip pop-up spring
    equipPop = Math.min(1, equipPop + safeDt * 4.2);
    const equipEase = 1 - Math.pow(1 - equipPop, 3);
    const equipDropY = (1 - equipEase) * -0.22;
    const equipDropRotX = (1 - equipEase) * -0.65;

    // Jump/fall lag & landing thud dip
    if (!onGround) {
      wasAirborne = true;
    } else if (wasAirborne) {
      wasAirborne = false;
      landDip = Math.min(1, Math.max(0.25, -prevVelY * 0.1));
    }
    prevVelY = velocityY;
    landDip = Math.max(0, landDip - safeDt * 4.8);
    const airLagY = onGround ? 0 : THREE.MathUtils.clamp(-velocityY * 0.0085, -0.055, 0.045);

    // Responsive look-sway lag (arms softly drag behind mouse turns / touch drags)
    const targetSwayX = THREE.MathUtils.clamp(-lookDeltaX * 0.0018, -0.065, 0.065);
    const targetSwayY = THREE.MathUtils.clamp(lookDeltaY * 0.0016, -0.055, 0.055);
    const kSway = 1 - Math.exp(-14 * safeDt);
    swayX = THREE.MathUtils.lerp(swayX, targetSwayX, kSway);
    swayY = THREE.MathUtils.lerp(swayY, targetSwayY, kSway);

    // Action swing arc (consume / throw / kick / grab / interact)
    let swingArc = 0;
    if (swingTimer > 0) {
      swingTimer = Math.max(0, swingTimer - safeDt);
      const t = 1 - swingTimer / swingDuration;
      swingArc = Math.sin(t * Math.PI);
    }

    // FOV-aware horizontal framing so BOTH hands stay cleanly visible on desktop,
    // landscape phones, AND narrow portrait phones (where HFOV is much tighter)!
    const halfVertAtArm = Math.tan(THREE.MathUtils.degToRad(fpCamera.fov * 0.5)) * 0.47;
    const halfHorizAtArm = halfVertAtArm * fpCamera.aspect;
    const baseSideX = Math.min(0.285, Math.max(0.062, halfHorizAtArm * (fpCamera.aspect < 0.85 ? 0.64 : 0.62)));
    const portraitLiftY = fpCamera.aspect < 0.85 ? 0.042 : 0;
    const handScale = THREE.MathUtils.clamp(fpCamera.aspect < 0.85 ? 0.56 : 1.0, 0.54, 1.0);
    leftArm.scale.setScalar(handScale);
    rightArm.scale.setScalar(handScale);
    const seatedDrop = isSeated ? -0.065 : 0;

    // Idle gentle breathing
    const idleBobY = Math.sin(idleTime * 2.0) * 0.007;
    const idleSwayX = Math.cos(idleTime * 1.15) * 0.004;

    // Roblox/Minecraft figure-8 stride wave + punchy sprint pump!
    const bobAmp = THREE.MathUtils.lerp(0.024, 0.05, sprintBlend) * moveBlend;
    const horizAmp = THREE.MathUtils.lerp(0.02, 0.038, sprintBlend) * moveBlend;
    const reachAmp = THREE.MathUtils.lerp(0.055, 0.105, sprintBlend) * moveBlend;
    const strideSin = Math.sin(bobPhase);
    const strideAbsCos = Math.abs(Math.cos(bobPhase));
    const strideDip = (strideAbsCos - 0.5) * 2; // -1..+1 double-frequency vertical bounce

    // Left hand (clearly framed Roblox/Minecraft style, opposing stride!)
    const lx = -baseSideX + idleSwayX + swayX * 0.85 - strideSin * horizAmp * 0.55;
    const ly = -0.18 + portraitLiftY + seatedDrop + idleBobY + airLagY - landDip * 0.065 + swayY * 0.8 + strideDip * bobAmp * 0.72 + Math.max(0, -strideSin) * 0.016 * sprintBlend;
    const lz = -0.47 + strideSin * reachAmp * 0.9;
    leftArm.position.set(lx, ly, lz);
    leftArm.rotation.set(
      0.26 + strideSin * 0.26 * moveBlend + sprintBlend * 0.12 - landDip * 0.12,
      0.32 - strideSin * 0.08 * moveBlend,
      -0.12 - strideSin * 0.09 * moveBlend
    );

    // Right hand (raises forward/centered slightly when equipping an item or torch!)
    const hasItem = Boolean(heldItemId);
    const isTorch = heldItemId === 'torch';
    const itemRaiseX = isTorch ? -0.012 * handScale : hasItem ? -0.024 * handScale : 0;
    const itemRaiseY = isTorch ? 0.014 : hasItem ? 0.01 : 0;
    const itemRaiseZ = isTorch ? -0.02 : hasItem ? -0.015 : 0;

    // Steady flashlight slightly more than empty hand during sprint so beam feels readable yet alive!
    const rightShakeScale = isTorch ? 0.5 : 1.0;

    const rx =
      baseSideX +
      itemRaiseX -
      idleSwayX +
      swayX -
      strideSin * horizAmp * 0.55 * rightShakeScale -
      swingArc * 0.11;
    const ry =
      -0.172 +
      portraitLiftY +
      itemRaiseY +
      seatedDrop +
      idleBobY +
      airLagY -
      landDip * 0.065 +
      swayY +
      equipDropY +
      strideDip * bobAmp * 0.78 * rightShakeScale +
      Math.max(0, strideSin) * 0.018 * sprintBlend * rightShakeScale +
      swingArc * 0.055;
    const rz =
      -0.47 +
      itemRaiseZ -
      strideSin * reachAmp * rightShakeScale -
      swingArc * 0.14;
    rightArm.position.set(rx, ry, rz);
    rightArm.rotation.set(
      (isTorch ? 0.02 : hasItem ? 0.18 : 0.26) -
        strideSin * 0.26 * moveBlend * rightShakeScale +
        sprintBlend * (isTorch ? 0.04 : 0.11) +
        equipDropRotX -
        swingArc * 0.58 -
        landDip * 0.12,
      (isTorch ? -0.06 : -0.3) + strideSin * 0.08 * moveBlend * rightShakeScale + swingArc * 0.28,
      (isTorch ? 0.03 : 0.12) - strideSin * 0.09 * moveBlend * rightShakeScale - swingArc * 0.26
    );

    // Subtle camera head-bob (scaled gently on mobile to stay comfy & nausea-free)
    const camScale = isMobile ? 0.48 : 1.0;
    camBobOut.camY =
      (strideAbsCos - 0.5) * THREE.MathUtils.lerp(0.058, 0.115, sprintBlend) * moveBlend * camScale -
      landDip * 0.11 * camScale;
    camBobOut.camRoll =
      strideSin * THREE.MathUtils.lerp(0.0045, 0.0115, sprintBlend) * moveBlend * camScale;
    camBobOut.camPitch =
      strideAbsCos * THREE.MathUtils.lerp(0.003, 0.007, sprintBlend) * moveBlend * camScale;

    return camBobOut;
  }

  function render(renderer) {
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(fpScene, fpCamera);
    renderer.autoClear = prevAutoClear;
  }

  function dispose() {
    disposeTree(rigRoot);
    skinMat.dispose();
    sleeveMat.dispose();
    cuffMat.dispose();
    fpBeamTex.dispose();
    fpBeamMat.dispose();
  }

  return {
    fpScene,
    fpCamera,
    setAvatarConfig,
    setHeldItem,
    triggerSwing,
    resize,
    syncLighting,
    update,
    render,
    dispose,
  };
}
