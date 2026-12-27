import * as THREE from 'three';

/**
 * Authentic Thane Weather System + Automatic Monsoon Rain Cycle:
 * - Never rains continuously: runs a smooth state machine
 *   (`dry` -> `buildup` -> `rain` -> `taper` -> `dry`) with lingering puddle evaporation.
 * - Dry weather: sunlit drifting dust motes + gently fluttering falling campus leaves.
 * - Monsoon rain: angled wind-driven rain streaks (1 draw call!), ground splash ripples
 *   on paved paths & roads, and soft atmospheric mist/haze particles in the distance.
 * - Manual trigger (`triggerRain()` / `stopRain()` / `R` key) for instant preview & fun!
 */
export function createWeatherSystem({ isMobile = false, onToast = null, audio = null }) {
  const group = new THREE.Group();
  group.name = 'ThaneWeatherSystem';
  group.userData.noCameraCollide = true;

  // --- 1. Angled Monsoon Rain Streaks (1 crisp LineSegments draw call) ---
  const streakCount = isMobile ? 420 : 1400;
  const rainAreaX = isMobile ? 54 : 78;
  const rainAreaZ = isMobile ? 54 : 78;
  const rainHeight = 32;
  const windX = 0.34; // authentic angled Konkan/Thane monsoon slant
  const windZ = 0.14;
  const streakLen = 2.05;

  const rainPositions = new Float32Array(streakCount * 2 * 3);
  const rainDrops = new Float32Array(streakCount * 4); // x, y, z, speed
  for (let i = 0; i < streakCount; i++) {
    rainDrops[i * 4] = (Math.random() - 0.5) * rainAreaX;
    rainDrops[i * 4 + 1] = Math.random() * rainHeight;
    rainDrops[i * 4 + 2] = (Math.random() - 0.5) * rainAreaZ;
    rainDrops[i * 4 + 3] = 22 + Math.random() * 14;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xcfe4ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  group.add(rainLines);

  // --- 2. Ground Splash Ripples on Paved Paths & Roads (InstancedMesh) ---
  const splashCount = isMobile ? 18 : 40;
  const splashGeo = new THREE.RingGeometry(0.08, 0.105, 16);
  splashGeo.rotateX(-Math.PI / 2);
  const splashMat = new THREE.MeshBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const splashInst = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
  splashInst.frustumCulled = false;
  splashInst.visible = false;
  const splashData = [];
  for (let i = 0; i < splashCount; i++) {
    splashData.push({
      ox: (Math.random() - 0.5) * 34,
      oz: (Math.random() - 0.5) * 34,
      phase: Math.random(),
      speed: 1.4 + Math.random() * 1.1,
    });
  }
  group.add(splashInst);

  // --- 3. Dry Daytime Drifting Dust Motes (GPU Points) ---
  const moteCount = isMobile ? 90 : 210;
  const motePos = new Float32Array(moteCount * 3);
  const moteBase = new Float32Array(moteCount * 3);
  const motePhases = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    moteBase[i * 3] = (Math.random() - 0.5) * 44;
    moteBase[i * 3 + 1] = 1.0 + Math.random() * 9.5;
    moteBase[i * 3 + 2] = (Math.random() - 0.5) * 44;
    motePhases[i] = Math.random() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 32;
  moteCanvas.height = 32;
  const dctx = moteCanvas.getContext('2d');
  const dg = dctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  dg.addColorStop(0.0, 'rgba(255, 246, 214, 1.0)');
  dg.addColorStop(0.35, 'rgba(255, 232, 178, 0.55)');
  dg.addColorStop(1.0, 'rgba(255, 224, 150, 0.0)');
  dctx.fillStyle = dg;
  dctx.fillRect(0, 0, 32, 32);
  const moteTex = new THREE.CanvasTexture(moteCanvas);
  const moteMat = new THREE.PointsMaterial({
    map: moteTex,
    color: 0xffeec7,
    size: 0.28,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  group.add(motePoints);

  // --- 4. Falling Campus Leaves around Trees (Dry Daytime) ---
  const leafCount = isMobile ? 22 : 48;
  const leafGeo = new THREE.PlaneGeometry(0.24, 0.14);
  const leafMat = new THREE.MeshBasicMaterial({
    color: 0x8db24c,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leafInst.frustumCulled = false;
  const leafData = [];
  const leafPalette = [
    new THREE.Color('#8db24c'),
    new THREE.Color('#b08d42'),
    new THREE.Color('#6c9e47'),
    new THREE.Color('#c27b3a'),
  ];
  for (let i = 0; i < leafCount; i++) {
    leafData.push({
      ox: (Math.random() - 0.5) * 46,
      oy: 1.5 + Math.random() * 14,
      oz: (Math.random() - 0.5) * 46,
      fall: 0.65 + Math.random() * 0.55,
      sway: 0.8 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
    });
    leafInst.setColorAt(i, leafPalette[i % leafPalette.length]);
  }
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  group.add(leafInst);

  // --- 5. Atmospheric Monsoon Mist Haze Sheets ---
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 128;
  mistCanvas.height = 128;
  const mctx = mistCanvas.getContext('2d');
  const mg = mctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  mg.addColorStop(0.0, 'rgba(205, 222, 238, 0.5)');
  mg.addColorStop(0.55, 'rgba(182, 204, 224, 0.22)');
  mg.addColorStop(1.0, 'rgba(165, 190, 214, 0.0)');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 128, 128);
  const mistTex = new THREE.CanvasTexture(mistCanvas);
  const mistMat = new THREE.SpriteMaterial({
    map: mistTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const mistSprites = [];
  const mistCount = isMobile ? 4 : 8;
  for (let i = 0; i < mistCount; i++) {
    const sp = new THREE.Sprite(mistMat);
    const a = (i / mistCount) * Math.PI * 2;
    const dist = 52 + (i % 3) * 18;
    sp.position.set(Math.cos(a) * dist, 10 + (i % 2) * 5, Math.sin(a) * dist);
    sp.scale.set(62, 22, 1);
    group.add(sp);
    mistSprites.push({ sprite: sp, angle: a, dist, y: sp.position.y });
  }

  // --- 6. Forked 3D Sky Lightning Bolt (vivid electric blue-white during storms) ---
  const boltMaxSegs = 46;
  const boltPositions = new Float32Array(boltMaxSegs * 2 * 3);
  const boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPositions, 3));
  const boltMat = new THREE.LineBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const boltLines = new THREE.LineSegments(boltGeo, boltMat);
  boltLines.frustumCulled = false;
  boltLines.visible = false;
  group.add(boltLines);

  // Subtle vertical sheet-glow ribbon aligned behind the bolt for dramatic bloom
  const sheetGeo = new THREE.PlaneGeometry(58, 120);
  const sheetMat = new THREE.MeshBasicMaterial({
    map: mistTex,
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sheetMesh = new THREE.Mesh(sheetGeo, sheetMat);
  sheetMesh.visible = false;
  group.add(sheetMesh);

  let nextBoltIn = 6.5;
  let boltTimer = 0;
  let boltDuration = 0.42;
  let boltStrength = 0;
  let lightningFlash = 0;
  let pendingThunderTimer = -1;
  let pendingThunderSpec = null;

  function buildForkedBolt(anchorX, anchorZ) {
    const az = Math.random() * Math.PI * 2;
    const dist = 125 + Math.random() * 85;
    const topX = anchorX + Math.cos(az) * dist;
    const topZ = anchorZ + Math.sin(az) * dist;
    const topY = 128 + Math.random() * 24;
    let segIdx = 0;
    const writeSeg = (ax, ay, azp, bx, by, bzp) => {
      if (segIdx >= boltMaxSegs) return;
      const o = segIdx * 6;
      boltPositions[o] = ax;
      boltPositions[o + 1] = ay;
      boltPositions[o + 2] = azp;
      boltPositions[o + 3] = bx;
      boltPositions[o + 4] = by;
      boltPositions[o + 5] = bzp;
      segIdx += 1;
    };

    const steps = 16;
    let px = topX;
    let py = topY;
    let pz = topZ;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const ny = THREE.MathUtils.lerp(topY, 16, f);
      const nx = topX + (Math.random() - 0.5) * 26 * Math.sin(f * Math.PI);
      const nz = topZ + (Math.random() - 0.5) * 26 * Math.sin(f * Math.PI);
      writeSeg(px, py, pz, nx, ny, nz);

      // Forked side branches for authentic thunderstorm drama!
      if ((i === 4 || i === 8 || i === 11) && segIdx + 6 < boltMaxSegs) {
        let bx = nx;
        let by = ny;
        let bz = nz;
        const dirX = Math.random() > 0.5 ? 1 : -1;
        const dirZ = (Math.random() - 0.5) * 1.4;
        for (let j = 0; j < 4; j++) {
          const nbx = bx + dirX * (5 + Math.random() * 9);
          const nby = by - (7 + Math.random() * 8);
          const nbz = bz + dirZ * (4 + Math.random() * 6);
          writeSeg(bx, by, bz, nbx, nby, nbz);
          bx = nbx;
          by = nby;
          bz = nbz;
        }
      }
      px = nx;
      py = ny;
      pz = nz;
    }
    boltGeo.setDrawRange(0, segIdx * 2);
    boltGeo.attributes.position.needsUpdate = true;

    sheetMesh.position.set(topX, topY * 0.62, topZ);
    sheetMesh.lookAt(anchorX, 20, anchorZ);
  }

  function triggerLightning(anchorPos = { x: 0, z: 0 }, powerScale = 1.0, forceDistance = null) {
    buildForkedBolt(anchorPos.x ?? 0, anchorPos.z ?? 0);
    const distance = forceDistance ?? 0.14 + Math.random() * 0.72;
    boltStrength = Math.max(0.25, Math.min(1.45, powerScale));
    boltDuration = 0.44 + Math.random() * 0.16;
    boltTimer = boltDuration;
    lightningFlash = boltStrength;
    boltLines.visible = true;
    sheetMesh.visible = true;
    pendingThunderTimer = distance * 1.25;
    pendingThunderSpec = {
      intensity: Math.max(0.22, Math.min(1.2, boltStrength * (1.05 - distance * 0.45))),
      distance,
    };
  }

  // --- Monsoon Cycle State Machine (never rains permanently!) ---
  let phase = 'dry'; // 'dry' | 'buildup' | 'rain' | 'taper'
  let phaseTimer = 0;
  let nextAutoRainIn = 95 + Math.random() * 45; // first automatic shower after ~95–140s
  let currentRainDuration = 50;
  let rainIntensity = 0;
  let wetness = 0;
  let elapsed = 0;
  let enabled = true;
  const dummy = new THREE.Object3D();

  function setPhase(nextPhase, announce = false) {
    phase = nextPhase;
    phaseTimer = 0;
    if (nextPhase === 'buildup') {
      currentRainDuration = 46 + Math.random() * 20;
      if (announce) onToast?.('🌧️ Thane monsoon clouds gathering...');
    } else if (nextPhase === 'rain') {
      if (announce) onToast?.('🌦️ Monsoon shower started (auto-stops in ~50s)');
    } else if (nextPhase === 'taper') {
      if (announce) onToast?.('🌤️ Rain easing off — wet roads shimmering');
    } else if (nextPhase === 'dry') {
      nextAutoRainIn = 115 + Math.random() * 65;
    }
  }

  function triggerRain(durationSec = 48) {
    if (phase === 'dry' || phase === 'taper') {
      currentRainDuration = Math.max(15, durationSec);
      phase = 'buildup';
      phaseTimer = 0;
      onToast?.('🌧️ Triggered Thane monsoon shower (smooth fade-in)');
    }
  }

  function stopRain() {
    if (phase === 'buildup' || phase === 'rain') {
      setPhase('taper', true);
    }
  }

  function setImmediateRain(intensity = 1, wet = 1) {
    phase = intensity > 0.1 ? 'rain' : 'dry';
    phaseTimer = 0;
    rainIntensity = Math.max(0, Math.min(1, intensity));
    wetness = Math.max(0, Math.min(1, wet));
    audio?.setRainIntensity?.(rainIntensity);
  }

  function update(dt, anchorPos, nightFactor = 0, isIndoors = false) {
    elapsed += dt;
    if (!enabled) {
      rainLines.visible = false;
      splashInst.visible = false;
      motePoints.visible = false;
      leafInst.visible = false;
      mistMat.opacity = 0;
      audio?.setRainIntensity?.(0);
      return;
    }

    // Advance monsoon cycle state machine
    phaseTimer += dt;
    if (phase === 'dry') {
      rainIntensity = Math.max(0, rainIntensity - dt * 0.25);
      wetness = Math.max(0, wetness - dt / 48); // lingers realistically as roads dry!
      nextAutoRainIn -= dt;
      if (nextAutoRainIn <= 0) setPhase('buildup', true);
    } else if (phase === 'buildup') {
      const k = Math.min(1, phaseTimer / 12.0);
      rainIntensity = k * k;
      wetness = Math.min(1, wetness + dt * 0.065);
      if (k >= 1) setPhase('rain', false);
    } else if (phase === 'rain') {
      rainIntensity = Math.min(1, rainIntensity + dt * 0.35);
      wetness = Math.min(1, wetness + dt * 0.14);
      if (phaseTimer >= currentRainDuration) setPhase('taper', true);
    } else if (phase === 'taper') {
      const k = Math.min(1, phaseTimer / 16.0);
      rainIntensity = Math.max(0, 1 - k);
      wetness = Math.min(1, Math.max(wetness, 0.72)); // freshly rained gloss stays
      if (k >= 1) setPhase('dry', false);
    }

    audio?.setRainIntensity?.(isIndoors ? rainIntensity * 0.32 : rainIntensity);

    const cx = anchorPos?.x ?? 0;
    const cz = anchorPos?.z ?? 0;

    // Rain streaks & ground splash ripples (fade cleanly when indoors or dry!)
    const outdoorsRain = isIndoors ? rainIntensity * 0.12 : rainIntensity;
    rainLines.visible = outdoorsRain > 0.02;
    if (rainLines.visible) {
      rainMat.opacity = outdoorsRain * (0.36 + 0.16 * (1 - nightFactor));
      const activeCount = Math.floor(streakCount * Math.max(0.2, rainIntensity));
      rainGeo.setDrawRange(0, activeCount * 2);
      for (let i = 0; i < activeCount; i++) {
        let rx = rainDrops[i * 4];
        let ry = rainDrops[i * 4 + 1];
        let rz = rainDrops[i * 4 + 2];
        const spd = rainDrops[i * 4 + 3];
        ry -= spd * dt;
        rx -= windX * spd * dt;
        rz -= windZ * spd * dt;
        if (ry < 0) {
          ry = rainHeight + Math.random() * 4;
          rx = (Math.random() - 0.5) * rainAreaX;
          rz = (Math.random() - 0.5) * rainAreaZ;
        }
        rainDrops[i * 4] = rx;
        rainDrops[i * 4 + 1] = ry;
        rainDrops[i * 4 + 2] = rz;
        const j = i * 6;
        rainPositions[j] = cx + rx;
        rainPositions[j + 1] = ry;
        rainPositions[j + 2] = cz + rz;
        rainPositions[j + 3] = cx + rx + windX * streakLen;
        rainPositions[j + 4] = ry + streakLen;
        rainPositions[j + 5] = cz + rz + windZ * streakLen;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    splashInst.visible = !isIndoors && rainIntensity > 0.12;
    if (splashInst.visible) {
      splashMat.opacity = Math.min(0.24, rainIntensity * 0.22);
      for (let i = 0; i < splashCount; i++) {
        const s = splashData[i];
        s.phase += dt * s.speed;
        if (s.phase >= 1) {
          s.phase -= 1;
          s.ox = (Math.random() - 0.5) * 34;
          s.oz = (Math.random() - 0.5) * 34;
        }
        const scale = 0.55 + s.phase * 1.45;
        dummy.position.set(cx + s.ox, 0.12, cz + s.oz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(scale, 1, scale);
        dummy.updateMatrix();
        splashInst.setMatrixAt(i, dummy.matrix);
      }
      splashInst.instanceMatrix.needsUpdate = true;
    }

    // Dry-weather drifting sunlit dust motes + falling campus leaves
    const dryFactor = Math.max(0, 1 - rainIntensity * 1.4);
    motePoints.visible = dryFactor > 0.05 && nightFactor < 0.85;
    if (motePoints.visible) {
      moteMat.opacity = dryFactor * (1 - nightFactor * 0.72) * 0.42;
      for (let i = 0; i < moteCount; i++) {
        const ph = motePhases[i];
        motePos[i * 3] = cx + moteBase[i * 3] + Math.sin(elapsed * 0.45 + ph) * 1.4;
        motePos[i * 3 + 1] = moteBase[i * 3 + 1] + Math.cos(elapsed * 0.35 + ph) * 0.65;
        motePos[i * 3 + 2] = cz + moteBase[i * 3 + 2] + Math.cos(elapsed * 0.4 + ph * 1.3) * 1.4;
      }
      moteGeo.attributes.position.needsUpdate = true;
    }

    leafInst.visible = !isIndoors && dryFactor > 0.2;
    if (leafInst.visible) {
      leafMat.opacity = dryFactor * 0.85;
      for (let i = 0; i < leafCount; i++) {
        const l = leafData[i];
        l.oy -= l.fall * dt;
        if (l.oy < 0.15) {
          l.oy = 12 + Math.random() * 5;
          l.ox = (Math.random() - 0.5) * 46;
          l.oz = (Math.random() - 0.5) * 46;
        }
        const sx = cx + l.ox + Math.sin(elapsed * l.sway + l.phase) * 1.8;
        const sz = cz + l.oz + Math.cos(elapsed * l.sway * 0.8 + l.phase) * 1.3;
        dummy.position.set(sx, l.oy, sz);
        dummy.rotation.set(
          Math.sin(elapsed * 2.1 + l.phase) * 0.9,
          elapsed * 0.8 + l.phase,
          Math.cos(elapsed * 1.7 + l.phase) * 0.9
        );
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        leafInst.setMatrixAt(i, dummy.matrix);
      }
      leafInst.instanceMatrix.needsUpdate = true;
    }

    // Distant atmospheric monsoon mist/haze sprites drifting around horizon
    const targetMist = Math.max(0.04, rainIntensity * 0.28 + wetness * 0.08) * (1 - nightFactor * 0.55);
    mistMat.opacity = targetMist;
    for (const m of mistSprites) {
      m.angle += dt * 0.012;
      m.sprite.position.set(cx + Math.cos(m.angle) * m.dist, m.y, cz + Math.sin(m.angle) * m.dist);
    }

    // Thunderstorm lightning intensity scales dramatically higher at Evening/Dusk & Night!
    const nightBoost = 0.34 + nightFactor * 0.96; // 0.34x bright day -> 1.30x dramatic night/evening!
    if (rainIntensity > 0.38) {
      nextBoltIn -= dt;
      if (nextBoltIn <= 0) {
        triggerLightning({ x: cx, z: cz }, nightBoost * (0.78 + rainIntensity * 0.34));
        const baseInterval = nightFactor > 0.45 ? 5.2 + Math.random() * 5.6 : 10.5 + Math.random() * 8.5;
        nextBoltIn = baseInterval;
      }
    } else {
      nextBoltIn = Math.min(nextBoltIn, 3.2);
    }

    // Double-flash lightning envelope (flash -> dip -> secondary flicker -> smooth decay)
    if (boltTimer > 0) {
      boltTimer = Math.max(0, boltTimer - dt);
      const p = 1.0 - boltTimer / boltDuration;
      let env = 0;
      if (p < 0.14) env = 1.0;
      else if (p < 0.28) env = 0.2;
      else if (p < 0.42) env = 0.82;
      else env = Math.max(0, 1.0 - (p - 0.42) / 0.58) ** 2;

      lightningFlash = env * boltStrength;
      boltMat.opacity = Math.min(1.0, env * (0.55 + boltStrength * 0.45));
      sheetMat.opacity = Math.min(0.65, env * (0.28 + boltStrength * 0.32));
      boltLines.visible = boltMat.opacity > 0.02;
      sheetMesh.visible = sheetMat.opacity > 0.02;
    } else {
      lightningFlash = 0;
      boltLines.visible = false;
      sheetMesh.visible = false;
    }

    if (pendingThunderTimer >= 0) {
      pendingThunderTimer -= dt;
      if (pendingThunderTimer < 0 && pendingThunderSpec) {
        audio?.playThunder?.(pendingThunderSpec);
        pendingThunderSpec = null;
      }
    }
  }

  return {
    group,
    update,
    triggerRain,
    stopRain,
    setImmediateRain,
    triggerLightning,
    setEnabled(val) {
      enabled = Boolean(val);
    },
    getState: () => ({
      phase,
      rainIntensity,
      wetness,
      lightningFlash,
      boltActive: boltLines.visible,
      enabled,
      nextAutoRainIn: Math.round(nextAutoRainIn),
    }),
  };
}
