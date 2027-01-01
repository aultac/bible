import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { createDustSpriteTexture } from "./proceduralTextures.ts";
import { seededRandom } from "./noise.ts";
import type { QualityProfile } from "./types.ts";

export interface SinaiAtmosphere {
  readonly sunDirection: THREE.Vector3;
  readonly sunLight: THREE.DirectionalLight;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

/**
 * Bounded HDR gradient sky+ground dome for PMREM environment lighting.
 * Matches scene-brief.md: clear azure sky (#70AEEF) overhead for cool blue shadow fill (#333A4D),
 * hazy pale horizon (#E7F1F8), and warm sandy desert bounce below.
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
      "  vec3 zenith = vec3(0.18, 0.42, 0.88);",
      "  vec3 horizon = vec3(0.84, 0.88, 0.94);",
      "  vec3 ground = vec3(0.46, 0.35, 0.24);",
      "  float upMix = smoothstep(0.0, 0.50, max(d.y, 0.0));",
      "  vec3 skyCol = mix(horizon, zenith, upMix);",
      "  vec3 col = d.y >= 0.0 ? skyCol : mix(vec3(0.74, 0.64, 0.52), ground, smoothstep(0.0, -0.45, d.y));",
      "  float sunAmt = max(dot(d, uSunDir), 0.0);",
      "  col += vec3(1.0, 0.82, 0.55) * pow(sunAmt, 20.0) * 1.4;",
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
  const sky = new Sky();
  sky.scale.setScalar(12000);
  scene.add(sky);

  const skyUniforms = sky.material.uniforms;
  skyUniforms["turbidity"]!.value = 3.8;
  skyUniforms["rayleigh"]!.value = 1.85;
  skyUniforms["mieCoefficient"]!.value = 0.0052;
  skyUniforms["mieDirectionalG"]!.value = 0.84;
  if (skyUniforms["cloudCoverage"]) skyUniforms["cloudCoverage"].value = 0.16;
  if (skyUniforms["cloudDensity"]) skyUniforms["cloudDensity"].value = 0.22;
  if (skyUniforms["cloudElevation"]) skyUniforms["cloudElevation"].value = 0.72;

  // Low golden-hour / early-morning sun (14.5 deg elevation) cross-lighting Ras es-Safsafeh & er-Raha:
  // carves deep cool violet-blue shadows against warm rose-gold granite faces.
  const elevationDeg = 20.5;
  const azimuthDeg = 155; // Golden morning cross-light clearing the eastern ridge onto er-Raha & sculpting Ras es-Safsafeh
  const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
  const theta = THREE.MathUtils.degToRad(azimuthDeg);

  const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
  skyUniforms["sunPosition"]!.value.copy(sunDirection);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const boundedEnv = buildBoundedEnvScene(sunDirection);
  const envRT = pmremGenerator.fromScene(boundedEnv.scene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.38;
  boundedEnv.dispose();
  pmremGenerator.dispose();

  // Warm golden-hour directional sun with long shadows
  const sunLight = new THREE.DirectionalLight(0xffc985, 4.8);
  sunLight.position.copy(sunDirection).multiplyScalar(1800);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = profile.shadowMapSize;
  sunLight.shadow.mapSize.height = profile.shadowMapSize;
  sunLight.shadow.camera.near = 100;
  sunLight.shadow.camera.far = 4800;
  const shadowExtent = 950;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.08;
  scene.add(sunLight);

  // Subtle cool azure sky + warm sand bounce hemisphere fill (keeps shadows cool blue-violet, not flat)
  const hemiLight = new THREE.HemisphereLight(0x5b96db, 0x9c744c, 0.30);
  scene.add(hemiLight);

  // Subtle exponential fog for non-terrain meshes (boulders/shrubs) matched to cool hazy horizon
  scene.fog = new THREE.FogExp2(0xb8c6d8, 0.00014);

  let dustGeo: THREE.BufferGeometry | null = null;
  let dustMat: THREE.PointsMaterial | null = null;
  let dustTex: THREE.DataTexture | null = null;
  let basePositions: Float32Array | null = null;

  if (profile.enableDust) {
    const dustCount = profile.tier === "high" ? 180 : 80;
    dustGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(dustCount * 3);
    basePositions = new Float32Array(dustCount * 3);
    const rand = seededRandom(55123);

    for (let i = 0; i < dustCount; i++) {
      const x = (rand() - 0.5) * 280 - 60;
      const y = 1.0 + rand() * 20;
      const z = (rand() - 0.5) * 280 - 60;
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
      size: 0.45,
      transparent: true,
      opacity: 0.16,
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
      if (skyUniforms["time"]) {
        skyUniforms["time"].value = elapsedSec;
      }
      if (!dustGeo || !basePositions) return;
      const attr = dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        const bx = basePositions[i * 3]!;
        const by = basePositions[i * 3 + 1]!;
        const bz = basePositions[i * 3 + 2]!;
        attr.setXYZ(
          i,
          bx + Math.sin(elapsedSec * 0.14 + i * 0.7) * 2.4,
          by + Math.cos(elapsedSec * 0.11 + i * 1.1) * 0.7,
          bz + Math.cos(elapsedSec * 0.13 + i * 0.5) * 2.1
        );
      }
      attr.needsUpdate = true;
    },
    dispose: () => {
      sky.geometry.dispose();
      sky.material.dispose();
      envRT.dispose();
      dustGeo?.dispose();
      dustMat?.dispose();
      dustTex?.dispose();
    }
  };
}
