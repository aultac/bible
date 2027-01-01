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
  "uniform float uTime;",
  "varying vec2 vUv;",
  "varying float vSeed;",
  "varying float vLayer;",
  "void main() {",
  "  vUv = uv;",
  "  vSeed = aSeed;",
  "  vLayer = aLayer;",
  "  vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;",
  "  center.x += sin(uTime * 0.06 + aSeed * 6.28) * 14.0;",
  "  center.y += cos(uTime * 0.05 + aSeed * 9.14) * 3.5;",
  "  vec4 mvCenter = viewMatrix * vec4(center, 1.0);",
  "  mvCenter.x += position.x * aScaleX;",
  "  mvCenter.y += position.y * aScaleY;",
  "  gl_Position = projectionMatrix * mvCenter;",
  "}"
].join("\n");

const CLOUD_FRAG = [
  "uniform float uTime;",
  "uniform float uGloryGlow;",
  "varying vec2 vUv;",
  "varying float vSeed;",
  "varying float vLayer;",
  "float cHash(vec2 p) {",
  "  p = fract(p * vec2(127.1, 311.7));",
  "  p += dot(p, p + 34.5);",
  "  return fract(p.x * p.y);",
  "}",
  "float cNoise(vec2 p) {",
  "  vec2 i = floor(p);",
  "  vec2 f = fract(p);",
  "  f = f * f * (3.0 - 2.0 * f);",
  "  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y);",
  "}",
  "float cFbm(vec2 p) {",
  "  float v = 0.0;",
  "  float a = 0.52;",
  "  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);",
  "  for (int i = 0; i < 5; i++) {",
  "    v += a * cNoise(p);",
  "    p = rot * p * 2.12;",
  "    a *= 0.48;",
  "  }",
  "  return v;",
  "}",
  "void main() {",
  "  vec2 p = vUv * 2.0 - 1.0;",
  "  float dist = length(p);",
  "  if (dist > 1.0) discard;",
  "  // Billowing cumulus lobes with crisp ragged edges rather than a soft oval",
  "  float n1 = cFbm(vUv * 4.2 + vec2(vSeed * 13.7 + uTime * 0.008, vSeed * 8.3));",
  "  float n2 = cFbm(vUv * 9.5 + vec2(-vSeed * 5.2, vSeed * 17.1));",
  "  float density = smoothstep(0.92, 0.24, dist + (0.52 - n1) * 0.72 + (0.5 - n2) * 0.22);",
  "  // Flatter stratified base hugging the granite ridge, billowy crown above",
  "  float baseFlatten = smoothstep(-0.92, -0.35, p.y);",
  "  float alpha = density * baseFlatten * mix(0.32, 0.62, vLayer);",
  "  if (alpha < 0.015) discard;",
  "  // Strong golden-hour directional silver-gold sunlit rim vs brooding cool slate-blue underside",
  "  float sunSide = smoothstep(-0.55, 0.75, p.y * 0.78 + p.x * 0.35 + (n1 - 0.45) * 0.65 + vLayer * 0.35);",
  "  vec3 darkUnderbelly = vec3(0.20, 0.24, 0.33);",
  "  vec3 coolMid = vec3(0.62, 0.64, 0.69);",
  "  vec3 warmCream = vec3(0.96, 0.88, 0.76);",
  "  vec3 goldenRim = vec3(1.00, 0.78, 0.48);",
  "  vec3 col = mix(darkUnderbelly, coolMid, smoothstep(0.0, 0.48, sunSide));",
  "  col = mix(col, warmCream, smoothstep(0.38, 0.82, sunSide));",
  "  col = mix(col, goldenRim, smoothstep(0.72, 1.0, sunSide) * 0.65);",
  "  // Optional restrained inner fiery glow (Exodus 24:17)",
  "  float coreMask = smoothstep(0.72, 0.0, dist) * (1.0 - vLayer * 0.4) * n1;",
  "  col += vec3(1.35, 0.50, 0.10) * coreMask * uGloryGlow * (0.7 + 0.3 * sin(uTime * 0.9 + vSeed * 6.0));",
  "  gl_FragColor = vec4(col, alpha);",
  "}"
].join("\n");

export function createSummitCloud(
  center: readonly [number, number, number],
  _sunDirection: THREE.Vector3
): SummitCloud {
  const group = new THREE.Group();
  group.name = "sinai-summit-cloud";

  const puffCount = 78;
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
      uGloryGlow: { value: 0.0 }
    }
  });

  const mesh = new THREE.InstancedMesh(geo, mat, puffCount);
  mesh.frustumCulled = false;

  for (let i = 0; i < puffCount; i++) {
    // Wide stratified mist bank draping the upper flanks + taller billowing crown right on the summit crest
    const isShelf = i < 42;
    const angle = rand() * Math.PI * 2;
    const r = isShelf ? 80 + rand() * 440 : rand() * 240;
    const spreadX = Math.cos(angle) * r + (isShelf ? 60 : 0);
    const spreadZ = Math.sin(angle) * r * 0.78 + (isShelf ? 80 : 0);
    const layer = isShelf ? rand() * 0.55 : 0.45 + rand() * 0.55;
    const yOffset = isShelf ? -55 + rand() * 85 : 15 + rand() * 115;

    dummy.position.set(center[0] + spreadX, center[1] + yOffset, center[2] + spreadZ);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    seeds[i] = rand();
    scalesX[i] = isShelf ? 260 + rand() * 280 : 180 + rand() * 210;
    scalesY[i] = isShelf ? 105 + rand() * 105 : 140 + rand() * 155;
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
