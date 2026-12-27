import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.12 },
    uGreenBoost: { value: 0.14 },
    uWarmHighlights: { value: new THREE.Vector3(1.03, 1.01, 0.96) },
    uCoolShadows: { value: new THREE.Vector3(0.97, 0.99, 1.04) },
    uVignette: { value: 0.16 },
    uExposureLift: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uGreenBoost;
    uniform vec3 uWarmHighlights;
    uniform vec3 uCoolShadows;
    uniform float uVignette;
    uniform float uExposureLift;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = max(tex.rgb, vec3(0.0)) * uExposureLift;

      // Subtle green vibrance targeting campus trees/turf without pushing skin or concrete
      float maxRB = max(col.r, col.b);
      float greenMask = clamp((col.g - maxRB) * 2.6, 0.0, 1.0);
      col.g *= (1.0 + greenMask * uGreenBoost);

      // Balanced saturation + soft S-curve contrast in linear HDR space
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = pow(max(col, vec3(0.0)), vec3(uContrast));

      // Gentle warm-highlights / cool-shadows split toning
      float hiMask = smoothstep(0.32, 1.15, luma);
      float shMask = 1.0 - smoothstep(0.0, 0.42, luma);
      col *= mix(vec3(1.0), uWarmHighlights, hiMask * 0.65);
      col *= mix(vec3(1.0), uCoolShadows, shMask * 0.45);

      // Ultra-subtle cinematic edge vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.45, 0.92, dot(d, d) * 2.2) * uVignette;
      col *= vig;

      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

/**
 * Full cinematic post-processing pipeline:
 * RenderPass -> selective UnrealBloomPass -> ColorGradingShader (rich greens + warm highlights)
 * -> OutputPass (applies ACESFilmicToneMapping + sRGB cleanly).
 */
export function createPostProcessingPipeline({ renderer, scene, camera, width, height, pixelRatio }) {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.22,
    0.42,
    0.92
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(ColorGradingShader);
  composer.addPass(gradePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const rainCoolTarget = new THREE.Vector3(0.92, 0.98, 1.06);
  let lastLookKey = '';

  function updateLook({ bloomStrength, bloomThreshold, bloomRadius, glowScale = 1, rainIntensity = 0, label = 'Morning' }) {
    const roundedRain = Math.round(rainIntensity * 25);
    const key = `${label}|${bloomStrength.toFixed(3)}|${bloomThreshold.toFixed(3)}|${glowScale.toFixed(2)}|${roundedRain}`;
    if (key === lastLookKey) return;
    lastLookKey = key;

    bloomPass.strength = Math.max(0, bloomStrength * (0.62 + 0.38 * glowScale));
    bloomPass.threshold = bloomThreshold;
    bloomPass.radius = bloomRadius;

    const u = gradePass.uniforms;
    const lbl = String(label).toLowerCase();
    if (lbl.includes('night')) {
      u.uContrast.value = 1.05;
      u.uSaturation.value = 1.1;
      u.uGreenBoost.value = 0.08;
      u.uWarmHighlights.value.set(1.06, 0.99, 0.9);
      u.uCoolShadows.value.set(0.92, 0.96, 1.08);
      u.uVignette.value = 0.22;
    } else if (lbl.includes('dusk') || lbl.includes('evening')) {
      u.uContrast.value = 1.07;
      u.uSaturation.value = 1.14;
      u.uGreenBoost.value = 0.12;
      u.uWarmHighlights.value.set(1.08, 0.98, 0.89);
      u.uCoolShadows.value.set(0.93, 0.97, 1.08);
      u.uVignette.value = 0.18;
    } else if (lbl.includes('golden')) {
      u.uContrast.value = 1.07;
      u.uSaturation.value = 1.1;
      u.uGreenBoost.value = 0.08;
      u.uWarmHighlights.value.set(1.1, 0.97, 0.82);
      u.uCoolShadows.value.set(0.96, 0.95, 1.02);
      u.uVignette.value = 0.19;
    } else {
      // Morning & Midday: rich natural greens & warm sunlit highlights
      u.uContrast.value = 1.05;
      u.uSaturation.value = 1.12;
      u.uGreenBoost.value = 0.18;
      u.uWarmHighlights.value.set(1.04, 1.01, 0.95);
      u.uCoolShadows.value.set(0.96, 0.99, 1.03);
      u.uVignette.value = 0.12;
    }
    // Slight cool-emerald cinema shift during Thane monsoon showers (zero per-frame allocs)
    if (rainIntensity > 0.01) {
      u.uSaturation.value = THREE.MathUtils.lerp(u.uSaturation.value, 1.04, rainIntensity * 0.45);
      u.uCoolShadows.value.lerp(rainCoolTarget, rainIntensity * 0.5);
    }
  }

  return {
    composer,
    bloomPass,
    gradePass,
    setSize(w, h) {
      composer.setSize(w, h);
    },
    setPixelRatio(r) {
      composer.setPixelRatio(r);
    },
    updateLook,
    render() {
      composer.render();
    },
  };
}
