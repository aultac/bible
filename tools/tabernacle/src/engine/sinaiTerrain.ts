import * as THREE from "three";
import { fbm2D, seededRandom } from "./noise.ts";
import type { SinaiDemData } from "./sinaiDem.ts";
import type { QualityProfile } from "./types.ts";

export interface SinaiEnvironment {
  readonly group: THREE.Group;
  readonly terrainMesh: THREE.Mesh;
  readonly sampleHeight: (x: number, z: number) => number;
  readonly dispose: () => void;
}

interface TerrainTextures {
  readonly cliffDiff: THREE.Texture;
  readonly cliffNor: THREE.Texture;
  readonly cliffRough: THREE.Texture;
  readonly cliffAo: THREE.Texture;
  readonly sandDiff: THREE.Texture;
  readonly sandNor: THREE.Texture;
  readonly sandRough: THREE.Texture;
  readonly sandAo: THREE.Texture;
  readonly dispose: () => void;
}

function loadPbrTextures(anisotropy: number, baseUrl = "./"): Promise<TerrainTextures> {
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const loader = new THREE.TextureLoader();

  const loadOne = (file: string, isColor: boolean): Promise<THREE.Texture> =>
    new Promise((resolve, reject) => {
      loader.load(
        `${base}assets/textures/${file}`,
        (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.anisotropy = anisotropy;
          tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        reject
      );
    });

  return Promise.all([
    loadOne("cliff_diff.jpg", true),
    loadOne("cliff_nor.jpg", false),
    loadOne("cliff_rough.jpg", false),
    loadOne("cliff_ao.jpg", false),
    loadOne("sand_diff.jpg", true),
    loadOne("sand_nor.jpg", false),
    loadOne("sand_rough.jpg", false),
    loadOne("sand_ao.jpg", false)
  ]).then(([cliffDiff, cliffNor, cliffRough, cliffAo, sandDiff, sandNor, sandRough, sandAo]) => ({
    cliffDiff,
    cliffNor,
    cliffRough,
    cliffAo,
    sandDiff,
    sandNor,
    sandRough,
    sandAo,
    dispose: () => {
      cliffDiff.dispose();
      cliffNor.dispose();
      cliffRough.dispose();
      cliffAo.dispose();
      sandDiff.dispose();
      sandNor.dispose();
      sandRough.dispose();
      sandAo.dispose();
    }
  }));
}

const VERT_COMMON_PATCH = [
  "#include <common>",
  "varying vec3 vSinaiWorldPos;",
  "varying vec3 vSinaiWorldNormal;"
].join("\n");

const VERT_WORLDPOS_PATCH = [
  "#include <worldpos_vertex>",
  "vec4 sinaiWp = modelMatrix * vec4(transformed, 1.0);",
  "vSinaiWorldPos = sinaiWp.xyz;",
  "vSinaiWorldNormal = normalize(mat3(modelMatrix) * objectNormal);"
].join("\n");

const FRAG_COMMON_PATCH = [
  "#include <common>",
  "uniform sampler2D uCliffDiff;",
  "uniform sampler2D uCliffNor;",
  "uniform sampler2D uCliffRough;",
  "uniform sampler2D uCliffAo;",
  "uniform sampler2D uSandDiff;",
  "uniform sampler2D uSandNor;",
  "uniform sampler2D uSandRough;",
  "uniform sampler2D uSandAo;",
  "uniform vec3 uSunDir;",
  "varying vec3 vSinaiWorldPos;",
  "varying vec3 vSinaiWorldNormal;",
  "float sHash(vec2 p) {",
  "  p = fract(p * vec2(123.34, 456.21));",
  "  p += dot(p, p + 45.32);",
  "  return fract(p.x * p.y);",
  "}",
  "float sNoise(vec2 p) {",
  "  vec2 i = floor(p);",
  "  vec2 f = fract(p);",
  "  f = f * f * (3.0 - 2.0 * f);",
  "  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y);",
  "}",
  "float sFbm(vec2 p) {",
  "  float v = 0.0;",
  "  float a = 0.5;",
  "  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);",
  "  for (int i = 0; i < 4; i++) {",
  "    v += a * sNoise(p);",
  "    p = rot * p * 2.03;",
  "    a *= 0.5;",
  "  }",
  "  return v;",
  "}",
  "vec3 triplanarWeights(vec3 n) {",
  "  vec3 w = pow(abs(n), vec3(4.8));",
  "  return w / max(w.x + w.y + w.z, 0.0001);",
  "}",
  "vec3 sampleTriplanar(sampler2D tex, vec3 wp, vec3 w, float scale) {",
  "  vec3 xProj = texture2D(tex, wp.zy * scale).rgb;",
  "  vec3 yProj = texture2D(tex, wp.xz * scale).rgb;",
  "  vec3 zProj = texture2D(tex, wp.xy * scale).rgb;",
  "  return xProj * w.x + yProj * w.y + zProj * w.z;",
  "}",
  "vec3 sampleTriplanarNormal(sampler2D tex, vec3 wp, vec3 n, vec3 w, float scale, float strength) {",
  "  vec3 tx = texture2D(tex, wp.zy * scale).xyz * 2.0 - 1.0;",
  "  vec3 ty = texture2D(tex, wp.xz * scale).xyz * 2.0 - 1.0;",
  "  vec3 tz = texture2D(tex, wp.xy * scale).xyz * 2.0 - 1.0;",
  "  tx.xy *= strength; ty.xy *= strength; tz.xy *= strength;",
  "  vec3 nx = vec3(n.x, tx.y + n.y, tx.x + n.z);",
  "  vec3 ny = vec3(ty.x + n.x, n.y, ty.y + n.z);",
  "  vec3 nz = vec3(tz.x + n.x, tz.y + n.y, n.z);",
  "  return normalize(nx * w.x + ny * w.y + nz * w.z);",
  "}"
].join("\n");

const FRAG_COLOR_PATCH = [
  "#include <color_fragment>",
  "vec3 wn = normalize(vSinaiWorldNormal);",
  "vec3 tw = triplanarWeights(wn);",
  "float slope = 1.0 - clamp(wn.y, 0.0, 1.0);",
  "float elev = vSinaiWorldPos.y;",
  "float camDist = length(cameraPosition - vSinaiWorldPos);",
  "float nearFactor = 1.0 - smoothstep(30.0, 220.0, camDist);",
  "float microNear = 1.0 - smoothstep(8.0, 72.0, camDist);",
  "float macroVar = sFbm(vSinaiWorldPos.xz * 0.0022);",
  "float midVar = sFbm(vSinaiWorldPos.xz * 0.011 + vec2(4.2, -3.1));",
  "float patchVar = sFbm(vSinaiWorldPos.xz * 0.038 - vec2(7.5, 2.8));",
  "",
  "// Prominent dark basalt/diabase dike bands cutting across South Sinai Precambrian granite",
  "float dikePhase1 = abs(sin((vSinaiWorldPos.x * 0.0085 + vSinaiWorldPos.z * 0.0052 + macroVar * 3.4) * 3.14159));",
  "float dikePhase2 = abs(sin((vSinaiWorldPos.x * 0.014 - vSinaiWorldPos.z * 0.009 + midVar * 1.6) * 3.14159));",
  "float dikeMask = max(1.0 - smoothstep(0.0, 0.11, dikePhase1), (1.0 - smoothstep(0.0, 0.065, dikePhase2)) * 0.72) * smoothstep(35.0, 130.0, elev);",
  "",
  "// 3-scale sand/gravel sampling + parallax-inspired micro-height offset near camera (kills flat blurry plain!)",
  "vec3 viewToFrag = normalize(vSinaiWorldPos - cameraPosition);",
  "float hSample = texture2D(uSandAo, vSinaiWorldPos.xz * 0.42).r;",
  "vec2 microUv = vSinaiWorldPos.xz + viewToFrag.xz * ((hSample - 0.5) * 0.08 * microNear);",
  "vec3 sandMacro = texture2D(uSandDiff, vSinaiWorldPos.xz * 0.018).rgb;",
  "vec3 sandMid   = texture2D(uSandDiff, vSinaiWorldPos.xz * 0.14).rgb;",
  "vec3 sandMicro = texture2D(uSandDiff, microUv * 0.62).rgb;",
  "vec3 sandGrit  = texture2D(uSandDiff, microUv * 2.15).rgb;",
  "vec3 sandTex = mix(sandMacro, sandMacro * 0.40 + sandMid * 0.66, 0.42 + nearFactor * 0.58);",
  "sandTex = mix(sandTex, sandTex * (0.58 + 0.88 * sandMicro) * (0.76 + 0.48 * sandGrit), microNear * 0.88);",
  "sandTex = pow(max(sandTex, vec3(0.001)), vec3(1.22));",
  "float sandAo = mix(texture2D(uSandAo, vSinaiWorldPos.xz * 0.018).r, texture2D(uSandAo, microUv * 0.62).r, microNear * 0.82);",
  "",
  "// Dual-scale triplanar fractured granite cliff sampling (crisp vertical crevices & rock strata)",
  "vec3 cliffMacro = sampleTriplanar(uCliffDiff, vSinaiWorldPos, tw, 0.0095);",
  "vec3 cliffNear  = sampleTriplanar(uCliffDiff, vSinaiWorldPos, tw, 0.056);",
  "vec3 cliffTex = pow(max(mix(cliffMacro, cliffMacro * 0.42 + cliffNear * 0.72, 0.62 + 0.28 * nearFactor), vec3(0.001)), vec3(1.52));",
  "float cliffAo = mix(sampleTriplanar(uCliffAo, vSinaiWorldPos, tw, 0.0095).r, sampleTriplanar(uCliffAo, vSinaiWorldPos, tw, 0.056).r, 0.58);",
  "",
  "// Authentic South Sinai desert plain palette (pale silty sand, gravelly reg pavement, faint braided wadis)",
  "vec3 plainGravelA   = vec3(0.46, 0.36, 0.25);",
  "vec3 plainGravelB   = vec3(0.64, 0.54, 0.43);",
  "vec3 darkDesertReg  = vec3(0.28, 0.21, 0.15);",
  "vec3 wadiLightSand  = vec3(0.64, 0.54, 0.42);",
  "vec3 plainTint = mix(plainGravelA, plainGravelB, smoothstep(0.25, 0.76, macroVar));",
  "plainTint = mix(plainTint, darkDesertReg, smoothstep(0.54, 0.84, patchVar) * 0.46);",
  "// Faint dry braided wadi channels across er-Raha",
  "float wadiWave = abs(sin(vSinaiWorldPos.x * 0.0072 - vSinaiWorldPos.z * 0.0058 + macroVar * 3.1));",
  "float wadiTrace = (1.0 - smoothstep(0.0, 0.26, wadiWave)) * smoothstep(0.30, 0.75, midVar);",
  "plainTint = mix(plainTint, wadiLightSand, wadiTrace * 0.42);",
  "// Subtle wind-rippled sand streaks visible up close",
  "float ripple = sin(vSinaiWorldPos.x * 1.45 + vSinaiWorldPos.z * 0.85 + patchVar * 5.0) * 0.5 + 0.5;",
  "plainTint *= mix(1.0, 0.92 + ripple * 0.14, microNear * (1.0 - smoothstep(0.05, 0.18, slope)));",
  "vec3 groundCol = plainTint * (0.54 + 0.92 * sandTex) * mix(0.62, 1.08, sandAo);",
  "",
  "// Rich, high-contrast South Sinai Precambrian granite massif (rose-red, terracotta, weathered grey, dark dikes)",
  "vec3 pinkGranite     = vec3(0.52, 0.25, 0.15);",
  "vec3 redBrownGranite = vec3(0.39, 0.16, 0.095);",
  "vec3 greyGranite     = vec3(0.27, 0.24, 0.22);",
  "vec3 darkDike        = vec3(0.115, 0.086, 0.078);",
  "vec3 graniteTint = mix(greyGranite, pinkGranite, smoothstep(0.20, 0.74, macroVar * 0.62 + midVar * 0.38));",
  "graniteTint = mix(graniteTint, redBrownGranite, smoothstep(0.44, 0.80, midVar) * 0.62);",
  "graniteTint = mix(graniteTint, darkDike, dikeMask * 0.56);",
  "vec3 cliffCol = graniteTint * (0.44 + 1.16 * cliffTex) * mix(0.56, 1.12, cliffAo);",
  "",
  "// Talus / scree apron transition between alluvial plain and abrupt vertical granite face",
  "vec3 talusCol = mix(plainGravelA * 0.76, graniteTint * 0.78, 0.58) * (0.52 + 0.92 * mix(sandTex, cliffTex, 0.62));",
  "float talusMask = smoothstep(0.055, 0.16, slope) * (1.0 - smoothstep(0.18, 0.34, slope));",
  "float cliffBlend = clamp(smoothstep(0.12, 0.30, slope) + smoothstep(85.0, 210.0, elev) * 0.42, 0.0, 1.0);",
  "vec3 finalCol = mix(groundCol, talusCol, talusMask * 0.82);",
  "finalCol = mix(finalCol, cliffCol, cliffBlend);",
  "// Soft contact shadow on the upper granite crags directly beneath the seated summit cloud",
  "float cloudDist = length(vSinaiWorldPos.xz - vec2(1135.0, 1315.0));",
  "float cloudShadow = (1.0 - smoothstep(95.0, 340.0, cloudDist)) * smoothstep(325.0, 445.0, elev);",
  "finalCol *= mix(1.0, 0.72, cloudShadow);",
  "diffuseColor.rgb = finalCol;"
].join("\n");

const FRAG_ROUGHNESS_PATCH = [
  "#include <roughnessmap_fragment>",
  "vec3 rWn = normalize(vSinaiWorldNormal);",
  "vec3 rtw = triplanarWeights(rWn);",
  "float rSlope = 1.0 - clamp(rWn.y, 0.0, 1.0);",
  "float rDist = length(cameraPosition - vSinaiWorldPos);",
  "float rMicro = 1.0 - smoothstep(10.0, 75.0, rDist);",
  "float sandR = mix(texture2D(uSandRough, vSinaiWorldPos.xz * 0.06).r, texture2D(uSandRough, vSinaiWorldPos.xz * 0.62).r, rMicro);",
  "float cliffR = sampleTriplanar(uCliffRough, vSinaiWorldPos, rtw, 0.026).r;",
  "float roughBlend = mix(0.84 + sandR * 0.14, 0.72 + cliffR * 0.24, smoothstep(0.10, 0.32, rSlope));",
  "roughnessFactor = clamp(roughBlend, 0.70, 0.98);"
].join("\n");

const FRAG_NORMAL_PATCH = [
  "#include <normal_fragment_maps>",
  "vec3 nWn = normalize(vSinaiWorldNormal);",
  "vec3 nTw = triplanarWeights(nWn);",
  "float nSlope = 1.0 - clamp(nWn.y, 0.0, 1.0);",
  "float nCamDist = length(cameraPosition - vSinaiWorldPos);",
  "float nNear = 1.0 - smoothstep(30.0, 220.0, nCamDist);",
  "float nMicro = 1.0 - smoothstep(8.0, 72.0, nCamDist);",
  "vec3 sandNBase = sampleTriplanarNormal(uSandNor, vSinaiWorldPos, nWn, nTw, mix(0.022, 0.14, nNear), mix(0.90, 1.45, nNear));",
  "vec3 sandNMicro = sampleTriplanarNormal(uSandNor, vSinaiWorldPos, sandNBase, nTw, 0.65, 1.85 * nMicro);",
  "vec3 sandNWorld = normalize(mix(sandNBase, sandNMicro, nMicro * 0.85));",
  "vec3 cliffNWorld = sampleTriplanarNormal(uCliffNor, vSinaiWorldPos, nWn, nTw, mix(0.013, 0.055, nNear), 2.85);",
  "vec3 blendedWorldN = normalize(mix(sandNWorld, cliffNWorld, smoothstep(0.09, 0.28, nSlope)));",
  "normal = normalize((viewMatrix * vec4(blendedWorldN, 0.0)).xyz);"
].join("\n");

const FRAG_AERIAL_FOG_PATCH = [
  "#include <dithering_fragment>",
  "// Dry, crystal-clear Sinai desert air: keep er-Raha and Ras es-Safsafeh razor-sharp and saturated;",
  "// apply clean Rayleigh blue aerial perspective only to truly distant ridges (> 1.95 km).",
  "float fogDist = length(cameraPosition - vSinaiWorldPos);",
  "float effectiveDist = max(0.0, fogDist - 1950.0);",
  "float heightAtten = exp(-max(0.0, vSinaiWorldPos.y - 40.0) * 0.0016);",
  "float aerialAmount = 1.0 - exp(-effectiveDist * (0.000105 + 0.000075 * heightAtten));",
  "vec3 viewDir = normalize(vSinaiWorldPos - cameraPosition);",
  "float sunAlign = max(dot(viewDir, normalize(uSunDir)), 0.0);",
  "vec3 dryDesertBlue = vec3(0.30, 0.48, 0.75);",
  "vec3 warmSunHaze   = vec3(0.86, 0.72, 0.54);",
  "vec3 hazeColor = mix(dryDesertBlue, warmSunHaze, pow(sunAlign, 8.0) * 0.24);",
  "gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, clamp(aerialAmount * 0.58, 0.0, 0.58));"
].join("\n");

function createSinaiTerrainMaterial(
  textures: TerrainTextures,
  sunDirection: THREE.Vector3
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    fog: false
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms["uCliffDiff"] = { value: textures.cliffDiff };
    shader.uniforms["uCliffNor"] = { value: textures.cliffNor };
    shader.uniforms["uCliffRough"] = { value: textures.cliffRough };
    shader.uniforms["uCliffAo"] = { value: textures.cliffAo };
    shader.uniforms["uSandDiff"] = { value: textures.sandDiff };
    shader.uniforms["uSandNor"] = { value: textures.sandNor };
    shader.uniforms["uSandRough"] = { value: textures.sandRough };
    shader.uniforms["uSandAo"] = { value: textures.sandAo };
    shader.uniforms["uSunDir"] = { value: sunDirection.clone().normalize() };

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", VERT_COMMON_PATCH)
      .replace("#include <worldpos_vertex>", VERT_WORLDPOS_PATCH);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", FRAG_COMMON_PATCH)
      .replace("#include <color_fragment>", FRAG_COLOR_PATCH)
      .replace("#include <roughnessmap_fragment>", FRAG_ROUGHNESS_PATCH)
      .replace("#include <normal_fragment_maps>", FRAG_NORMAL_PATCH)
      .replace("#include <dithering_fragment>", FRAG_AERIAL_FOG_PATCH);
  };

  material.customProgramCacheKey = () => "sinai-dem-triplanar-pbr-v3";
  return material;
}

/** Non-uniform coordinate warp: concentrates vertex density near er-Raha & Ras es-Safsafeh */
function warpGridCoord(t: number, halfExtent: number): number {
  const sign = Math.sign(t);
  const a = Math.abs(t);
  return sign * (0.42 * a + 0.58 * a * a * a) * halfExtent;
}

function buildBoulderGeometry(variant: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, variant === 2 ? 1 : 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const seed = 700 + variant * 193;
    const n1 = fbm2D(v.x * 2.2 + variant * 3.1, v.z * 2.2 + v.y * 1.9, 3, 2.1, 0.5, seed);
    const angular = variant === 0 ? Math.sign(n1) * Math.pow(Math.abs(n1), 0.72) : n1;
    const flatY = variant === 1 ? 0.50 : v.y < 0 ? 0.62 : 0.86;
    const s = 0.80 + angular * 0.36;
    v.set(v.x * s, v.y * s * flatY, v.z * s);
    pos.setXYZ(i, v.x, v.y, v.z);

    const baseAo = THREE.MathUtils.clamp(0.42 + (v.y + 0.6) * 0.66, 0.38, 1.0);
    colors[i * 3] = baseAo;
    colors[i * 3 + 1] = baseAo;
    colors[i * 3 + 2] = baseAo;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createGroundedBoulders(
  totalCount: number,
  textures: TerrainTextures,
  sampleHeight: (x: number, z: number) => number,
  sampleSlope: (x: number, z: number) => number
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  group.name = "sinai-grounded-boulders";

  const mat = new THREE.MeshStandardMaterial({
    map: textures.cliffDiff,
    normalMap: textures.cliffNor,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: textures.cliffRough,
    aoMap: textures.cliffAo,
    roughness: 0.92,
    metalness: 0.0,
    vertexColors: true
  });

  const geos = [buildBoulderGeometry(0), buildBoulderGeometry(1), buildBoulderGeometry(2)];
  const perVariant = Math.max(12, Math.floor(totalCount / 3));
  const rand = seededRandom(88421);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const swatches = [
    new THREE.Color(0x9a6d52),
    new THREE.Color(0x7c5540),
    new THREE.Color(0x6d6159),
    new THREE.Color(0x886c57),
    new THREE.Color(0x4b423d)
  ];

  const meshes: THREE.InstancedMesh[] = [];

  for (let v = 0; v < 3; v++) {
    const mesh = new THREE.InstancedMesh(geos[v]!, mat, perVariant);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    let placed = 0;
    let attempts = 0;

    while (placed < perVariant && attempts < perVariant * 14) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const dist = 48 + Math.pow(rand(), 0.72) * 620;
      const x = Math.cos(angle) * dist + 140;
      const z = Math.sin(angle) * dist + 160;

      // Keep the immediate 45.72 x 22.86 m Tabernacle courtyard footprint open
      if (Math.abs(x) < 42 && Math.abs(z) < 34) continue;
      const slope = sampleSlope(x, z);
      if (slope > 0.36) continue;

      const y = sampleHeight(x, z);
      const isCluster = rand() < 0.38;
      const baseScale = isCluster ? 0.55 + rand() * 1.15 : 1.0 + Math.pow(rand(), 2.2) * 3.8;
      const sx = baseScale * (0.85 + rand() * 0.55);
      const sy = baseScale * (0.50 + rand() * 0.45);
      const sz = baseScale * (0.85 + rand() * 0.55);

      dummy.position.set(x, y - sy * 0.30, z);
      dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);

      const swatch = swatches[Math.floor(rand() * swatches.length)]!;
      color.copy(swatch).multiplyScalar(0.82 + rand() * 0.30);
      mesh.setColorAt(placed, color);
      placed++;
    }

    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    meshes.push(mesh);
  }

  return {
    group,
    dispose: () => {
      for (const g of geos) g.dispose();
      mat.dispose();
      meshes.length = 0;
    }
  };
}

/**
 * Near-camera & Tabernacle-site foreground desert cobble & pebble scatter (5 cm to 42 cm).
 * Mobile-scaled via QualityProfile so the foreground plain reads as genuine stony Sinai
 * alluvium rather than a smooth empty plane.
 */
function createForegroundCobbles(
  profile: QualityProfile,
  textures: TerrainTextures,
  sampleHeight: (x: number, z: number) => number,
  sampleSlope: (x: number, z: number) => number
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  group.name = "sinai-foreground-cobbles";

  const totalCount =
    profile.tier === "high" ? 2200 : profile.tier === "medium" ? 1100 : 420;

  const mat = new THREE.MeshStandardMaterial({
    map: textures.cliffDiff,
    normalMap: textures.cliffNor,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.94,
    metalness: 0.0,
    vertexColors: true
  });

  // Low-poly faceted cobble/pebble archetypes for fast instanced rendering
  const geoCobble = buildBoulderGeometry(2);
  const geoSlab = buildBoulderGeometry(1);
  const geos = [geoCobble, geoSlab];
  const perGeo = Math.floor(totalCount / 2);

  const rand = seededRandom(99317);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const swatches = [
    new THREE.Color(0x9f7a5c),
    new THREE.Color(0x826049),
    new THREE.Color(0x6e5f55),
    new THREE.Color(0xb2987e),
    new THREE.Color(0x524843),
    new THREE.Color(0x95684e)
  ];

  // Anchor zones around the key teaching viewpoints (Tabernacle Site & er-Raha Overview)
  const focusZones: readonly { cx: number; cz: number; minR: number; maxR: number; weight: number }[] = [
    { cx: -74, cz: -56, minR: 3.5, maxR: 85, weight: 0.44 },
    { cx: -210, cz: -230, minR: 8.0, maxR: 155, weight: 0.40 },
    { cx: 10, cz: 20, minR: 18.0, maxR: 160, weight: 0.16 }
  ];

  for (let g = 0; g < geos.length; g++) {
    const mesh = new THREE.InstancedMesh(geos[g]!, mat, perGeo);
    mesh.castShadow = profile.tier !== "low";
    mesh.receiveShadow = true;

    let placed = 0;
    let attempts = 0;

    while (placed < perGeo && attempts < perGeo * 6) {
      attempts++;
      const pick = rand();
      const zone =
        pick < focusZones[0]!.weight
          ? focusZones[0]!
          : pick < focusZones[0]!.weight + focusZones[1]!.weight
            ? focusZones[1]!
            : focusZones[2]!;

      const angle = rand() * Math.PI * 2;
      const r = zone.minR + Math.pow(rand(), 0.65) * (zone.maxR - zone.minR);
      const x = zone.cx + Math.cos(angle) * r;
      const z = zone.cz + Math.sin(angle) * r;

      const slope = sampleSlope(x, z);
      if (slope > 0.24) continue;

      // Natural clumping along subtle wadi washes & gravel patches
      const clump = fbm2D(x * 0.055, z * 0.055, 2, 2.0, 0.5, 419);
      if (clump < -0.22 && rand() < 0.72) continue;

      // Keep the central Tabernacle courtyard footprint clearer (only tiny pebbles inside)
      const inCourt = Math.abs(x) < 25 && Math.abs(z) < 14;
      const sizeRoll = rand();
      let baseSize = inCourt
        ? 0.05 + sizeRoll * 0.09
        : sizeRoll < 0.68
          ? 0.06 + rand() * 0.14
          : sizeRoll < 0.92
            ? 0.18 + rand() * 0.24
            : 0.36 + rand() * 0.34;

      // Scale slightly larger in the overview foreground so stones read cleanly at 18 m camera height
      if (zone === focusZones[1]) {
        baseSize *= 1.35;
      }

      const sx = baseSize * (0.85 + rand() * 0.65);
      const sy = baseSize * (0.38 + rand() * 0.38);
      const sz = baseSize * (0.85 + rand() * 0.65);
      const y = sampleHeight(x, z);

      dummy.position.set(x, y - sy * 0.36, z);
      dummy.rotation.set((rand() - 0.5) * 0.45, rand() * Math.PI * 2, (rand() - 0.5) * 0.45);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);

      const swatch = swatches[Math.floor(rand() * swatches.length)]!;
      color.copy(swatch).multiplyScalar(0.78 + rand() * 0.36);
      mesh.setColorAt(placed, color);
      placed++;
    }

    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }

  return {
    group,
    dispose: () => {
      geoCobble.dispose();
      geoSlab.dispose();
      mat.dispose();
    }
  };
}

function createSparseSinaiShrubs(
  count: number,
  sampleHeight: (x: number, z: number) => number,
  sampleSlope: (x: number, z: number) => number
): { mesh: THREE.InstancedMesh; dispose: () => void } {
  const geo = new THREE.DodecahedronGeometry(0.45, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm2D(v.x * 4.5, v.z * 4.5 + v.y * 3.1, 2, 2.0, 0.5, 901);
    const s = 0.72 + n * 0.55;
    v.set(v.x * s * 1.15, Math.max(-0.08, v.y * s * 0.70 + 0.14), v.z * s * 1.15);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const rand = seededRandom(33199);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let placed = 0;
  let attempts = 0;

  while (placed < count && attempts < count * 14) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const dist = 36 + rand() * 380;
    const x = Math.cos(angle) * dist + 35;
    const z = Math.sin(angle) * dist + 55;
    if (Math.abs(x) < 34 && Math.abs(z) < 26) continue;
    if (sampleSlope(x, z) > 0.16) continue;

    const y = sampleHeight(x, z);
    const scale = 0.48 + rand() * 1.05;
    dummy.position.set(x, y - 0.05, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(scale * (0.9 + rand() * 0.4), scale * (0.7 + rand() * 0.4), scale * (0.9 + rand() * 0.4));
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    // Muted dusty grey-green / olive-ochre arid desert scrub
    color.setRGB(
      0.16 + rand() * 0.05,
      0.17 + rand() * 0.05,
      0.11 + rand() * 0.03
    );
    mesh.setColorAt(placed, color);
    placed++;
  }

  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    }
  };
}

export async function createSinaiEnvironment(
  profile: QualityProfile,
  dem: SinaiDemData,
  sunDirection: THREE.Vector3
): Promise<SinaiEnvironment> {
  const group = new THREE.Group();
  group.name = "sinai-environment";

  const textures = await loadPbrTextures(profile.anisotropy);

  const segs = profile.terrainSegments;
  const halfExtent = 2900;
  const terrainGeo = new THREE.PlaneGeometry(2, 2, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uz = pos.getZ(i);
    const wx = warpGridCoord(ux, halfExtent);
    const wz = warpGridCoord(uz, halfExtent);
    pos.setXYZ(i, wx, dem.sampleHeight(wx, wz), wz);
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = createSinaiTerrainMaterial(textures, sunDirection);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = "sinai-dem-terrain";
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  group.add(terrainMesh);

  const boulders = createGroundedBoulders(
    profile.rockCount,
    textures,
    dem.sampleHeight,
    dem.sampleDemSlope
  );
  group.add(boulders.group);

  const cobbles = createForegroundCobbles(
    profile,
    textures,
    dem.sampleHeight,
    dem.sampleDemSlope
  );
  group.add(cobbles.group);

  const shrubs = createSparseSinaiShrubs(
    Math.floor(profile.shrubCount * 0.50),
    dem.sampleHeight,
    dem.sampleDemSlope
  );
  shrubs.mesh.name = "sinai-sparse-shrubs";
  group.add(shrubs.mesh);

  return {
    group,
    terrainMesh,
    sampleHeight: dem.sampleHeight,
    dispose: () => {
      terrainGeo.dispose();
      terrainMat.dispose();
      boulders.dispose();
      cobbles.dispose();
      shrubs.dispose();
      textures.dispose();
    }
  };
}
