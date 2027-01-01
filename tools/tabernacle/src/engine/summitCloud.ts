import * as THREE from "three";
import { seededRandom } from "./noise.ts";

export interface SummitCloud {
  readonly group: THREE.Group;
  readonly setGloryGlow: (enabled: boolean) => void;
  readonly isGloryGlowEnabled: () => boolean;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

const CLOUD_VERT = [
  "attribute float aSeed;",
  "attribute float aScaleX;",
  "attribute float aScaleY;",
  "attribute float aLayer;",
  "varying vec2 vUv;",
  "varying float vSeed;",
  "varying float vLayer;",
  "varying vec3 vWorldPos;",
  "void main() {",
  "  vUv = uv;",
  "  vSeed = aSeed;",
  "  vLayer = aLayer;",
  "  vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;",
  "  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);",
  "  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);",
  "  vec3 worldPos = center + camRight * (position.x * aScaleX) + camUp * (position.y * aScaleY);",
  "  vWorldPos = worldPos;",
  "  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);",
  "}"
].join("\n");

/**
 * Sculpted cumulus orographic summit cloud (Exodus 24:15–18).
 * Uses multi-octave billow/cauliflower noise + finite-difference 3D normal estimation
 * so individual cloud lobes catch crisp silver-gold rim lighting from the low morning sun
 * while keeping dense, structured edges and cool blue-slate shadowed undersides (not smoke).
 */
const CLOUD_FRAG = [
  "uniform float uTime;",
  "uniform float uGloryGlow;",
  "uniform vec3 uSunDir;",
  "varying vec2 vUv;",
  "varying float vSeed;",
  "varying float vLayer;",
  "varying vec3 vWorldPos;",
  "float cHash(vec2 p) {",
  "  p = fract(p * vec2(127.1, 311.7));",
  "  p += dot(p, p + 34.23);",
  "  return fract(p.x * p.y);",
  "}",
  "float cNoise(vec2 p) {",
  "  vec2 i = floor(p);",
  "  vec2 f = fract(p);",
  "  f = f * f * (3.0 - 2.0 * f);",
  "  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y);",
  "}",
  "// Cauliflower cumulus billow FBM: puffy rounded lobes with sharp internal creases",
  "float cBillow(vec2 p) {",
  "  float v = 0.0;",
  "  float a = 0.52;",
  "  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);",
  "  for (int i = 0; i < 4; i++) {",
  "    float n = cNoise(p);",
  "    float lobe = 1.0 - abs(n * 2.0 - 1.0);",
  "    v += a * (lobe * lobe);",
  "    p = r * p * 2.12;",
  "    a *= 0.48;",
  "  }",
  "  return v;",
  "}",
  "float cloudField(vec2 p, vec2 drift, float seed) {",
  "  vec2 np = p * 2.35 + vec2(seed * 19.3, seed * 11.7) + drift;",
  "  float b1 = cBillow(np);",
  "  float b2 = cBillow(np * 1.9 + vec2(3.7, -2.4) + drift * 0.5);",
  "  // Flatter cumulus condensation base, rounder billowing turret top",
  "  vec2 q = p;",
  "  q.y = q.y < 0.0 ? q.y * 1.45 : q.y * 0.92;",
  "  float radial = 1.0 - length(q);",
  "  return radial * 0.92 + (b1 * 0.58 + b2 * 0.24) - 0.36;",
  "}",
  "void main() {",
  "  vec2 p = vUv * 2.0 - 1.0;",
  "  vec2 drift = vec2(uTime * 0.008, uTime * 0.002);",
  "  float d = cloudField(p, drift, vSeed);",
  "  // Crisp cumulus silhouette — defined puffy edges instead of blurry smoke",
  "  float edgeSoft = mix(0.24, 0.14, vLayer);",
  "  float alpha = smoothstep(0.02, 0.02 + edgeSoft, d);",
  "  // Soft fade near quad boundary + softer wispy condensation base so cloud never reads as painted snow",
  "  float quadFade = smoothstep(1.0, 0.62, max(abs(p.x), abs(p.y)));",
  "  float baseSoft = smoothstep(-0.98, -0.35, p.y);",
  "  alpha *= quadFade * mix(0.55 + 0.45 * baseSoft, 1.0, vLayer) * mix(0.46, 0.88, vLayer);",
  "  if (alpha < 0.02) discard;",
  "",
  "  // Finite-difference cumulus surface normal for crisp 3D lobe shading",
  "  float eps = 0.045;",
  "  float dx = cloudField(p + vec2(eps, 0.0), drift, vSeed) - d;",
  "  float dy = cloudField(p + vec2(0.0, eps), drift, vSeed) - d;",
  "  vec3 lobeN = normalize(vec3(-dx * 6.8, -dy * 6.8 + 0.38, 0.58));",
  "",
  "  // Project sun direction roughly into billboard space (sun is left-up-forward relative to er-Raha view)",
  "  vec3 sunBillboard = normalize(vec3(-0.62, 0.58, 0.52));",
  "  float ndl = clamp(dot(lobeN, sunBillboard) * 0.55 + 0.45, 0.0, 1.0);",
  "  float heightLight = smoothstep(-0.65, 0.78, p.y * 0.75 + vLayer * 0.45);",
  "  float lightTerm = clamp(ndl * 0.78 + heightLight * 0.34 - 0.08, 0.0, 1.0);",
  "",
  "  // Crisp internal shading: brooding cool blue-slate base -> warm sunlit cream -> bright silver-gold rim",
  "  vec3 deepBase   = vec3(0.24, 0.30, 0.42);",
  "  vec3 shadowMid  = vec3(0.48, 0.55, 0.66);",
  "  vec3 sunlitBody = vec3(0.91, 0.86, 0.78);",
  "  vec3 silverRim  = vec3(1.14, 1.04, 0.88);",
  "",
  "  vec3 col = mix(deepBase, shadowMid, smoothstep(0.05, 0.48, lightTerm));",
  "  col = mix(col, sunlitBody, smoothstep(0.42, 0.82, lightTerm));",
  "",
  "  // Silver-lining rim highlight along thin sunlit outer edges of cumulus lobes",
  "  float rimEdge = smoothstep(0.20, 0.02, d) * smoothstep(0.58, 0.96, lightTerm);",
  "  col = mix(col, silverRim, rimEdge * 0.82);",
  "",
  "  // Optional restrained inner fiery glow (Exodus 24:17 — off by default)",
  "  float coreMask = smoothstep(0.65, 0.0, length(p)) * (1.0 - vLayer * 0.45) * smoothstep(0.05, 0.45, d);",
  "  col += vec3(1.35, 0.48, 0.09) * coreMask * uGloryGlow * (0.72 + 0.28 * sin(uTime * 0.9 + vSeed * 6.0));",
  "",
  "  gl_FragColor = vec4(col, alpha);",
  "}"
].join("\n");

export function createSummitCloud(
  center: readonly [number, number, number],
  sunDirection: THREE.Vector3
): SummitCloud {
  const group = new THREE.Group();
  group.name = "sinai-summit-cloud";

  const puffCount = 104;
  const geo = new THREE.PlaneGeometry(1, 1);

  const seeds = new Float32Array(puffCount);
  const scalesX = new Float32Array(puffCount);
  const scalesY = new Float32Array(puffCount);
  const layers = new Float32Array(puffCount);

  const rand = seededRandom(241519);
  const dummy = new THREE.Object3D();

  const mat = new THREE.ShaderMaterial({
    vertexShader: CLOUD_VERT,
    fragmentShader: CLOUD_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uGloryGlow: { value: 0.0 },
      uSunDir: { value: sunDirection.clone().normalize() }
    }
  });

  const mesh = new THREE.InstancedMesh(geo, mat, puffCount);
  mesh.frustumCulled = false;

  for (let i = 0; i < puffCount; i++) {
    // 3 structured tiers:
    // 0..37: collar puffs wrapping directly around the upper granite flanks & couloirs
    // 38..77: dense cumulus deck resting squarely on the summit ridge
    // 78..103: taller billowing cumulus turrets crowning the peak
    const tier = i < 38 ? 0 : i < 78 ? 1 : 2;
    const angle = rand() * Math.PI * 2;

    let spreadX = 0;
    let spreadZ = 0;
    let yOffset = 0;
    let sx = 160;
    let sy = 100;
    let layer = 0.5;

    if (tier === 0) {
      // Soft wispy base & lee-side mist seated cleanly at the summit saddle (offset clear of front cliff)
      const isLeeWisp = i < 18;
      const r = isLeeWisp ? 165 + rand() * 240 : 95 + rand() * 185;
      spreadX = isLeeWisp ? 130 + rand() * 250 : Math.cos(angle) * r - 35;
      spreadZ = isLeeWisp ? 85 + rand() * 200 : Math.sin(angle) * r * 0.78 - 35;
      yOffset = isLeeWisp ? 15 + rand() * 55 : 22 + rand() * 48;
      sx = isLeeWisp ? 210 + rand() * 155 : 185 + rand() * 135;
      sy = isLeeWisp ? 68 + rand() * 48 : 80 + rand() * 55;
      layer = isLeeWisp ? 0.08 + rand() * 0.16 : 0.14 + rand() * 0.24;
    } else if (tier === 1) {
      // Main billowing cumulus deck seated directly on the summit crest
      const r = rand() * 195;
      spreadX = Math.cos(angle) * r + 10;
      spreadZ = Math.sin(angle) * r * 0.76 + 10;
      yOffset = 58 + rand() * 68;
      sx = 175 + rand() * 140;
      sy = 112 + rand() * 82;
      layer = 0.44 + rand() * 0.34;
    } else {
      // Towering sculpted cumulus turrets crowning the peak
      const r = rand() * 125;
      spreadX = Math.cos(angle) * r + 12;
      spreadZ = Math.sin(angle) * r * 0.72 + 12;
      yOffset = 115 + rand() * 88;
      sx = 140 + rand() * 115;
      sy = 115 + rand() * 88;
      layer = 0.70 + rand() * 0.30;
    }

    dummy.position.set(center[0] + spreadX, center[1] + yOffset, center[2] + spreadZ);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    seeds[i] = rand();
    scalesX[i] = sx;
    scalesY[i] = sy;
    layers[i] = layer;
  }
  mesh.instanceMatrix.needsUpdate = true;

  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
  geo.setAttribute("aScaleX", new THREE.InstancedBufferAttribute(scalesX, 1));
  geo.setAttribute("aScaleY", new THREE.InstancedBufferAttribute(scalesY, 1));
  geo.setAttribute("aLayer", new THREE.InstancedBufferAttribute(layers, 1));

  group.add(mesh);

  let gloryEnabled = false;

  return {
    group,
    setGloryGlow(enabled: boolean): void {
      gloryEnabled = enabled;
      mat.uniforms["uGloryGlow"]!.value = enabled ? 0.65 : 0.0;
    },
    isGloryGlowEnabled: () => gloryEnabled,
    update(elapsedSec: number): void {
      mat.uniforms["uTime"]!.value = elapsedSec;
    },
    dispose(): void {
      geo.dispose();
      mat.dispose();
    }
  };
}
