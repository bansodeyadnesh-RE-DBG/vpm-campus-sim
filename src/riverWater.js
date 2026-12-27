import * as THREE from 'three';

/**
 * Realistic flowing deep-river ShaderMaterial + recessed shoreline bank helper.
 * Renders animated dual-flow capillary ripples, submerged caustic dapples,
 * deep sapphire/emerald bathymetry, Fresnel sky reflections, sun/moon sparkles,
 * and seamless horizon fog matching both day (linear Fog) and night (FogExp2).
 */
export function createDeepRiverMaterial() {
  const uniforms = {
    uTime: { value: 0 },
    uShallowColor: { value: new THREE.Color('#208496') },
    uDeepColor: { value: new THREE.Color('#042235') },
    uSkyTop: { value: new THREE.Color('#3b82f6') },
    uSkyHorizon: { value: new THREE.Color('#fde68a') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.55, 0.65).normalize() },
    uSunColor: { value: new THREE.Color('#fff5d6') },
    uLampColor: { value: new THREE.Color('#ffb866') },
    uRainIntensity: { value: 0.0 },
    uNightFactor: { value: 0.0 },
    uFogColor: { value: new THREE.Color('#c7d9ee') },
    uFogNear: { value: 180.0 },
    uFogFar: { value: 650.0 },
    uFogDensity: { value: 0.0 },
    uUseExpFog: { value: 0.0 },
  };

  const vertexShader = /* glsl */ `
    varying vec3 vWorldPos;
    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform vec3 uShallowColor;
    uniform vec3 uDeepColor;
    uniform vec3 uSkyTop;
    uniform vec3 uSkyHorizon;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec3 uLampColor;
    uniform float uRainIntensity;
    uniform float uNightFactor;
    uniform vec3 uFogColor;
    uniform float uFogNear;
    uniform float uFogFar;
    uniform float uFogDensity;
    uniform float uUseExpFog;

    varying vec3 vWorldPos;

    // Fast periodic value noise for silky flowing ripples (zero blocky tiling!)
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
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
      float s = 0.0;
      float a = 0.52;
      mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        s += a * vnoise(p);
        p = rot * p * 2.04 + vec2(17.1, 31.7);
        a *= 0.48;
      }
      return s;
    }

    // Crisp multi-layer underwater caustic web
    float caustics(vec2 p, float t) {
      vec2 p1 = p * 0.24 + vec2(t * 0.22, -t * 0.14);
      vec2 p2 = p * 0.31 + vec2(-t * 0.17, t * 0.19);
      float c1 = abs(vnoise(p1) - 0.5);
      float c2 = abs(vnoise(p2) - 0.5);
      float web = smoothstep(0.16, 0.0, c1 + c2);
      return web;
    }

    void main() {
      vec2 xz = vWorldPos.xz;
      float t = uTime;

      // Dual-current animated wave field (gives gentle realistic river flow!)
      vec2 flow1 = xz * 0.13 + vec2(t * 0.28, -t * 0.16);
      vec2 flow2 = xz * 0.21 + vec2(-t * 0.19, -t * 0.26);
      float hC = fbm(flow1) * 0.6 + fbm(flow2) * 0.4;
      float hX = fbm(flow1 + vec2(0.18, 0.0)) * 0.6 + fbm(flow2 + vec2(0.18, 0.0)) * 0.4;
      float hZ = fbm(flow1 + vec2(0.0, 0.18)) * 0.6 + fbm(flow2 + vec2(0.0, 0.18)) * 0.4;

      // Expanding concentric raindrop ripples across Thane Creek during monsoon showers
      float rRing = 0.0;
      if (uRainIntensity > 0.02) {
        vec2 rc = floor(xz * 0.72);
        vec2 rl = fract(xz * 0.72) - 0.5;
        float rnd = hash21(rc);
        float ph = fract(t * (0.85 + rnd * 0.45) + rnd * 6.283);
        float dR = length(rl);
        rRing = smoothstep(0.032, 0.0, abs(dR - ph * 0.4)) * (1.0 - ph) * uRainIntensity;
      }

      vec3 normal = normalize(vec3((hC - hX) * 2.6 + rRing * 0.42, 1.0, (hC - hZ) * 2.6 + rRing * 0.42));
      vec3 viewDir = normalize(cameraPosition - vWorldPos);

      // Optical depth variation from broad riverbed contours + current swirls
      float bedContour = fbm(xz * 0.032 + vec2(4.2, -1.7));
      float depthMix = smoothstep(0.24, 0.78, bedContour * 0.78 + hC * 0.22);
      vec3 waterCol = mix(uShallowColor, uDeepColor, depthMix);

      // Subtle animated submerged caustics & pebble warmth peeking through shallower troughs
      float cWeb = caustics(xz, t);
      float causticVis = (1.0 - depthMix * 0.65) * (1.0 - uNightFactor * 0.75);
      waterCol += vec3(0.16, 0.34, 0.40) * cWeb * 0.48 * causticVis;

      // Delicate flowing surface current foam wisps (not big blocky blobs!)
      float crest = smoothstep(0.68, 0.85, hC);
      waterCol = mix(waterCol, mix(vec3(0.84, 0.94, 0.98), uSkyHorizon, 0.45), crest * 0.16 * (1.0 - uNightFactor * 0.5));

      // Fresnel sky reflection (deep clear view straight down -> mirror sky glint at grazing angles!)
      float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.6);
      vec3 reflDir = reflect(-viewDir, normal);
      float skyElev = clamp(reflDir.y * 1.4, 0.0, 1.0);
      vec3 skyRefl = mix(uSkyHorizon, uSkyTop, pow(skyElev, 0.7));
      waterCol = mix(waterCol, skyRefl, clamp(fresnel * 0.78 + 0.08, 0.0, 0.82));

      // Dancing sun / moon specular glints along capillary ripples
      vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
      float specTight = pow(max(dot(normal, halfVec), 0.0), 96.0);
      float specBroad = pow(max(dot(normal, halfVec), 0.0), 18.0);
      waterCol += uSunColor * (specTight * 0.95 + specBroad * 0.16) * (1.0 - uNightFactor * 0.45);
      // Warm creekside promenade/city glint dancing on ripples at Dusk/Night
      float warmGlint = smoothstep(0.55, 0.96, hC) * uNightFactor * 0.38;
      waterCol += uLampColor * warmGlint;
      waterCol += vec3(0.55, 0.72, 0.86) * rRing * 0.18;

      // Night ambiance: keep subtle deep blue-silver moon glint readable
      waterCol *= mix(1.0, 0.44, uNightFactor);

      // Exact scene fog matching (linear day/dusk or FogExp2 horror-ready night!)
      float dist = length(cameraPosition - vWorldPos);
      float fogFactor = uUseExpFog > 0.5
        ? 1.0 - exp(-uFogDensity * uFogDensity * dist * dist)
        : smoothstep(uFogNear, uFogFar, dist);
      waterCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

      gl_FragColor = vec4(waterCol, 1.0);
    }
  `;

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
  });

  mat.userData.updateEnvironment = ({
    time,
    skyTop,
    skyHorizon,
    sunPos,
    sunColor,
    waterColor,
    lampColor,
    rainIntensity,
    hemiIntensity,
    fog,
  }) => {
    if (time !== undefined) uniforms.uTime.value = time;
    if (skyTop) uniforms.uSkyTop.value.copy(skyTop);
    if (skyHorizon) uniforms.uSkyHorizon.value.copy(skyHorizon);
    if (sunPos) uniforms.uSunDir.value.copy(sunPos).normalize();
    if (sunColor) uniforms.uSunColor.value.copy(sunColor);
    if (lampColor) uniforms.uLampColor.value.copy(lampColor);
    if (rainIntensity !== undefined) uniforms.uRainIntensity.value = rainIntensity;
    if (waterColor) {
      // Derive rich shallow turquoise & deep abyssal sapphire-emerald pair from time preset
      uniforms.uShallowColor.value.copy(waterColor).lerp(new THREE.Color('#2fa3b4'), 0.42);
      uniforms.uDeepColor.value.copy(waterColor).multiplyScalar(0.24).lerp(new THREE.Color('#031a29'), 0.55);
    }
    if (hemiIntensity !== undefined) {
      uniforms.uNightFactor.value = Math.max(0, Math.min(1, (0.36 - hemiIntensity) / 0.24));
    }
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
  };

  return mat;
}

/**
 * Adds recessed wet-stone canal embankment ledges along shoreline strips so the
 * flowing river looks genuinely carved deep below the campus ground and garden.
 */
export function buildShorelineEmbankment(points, { height = 0.26, width = 0.72, sideOffset = 0 } = {}) {
  const group = new THREE.Group();
  if (!points || points.length < 2) return group;

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x626b73, roughness: 0.92 });
  const wetRimMat = new THREE.MeshStandardMaterial({ color: 0x2d3a42, roughness: 0.48, metalness: 0.1 });

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.4) continue;

    const midX = (a.x + b.x) * 0.5;
    const midZ = (a.z + b.z) * 0.5;
    const angle = -Math.atan2(dz, dx);
    const nx = (-dz / len) * sideOffset;
    const nz = (dx / len) * sideOffset;

    const coping = new THREE.Mesh(new THREE.BoxGeometry(len + 0.25, height, width), stoneMat);
    coping.position.set(midX + nx, height * 0.5, midZ + nz);
    coping.rotation.y = angle;
    coping.receiveShadow = true;
    group.add(coping);

    const wetStrip = new THREE.Mesh(new THREE.BoxGeometry(len + 0.25, 0.08, width + 0.36), wetRimMat);
    wetStrip.position.set(midX + nx, 0.04, midZ + nz);
    wetStrip.rotation.y = angle;
    group.add(wetStrip);
  }
  return group;
}
