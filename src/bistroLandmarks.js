import * as THREE from 'three';
import { batchGroupMeshes } from './meshBatcher.js';
import {
  createBrickTexture,
  createTerracottaRoofTexture,
  createStripedAwningTexture,
  createWoodPlankTexture,
  createSignBannerTexture,
  createChalkboardMenuTexture,
  createPlayerNametag,
} from './textures.js';

function addBoxCollider(colliders, cx, cz, width, depth) {
  colliders.push({ cx, cz, hw: width / 2, hd: depth / 2 });
}

function createSharedBistroMaterials() {
  const brickTex = createBrickTexture('#965442', '#cbbba8', 3, 2);
  const brickPillarTex = createBrickTexture('#965442', '#cbbba8', 1, 2);
  const roofTex = createTerracottaRoofTexture(5, 3);
  const awningTex = createStripedAwningTexture('#6d2e26', '#efe6d8', 4, 1);
  const woodTex = createWoodPlankTexture(4, 3);

  return {
    brickMat: new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.88 }),
    brickPillarMat: new THREE.MeshStandardMaterial({ map: brickPillarTex, roughness: 0.88 }),
    stoneMat: new THREE.MeshStandardMaterial({ color: 0xe6dac7, roughness: 0.84 }),
    plinthMat: new THREE.MeshStandardMaterial({ color: 0xc2b5a3, roughness: 0.9 }),
    timberMat: new THREE.MeshStandardMaterial({ color: 0x563824, roughness: 0.8 }),
    woodFloorMat: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.75 }),
    tileFloorMat: new THREE.MeshStandardMaterial({ color: 0xd6cab8, roughness: 0.86 }),
    terracottaRoofMat: new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.8 }),
    awningMat: new THREE.MeshStandardMaterial({
      map: awningTex,
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
    glassMat: new THREE.MeshStandardMaterial({
      color: 0xa6cbe0,
      emissive: new THREE.Color(0xffcf82),
      emissiveIntensity: 0.0,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.44,
    }),
    warmBulbMat: new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      emissive: new THREE.Color(0xffc978),
      emissiveIntensity: 0.15,
      roughness: 0.35,
    }),
    lanternHaloMat: new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffb347) },
        uOpacity: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPosition.xyz);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float ndotv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
          float glow = (pow(ndotv, 4.5) * 1.1 + pow(ndotv, 2.0) * 0.45) * uOpacity;
          gl_FragColor = vec4(uColor * glow, glow);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    }),
    metalMat: new THREE.MeshStandardMaterial({
      color: 0x262c34,
      metalness: 0.65,
      roughness: 0.4,
    }),
    brassMat: new THREE.MeshStandardMaterial({
      color: 0xc89b54,
      metalness: 0.75,
      roughness: 0.3,
    }),
    steelMat: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.82,
      roughness: 0.25,
    }),
    cushionMat: new THREE.MeshStandardMaterial({ color: 0x7a3428, roughness: 0.85 }),
    foliageMat: new THREE.MeshStandardMaterial({ color: 0x3b8c3e, roughness: 0.88 }),
  };
}

function addFestoonString(parent, startVec, endVec, sag, count, bulbMat) {
  const curvePts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const p = new THREE.Vector3().lerpVectors(startVec, endVec, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    curvePts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(curvePts);
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 14, 0.016, 5, false),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
  );
  parent.add(wire);

  const bulbGeo = new THREE.SphereGeometry(0.075, 8, 8);
  for (let i = 1; i < count; i++) {
    const p = curve.getPoint(i / count);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(p.x, p.y - 0.06, p.z);
    parent.add(bulb);
  }
}

function addWallLantern(parent, x, y, z, bulbMat, metalMat, haloMat = null) {
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.22), metalMat);
  bracket.position.set(x, y + 0.14, z);
  parent.add(bracket);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.13, 6), metalMat);
  cap.position.set(x, y + 0.16, z);
  parent.add(cap);

  const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.2, 8), bulbMat);
  globe.position.set(x, y, z);
  parent.add(globe);

  if (haloMat) {
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), haloMat);
    halo.position.set(x, y, z);
    parent.add(halo);
  }
}

function addPlanterBox(parent, colliders, x, yBase, z, mats) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.52, 0.72), mats.brickPillarMat);
  box.position.set(x, yBase + 0.26, z);
  box.castShadow = true;
  box.receiveShadow = true;
  parent.add(box);

  const coping = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.07, 0.8), mats.stoneMat);
  coping.position.set(x, yBase + 0.54, z);
  parent.add(coping);

  for (const ox of [-0.45, 0, 0.45]) {
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), mats.foliageMat);
    bush.position.set(x + ox, yBase + 0.76, z);
    bush.castShadow = true;
    parent.add(bush);
  }
  addBoxCollider(colliders, x, z, 1.65, 0.78);
}

function createBistroChair(mats) {
  const chair = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), mats.cushionMat);
  seat.position.y = 0.46;
  seat.castShadow = true;
  chair.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.06), mats.timberMat);
  back.position.set(0, 0.72, -0.18);
  back.castShadow = true;
  chair.add(back);

  for (const [lx, lz] of [
    [-0.17, -0.17],
    [0.17, -0.17],
    [-0.17, 0.17],
    [0.17, 0.17],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.45, 6), mats.metalMat);
    leg.position.set(lx, 0.225, lz);
    chair.add(leg);
  }
  return chair;
}

function addBistroTableSet(parent, colliders, localSeats, x, yBase, z, mats, withLantern = true) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.05, 12), mats.metalMat);
  base.position.set(x, yBase + 0.025, z);
  parent.add(base);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.72, 8), mats.metalMat);
  post.position.set(x, yBase + 0.38, z);
  parent.add(post);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.54, 0.06, 18), mats.timberMat);
  top.position.set(x, yBase + 0.75, z);
  top.castShadow = true;
  top.receiveShadow = true;
  parent.add(top);

  if (withLantern) {
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, 0.14, 8),
      mats.warmBulbMat
    );
    lamp.position.set(x, yBase + 0.85, z);
    parent.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.05, 8), mats.metalMat);
    cap.position.set(x, yBase + 0.94, z);
    parent.add(cap);
  }

  for (const [cx, cz, localYaw] of [
    [x - 0.86, z, Math.PI / 2],
    [x + 0.86, z, -Math.PI / 2],
  ]) {
    const chair = createBistroChair(mats);
    chair.position.set(cx, yBase, cz);
    chair.rotation.y = localYaw;
    parent.add(chair);
    localSeats.push({
      x: cx,
      y: yBase,
      z: cz,
      localYaw,
      standOffset: 0.75,
      prompt: 'Press F to sit at this bistro table',
    });
  }

  // Only collide with central table pedestal/top so player can walk right beside chairs
  addBoxCollider(colliders, x, z, 1.0, 1.0);
}

function addBarStool(parent, localSeats, x, yBase, z, localYaw, mats) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.62, 8), mats.metalMat);
  pole.position.set(x, yBase + 0.31, z);
  parent.add(pole);

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.04, 10), mats.metalMat);
  foot.position.set(x, yBase + 0.02, z);
  parent.add(foot);

  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 12), mats.cushionMat);
  cushion.position.set(x, yBase + 0.64, z);
  cushion.castShadow = true;
  parent.add(cushion);

  localSeats.push({
    x,
    y: yBase,
    z,
    localYaw,
    standOffset: 0.72,
    prompt: 'Press F to sit at the coffee bar',
  });
}

function addCanteenTableSet(parent, colliders, localSeats, x, yBase, z, mats) {
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 0.94), mats.timberMat);
  top.position.set(x, yBase + 0.76, z);
  top.castShadow = true;
  top.receiveShadow = true;
  parent.add(top);

  for (const ox of [-0.85, 0.85]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.72), mats.metalMat);
    leg.position.set(x + ox, yBase + 0.37, z);
    parent.add(leg);
  }

  for (const [oz, localYaw] of [
    [-0.78, 0],
    [0.78, Math.PI],
  ]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.36), mats.timberMat);
    bench.position.set(x, yBase + 0.44, z + oz);
    bench.castShadow = true;
    parent.add(bench);

    for (const ox of [-0.82, 0.82]) {
      const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.28), mats.metalMat);
      bLeg.position.set(x + ox, yBase + 0.21, z + oz);
      parent.add(bLeg);
    }

    for (const sx of [-0.55, 0.55]) {
      localSeats.push({
        x: x + sx,
        y: yBase,
        z: z + oz,
        localYaw,
        standOffset: 0.8,
        prompt: 'Press F to sit at this canteen bench',
      });
    }
  }

  // Collider strictly on table body so player can walk up to benches to press F
  addBoxCollider(colliders, x, z, 2.35, 0.96);
}

function createArchitecturalWall(width, height, thickness, mats, bayCount = 2) {
  const group = new THREE.Group();
  const dadoH = 0.92;
  const headerH = 0.72;
  const midH = height - dadoH - headerH;

  const dado = new THREE.Mesh(new THREE.BoxGeometry(width, dadoH, thickness), mats.brickMat);
  dado.position.y = dadoH / 2;
  dado.castShadow = true;
  dado.receiveShadow = true;
  group.add(dado);

  const sill = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.08, 0.08, thickness + 0.08),
    mats.stoneMat
  );
  sill.position.y = dadoH + 0.04;
  group.add(sill);

  const header = new THREE.Mesh(new THREE.BoxGeometry(width, headerH, thickness), mats.stoneMat);
  header.position.y = height - headerH / 2;
  header.castShadow = true;
  header.receiveShadow = true;
  group.add(header);

  const bayW = width / bayCount;
  const pierW = Math.min(0.65, bayW * 0.18);
  for (let i = 0; i <= bayCount; i++) {
    const px = -width / 2 + i * bayW;
    const adjW = i === 0 || i === bayCount ? pierW * 0.85 : pierW;
    const adjX = i === 0 ? px + adjW / 2 : i === bayCount ? px - adjW / 2 : px;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(adjW, midH, thickness), mats.stoneMat);
    pier.position.set(adjX, dadoH + midH / 2, 0);
    pier.castShadow = true;
    group.add(pier);
  }

  for (let i = 0; i < bayCount; i++) {
    const wx = -width / 2 + (i + 0.5) * bayW;
    const winW = bayW - pierW;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(winW, midH - 0.08, 0.06), mats.glassMat);
    glass.position.set(wx, dadoH + midH / 2, 0);
    group.add(glass);

    // Fine dark steel mullions for architectural polish
    const hMullion = new THREE.Mesh(
      new THREE.BoxGeometry(winW, 0.06, thickness * 0.45),
      mats.metalMat
    );
    hMullion.position.set(wx, dadoH + midH * 0.62, 0);
    group.add(hMullion);

    const vMullion = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, midH, thickness * 0.45),
      mats.metalMat
    );
    vMullion.position.set(wx, dadoH + midH / 2, 0);
    group.add(vMullion);
  }

  return group;
}

function addPitchedGableRoof(parent, width, depth, wallHeight, ridgeHeight, overhang, mats, alongX = true) {
  const w = alongX ? width : depth;
  const d = alongX ? depth : width;
  const roofGroup = new THREE.Group();
  if (!alongX) roofGroup.rotation.y = Math.PI / 2;

  const halfSpan = d / 2 + overhang;
  const roofW = w + overhang * 2;
  const slopeLen = Math.hypot(halfSpan, ridgeHeight);
  const slopeAngle = Math.atan2(ridgeHeight, halfSpan);

  // Solid gable infill prism spanning exact inner width
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-d / 2, 0);
  gableShape.lineTo(d / 2, 0);
  gableShape.lineTo(0, ridgeHeight - 0.04);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: w, bevelEnabled: false });
  gableGeo.translate(0, 0, -w / 2);
  gableGeo.rotateY(Math.PI / 2);
  const gableMesh = new THREE.Mesh(gableGeo, mats.stoneMat);
  gableMesh.position.y = wallHeight;
  gableMesh.castShadow = true;
  roofGroup.add(gableMesh);

  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(roofW, 0.14, slopeLen),
      mats.terracottaRoofMat
    );
    slab.position.set(0, wallHeight + ridgeHeight / 2, side * (halfSpan / 2));
    slab.rotation.x = side * slopeAngle;
    slab.castShadow = true;
    slab.receiveShadow = true;
    roofGroup.add(slab);

    // Clean dark fascia eave board
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.04, 0.18, 0.1), mats.metalMat);
    fascia.position.set(0, wallHeight - 0.04, side * halfSpan);
    roofGroup.add(fascia);
  }

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.08, 0.2, 0.28), mats.metalMat);
  ridge.position.set(0, wallHeight + ridgeHeight + 0.02, 0);
  roofGroup.add(ridge);

  parent.add(roofGroup);
  return roofGroup;
}

function createBaristaBot(createAvatar) {
  const bot = createAvatar({ shirtColor: 0x7c2d12, seed: 'Barista Kabir', castShadow: false });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.68, 0.37), apronMat);
  apron.position.set(0, 1.04, 0.02);
  apron.castShadow = true;
  bot.add(apron);

  const capMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.8 });
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.24), capMat);
  capBrim.position.set(0, 0.16, 0.22);
  bot.userData.head.add(capBrim);

  const nametag = createPlayerNametag('Barista Kabir', '#f59e0b');
  nametag.position.set(0, 2.52, 0);
  bot.add(nametag);

  return bot;
}

export function createCoffeeCupMesh() {
  const group = new THREE.Group();
  const cupMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x9a5b32, roughness: 0.82 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.16, 10), cupMat);
  group.add(cup);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.059, 0.075, 10), sleeveMat);
  sleeve.position.y = -0.005;
  group.add(sleeve);

  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.028, 10), lidMat);
  lid.position.y = 0.09;
  group.add(lid);

  return group;
}

function transformRectRing(group, cx, cz, width, depth) {
  group.updateMatrixWorld(true);
  const hw = width / 2;
  const hd = depth / 2;
  return [
    [cx - hw, cz - hd],
    [cx + hw, cz - hd],
    [cx + hw, cz + hd],
    [cx - hw, cz + hd],
  ].map(([x, z]) => {
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(group.matrixWorld);
    return { x: p.x, z: p.z };
  });
}

function transformLocalSeats(group, localSeats) {
  group.updateMatrixWorld(true);
  const groupYaw = group.rotation.y;
  return localSeats.map((s) => {
    const wp = new THREE.Vector3(s.x, s.y ?? 0, s.z).applyMatrix4(group.matrixWorld);
    return {
      x: wp.x,
      y: wp.y,
      z: wp.z,
      rotation: groupYaw + s.localYaw,
      standOffset: s.standOffset ?? 0.85,
      prompt: s.prompt,
    };
  });
}

function createCampusCafe({ createAvatar, lowPower = false }) {
  const mats = createSharedBistroMaterials();
  const group = new THREE.Group();
  const colliders = [];
  const localSeats = [];
  const nightLights = [];

  group.position.set(25.8, 0, 161.9);
  group.rotation.y = -THREE.MathUtils.degToRad(25.6);

  const W = 21.0;
  const D = 10.8;
  const H = 4.3;
  const floorY = 0.14;

  // Stepped stone terrace plinth spanning interior + patio
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.14, 17.0), mats.plinthMat);
  plinth.position.set(0, 0.07, -2.8);
  plinth.receiveShadow = true;
  group.add(plinth);

  const interiorFloor = new THREE.Mesh(
    new THREE.BoxGeometry(W - 0.16, 0.04, D - 0.16),
    mats.woodFloorMat
  );
  interiorFloor.position.set(0, floorY + 0.01, 0);
  interiorFloor.receiveShadow = true;
  group.add(interiorFloor);

  // Front wall (z = -D/2) with 4.6m centered walk-in portal
  const frontLeft = createArchitecturalWall(8.2, H, 0.34, mats, 2);
  frontLeft.position.set(-6.4, floorY, -D / 2);
  group.add(frontLeft);
  addBoxCollider(colliders, -6.4, -D / 2, 8.2, 0.45);

  const frontRight = createArchitecturalWall(8.2, H, 0.34, mats, 2);
  frontRight.position.set(6.4, floorY, -D / 2);
  group.add(frontRight);
  addBoxCollider(colliders, 6.4, -D / 2, 8.2, 0.45);

  const portalFrameTop = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 0.9, 0.38),
    mats.timberMat
  );
  portalFrameTop.position.set(0, floorY + H - 0.45, -D / 2);
  group.add(portalFrameTop);

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, H, 0.42), mats.metalMat);
    post.position.set(side * 2.28, floorY + H / 2, -D / 2);
    group.add(post);

    const openDoor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.2, 0.95), mats.glassMat);
    openDoor.position.set(side * 2.15, floorY + 1.6, -D / 2 + 0.55);
    group.add(openDoor);
  }

  // Back & side walls
  const backWall = createArchitecturalWall(W, H, 0.34, mats, 4);
  backWall.position.set(0, floorY, D / 2);
  group.add(backWall);
  addBoxCollider(colliders, 0, D / 2, W, 0.45);

  for (const side of [-1, 1]) {
    const sideWall = createArchitecturalWall(D, H, 0.34, mats, 2);
    sideWall.rotation.y = Math.PI / 2;
    sideWall.position.set(side * (W / 2), floorY, 0);
    group.add(sideWall);
    addBoxCollider(colliders, side * (W / 2), 0, 0.45, D);
  }

  // Clean pitched gable roof with dark fascia trim & brick chimney accent
  addPitchedGableRoof(group, W, D, floorY + H, 1.9, 0.85, mats, true);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.7, 1.1), mats.brickPillarMat);
  chimney.position.set(-6.5, floorY + H + 1.2, 1.6);
  chimney.castShadow = true;
  group.add(chimney);

  // Cantilevered striped bistro canopy with steel tie-rods
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.08, 2.25), mats.awningMat);
  canopy.position.set(0, floorY + 3.25, -D / 2 - 1.05);
  canopy.rotation.x = -0.26;
  canopy.castShadow = true;
  group.add(canopy);

  for (const rx of [-7.5, -2.5, 2.5, 7.5]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.25, 6), mats.metalMat);
    rod.position.set(rx, floorY + 3.55, -D / 2 - 0.95);
    rod.rotation.x = 1.05;
    group.add(rod);
  }

  // Crisp backlit "CAMPUS CAFE" frieze signboard
  const signTex = createSignBannerTexture({
    title: 'CAMPUS CAFE',
    subtitle: 'ARTISAN COFFEE · BISTRO · BAKERY',
    bg: '#231712',
    border: '#d97706',
    accent: '#fef3c7',
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(0xffd08a),
    emissiveMap: signTex,
    emissiveIntensity: 0.2,
    roughness: 0.4,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.15, 0.16), signMat);
  sign.position.set(0, floorY + 3.92, -D / 2 - 0.92);
  group.add(sign);

  // Outdoor timber pergola & festoon lights
  for (const px of [-9.4, -3.4, 3.4, 9.4]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.25, 0.22), mats.timberMat);
    col.position.set(px, floorY + 1.625, -D / 2 - 4.9);
    col.castShadow = true;
    group.add(col);
    addBoxCollider(colliders, px, -D / 2 - 4.9, 0.32, 0.32);
  }
  const pergolaHeader = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.2, 0.22), mats.timberMat);
  pergolaHeader.position.set(0, floorY + 3.22, -D / 2 - 4.9);
  group.add(pergolaHeader);

  for (let rx = -9.0; rx <= 9.0; rx += 3.0) {
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 4.9), mats.timberMat);
    rafter.position.set(rx, floorY + 3.16, -D / 2 - 2.45);
    group.add(rafter);
  }

  addFestoonString(
    group,
    new THREE.Vector3(-9.3, floorY + 3.12, -D / 2 - 4.8),
    new THREE.Vector3(0, floorY + 3.12, -D / 2 - 2.5),
    0.36,
    8,
    mats.warmBulbMat
  );
  addFestoonString(
    group,
    new THREE.Vector3(0, floorY + 3.12, -D / 2 - 2.5),
    new THREE.Vector3(9.3, floorY + 3.12, -D / 2 - 4.8),
    0.36,
    8,
    mats.warmBulbMat
  );

  // Entry lanterns
  addWallLantern(group, -2.55, floorY + 2.45, -D / 2 - 0.32, mats.warmBulbMat, mats.metalMat, mats.lanternHaloMat);
  addWallLantern(group, 2.55, floorY + 2.45, -D / 2 - 0.32, mats.warmBulbMat, mats.metalMat, mats.lanternHaloMat);

  // Outdoor terrace seating & brick planters
  addBistroTableSet(group, colliders, localSeats, -6.8, floorY, -D / 2 - 2.8, mats);
  addBistroTableSet(group, colliders, localSeats, -3.6, floorY, -D / 2 - 3.3, mats);
  addBistroTableSet(group, colliders, localSeats, 3.6, floorY, -D / 2 - 3.3, mats);
  addBistroTableSet(group, colliders, localSeats, 6.8, floorY, -D / 2 - 2.8, mats);
  addPlanterBox(group, colliders, -3.0, floorY, -D / 2 - 0.9, mats);
  addPlanterBox(group, colliders, 3.0, floorY, -D / 2 - 0.9, mats);

  // Interior Espresso Bar Counter
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.04, 1.05), mats.timberMat);
  counterBase.position.set(0, floorY + 0.52, 2.6);
  counterBase.castShadow = true;
  group.add(counterBase);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(8.45, 0.08, 1.24), mats.stoneMat);
  counterTop.position.set(0, floorY + 1.08, 2.6);
  group.add(counterTop);
  addBoxCollider(colliders, 0, 2.6, 8.45, 1.25);

  // Bar stools along the counter front (sittable!)
  for (const sx of [-2.2, 0, 2.2]) {
    addBarStool(group, localSeats, sx, floorY, 1.55, 0, mats);
  }

  // Espresso machine & glass pastry display
  const espressoMachine = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 0.54), mats.steelMat);
  espressoMachine.position.set(-2.1, floorY + 1.39, 2.65);
  group.add(espressoMachine);
  const pastryDisplay = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.58), mats.glassMat);
  pastryDisplay.position.set(2.2, floorY + 1.37, 2.6);
  group.add(pastryDisplay);

  // Chalkboard Menu on back wall
  const menuTex = createChalkboardMenuTexture('ROASTERY MENU', [
    ['Espresso / Americano', 'Rs. 40'],
    ['Cappuccino / Latte', 'Rs. 60'],
    ['Iced Cold Coffee', 'Rs. 70'],
    ['Chocolate Brownie', 'Rs. 55'],
    ['Cheese Garlic Toast', 'Rs. 65'],
  ]);
  const menuBoard = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 2.05, 0.08),
    new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.7 })
  );
  menuBoard.position.set(0, floorY + 2.5, D / 2 - 0.24);
  group.add(menuBoard);

  // Indoor bistro tables (sittable!)
  addBistroTableSet(group, colliders, localSeats, -6.9, floorY, -1.7, mats);
  addBistroTableSet(group, colliders, localSeats, -6.9, floorY, 2.1, mats);
  addBistroTableSet(group, colliders, localSeats, 6.9, floorY, -1.7, mats);
  addBistroTableSet(group, colliders, localSeats, 6.9, floorY, 2.1, mats);

  // Brass pendant lamps & interior lighting
  for (const [lx, lz] of [
    [-5.8, 0.2],
    [0, 1.8],
    [5.8, 0.2],
  ]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.05, 6), mats.metalMat);
    cord.position.set(lx, floorY + H - 0.52, lz);
    group.add(cord);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.2, 12, 1, true), mats.brassMat);
    shade.position.set(lx, floorY + H - 1.02, lz);
    group.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), mats.warmBulbMat);
    bulb.position.set(lx, floorY + H - 1.1, lz);
    group.add(bulb);
  }

  // Night PointLights (Cafe) — scaled for fast PC & mobile WebGL shaders
  const cafeLightSpecs = lowPower
    ? [[0, floorY + 2.8, -1.5, 10.5, 34]]
    : [
        [0, floorY + 2.9, 0.5, 12.0, 30],
        [0, floorY + 3.0, -D / 2 - 2.5, 9.5, 24],
      ];
  for (const [lx, ly, lz, maxI, range] of cafeLightSpecs) {
    const pt = new THREE.PointLight(0xffb347, 0, range, 1.5);
    pt.position.set(lx, ly, lz);
    group.add(pt);
    nightLights.push({ light: pt, maxIntensity: maxI });
  }

  // Barista Kabir behind counter (exclude from static mesh batching so he can wave!)
  const barista = createBaristaBot(createAvatar);
  barista.userData.noBatch = true;
  barista.position.set(0, floorY, 3.75);
  barista.rotation.y = Math.PI;
  group.add(barista);

  batchGroupMeshes(group, { forceNoCastShadow: lowPower });
  const haloMeshes = [];
  group.traverse((obj) => {
    if (obj.isMesh && obj.material === mats.lanternHaloMat) haloMeshes.push(obj);
  });

  group.updateMatrixWorld(true);
  const seats = transformLocalSeats(group, localSeats);
  const floorRing = transformRectRing(group, 0, -2.8, 22.6, 17.0);
  const baristaWorld = new THREE.Vector3(0, floorY, 3.75).applyMatrix4(group.matrixWorld);
  const counterFrontWorld = new THREE.Vector3(0, floorY, 1.4).applyMatrix4(group.matrixWorld);
  const spawnWorld = new THREE.Vector3(0, 0, -D / 2 - 7.8).applyMatrix4(group.matrixWorld);
  const lookWorld = new THREE.Vector3(0, 0, 0).applyMatrix4(group.matrixWorld);

  return {
    group,
    colliders,
    seats,
    floorRing,
    signMat,
    mats,
    haloMeshes,
    nightLights,
    barista,
    baristaInteractPos: counterFrontWorld,
    baristaWorldPos: baristaWorld,
    teleportPoint: {
      x: spawnWorld.x,
      y: 0,
      z: spawnWorld.z,
      lookX: lookWorld.x,
      lookZ: lookWorld.z,
      cameraDistance: 10,
    },
  };
}

function createCampusCanteen({ lowPower = false } = {}) {
  const mats = createSharedBistroMaterials();
  const group = new THREE.Group();
  const colliders = [];
  const localSeats = [];
  const nightLights = [];

  group.position.set(76.0, 0, 75.5);
  group.rotation.y = -THREE.MathUtils.degToRad(21.0);

  const hallW = 18.0;
  const hallD = 25.0;
  const hallCX = 9.0;
  const H = 5.4;
  const floorY = 0.18;

  // Grand unified two-step stone plinth for Dining Hall + Veranda Pavilion
  const lowerStep = new THREE.Mesh(new THREE.BoxGeometry(35.6, 0.09, 28.0), mats.plinthMat);
  lowerStep.position.set(1.6, 0.045, 0);
  lowerStep.receiveShadow = true;
  group.add(lowerStep);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(34.6, 0.09, 27.0), mats.stoneMat);
  plinth.position.set(1.6, 0.135, 0);
  plinth.receiveShadow = true;
  group.add(plinth);

  const hallFloor = new THREE.Mesh(
    new THREE.BoxGeometry(hallW - 0.18, 0.04, hallD - 0.18),
    mats.tileFloorMat
  );
  hallFloor.position.set(hallCX, floorY + 0.01, 0);
  hallFloor.receiveShadow = true;
  group.add(hallFloor);

  // Enclosed Grand Dining Hall Walls
  const eastWall = createArchitecturalWall(hallD, H, 0.36, mats, 5);
  eastWall.rotation.y = Math.PI / 2;
  eastWall.position.set(hallCX + hallW / 2, floorY, 0);
  group.add(eastWall);
  addBoxCollider(colliders, hallCX + hallW / 2, 0, 0.48, hallD);

  // North & South Walls with 4.4m side portals (x = 6.8..11.2)
  for (const sideZ of [-1, 1]) {
    const zPos = sideZ * (hallD / 2);
    const leftSeg = createArchitecturalWall(6.8, H, 0.36, mats, 2);
    leftSeg.position.set(3.4, floorY, zPos);
    group.add(leftSeg);
    addBoxCollider(colliders, 3.4, zPos, 6.8, 0.48);

    const rightSeg = createArchitecturalWall(6.8, H, 0.36, mats, 2);
    rightSeg.position.set(14.6, floorY, zPos);
    group.add(rightSeg);
    addBoxCollider(colliders, 14.6, zPos, 6.8, 0.48);

    const portalHeader = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 0.4), mats.timberMat);
    portalHeader.position.set(9.0, floorY + H - 0.525, zPos);
    group.add(portalHeader);
  }

  // Courtyard-facing West Wall (x = 0) with grand 6.4m central portal
  const westLeft = createArchitecturalWall(9.3, H, 0.36, mats, 2);
  westLeft.rotation.y = Math.PI / 2;
  westLeft.position.set(0, floorY, -7.85);
  group.add(westLeft);
  addBoxCollider(colliders, 0, -7.85, 0.48, 9.3);

  const westRight = createArchitecturalWall(9.3, H, 0.36, mats, 2);
  westRight.rotation.y = Math.PI / 2;
  westRight.position.set(0, floorY, 7.85);
  group.add(westRight);
  addBoxCollider(colliders, 0, 7.85, 0.48, 9.3);

  const westHeader = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 6.4), mats.timberMat);
  westHeader.position.set(0, floorY + H - 0.55, 0);
  group.add(westHeader);

  for (const pz of [-3.15, 3.15]) {
    const portalPost = new THREE.Mesh(new THREE.BoxGeometry(0.46, H, 0.22), mats.metalMat);
    portalPost.position.set(0, floorY + H / 2, pz);
    group.add(portalPost);
  }

  // Main Hall Pitched Terracotta Roof + Raised Clerestory Monitor Skylight
  const roofGroup = new THREE.Group();
  roofGroup.position.set(hallCX, 0, 0);
  addPitchedGableRoof(roofGroup, hallW, hallD, floorY + H, 2.4, 0.95, mats, false);

  const clerestoryW = 5.4;
  const clerestoryD = 15.0;
  const clBaseY = floorY + H + 1.5;
  const clH = 1.25;
  for (const sx of [-clerestoryW / 2, clerestoryW / 2]) {
    const clGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, clH, clerestoryD - 0.4),
      mats.glassMat
    );
    clGlass.position.set(sx, clBaseY + clH / 2, 0);
    roofGroup.add(clGlass);
  }
  for (const sz of [-clerestoryD / 2, clerestoryD / 2]) {
    const clEnd = new THREE.Mesh(new THREE.BoxGeometry(clerestoryW, clH, 0.24), mats.stoneMat);
    clEnd.position.set(0, clBaseY + clH / 2, sz);
    roofGroup.add(clEnd);
  }
  addPitchedGableRoof(roofGroup, clerestoryW, clerestoryD, clBaseY + clH, 1.0, 0.55, mats, false);
  group.add(roofGroup);

  // Continuous sandstone frieze beam on West wall where veranda roof joins seamlessly
  const joinBeam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, hallD + 0.6), mats.stoneMat);
  joinBeam.position.set(-0.18, floorY + 4.3, 0);
  group.add(joinBeam);

  // Expansive Sloped Terracotta Veranda Roof (x = -14.8..0)
  const verLen = 15.1;
  const verSlope = Math.atan2(1.0, 14.2);
  const verRoof = new THREE.Mesh(
    new THREE.BoxGeometry(verLen, 0.16, hallD + 1.0),
    mats.terracottaRoofMat
  );
  verRoof.position.set(-7.45, floorY + 3.82, 0);
  verRoof.rotation.z = verSlope;
  verRoof.castShadow = true;
  verRoof.receiveShadow = true;
  group.add(verRoof);

  const verFascia = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.24, hallD + 1.06),
    mats.metalMat
  );
  verFascia.position.set(-14.95, floorY + 3.28, 0);
  group.add(verFascia);

  // Exposed walnut timber veranda rafters
  for (let rz = -11.5; rz <= 11.5; rz += 4.6) {
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.18, 0.16), mats.timberMat);
    rafter.position.set(-7.1, floorY + 3.7, rz);
    rafter.rotation.z = verSlope;
    group.add(rafter);
  }

  // 6 Grand Colonnade Brick-and-Stone Pillars & Brass Wall Lanterns along x = -14.2
  for (const pz of [-11.5, -6.9, -2.3, 2.3, 6.9, 11.5]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.05, 0.68), mats.brickPillarMat);
    base.position.set(-14.2, floorY + 0.525, pz);
    base.castShadow = true;
    group.add(base);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.25, 0.5), mats.stoneMat);
    shaft.position.set(-14.2, floorY + 2.175, pz);
    shaft.castShadow = true;
    group.add(shaft);

    addBoxCollider(colliders, -14.2, pz, 0.74, 0.74);
    addWallLantern(group, -14.62, floorY + 2.65, pz, mats.warmBulbMat, mats.metalMat, mats.lanternHaloMat);
  }

  const verBeam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, hallD - 0.6), mats.timberMat);
  verBeam.position.set(-14.2, floorY + 3.26, 0);
  group.add(verBeam);

  // 5 Festoon String Light Garlands crisscrossing the veranda ceiling
  for (const fz of [-9.2, -4.6, 0, 4.6, 9.2]) {
    addFestoonString(
      group,
      new THREE.Vector3(-14.0, floorY + 3.16, fz),
      new THREE.Vector3(-0.3, floorY + 4.12, fz),
      0.38,
      10,
      mats.warmBulbMat
    );
  }

  // Grand Glowing "CAMPUS CANTEEN" Sign integrated on front colonnade frieze
  const signTex = createSignBannerTexture({
    title: 'CAMPUS CANTEEN',
    subtitle: 'GRAND DINING HALL · SNACKS · SOUTH INDIAN · CHAI',
    bg: '#2a1a14',
    border: '#d97706',
    accent: '#fef3c7',
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color(0xffd08a),
    emissiveMap: signTex,
    emissiveIntensity: 0.2,
    roughness: 0.4,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 6.8), signMat);
  sign.position.set(-14.55, floorY + 4.05, 0);
  group.add(sign);

  // Brick planters flanking the central veranda walkway
  for (const pz of [-4.6, 4.6]) {
    const planter = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.52, 2.6), mats.brickPillarMat);
    planter.position.set(-15.1, floorY + 0.26, pz);
    planter.castShadow = true;
    group.add(planter);
    for (const oz of [-0.75, 0, 0.75]) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 1), mats.foliageMat);
      bush.position.set(-15.1, floorY + 0.74, pz + oz);
      group.add(bush);
    }
    addBoxCollider(colliders, -15.1, pz, 0.82, 2.65);
  }

  // 19m Multi-Station Food Court Counter along East Wall
  const servingBase = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.06, 19.0), mats.brickMat);
  servingBase.position.set(14.5, floorY + 0.53, 0);
  servingBase.castShadow = true;
  group.add(servingBase);
  const servingTop = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 19.2), mats.steelMat);
  servingTop.position.set(14.5, floorY + 1.1, 0);
  group.add(servingTop);
  const sneezeGuard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 18.6), mats.glassMat);
  sneezeGuard.position.set(13.85, floorY + 1.4, 0);
  group.add(sneezeGuard);
  addBoxCollider(colliders, 14.5, 0, 1.5, 19.2);

  // 3 Chalkboard Menus along East Wall
  const stationMenus = [
    {
      z: -6.4,
      title: 'SOUTH INDIAN',
      items: [
        ['Masala Dosa', 'Rs. 45'],
        ['Cheese Uttapam', 'Rs. 60'],
        ['Medu Vada / Idli', 'Rs. 35'],
        ['Filter Coffee', 'Rs. 20'],
      ],
    },
    {
      z: 0,
      title: 'MEALS & COMBOS',
      items: [
        ['Veg Thali Special', 'Rs. 85'],
        ['Paneer Fried Rice', 'Rs. 80'],
        ['Chole Bhature', 'Rs. 70'],
        ['Dal Khichdi', 'Rs. 60'],
      ],
    },
    {
      z: 6.4,
      title: 'SNACKS & CHAI',
      items: [
        ['Vada Pav / Samosa', 'Rs. 20'],
        ['Masala Maggi', 'Rs. 40'],
        ['Grilled Sandwich', 'Rs. 55'],
        ['Cutting Chai', 'Rs. 15'],
      ],
    },
  ];
  for (const m of stationMenus) {
    const tex = createChalkboardMenuTexture(m.title, m.items);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 2.2, 4.4),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 })
    );
    board.position.set(17.72, floorY + 3.1, m.z);
    group.add(board);
  }

  // Suspended Brass Pendant Lamps inside Grand Dining Hall
  for (const lx of [4.2, 10.2]) {
    for (const lz of [-7.2, 0, 7.2]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.35, 6), mats.metalMat);
      cord.position.set(lx, floorY + H - 0.675, lz);
      group.add(cord);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.24, 12, 1, true), mats.brassMat);
      shade.position.set(lx, floorY + H - 1.35, lz);
      group.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), mats.warmBulbMat);
      bulb.position.set(lx, floorY + H - 1.45, lz);
      group.add(bulb);
    }
  }

  // 8 Indoor Communal Dining Tables + 8 Outdoor Veranda Tables (keeping wide central walkway)
  for (const tz of [-8.6, -4.4, 4.4, 8.6]) {
    addCanteenTableSet(group, colliders, localSeats, 4.2, floorY, tz, mats);
    addCanteenTableSet(group, colliders, localSeats, 9.6, floorY, tz, mats);
    addCanteenTableSet(group, colliders, localSeats, -4.8, floorY, tz, mats);
    addCanteenTableSet(group, colliders, localSeats, -10.0, floorY, tz, mats);
  }

  // Night PointLights (Veranda + Grand Dining Hall) — optimized for smooth PC & mobile FPS
  const canteenLightSpecs = [
    [-6.5, floorY + 3.4, 0, 12.0, 32],
    [5.5, floorY + 4.1, -3.5, 11.0, 30],
    [11.0, floorY + 4.1, 3.5, 11.0, 30],
  ];
  for (const [lx, ly, lz, intensity, range] of canteenLightSpecs) {
    const pt = new THREE.PointLight(0xffb347, 0, range, 1.5);
    pt.position.set(lx, ly, lz);
    group.add(pt);
    nightLights.push({ light: pt, maxIntensity: intensity });
  }

  batchGroupMeshes(group, { forceNoCastShadow: lowPower });
  const haloMeshes = [];
  group.traverse((obj) => {
    if (obj.isMesh && obj.material === mats.lanternHaloMat) haloMeshes.push(obj);
  });

  group.updateMatrixWorld(true);
  const seats = transformLocalSeats(group, localSeats);
  const floorRing = transformRectRing(group, 1.6, 0, 35.6, 28.0);
  const spawnWorld = new THREE.Vector3(-19.5, 0, 0).applyMatrix4(group.matrixWorld);
  const lookWorld = new THREE.Vector3(4.0, 0, 0).applyMatrix4(group.matrixWorld);
  const counterInteractWorld = new THREE.Vector3(13.6, 0, 0).applyMatrix4(group.matrixWorld);

  return {
    group,
    colliders,
    seats,
    floorRing,
    signMat,
    mats,
    haloMeshes,
    nightLights,
    counterInteractPos: { x: counterInteractWorld.x, z: counterInteractWorld.z },
    teleportPoint: {
      x: spawnWorld.x,
      y: 0,
      z: spawnWorld.z,
      lookX: lookWorld.x,
      lookZ: lookWorld.z,
      cameraDistance: 14,
    },
  };
}

export function createCanteenAndCafe({ createAvatar, lowPower = false }) {
  const cafe = createCampusCafe({ createAvatar, lowPower });
  const canteen = createCampusCanteen({ lowPower });

  function updateLighting(nightFactor, lampColor) {
    const glow = Math.max(0, Math.min(1, nightFactor));
    for (const part of [cafe, canteen]) {
      part.mats.glassMat.emissive.copy(lampColor);
      part.mats.glassMat.emissiveIntensity = glow * 0.55;
      part.mats.warmBulbMat.emissive.copy(lampColor);
      part.mats.warmBulbMat.emissiveIntensity = 0.15 + glow * 2.1;
      part.mats.lanternHaloMat.uniforms.uColor.value.copy(lampColor);
      const haloOpacity = glow * 0.85;
      part.mats.lanternHaloMat.uniforms.uOpacity.value = haloOpacity;
      const showHalo = haloOpacity > 0.015;
      if (part.haloMeshes) {
        for (const h of part.haloMeshes) h.visible = showHalo;
      }
      part.signMat.emissive.copy(lampColor);
      part.signMat.emissiveIntensity = 0.18 + glow * 0.85;
      for (const { light, maxIntensity } of part.nightLights) {
        light.color.copy(lampColor);
        light.intensity = glow * maxIntensity;
      }
    }
  }

  return {
    cafe,
    canteen,
    updateLighting,
  };
}
