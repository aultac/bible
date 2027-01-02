import * as THREE from "three";
import { seededRandom } from "./noise.ts";
import type { QualityProfile } from "./types.ts";

export interface SacredFireUniforms {
  uReveal: { value: number };
  uHighlight: { value: number };
  uCutawayAlpha: { value: number };
  uTime: { value: number };
  uMinY: { value: number };
  uMaxY: { value: number };
}

/**
 * Injects sacred-fire dissolve materialization + Fresnel selection/hover highlight +
 * optional cutaway transparency onto any MeshStandardMaterial while preserving full PBR lighting.
 */
export function patchSacredFireMaterial(
  material: THREE.MeshStandardMaterial,
  minY = 0,
  maxY = 1
): SacredFireUniforms {
  const uniforms: SacredFireUniforms = {
    uReveal: { value: 1.0 },
    uHighlight: { value: 0.0 },
    uCutawayAlpha: { value: 1.0 },
    uTime: { value: 0.0 },
    uMinY: { value: minY },
    uMaxY: { value: maxY }
  };

  material.onBeforeCompile = (shader) => {
    shader.uniforms["uReveal"] = uniforms.uReveal;
    shader.uniforms["uHighlight"] = uniforms.uHighlight;
    shader.uniforms["uCutawayAlpha"] = uniforms.uCutawayAlpha;
    shader.uniforms["uTime"] = uniforms.uTime;
    shader.uniforms["uMinY"] = uniforms.uMinY;
    shader.uniforms["uMaxY"] = uniforms.uMaxY;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        [
          "#include <common>",
          "varying vec3 vSfLocalPos;",
          "varying vec3 vSfWorldNormal;",
          "varying vec3 vSfViewDir;"
        ].join("\n")
      )
      .replace(
        "#include <worldpos_vertex>",
        [
          "#include <worldpos_vertex>",
          "vSfLocalPos = position;",
          "vec4 sfWp = modelMatrix * vec4(transformed, 1.0);",
          "vSfWorldNormal = normalize(mat3(modelMatrix) * objectNormal);",
          "vSfViewDir = normalize(cameraPosition - sfWp.xyz);"
        ].join("\n")
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        [
          "#include <common>",
          "uniform float uReveal;",
          "uniform float uHighlight;",
          "uniform float uCutawayAlpha;",
          "uniform float uTime;",
          "uniform float uMinY;",
          "uniform float uMaxY;",
          "varying vec3 vSfLocalPos;",
          "varying vec3 vSfWorldNormal;",
          "varying vec3 vSfViewDir;",
          "float sfHash(vec3 p) {",
          "  p = fract(p * 0.3183099 + 0.1);",
          "  p *= 17.0;",
          "  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));",
          "}",
          "float sfNoise(vec3 x) {",
          "  vec3 i = floor(x);",
          "  vec3 f = fract(x);",
          "  f = f * f * (3.0 - 2.0 * f);",
          "  return mix(",
          "    mix(mix(sfHash(i + vec3(0,0,0)), sfHash(i + vec3(1,0,0)), f.x),",
          "        mix(sfHash(i + vec3(0,1,0)), sfHash(i + vec3(1,1,0)), f.x), f.y),",
          "    mix(mix(sfHash(i + vec3(0,0,1)), sfHash(i + vec3(1,0,1)), f.x),",
          "        mix(sfHash(i + vec3(0,1,1)), sfHash(i + vec3(1,1,1)), f.x), f.y), f.z);",
          "}"
        ].join("\n")
      )
      .replace(
        "#include <dithering_fragment>",
        [
          "// Sacred-fire dissolve sweep from bottom to top",
          "if (uReveal < 0.999) {",
          "  float span = max(0.05, uMaxY - uMinY);",
          "  float normY = clamp((vSfLocalPos.y - uMinY) / span, 0.0, 1.0);",
          "  float n = sfNoise(vSfLocalPos * 7.5 + vec3(0.0, -uTime * 1.4, 0.0)) * 0.65",
          "          + sfNoise(vSfLocalPos * 19.0 + vec3(uTime * 0.6, -uTime * 2.2, 0.0)) * 0.35;",
          "  float threshold = normY * 0.72 + n * 0.28;",
          "  float edgePos = uReveal * 1.18;",
          "  if (threshold > edgePos) discard;",
          "  float edgeDist = edgePos - threshold;",
          "  float fireBand = (1.0 - smoothstep(0.0, 0.085, edgeDist)) * smoothstep(0.0, 0.04, uReveal) * (1.0 - smoothstep(0.90, 1.0, uReveal));",
          "  vec3 emberCore = vec3(2.6, 1.05, 0.18);",
          "  vec3 emberOuter = vec3(1.15, 0.30, 0.04);",
          "  vec3 fireCol = mix(emberOuter, emberCore, 1.0 - smoothstep(0.0, 0.04, edgeDist));",
          "  gl_FragColor.rgb += fireCol * fireBand * 0.72;",
          "}",
          "// Crisp Fresnel-only rim highlight that preserves hammered-gold color & sculptural detail",
          "if (uHighlight > 0.005) {",
          "  float fresnel = pow(1.0 - clamp(abs(dot(normalize(vSfWorldNormal), normalize(vSfViewDir))), 0.0, 1.0), 2.8);",
          "  float pulse = 0.88 + 0.12 * sin(uTime * 3.8);",
          "  vec3 hiCol = vec3(1.15, 0.78, 0.22) * (0.04 + 0.82 * fresnel) * uHighlight * pulse;",
          "  gl_FragColor.rgb += hiCol;",
          "}",
          "gl_FragColor.a *= uCutawayAlpha;",
          "#include <dithering_fragment>"
        ].join("\n")
      );
  };

  material.customProgramCacheKey = () => "sacred-fire-pbr-v1";
  return uniforms;
}

export interface EmberBurstSystem {
  readonly group: THREE.Group;
  readonly spawnBurst: (box: THREE.Box3, intensity?: number) => void;
  readonly update: (dtSec: number) => void;
  readonly dispose: () => void;
}

/**
 * Lightweight, mobile-friendly rising sacred-fire ember particle pool.
 * Draws the viewer's eye immediately to newly revealed items (even small rings or molding).
 */
export function createEmberBurstSystem(profile: QualityProfile): EmberBurstSystem {
  const group = new THREE.Group();
  group.name = "sacred-fire-embers";

  const maxParticles = profile.tier === "high" ? 320 : profile.tier === "medium" ? 180 : 96;
  const positions = new Float32Array(maxParticles * 3);
  const velocities = new Float32Array(maxParticles * 3);
  const ages = new Float32Array(maxParticles);
  const lifetimes = new Float32Array(maxParticles);
  const colors = new Float32Array(maxParticles * 3);

  for (let i = 0; i < maxParticles; i++) {
    positions[i * 3 + 1] = -9999;
    ages[i] = 999;
    lifetimes[i] = 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  // Soft glowing circular ember sprite
  const spriteCanvas = document.createElement("canvas");
  spriteCanvas.width = 64;
  spriteCanvas.height = 64;
  const ctx = spriteCanvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    grad.addColorStop(0, "rgba(255, 250, 220, 1.0)");
    grad.addColorStop(0.32, "rgba(255, 175, 55, 0.92)");
    grad.addColorStop(0.7, "rgba(220, 75, 12, 0.35)");
    grad.addColorStop(1, "rgba(180, 30, 0, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const spriteTex = new THREE.CanvasTexture(spriteCanvas);

  const mat = new THREE.PointsMaterial({
    size: 0.14,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  group.add(points);

  const rand = seededRandom(251022);
  let cursor = 0;
  let lastUpdateMs = 0;
  const sizeVec = new THREE.Vector3();

  return {
    group,
    spawnBurst(box: THREE.Box3, intensity = 1): void {
      box.getSize(sizeVec);
      const pad = 0.08;
      const count = Math.min(maxParticles, Math.floor((profile.tier === "low" ? 36 : 72) * intensity));

      for (let i = 0; i < count; i++) {
        const idx = cursor % maxParticles;
        cursor++;
        const x = THREE.MathUtils.lerp(box.min.x - pad, box.max.x + pad, rand());
        const y = THREE.MathUtils.lerp(box.min.y, box.max.y + pad, rand());
        const z = THREE.MathUtils.lerp(box.min.z - pad, box.max.z + pad, rand());

        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;

        velocities[idx * 3] = (rand() - 0.5) * 0.35;
        velocities[idx * 3 + 1] = 0.45 + rand() * 0.95;
        velocities[idx * 3 + 2] = (rand() - 0.5) * 0.35;

        ages[idx] = 0;
        lifetimes[idx] = 0.70 + rand() * 0.70; // gone within 1.4 s

        colors[idx * 3] = 1.0;
        colors[idx * 3 + 1] = 0.65 + rand() * 0.32;
        colors[idx * 3 + 2] = 0.15 + rand() * 0.25;
      }
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    },

    update(_dtSec: number): void {
      // Age by wall-clock time so a clamped frame delta cannot stretch the burst past ~1.4 s.
      const now = performance.now();
      const dtSec = lastUpdateMs === 0 ? 0 : (now - lastUpdateMs) / 1000;
      lastUpdateMs = now;
      let dirty = false;
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const colAttr = geo.attributes.color as THREE.BufferAttribute;

      for (let i = 0; i < maxParticles; i++) {
        const age = ages[i]!;
        const life = lifetimes[i]!;
        if (age >= life) continue;

        const nextAge = age + dtSec;
        ages[i] = nextAge;
        dirty = true;

        if (nextAge >= life) {
          positions[i * 3 + 1] = -9999;
          continue;
        }

        const t = nextAge / life;
        const swirl = Math.sin(nextAge * 6.5 + i * 1.7) * 0.18;
        positions[i * 3] = positions[i * 3]! + (velocities[i * 3]! + swirl) * dtSec;
        positions[i * 3 + 1] = positions[i * 3 + 1]! + velocities[i * 3 + 1]! * dtSec * (1 - t * 0.35);
        positions[i * 3 + 2] = positions[i * 3 + 2]! + velocities[i * 3 + 2]! * dtSec;

        const fade = Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * 0.45);
        colors[i * 3] = 1.2 * fade;
        colors[i * 3 + 1] = (0.85 - t * 0.5) * fade;
        colors[i * 3 + 2] = (0.35 - t * 0.3) * fade;
      }

      if (dirty) {
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
      }
    },

    dispose(): void {
      geo.dispose();
      mat.dispose();
      spriteTex.dispose();
    }
  };
}
