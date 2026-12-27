import * as THREE from 'three';

function makeHeadlightBeamTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 118, 4, 32, 48, 86);
  g.addColorStop(0.0, 'rgba(255, 246, 210, 0.85)');
  g.addColorStop(0.35, 'rgba(255, 232, 175, 0.32)');
  g.addColorStop(1.0, 'rgba(255, 220, 150, 0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(22, 124);
  ctx.lineTo(42, 124);
  ctx.lineTo(62, 6);
  ctx.lineTo(2, 6);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildAutoRickshaw(mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.82, 2.55), mats.autoBlack);
  body.position.set(0, 0.62, 0);
  body.castShadow = mats.castShadow;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 2.2), mats.autoYellow);
  roof.position.set(0, 1.72, -0.05);
  roof.castShadow = mats.castShadow;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.54, 1.85), mats.autoYellow);
  hood.position.set(0, 1.32, -0.18);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.52, 0.08), mats.windshield);
  glass.position.set(0, 1.34, 0.92);
  glass.rotation.x = -0.18;
  g.add(body, roof, hood, glass);

  for (const [wx, wz] of [[0, 1.05], [-0.58, -0.82], [0.58, -0.82]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), mats.tire);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.24, wz);
    g.add(w);
  }
  const head = new THREE.Mesh(new THREE.CircleGeometry(0.11, 10), mats.headlight);
  head.position.set(0, 0.68, 1.29);
  g.add(head);
  for (const tx of [-0.46, 0.46]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), mats.taillight);
    tail.position.set(tx, 0.66, -1.29);
    g.add(tail);
  }
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 8.5), mats.beam);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.12, 5.4);
  g.add(beam);
  g.userData.beam = beam;
  return g;
}

function buildSedan(colorHex, mats) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.26, metalness: 0.55 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.62, 4.15), bodyMat);
  base.position.set(0, 0.58, 0);
  base.castShadow = mats.castShadow;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, 2.15), bodyMat);
  cabin.position.set(0, 1.15, -0.2);
  cabin.castShadow = mats.castShadow;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.44, 2.2), mats.windshield);
  glass.position.set(0, 1.16, -0.2);
  g.add(base, cabin, glass);

  for (const [wx, wz] of [[-0.86, 1.3], [0.86, 1.3], [-0.86, -1.28], [0.86, -1.28]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 10), mats.tire);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.3, wz);
    g.add(w);
  }
  for (const hx of [-0.62, 0.62]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), mats.headlight);
    head.position.set(hx, 0.62, 2.09);
    g.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.06), mats.taillight);
    tail.position.set(hx, 0.66, -2.09);
    g.add(tail);
  }
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 12.5), mats.beam);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.12, 8.2);
  g.add(beam);
  g.userData.beam = beam;
  return g;
}

function buildCityBus(mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.42, 2.45, 9.2), mats.busRed);
  body.position.set(0, 1.65, 0);
  body.castShadow = mats.castShadow;
  const band = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.56, 9.22), mats.busCream);
  band.position.set(0, 1.28, 0);
  const winBand = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.72, 8.4), mats.windshield);
  winBand.position.set(0, 2.15, 0.05);
  g.add(body, band, winBand);
  for (const [wx, wz] of [[-1.18, 2.9], [1.18, 2.9], [-1.18, -2.6], [1.18, -2.6]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 12), mats.tire);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.45, wz);
    g.add(w);
  }
  for (const hx of [-0.88, 0.88]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.06), mats.headlight);
    head.position.set(hx, 0.86, 4.62);
    g.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.06), mats.taillight);
    tail.position.set(hx, 0.96, -4.62);
    g.add(tail);
  }
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 16.0), mats.beam);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.12, 12.2);
  g.add(beam);
  g.userData.beam = beam;
  return g;
}

/**
 * Passing traffic along Chendani Bunder Road right outside Gate 1 & Gate 2:
 * Thane Auto-Rickshaws, Sedans/Hatchbacks, and an occasional TMT-style red bus.
 * Casts shadows by day and automatically illuminates warm headlights, ground cones,
 * and crimson taillights during Golden Hour, Dusk, Night, and Monsoon Rain!
 */
export function createOuterRoadTraffic({ outerRoadPts, isMobile = false }) {
  const group = new THREE.Group();
  group.name = 'ChendaniBunderTraffic';
  group.userData.noCameraCollide = true;

  if (!outerRoadPts || outerRoadPts.length < 2) {
    return { group, update() {}, updateLighting() {} };
  }

  // Smooth curve strictly along outer road centerline (never enters campus!)
  const curvePts = outerRoadPts.map((p) => new THREE.Vector3(p.x, 0.08, p.z));
  const roadCurve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.4);
  const roadLen = Math.max(40, roadCurve.getLength());

  const beamTex = makeHeadlightBeamTexture();
  const mats = {
    castShadow: !isMobile,
    autoYellow: new THREE.MeshStandardMaterial({ color: 0xf4b400, roughness: 0.4, metalness: 0.2 }),
    autoBlack: new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.55, metalness: 0.2 }),
    busRed: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.22 }),
    busCream: new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5, metalness: 0.05 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.92 }),
    windshield: new THREE.MeshStandardMaterial({ color: 0x223346, roughness: 0.08, metalness: 0.35 }),
    headlight: new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: new THREE.Color(0xffe9b5),
      emissiveIntensity: 0.15,
      roughness: 0.15,
    }),
    taillight: new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.2,
      roughness: 0.2,
    }),
    beam: new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  };

  const specs = isMobile
    ? [
        { kind: 'auto', dir: 1, speed: 6.8, u: 0.12 },
        { kind: 'sedan', color: 0xf1f5f9, dir: -1, speed: 8.6, u: 0.38 },
        { kind: 'auto', dir: -1, speed: 6.2, u: 0.72 },
        { kind: 'sedan', color: 0x3b82f6, dir: 1, speed: 9.2, u: 0.84 },
      ]
    : [
        { kind: 'auto', dir: 1, speed: 6.8, u: 0.08 },
        { kind: 'sedan', color: 0xe2e8f0, dir: -1, speed: 9.2, u: 0.22 },
        { kind: 'bus', dir: 1, speed: 6.0, u: 0.38 },
        { kind: 'auto', dir: -1, speed: 6.4, u: 0.54 },
        { kind: 'sedan', color: 0x475569, dir: 1, speed: 9.8, u: 0.66 },
        { kind: 'sedan', color: 0x7f1d1d, dir: -1, speed: 8.8, u: 0.80 },
        { kind: 'auto', dir: 1, speed: 7.2, u: 0.92 },
      ];

  const vehicles = [];
  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const rightVec = new THREE.Vector3();

  for (const spec of specs) {
    const mesh =
      spec.kind === 'auto'
        ? buildAutoRickshaw(mats)
        : spec.kind === 'bus'
          ? buildCityBus(mats)
          : buildSedan(spec.color, mats);
    group.add(mesh);
    vehicles.push({ ...spec, mesh });
  }

  function update(dt) {
    const deltaU = dt / roadLen;
    for (const v of vehicles) {
      v.u = (v.u + v.dir * v.speed * deltaU + 1.0) % 1.0;
      roadCurve.getPointAt(v.u, tmpPos);
      roadCurve.getTangentAt(v.u, tmpTan);
      rightVec.crossVectors(tmpTan, up).normalize();
      const laneOffset = v.dir > 0 ? 1.55 : -1.55;
      v.mesh.position.set(
        tmpPos.x + rightVec.x * laneOffset,
        0.075,
        tmpPos.z + rightVec.z * laneOffset
      );
      const headingX = tmpTan.x * v.dir;
      const headingZ = tmpTan.z * v.dir;
      v.mesh.rotation.y = Math.atan2(headingX, headingZ);
    }
  }

  function updateLighting(lightFactor = 0) {
    const f = Math.max(0, Math.min(1.4, lightFactor));
    mats.headlight.emissiveIntensity = 0.15 + f * 3.1;
    mats.taillight.emissiveIntensity = 0.25 + f * 2.8;
    const beamOp = Math.min(0.46, Math.max(0, (f - 0.15) * 0.42));
    mats.beam.opacity = beamOp;
    for (const v of vehicles) {
      if (v.mesh.userData.beam) v.mesh.userData.beam.visible = beamOp > 0.02;
    }
  }

  update(0);
  updateLighting(0);
  return { group, update, updateLighting };
}
