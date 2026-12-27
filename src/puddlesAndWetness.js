import * as THREE from 'three';

/**
 * Custom GLSL rainwater puddles & wet reflective patches along campus roads
 * and paved walkways (elevated safely above ribbons to guarantee zero Z-fighting).
 *
 * Features:
 * - Organic ragged shoreline silhouette via procedural FBM noise
 * - Fresnel sky reflection + warm streetlamp/window specular glint at Dusk/Night
 * - Animated expanding concentric rain-drop ripple rings during monsoon rain
 * - Smooth wetness scaling (0 = dry/hidden, 1 = full reflective rainwater pools)
 */
export function createPuddlesSystem({ roadSegments = [], isPointBlocked, isMobile = false }) {
  const group = new THREE.Group();
  group.name = 'RainwaterPuddles';
  group.userData.noCameraCollide = true;

  const uniforms = {
    uTime: { value: 0 },
    uWetness: { value: 0 },
    uRainIntensity: { value: 0 },
    uSkyTop: { value: new THREE.Color('#2a5aa8') },
    uSkyHorizon: { value: new THREE.Color('#cfe4fa') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.55, 0.65).normalize() },
    uSunColor: { value: new THREE.Color('#fff4d6') },
    uLampColor: { value: new THREE.Color('#ffb866') },
    uNightFactor: { value: 0 },
    uFogColor: { value: new THREE.Color('#c7d9ee') },
    uFogNear: { value: 180 },
    uFogFar: { value: 650 },
    uFogDensity: { value: 0 },
    uUseExpFog: { value: 0 },
  };

  const puddleMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec2 vLocalUv;
      varying vec3 vWorldPos;
      varying float vSeed;
      void main() {
        vLocalUv = uv;
        vSeed = aSeed;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWetness;
      uniform float uRainIntensity;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uLampColor;
      uniform float uNightFactor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uFogDensity;
      uniform float uUseExpFog;

      varying vec2 vLocalUv;
      varying vec3 vWorldPos;
      varying float vSeed;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.345);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        return vnoise(p) * 0.55 + vnoise(p * 2.13 + vec2(7.3, -4.1)) * 0.30 + vnoise(p * 4.2 + vec2(-3.2, 9.7)) * 0.15;
      }

      // Concentric expanding raindrop ripple rings
      float rainRing(vec2 xz, vec2 cellOffset, float t) {
        vec2 cell = floor(xz * 0.65 + cellOffset);
        vec2 local = fract(xz * 0.65 + cellOffset) - 0.5;
        float rnd = hash21(cell + cellOffset * 13.7);
        float phase = fract(t * (0.75 + rnd * 0.5) + rnd * 6.283);
        vec2 jitter = (vec2(hash21(cell + 1.2), hash21(cell + 4.9)) - 0.5) * 0.36;
        float d = length(local - jitter);
        float radius = phase * 0.42;
        float ring = smoothstep(0.04, 0.0, abs(d - radius)) * (1.0 - phase);
        return ring;
      }

      void main() {
        if (uWetness < 0.02) discard;

        vec2 centered = (vLocalUv - 0.5) * 2.0;
        float dist = length(centered);
        float edgeNoise = fbm(centered * 1.9 + vec2(vSeed * 11.7, vSeed * 5.3));
        float shape = smoothstep(0.96, 0.42, dist + (edgeNoise - 0.5) * 0.72);
        if (shape < 0.01) discard;

        // Animated capillary wind ripples + expanding rain rings
        vec2 xz = vWorldPos.xz;
        float w1 = vnoise(xz * 2.2 + vec2(uTime * 0.42, -uTime * 0.31));
        float w2 = vnoise(xz * 3.8 + vec2(-uTime * 0.34, uTime * 0.48));
        float rA = rainRing(xz, vec2(0.0, 0.0), uTime);
        float rB = rainRing(xz, vec2(0.52, 0.37), uTime + 0.41);
        float ripples = (rA + rB) * uRainIntensity;

        float nx = (w1 - 0.5) * 0.14 + (rA - rB) * 0.42 * uRainIntensity;
        float nz = (w2 - 0.5) * 0.14 + (rB - rA) * 0.36 * uRainIntensity;
        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorldPos);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 reflDir = reflect(-V, N);
        vec3 skyRefl = mix(uSkyHorizon, uSkyTop, clamp(reflDir.y * 1.6, 0.0, 1.0));

        // Crisp sun/moon sparkle + warm dusk/night streetlamp road-glint scatter
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 72.0);
        float lampGlint = smoothstep(0.45, 0.98, vnoise(xz * 0.25 + vec2(uTime * 0.05))) * uNightFactor * 0.75;

        vec3 baseDark = mix(vec3(0.08, 0.11, 0.15), vec3(0.03, 0.04, 0.07), uNightFactor);
        vec3 col = mix(baseDark, skyRefl, clamp(0.38 + fresnel * 0.62, 0.0, 0.96));
        col += uSunColor * spec * (1.35 - uNightFactor * 0.45);
        col += uLampColor * lampGlint * (0.65 + ripples * 1.9);
        col += vec3(0.75, 0.88, 1.0) * ripples * 0.42 * (1.0 - uNightFactor * 0.35);

        // Soft match with scene fog
        float camDist = length(cameraPosition - vWorldPos);
        float fogF = uUseExpFog > 0.5
          ? 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist)
          : smoothstep(uFogNear, uFogFar, camDist);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        float alpha = shape * clamp(uWetness * (0.42 + fresnel * 0.48 + ripples * 0.28), 0.0, 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Pick realistic puddle spots strictly along clear asphalt road & walkway segments
  const candidates = [];
  const pushSpot = (x, z, y, rx, rz, rotY = 0) => {
    if (isPointBlocked?.(x, z, 0.6)) return;
    candidates.push({ x, z, y, rx, rz, rotY });
  };

  const maxRoadPuddles = isMobile ? 12 : 24;
  let step = Math.max(1, Math.floor(roadSegments.length / Math.max(1, maxRoadPuddles)));
  for (let i = 0; i < roadSegments.length && candidates.length < maxRoadPuddles; i += step) {
    const seg = roadSegments[i];
    if (!seg || seg.len < 4.5) continue;
    const midX = (seg.ax + seg.bx) * 0.5;
    const midZ = (seg.az + seg.bz) * 0.5;
    const rx = seg.isFootpath ? 1.35 + (i % 3) * 0.45 : 2.3 + (i % 4) * 0.65;
    const rz = seg.isFootpath ? 2.2 + (i % 2) * 0.8 : 3.2 + (i % 3) * 1.1;
    const yTop = (seg.surfaceY ?? (seg.isFootpath ? 0.12 : 0.088)) + 0.008;
    const rotY = Math.atan2(seg.bx - seg.ax, seg.bz - seg.az);
    pushSpot(midX, midZ, yTop, rx, rz, rotY);
  }

  // Hand-curated hero puddles right on Chendani Bunder Road, Gate 1 driveway, BRIMS courtyard, Cafe & Canteen
  const heroSpots = [
    [-98, 25, 0.095, 3.8, 5.2, 0.42],
    [-90, 34, 0.095, 3.4, 4.8, 0.42],
    [-76, 33, 0.094, 3.4, 4.6, 0.4],
    [-58, 42, 0.094, 3.2, 4.4, 0.38],
    [-46, 51, 0.095, 3.2, 4.2, -0.3],
    [34, 144, 0.088, 3.8, 4.8, 0.2],
    [54, 68, 0.088, 3.6, 5.2, -0.2],
    [34, -2, 0.09, 2.8, 3.8, 0.6],
  ];
  for (const [x, z, y, rx, rz, rotY] of heroSpots) pushSpot(x, z, y, rx, rz, rotY);

  // Merge all puddles into ONE single draw call via vertex seed attribute!
  const positions = [];
  const uvs = [];
  const seeds = [];
  const indices = [];
  let vBase = 0;

  for (let i = 0; i < candidates.length; i++) {
    const p = candidates[i];
    const cos = Math.cos(p.rotY);
    const sin = Math.sin(p.rotY);
    const corners = [
      [-p.rx, -p.rz, 0, 0],
      [p.rx, -p.rz, 1, 0],
      [p.rx, p.rz, 1, 1],
      [-p.rx, p.rz, 0, 1],
    ];
    for (const [lx, lz, u, v] of corners) {
      positions.push(p.x + lx * cos + lz * sin, p.y, p.z - lx * sin + lz * cos);
      uvs.push(u, v);
      seeds.push((i * 1.6180339) % 1);
    }
    indices.push(vBase, vBase + 2, vBase + 1, vBase, vBase + 3, vBase + 2);
    vBase += 4;
  }

  if (candidates.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, puddleMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    group.add(mesh);
  }

  return {
    group,
    count: candidates.length,
    update({ time, wetness, rainIntensity, skyTop, skyHorizon, sunPos, sunColor, lampColor, nightFactor, fog }) {
      uniforms.uTime.value = time;
      if (wetness !== undefined) {
        uniforms.uWetness.value = wetness;
        group.visible = wetness > 0.015;
      }
      if (rainIntensity !== undefined) uniforms.uRainIntensity.value = rainIntensity;
      if (skyTop) uniforms.uSkyTop.value.copy(skyTop);
      if (skyHorizon) uniforms.uSkyHorizon.value.copy(skyHorizon);
      if (sunPos) uniforms.uSunDir.value.copy(sunPos).normalize();
      if (sunColor) uniforms.uSunColor.value.copy(sunColor);
      if (lampColor) uniforms.uLampColor.value.copy(lampColor);
      if (nightFactor !== undefined) uniforms.uNightFactor.value = nightFactor;
      if (fog) {
        uniforms.uFogColor.value.copy(fog.color);
        if (fog.isFogExp2) {
          uniforms.uUseExpFog.value = 1.0;
          uniforms.uFogDensity.value = fog.density;
        } else {
          uniforms.uUseExpFog.value = 0.0;
          uniforms.uFogNear.value = fog.near;
          uniforms.uFogFar.value = fog.far;
        }
      }
    },
  };
}
