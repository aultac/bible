import * as THREE from "three";

export interface SummitCloud {
  readonly group: THREE.Group;
  readonly setGloryGlow: (enabled: boolean) => void;
  readonly isGloryGlowEnabled: () => boolean;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

const VOL_CLOUD_VERT = [
  "varying vec3 vWorldPos;",
  "void main() {",
  "  vec4 wp = modelMatrix * vec4(position, 1.0);",
  "  vWorldPos = wp.xyz;",
  "  gl_Position = projectionMatrix * viewMatrix * wp;",
  "}"
].join("\n");

/**
 * True 3D volumetric raymarched orographic cumulus cloud over Mount Sinai (Exodus 24:15-18).
 * Marches a single bounding volume with 3D multi-octave billow FBM, Beer-Lambert optical
 * transmittance, 4-step sun light-marching, Henyey-Greenstein forward scattering (silver lining),
 * and cool atmospheric sky-shadow ambient — eliminating billboard/cotton-ball artifacts.
 */
const VOL_CLOUD_FRAG = [
  "uniform float uTime;",
  "uniform float uGloryGlow;",
  "uniform vec3 uSunDir;",
  "uniform vec3 uBoxCenter;",
  "uniform vec3 uBoxHalf;",
  "varying vec3 vWorldPos;",
  "",
  "float hash31(vec3 p) {",
  "  p = fract(p * 0.1031);",
  "  p += dot(p, p.yzx + 33.33);",
  "  return fract((p.x + p.y) * p.z);",
  "}",
  "",
  "float noise3(vec3 x) {",
  "  vec3 i = floor(x);",
  "  vec3 f = fract(x);",
  "  f = f * f * (3.0 - 2.0 * f);",
  "  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));",
  "  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));",
  "  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));",
  "  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));",
  "  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));",
  "  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));",
  "  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));",
  "  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));",
  "  float nx00 = mix(n000, n100, f.x);",
  "  float nx10 = mix(n010, n110, f.x);",
  "  float nx01 = mix(n001, n101, f.x);",
  "  float nx11 = mix(n011, n111, f.x);",
  "  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);",
  "}",
  "",
  "// 3D cumulus FBM (broad billowing lobes + fine turbulent edge erosion)",
  "float fbm3(vec3 p) {",
  "  float v = 0.0;",
  "  float a = 0.52;",
  "  for (int i = 0; i < 4; i++) {",
  "    v += a * noise3(p);",
  "    p = p * 2.08 + vec3(17.1, 31.7, 11.3);",
  "    a *= 0.48;",
  "  }",
  "  return v;",
  "}",
  "",
  "// Normalized local space q in [-1, 1]^3 inside the summit cloud bounding volume",
  "float sampleDensity(vec3 q) {",
  "  // Smooth boundary falloff so the cloud never clips the box edges",
  "  vec3 edge = smoothstep(vec3(1.0), vec3(0.66), abs(q));",
  "  float boxMask = edge.x * edge.y * edge.z;",
  "  if (boxMask <= 0.001) return 0.0;",
  "",
  "  // Multi-lobe orographic cumulus deck: flat condensation base hugging the ridge + 4 towering turrets",
  "  float baseDeck = 1.0 - length(vec3(q.x * 1.15, (q.y + 0.34) * 2.45, q.z * 1.18));",
  "  float turretA  = 1.0 - length(vec3((q.x + 0.14) * 1.85, (q.y - 0.08) * 1.65, (q.z + 0.06) * 1.85));",
  "  float turretB  = 1.0 - length(vec3((q.x - 0.24) * 2.05, (q.y - 0.02) * 1.75, (q.z - 0.10) * 2.00));",
  "  float turretC  = 1.0 - length(vec3((q.x - 0.02) * 2.15, (q.y - 0.24) * 1.95, (q.z + 0.14) * 2.10));",
  "  float leeWisp  = 1.0 - length(vec3((q.x - 0.46) * 1.55, (q.y + 0.26) * 3.10, (q.z - 0.22) * 1.75));",
  "  float macro = max(max(baseDeck, max(turretA, turretB)), max(turretC, leeWisp * 0.72));",
  "",
  "  // Flatter cumulus condensation base with soft wispy mist near bottom",
  "  float baseCut = smoothstep(-0.78, -0.34, q.y);",
  "  macro *= (0.35 + 0.65 * baseCut);",
  "",
  "  vec3 drift = vec3(uTime * 0.012, uTime * 0.002, uTime * 0.006);",
  "  float nLarge = fbm3(q * vec3(2.8, 3.2, 2.8) + drift);",
  "  float nFine  = fbm3(q * vec3(6.4, 6.8, 6.4) - drift * 1.6);",
  "  float billow = nLarge * 0.72 + nFine * 0.28;",
  "",
  "  // Erode macro envelope with 3D turbulence to form realistic cumulus edges and wisps",
  "  float d = (macro + (billow - 0.48) * 0.78) * boxMask;",
  "  return clamp((d - 0.06) * 2.35, 0.0, 1.0);",
  "}",
  "",
  "vec2 intersectBox(vec3 ro, vec3 invRd) {",
  "  vec3 t0 = (-vec3(1.0) - ro) * invRd;",
  "  vec3 t1 = ( vec3(1.0) - ro) * invRd;",
  "  vec3 tmin = min(t0, t1);",
  "  vec3 tmax = max(t0, t1);",
  "  float tNear = max(max(tmin.x, tmin.y), tmin.z);",
  "  float tFar  = min(min(tmax.x, tmax.y), tmax.z);",
  "  return vec2(max(tNear, 0.0), tFar);",
  "}",
  "",
  "// Henyey-Greenstein phase function for crisp sunlit cloud silver lining",
  "float hgPhase(float cosTheta, float g) {",
  "  float g2 = g * g;",
  "  float denom = max(0.001, 1.0 + g2 - 2.0 * g * cosTheta);",
  "  return (1.0 - g2) / (4.0 * 3.14159265 * pow(denom, 1.5));",
  "}",
  "",
  "void main() {",
  "  vec3 rayDirW = normalize(vWorldPos - cameraPosition);",
  "  vec3 ro = (cameraPosition - uBoxCenter) / uBoxHalf;",
  "  vec3 rd = rayDirW / uBoxHalf;",
  "  float rdLen = length(rd);",
  "  rd /= rdLen;",
  "",
  "  vec2 hit = intersectBox(ro, 1.0 / (rd + vec3(1e-6)));",
  "  if (hit.y <= hit.x) discard;",
  "",
  "  const int STEPS = 32;",
  "  float marchDist = hit.y - hit.x;",
  "  float dt = marchDist / float(STEPS);",
  "",
  "  // Per-pixel jitter removes slice banding",
  "  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);",
  "  float t = hit.x + dt * jitter;",
  "",
  "  vec3 sunDirLocal = normalize(uSunDir / uBoxHalf);",
  "  float cosTheta = dot(rayDirW, normalize(uSunDir));",
  "  float phase = mix(hgPhase(cosTheta, 0.58), hgPhase(cosTheta, -0.18), 0.32);",
  "  float phaseBoost = clamp(0.68 + phase * 1.85, 0.65, 1.65);",
  "",
  "  vec3 sunCol     = vec3(1.08, 0.99, 0.86);",
  "  vec3 skyAmbTop  = vec3(0.62, 0.72, 0.86);",
  "  vec3 skyAmbBase = vec3(0.28, 0.34, 0.46);",
  "",
  "  vec3 accumLight = vec3(0.0);",
  "  float transmittance = 1.0;",
  "",
  "  for (int i = 0; i < STEPS; i++) {",
  "    vec3 p = ro + rd * t;",
  "    float dens = sampleDensity(p);",
  "    if (dens > 0.004) {",
  "      // 4-step volumetric self-shadowing light march toward the sun",
  "      float lightOpt = 0.0;",
  "      float lt = 0.14;",
  "      for (int j = 0; j < 4; j++) {",
  "        vec3 lp = p + sunDirLocal * lt;",
  "        if (max(max(abs(lp.x), abs(lp.y)), abs(lp.z)) < 1.0) {",
  "          lightOpt += sampleDensity(lp) * 0.28;",
  "        }",
  "        lt += 0.18;",
  "      }",
  "      float beer = exp(-lightOpt * 2.55);",
  "      float powder = 1.0 - exp(-dens * 3.8);",
  "      float directLight = beer * (0.42 + 0.58 * powder) * phaseBoost;",
  "",
  "      // Height-graded ambient sky scatter (cool blue-slate undersides, luminous warm sunlit tops)",
  "      float hGrad = clamp(p.y * 0.55 + 0.52, 0.0, 1.0);",
  "      vec3 ambient = mix(skyAmbBase, skyAmbTop, hGrad) * (0.48 + 0.42 * exp(-lightOpt * 0.9));",
  "      vec3 sampleCol = ambient + sunCol * directLight * 0.92;",
  "",
  "      // Optional restrained Exodus 24:17 glory glow deep inside the volumetric core",
  "      if (uGloryGlow > 0.001) {",
  "        float core = smoothstep(0.68, 0.0, length(p * vec3(1.2, 1.5, 1.2))) * dens;",
  "        float pulse = 0.80 + 0.20 * sin(uTime * 0.85);",
  "        sampleCol += vec3(1.65, 0.56, 0.10) * core * uGloryGlow * pulse;",
  "      }",
  "",
  "      float stepExt = dens * dt * 3.85;",
  "      float stepTrans = exp(-stepExt);",
  "      accumLight += transmittance * sampleCol * (1.0 - stepTrans);",
  "      transmittance *= stepTrans;",
  "      if (transmittance < 0.02) break;",
  "    }",
  "    t += dt;",
  "  }",
  "",
  "  float alpha = 1.0 - transmittance;",
  "  if (alpha < 0.01) discard;",
  "  // Subtle atmospheric aerial blending with the Sinai sky",
  "  gl_FragColor = vec4(accumLight / max(alpha, 0.001), alpha * 0.94);",
  "}"
].join("\n");

export function createSummitCloud(
  center: readonly [number, number, number],
  sunDirection: THREE.Vector3
): SummitCloud {
  const group = new THREE.Group();
  group.name = "sinai-summit-cloud";

  const boxWidth = 780;
  const boxHeight = 360;
  const boxDepth = 660;
  const boxCenter = new THREE.Vector3(center[0] + 14, center[1] + 124, center[2] + 8);
  const boxHalf = new THREE.Vector3(boxWidth * 0.5, boxHeight * 0.5, boxDepth * 0.5);

  const geo = new THREE.BoxGeometry(boxWidth, boxHeight, boxDepth);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VOL_CLOUD_VERT,
    fragmentShader: VOL_CLOUD_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      uTime: { value: 0 },
      uGloryGlow: { value: 0.0 },
      uSunDir: { value: sunDirection.clone().normalize() },
      uBoxCenter: { value: boxCenter },
      uBoxHalf: { value: boxHalf }
    }
  });

  const volumeMesh = new THREE.Mesh(geo, mat);
  volumeMesh.position.copy(boxCenter);
  volumeMesh.frustumCulled = false;
  volumeMesh.renderOrder = 3;
  group.add(volumeMesh);

  let gloryEnabled = false;

  return {
    group,
    setGloryGlow(enabled: boolean): void {
      gloryEnabled = enabled;
      mat.uniforms["uGloryGlow"]!.value = enabled ? 0.72 : 0.0;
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
