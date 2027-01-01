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
 * Builds a bounded HDR gradient sky+ground dome for PMREM environment lighting.
 * Avoids HalfFloat overflow/NaN from the analytical Sky shader's solar disc while
 * providing physically pleasing azure-sky + warm-horizon + ochre-sand bounce IBL.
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
      "  vec3 zenith = vec3(0.24, 0.48, 0.85);",
      "  vec3 horizon = vec3(0.92, 0.78, 0.58);",
      "  vec3 ground = vec3(0.54, 0.39, 0.24);",
      "  float upMix = smoothstep(0.0, 0.55, max(d.y, 0.0));",
      "  vec3 skyCol = mix(horizon, zenith, upMix);",
      "  vec3 col = d.y >= 0.0 ? skyCol : mix(horizon * 0.85, ground, smoothstep(0.0, -0.45, d.y));",
      "  float sunAmt = max(dot(d, uSunDir), 0.0);",
      "  col += vec3(1.0, 0.86, 0.64) * pow(sunAmt, 24.0) * 1.8;",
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
  sky.scale.setScalar(4500);
  scene.add(sky);

  const skyUniforms = sky.material.uniforms;
  skyUniforms["turbidity"]!.value = 4.2;
  skyUniforms["rayleigh"]!.value = 1.6;
  skyUniforms["mieCoefficient"]!.value = 0.0045;
  skyUniforms["mieDirectionalG"]!.value = 0.8;
  if (skyUniforms["cloudCoverage"]) skyUniforms["cloudCoverage"].value = 0.24;
  if (skyUniforms["cloudDensity"]) skyUniforms["cloudDensity"].value = 0.34;
  if (skyUniforms["cloudElevation"]) skyUniforms["cloudElevation"].value = 0.62;

  // Golden raking sunlight from front-right (ESE) sculpting the granite massif & desert plain
  const elevationDeg = 19.5;
  const azimuthDeg = 76;
  const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
  const theta = THREE.MathUtils.degToRad(azimuthDeg);

  const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
  skyUniforms["sunPosition"]!.value.copy(sunDirection);

  // Bake clean, NaN-free HDR PMREM Environment Map
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const boundedEnv = buildBoundedEnvScene(sunDirection);
  const envRT = pmremGenerator.fromScene(boundedEnv.scene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.48;
  boundedEnv.dispose();
  pmremGenerator.dispose();

  const sunLight = new THREE.DirectionalLight(0xffd9a6, 3.25);
  sunLight.position.copy(sunDirection).multiplyScalar(720);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = profile.shadowMapSize;
  sunLight.shadow.mapSize.height = profile.shadowMapSize;
  sunLight.shadow.camera.near = 60;
  sunLight.shadow.camera.far = 1700;
  const shadowExtent = 380;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.06;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0x7fb0e0, 0xb88450, 0.46);
  scene.add(hemiLight);

  scene.fog = new THREE.FogExp2(0xd9ba92, 0.00046);

  let dustGeo: THREE.BufferGeometry | null = null;
  let dustMat: THREE.PointsMaterial | null = null;
  let dustTex: THREE.DataTexture | null = null;
  let basePositions: Float32Array | null = null;

  if (profile.enableDust) {
    const dustCount = profile.tier === "high" ? 220 : 100;
    dustGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(dustCount * 3);
    basePositions = new Float32Array(dustCount * 3);
    const rand = seededRandom(55123);

    for (let i = 0; i < dustCount; i++) {
      const x = (rand() - 0.5) * 190;
      const y = 0.8 + rand() * 22;
      const z = (rand() - 0.5) * 190;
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
      color: 0xf7dcb2,
      size: 0.55,
      transparent: true,
      opacity: 0.22,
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
          bx + Math.sin(elapsedSec * 0.16 + i * 0.7) * 2.4,
          by + Math.cos(elapsedSec * 0.12 + i * 1.1) * 0.8,
          bz + Math.cos(elapsedSec * 0.14 + i * 0.5) * 2.1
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
