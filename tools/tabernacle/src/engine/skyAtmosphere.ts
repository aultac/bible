import * as THREE from "three";
import { createDustSpriteTexture } from "./proceduralTextures.ts";
import { seededRandom } from "./noise.ts";
import type { QualityProfile } from "./types.ts";

export interface SinaiAtmosphere {
  readonly sunDirection: THREE.Vector3;
  readonly sunLight: THREE.DirectionalLight;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

const SKY_VERT = [
  "varying vec3 vWorldDir;",
  "void main() {",
  "  vec4 wp = modelMatrix * vec4(position, 1.0);",
  "  vWorldDir = normalize(position);",
  "  gl_Position = projectionMatrix * viewMatrix * wp;",
  "}"
].join("\n");

/**
 * Seamless full-sphere physical-inspired dry desert sky (Rayleigh + Mie scattering).
 * Eliminates Three.js Sky box/cloudElevation seams and renders authentic crisp high-altitude
 * South Sinai desert azure at zenith transitioning cleanly to a dry pale horizon.
 */
const SKY_FRAG = [
  "uniform vec3 uSunDir;",
  "varying vec3 vWorldDir;",
  "void main() {",
  "  vec3 d = normalize(vWorldDir);",
  "  float y = clamp(d.y, 0.0, 1.0);",
  "  vec3 sun = normalize(uSunDir);",
  "  float sunCos = max(dot(d, sun), 0.0);",
  "",
  "  // Deep, clear high-altitude Sinai desert blue at zenith -> crisp pale azure mid-sky -> dry warm-pale horizon",
  "  vec3 zenithBlue = vec3(0.075, 0.285, 0.860);",
  "  vec3 midBlue    = vec3(0.240, 0.540, 1.040);",
  "  vec3 horizonCol = vec3(0.840, 0.915, 0.990);",
  "  vec3 warmHoriz  = vec3(1.180, 0.970, 0.740);",
  "",
  "  // Smooth optical airmass curve (no discontinuities or arcs)",
  "  float horizMix = pow(1.0 - y, 3.6);",
  "  float midMix = smoothstep(0.06, 0.58, y);",
  "  vec3 baseSky = mix(midBlue, zenithBlue, midMix);",
  "  vec3 horizTint = mix(horizonCol, warmHoriz, pow(sunCos, 2.5) * 0.68);",
  "  vec3 col = mix(baseSky, horizTint, horizMix);",
  "",
  "  // Subtle Mie forward-scattering solar aureole (tight, dry desert air — not milky)",
  "  float mieGlow = pow(sunCos, 10.0) * 0.24 + pow(sunCos, 96.0) * 0.65;",
  "  col += vec3(1.0, 0.86, 0.64) * mieGlow * (0.45 + 0.55 * horizMix);",
  "",
  "  // Crisp solar disc",
  "  float sunDisc = smoothstep(0.99945, 0.99985, dot(d, sun));",
  "  col += vec3(3.2, 2.6, 1.9) * sunDisc;",
  "",
  "  // Below-horizon ground bounce so reflections/grazing angles stay clean",
  "  if (d.y < 0.0) {",
  "    vec3 groundCol = vec3(0.40, 0.31, 0.22);",
  "    col = mix(horizTint, groundCol, smoothstep(0.0, -0.18, d.y));",
  "  }",
  "",
  "  gl_FragColor = vec4(col, 1.0);",
  "}"
].join("\n");

/**
 * Bounded HDR gradient sky+ground dome for PMREM environment lighting.
 * Gives crisp cool desert-sky shadow fill and warm sandy desert bounce without milky washout.
 */
function buildBoundedEnvScene(sunDirection: THREE.Vector3): { scene: THREE.Scene; dispose: () => void } {
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uSunDir: { value: sunDirection.clone().normalize() }
    },
    vertexShader: [
      "varying vec3 vDir;",
      "void main() {",
      "  vDir = normalize(position);",
      "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
      "}"
    ].join("\n"),
    fragmentShader: [
      "uniform vec3 uSunDir;",
      "varying vec3 vDir;",
      "void main() {",
      "  vec3 d = normalize(vDir);",
      "  float az = atan(d.z, d.x);",
      "  // High-contrast Sinai desert sky + warm horizon + granite ridge silhouette + sunlit sand",
      "  // Gives hammered 24K gold rich dark-to-bright metallic reflections instead of flat plastic",
      "  vec3 zenith  = vec3(0.10, 0.28, 0.74);",
      "  vec3 midSky  = vec3(0.38, 0.62, 0.96);",
      "  vec3 horizon = vec3(1.18, 1.06, 0.88);",
      "  vec3 ridgeCol = vec3(0.28, 0.16, 0.11);",
      "  vec3 sandLit = vec3(0.76, 0.58, 0.38);",
      "  vec3 sandDeep = vec3(0.34, 0.24, 0.15);",
      "  float upMix = smoothstep(0.0, 0.52, max(d.y, 0.0));",
      "  vec3 skyCol = mix(horizon, mix(midSky, zenith, smoothstep(0.22, 0.85, max(d.y, 0.0))), upMix);",
      "  // Soft bright cumulus highlight patches in upper sky for crisp metallic specular sweeps",
      "  float cloudBand = smoothstep(0.18, 0.55, d.y) * (0.5 + 0.5 * sin(az * 3.0 + 0.8) * cos(d.y * 8.0));",
      "  skyCol += vec3(0.45, 0.40, 0.32) * pow(max(cloudBand, 0.0), 3.0);",
      "  // Distant Sinai granite massif silhouette around horizon (creates realistic dark contrast band in gold)",
      "  float ridgeH = 0.06 + 0.08 * pow(0.5 + 0.5 * sin(az * 2.0 - 0.6), 2.0) + 0.03 * sin(az * 7.0);",
      "  float inRidge = smoothstep(ridgeH + 0.03, ridgeH - 0.015, d.y) * smoothstep(-0.04, 0.02, d.y);",
      "  vec3 upperCol = mix(skyCol, ridgeCol, inRidge * 0.85);",
      "  vec3 groundCol = mix(sandLit, sandDeep, smoothstep(0.0, -0.55, d.y));",
      "  vec3 col = d.y >= 0.0 ? upperCol : mix(sandLit * 1.05, groundCol, smoothstep(0.0, -0.28, d.y));",
      "  float sunAmt = max(dot(d, uSunDir), 0.0);",
      "  col += vec3(1.8, 1.35, 0.78) * pow(sunAmt, 16.0) * 1.15;",
      "  col += vec3(4.5, 3.6, 2.2) * pow(sunAmt, 180.0);",
      "  gl_FragColor = vec4(col, 1.0);",
      "}"
    ].join("\n")
  });
  envScene.add(new THREE.Mesh(geo, mat));
  return {
    scene: envScene,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    }
  };
}

export function createSinaiAtmosphere(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  profile: QualityProfile
): SinaiAtmosphere {
  // Low golden-morning sun (19.5 deg elevation, azimuth 152 deg):
  // clears the eastern ridge onto the er-Raha plain while raking dramatically across Ras es-Safsafeh.
  const elevationDeg = 23.5;
  const azimuthDeg = 146;
  const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
  const theta = THREE.MathUtils.degToRad(azimuthDeg);
  const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);

  const skyGeo = new THREE.SphereGeometry(14000, 64, 32);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDirection.clone() }
    }
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = "sinai-sky-dome";
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const boundedEnv = buildBoundedEnvScene(sunDirection);
  const envRT = pmremGenerator.fromScene(boundedEnv.scene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.40;
  boundedEnv.dispose();
  pmremGenerator.dispose();

  // Warm golden-morning directional sun with crisp shadows
  const sunLight = new THREE.DirectionalLight(0xffd7a0, 5.4);
  sunLight.position.copy(sunDirection).multiplyScalar(1800);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = profile.shadowMapSize;
  sunLight.shadow.mapSize.height = profile.shadowMapSize;
  sunLight.shadow.camera.near = 100;
  sunLight.shadow.camera.far = 4800;
  const shadowExtent = 1250;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.06;
  scene.add(sunLight);

  // Crisp cool-azure sky + warm sand bounce hemisphere fill (keeps shadows rich cool slate-blue)
  const hemiLight = new THREE.HemisphereLight(0x88b4e2, 0xc99f72, 0.48);
  scene.add(hemiLight);

  // Very light dry-air distance haze only for non-terrain meshes (boulders/shrubs)
  scene.fog = new THREE.FogExp2(0x9cb4d0, 0.000045);

  let dustGeo: THREE.BufferGeometry | null = null;
  let dustMat: THREE.PointsMaterial | null = null;
  let dustTex: THREE.DataTexture | null = null;
  let basePositions: Float32Array | null = null;

  if (profile.enableDust) {
    const dustCount = profile.tier === "high" ? 140 : 60;
    dustGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(dustCount * 3);
    basePositions = new Float32Array(dustCount * 3);
    const rand = seededRandom(55123);

    for (let i = 0; i < dustCount; i++) {
      const x = (rand() - 0.5) * 260 - 70;
      const y = 0.8 + rand() * 16;
      const z = (rand() - 0.5) * 260 - 70;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;
    }

    dustGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    dustTex = createDustSpriteTexture();
    dustMat = new THREE.PointsMaterial({
      map: dustTex,
      color: 0xffe0b2,
      size: 0.36,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.name = "sinai-dust-motes";
    scene.add(dustPoints);
  }

  return {
    sunDirection,
    sunLight,
    update: (elapsedSec: number) => {
      if (!dustGeo || !basePositions) return;
      const attr = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const bx = basePositions[i * 3]!;
        const by = basePositions[i * 3 + 1]!;
        const bz = basePositions[i * 3 + 2]!;
        attr.setXYZ(
          i,
          bx + Math.sin(elapsedSec * 0.14 + i * 0.7) * 2.1,
          by + Math.cos(elapsedSec * 0.11 + i * 1.1) * 0.6,
          bz + Math.cos(elapsedSec * 0.13 + i * 0.5) * 1.9
        );
      }
      attr.needsUpdate = true;
    },
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      envRT.dispose();
      dustGeo?.dispose();
      dustMat?.dispose();
      dustTex?.dispose();
    }
  };
}
