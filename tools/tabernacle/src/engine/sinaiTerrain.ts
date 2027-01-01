import * as THREE from "three";
import { fbm2D, ridgedMultifractal2D, seededRandom, smoothstep } from "./noise.ts";
import { createDesertNormalTexture, createGraniteNormalTexture } from "./proceduralTextures.ts";
import type { QualityProfile } from "./types.ts";

export interface SinaiEnvironment {
  readonly group: THREE.Group;
  readonly terrainMesh: THREE.Mesh;
  readonly sampleHeight: (x: number, z: number) => number;
  readonly dispose: () => void;
}

const TERRAIN_SIZE = 2400;

export function sampleSinaiHeight(x: number, z: number): number {
  const distFromCenter = Math.hypot(x * 0.85, z);

  const plainRoll =
    fbm2D(x * 0.0045, z * 0.0045, 4, 2.0, 0.5, 101) * 1.8 +
    fbm2D(x * 0.022, z * 0.022, 3, 2.1, 0.45, 211) * 0.28;

  // Keep the Tabernacle construction footprint (~120m x 95m) level and natural
  const flatSiteMask = smoothstep(55, 135, Math.hypot(x * 0.78, z * 1.05));
  let h = plainRoll * (0.12 + 0.88 * flatSiteMask);

  // Primary Mount Sinai Granite Massif (-Z, rising dramatically behind the plain)
  const massifFrontMask = smoothstep(-145, -340, z) * (1 - smoothstep(420, 920, Math.abs(x + 35)));
  const warpX = fbm2D(x * 0.0032, z * 0.0032, 3, 2.0, 0.5, 709) * 95;
  const warpZ = fbm2D(x * 0.0032 + 19, z * 0.0032 - 11, 3, 2.0, 0.5, 811) * 95;

  const ridgeMain = ridgedMultifractal2D((x + warpX) * 0.0024, (z + warpZ) * 0.0024, 5, 2.15, 0.54, 4201);
  const ridgeDetail = ridgedMultifractal2D(x * 0.0095, z * 0.0095, 4, 2.1, 0.5, 5107);

  const peakCenter = Math.exp(-((x + 30) * (x + 30) / 85000 + (z + 560) * (z + 560) / 52000));
  const peakEast = Math.exp(-((x - 245) * (x - 245) / 72000 + (z + 490) * (z + 490) / 48000));
  const peakWest = Math.exp(-((x + 295) * (x + 295) / 78000 + (z + 510) * (z + 510) / 55000));
  const peakBack = Math.exp(-((x - 45) * (x - 45) / 115000 + (z + 790) * (z + 790) / 68000));

  const massifEnvelope =
    massifFrontMask * (36 + 58 * ridgeMain) +
    peakCenter * (98 + 62 * ridgeMain) +
    peakEast * (74 + 52 * ridgeMain) +
    peakWest * (84 + 56 * ridgeMain) +
    peakBack * (122 + 68 * ridgeMain);

  const crags = (ridgeDetail - 0.35) * 24 * smoothstep(18, 95, massifEnvelope);
  h += massifEnvelope + crags;

  // Flanking Valley Walls (Wadi er-Raha corridor ridges to West and East)
  const westWallMask = smoothstep(-210, -560, x) * (1 - smoothstep(550, 1050, Math.abs(z + 40)));
  const eastWallMask = smoothstep(230, 590, x) * (1 - smoothstep(520, 1050, Math.abs(z + 60)));
  const wallRidge = ridgedMultifractal2D(x * 0.0031, z * 0.0031, 4, 2.08, 0.52, 6311);

  h += westWallMask * (58 + 72 * wallRidge);
  h += eastWallMask * (52 + 65 * wallRidge);

  // Distant Northern Horizon Hills (+Z)
  const northHillsMask = smoothstep(320, 760, z);
  const northRidge = ridgedMultifractal2D(x * 0.0028, z * 0.0028, 4, 2.05, 0.5, 7417);
  h += northHillsMask * (65 + 95 * northRidge);

  // Subtle Dry Wadi Wash carving gently across the foreground plain
  const wadiCenter = Math.sin(x * 0.009) * 36 + 115;
  const wadiDist = Math.abs(z - wadiCenter);
  const wadiCarve = (1 - smoothstep(8, 38, wadiDist)) * smoothstep(70, 180, distFromCenter) * 2.4;
  h -= wadiCarve;

  // Gentle rim lift far at the world edges
  const rimMask = smoothstep(880, 1180, Math.hypot(x, z));
  h += rimMask * (24 + 35 * ridgeMain);

  return h;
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
  "varying vec3 vSinaiWorldPos;",
  "varying vec3 vSinaiWorldNormal;",
  "float sinaiHash(vec2 p) {",
  "  p = fract(p * vec2(123.34, 456.21));",
  "  p += dot(p, p + 45.32);",
  "  return fract(p.x * p.y);",
  "}",
  "float sinaiNoise(vec2 p) {",
  "  vec2 i = floor(p);",
  "  vec2 f = fract(p);",
  "  f = f * f * (3.0 - 2.0 * f);",
  "  float a = sinaiHash(i);",
  "  float b = sinaiHash(i + vec2(1.0, 0.0));",
  "  float c = sinaiHash(i + vec2(0.0, 1.0));",
  "  float d = sinaiHash(i + vec2(1.0, 1.0));",
  "  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);",
  "}",
  "float sinaiFbm(vec2 p) {",
  "  float v = 0.0;",
  "  float a = 0.5;",
  "  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);",
  "  for (int i = 0; i < 4; i++) {",
  "    v += a * sinaiNoise(p);",
  "    p = rot * p * 2.03;",
  "    a *= 0.5;",
  "  }",
  "  return v;",
  "}"
].join("\n");

const FRAG_COLOR_PATCH = [
  "#include <color_fragment>",
  "vec3 wn = normalize(vSinaiWorldNormal);",
  "float slope = 1.0 - clamp(wn.y, 0.0, 1.0);",
  "float elev = vSinaiWorldPos.y;",
  "vec2 wp = vSinaiWorldPos.xz;",
  "float macroVar = sinaiFbm(wp * 0.0045);",
  "float midVar = sinaiFbm(wp * 0.024 + vec2(7.3, -4.1));",
  "float fineVar = sinaiNoise(wp * 0.19);",
  "float graniteMottle = sinaiFbm(wp * 0.011 + vec2(elev * 0.009, -elev * 0.006));",
  "float graniteFracture = sinaiFbm(wp * 0.042 + vec2(graniteMottle * 3.1, elev * 0.022));",
  "float couloir = sinaiFbm(vec2(wp.x * 0.022 + macroVar * 2.4, elev * 0.0045));",
  "vec3 paleSand = vec3(0.68, 0.52, 0.33);",
  "vec3 warmOchreSand = vec3(0.56, 0.39, 0.23);",
  "vec3 wadiGravel = vec3(0.45, 0.36, 0.27);",
  "vec3 roseGranite = vec3(0.42, 0.21, 0.14);",
  "vec3 tawnyGranite = vec3(0.35, 0.25, 0.19);",
  "vec3 weatheredGranite = vec3(0.24, 0.20, 0.18);",
  "vec3 darkVarnish = vec3(0.15, 0.12, 0.11);",
  "vec3 floorCol = mix(warmOchreSand, paleSand, smoothstep(0.26, 0.74, macroVar));",
  "floorCol = mix(floorCol, wadiGravel, smoothstep(0.45, 0.78, midVar) * 0.40);",
  "floorCol *= 0.93 + 0.14 * fineVar;",
  "float talusMask = smoothstep(0.05, 0.20, slope + elev * 0.0020 + (midVar - 0.5) * 0.07);",
  "float cliffMask = smoothstep(0.12, 0.32, slope + elev * 0.0022 + (graniteMottle - 0.5) * 0.08);",
  "float highPeakMask = smoothstep(85.0, 210.0, elev + (macroVar - 0.5) * 36.0);",
  "vec3 graniteCol = mix(roseGranite, tawnyGranite, smoothstep(0.22, 0.78, graniteMottle));",
  "graniteCol = mix(graniteCol, weatheredGranite, smoothstep(0.32, 0.78, graniteFracture * 0.65 + highPeakMask * 0.35));",
  "graniteCol = mix(graniteCol, darkVarnish, smoothstep(0.52, 0.86, couloir) * (0.38 + 0.42 * highPeakMask));",
  "graniteCol *= 0.90 + 0.20 * fineVar;",
  "vec3 finalTerrainCol = mix(floorCol, mix(wadiGravel, graniteCol, 0.52), talusMask);",
  "finalTerrainCol = mix(finalTerrainCol, graniteCol, cliffMask);",
  "float creviceAo = mix(0.74, 1.06, smoothstep(0.18, 0.80, graniteFracture * 0.55 + couloir * 0.45));",
  "finalTerrainCol *= mix(1.0, creviceAo, smoothstep(0.06, 0.32, slope));",
  "diffuseColor.rgb *= finalTerrainCol;"
].join("\n");

const FRAG_ROUGHNESS_PATCH = [
  "#include <roughnessmap_fragment>",
  "float rockSlope = 1.0 - clamp(normalize(vSinaiWorldNormal).y, 0.0, 1.0);",
  "roughnessFactor = mix(0.95, 0.74, smoothstep(0.18, 0.55, rockSlope));"
].join("\n");

function createSinaiTerrainMaterial(normalMap: THREE.DataTexture): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    normalMap,
    normalScale: new THREE.Vector2(0.38, 0.38)
  });

  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", VERT_COMMON_PATCH)
      .replace("#include <worldpos_vertex>", VERT_WORLDPOS_PATCH);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", FRAG_COMMON_PATCH)
      .replace("#include <color_fragment>", FRAG_COLOR_PATCH)
      .replace("#include <roughnessmap_fragment>", FRAG_ROUGHNESS_PATCH);
  };

  material.customProgramCacheKey = () => "sinai-terrain-pbr-v1";
  return material;
}

function createInstancedGraniteRocks(
  count: number,
  anisotropy: number,
  sampleHeight: (x: number, z: number) => number
): { mesh: THREE.InstancedMesh; dispose: () => void } {
  const baseGeo = new THREE.IcosahedronGeometry(1, 2);
  const posAttr = baseGeo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const n1 = fbm2D(v.x * 2.1 + 3.1, v.z * 2.1 + v.y * 1.7, 3, 2.0, 0.5, 907);
    const flatten = v.y < 0 ? 0.62 : 0.86;
    const scale = 0.82 + n1 * 0.34;
    v.set(v.x * scale, v.y * scale * flatten, v.z * scale);
    posAttr.setXYZ(i, v.x, v.y, v.z);
  }
  baseGeo.computeVertexNormals();

  const normalMap = createGraniteNormalTexture(anisotropy);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.04,
    normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9)
  });

  const mesh = new THREE.InstancedMesh(baseGeo, mat, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const rand = seededRandom(20270101);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const palette = [
    new THREE.Color(0x8b5844),
    new THREE.Color(0x734f40),
    new THREE.Color(0x9a7357),
    new THREE.Color(0x5e4d43),
    new THREE.Color(0x6b5345)
  ];

  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 8) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radialBand = rand();
    const radius =
      radialBand < 0.35
        ? 46 + rand() * 85
        : radialBand < 0.78
          ? 120 + rand() * 240
          : 340 + rand() * 260;

    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (Math.abs(x) < 48 && Math.abs(z) < 38) continue;

    const y = sampleHeight(x, z);
    const sx = 0.55 + Math.pow(rand(), 2.1) * 4.6;
    const sy = sx * (0.45 + rand() * 0.55);
    const sz = sx * (0.65 + rand() * 0.65);

    dummy.position.set(x, y - sy * 0.28, z);
    dummy.rotation.set(rand() * 0.4 - 0.2, rand() * Math.PI * 2, rand() * 0.4 - 0.2);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    const baseCol = palette[Math.floor(rand() * palette.length)]!;
    color.copy(baseCol).offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.08);
    mesh.setColorAt(placed, color);
    placed++;
  }

  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  return {
    mesh,
    dispose: () => {
      baseGeo.dispose();
      mat.dispose();
      normalMap.dispose();
    }
  };
}

function createDesertScrub(
  count: number,
  sampleHeight: (x: number, z: number) => number
): { mesh: THREE.InstancedMesh; dispose: () => void } {
  const geo = new THREE.DodecahedronGeometry(0.45, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const tuft = 0.72 + Math.abs(Math.sin(v.x * 7.3 + v.z * 6.1)) * 0.48;
    v.set(v.x * tuft * 1.35, Math.max(-0.08, v.y * tuft * 0.65 + 0.16), v.z * tuft * 1.35);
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

  const rand = seededRandom(88421);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const scrubColors = [0x6e6a4b, 0x7c7250, 0x5c5b43, 0x857452];

  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 8) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = 52 + rand() * 230;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (Math.abs(x) < 46 && Math.abs(z) < 36) continue;

    const y = sampleHeight(x, z);
    if (y > 22) continue;

    const s = 0.6 + rand() * 1.35;
    dummy.position.set(x, y - 0.04, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.75 + rand() * 0.4), s);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    col.setHex(scrubColors[Math.floor(rand() * scrubColors.length)]!);
    col.offsetHSL(0, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.06);
    mesh.setColorAt(placed, col);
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

export function createSinaiEnvironment(profile: QualityProfile): SinaiEnvironment {
  const group = new THREE.Group();
  group.name = "sinai-environment";

  const segs = profile.terrainSegments;
  const terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, sampleSinaiHeight(x, z));
  }
  terrainGeo.computeVertexNormals();

  const sandNormalMap = createDesertNormalTexture(profile.anisotropy);
  const terrainMat = createSinaiTerrainMaterial(sandNormalMap);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = "sinai-terrain";
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  group.add(terrainMesh);

  const rocks = createInstancedGraniteRocks(profile.rockCount, profile.anisotropy, sampleSinaiHeight);
  rocks.mesh.name = "sinai-granite-boulders";
  group.add(rocks.mesh);

  const scrub = createDesertScrub(profile.shrubCount, sampleSinaiHeight);
  scrub.mesh.name = "sinai-desert-scrub";
  group.add(scrub.mesh);

  return {
    group,
    terrainMesh,
    sampleHeight: sampleSinaiHeight,
    dispose: () => {
      terrainGeo.dispose();
      terrainMat.dispose();
      sandNormalMap.dispose();
      rocks.dispose();
      scrub.dispose();
    }
  };
}
