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
  "  vec3 w = pow(abs(n), vec3(4.5));",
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
  "float nearFactor = 1.0 - smoothstep(45.0, 320.0, camDist);",
  "float macroVar = sFbm(vSinaiWorldPos.xz * 0.0018);",
  "float midVar = sFbm(vSinaiWorldPos.xz * 0.009 + vec2(4.2, -3.1));",
  "float dikeNoise = abs(sin((vSinaiWorldPos.x * 0.007 + vSinaiWorldPos.z * 0.0045 + macroVar * 3.8) * 3.14));",
  "float dikeMask = (1.0 - smoothstep(0.0, 0.085, dikeNoise)) * smoothstep(40.0, 160.0, elev);",
  // Dual-scale sand/gravel sampling (kills tiling near & far)
  "vec3 sandMacro = texture2D(uSandDiff, vSinaiWorldPos.xz * 0.014).rgb;",
  "vec3 sandNear = texture2D(uSandDiff, vSinaiWorldPos.xz * 0.13).rgb;",
  "vec3 sandTex = pow(mix(sandMacro, sandMacro * 0.45 + sandNear * 0.65, 0.35 + nearFactor * 0.65), vec3(1.18));",
  "float sandAo = mix(texture2D(uSandAo, vSinaiWorldPos.xz * 0.014).r, texture2D(uSandAo, vSinaiWorldPos.xz * 0.13).r, nearFactor * 0.65);",
  // Dual-scale triplanar granite cliff sampling (crisp fractured rock on sheer walls!)
  "vec3 cliffMacro = sampleTriplanar(uCliffDiff, vSinaiWorldPos, tw, 0.0085);",
  "vec3 cliffNear = sampleTriplanar(uCliffDiff, vSinaiWorldPos, tw, 0.048);",
  "vec3 cliffTex = pow(mix(cliffMacro, cliffMacro * 0.48 + cliffNear * 0.64, 0.55 + 0.30 * nearFactor), vec3(1.38));",
  "float cliffAo = mix(sampleTriplanar(uCliffAo, vSinaiWorldPos, tw, 0.0085).r, sampleTriplanar(uCliffAo, vSinaiWorldPos, tw, 0.048).r, 0.5);",
  // Scene-brief authentic South Sinai hex palette (converted to linear space)
  "vec3 plainGravelA = vec3(0.42, 0.33, 0.23);",   // ~#A5927A
  "vec3 plainGravelB = vec3(0.56, 0.47, 0.39);",   // ~#C1B1A3
  "vec3 wadiLightSand = vec3(0.60, 0.50, 0.38);",
  "vec3 pinkGranite = vec3(0.40, 0.21, 0.13);",    // ~#A37554 / pink-red granite
  "vec3 redBrownGranite = vec3(0.32, 0.14, 0.09);",
  "vec3 greyGranite = vec3(0.24, 0.21, 0.19);",
  "vec3 darkDike = vec3(0.055, 0.048, 0.046);",    // ~#2E2B2B
  // Desert plain alluvium + shallow dry braided wadis
  "vec3 plainTint = mix(plainGravelA, plainGravelB, smoothstep(0.25, 0.78, macroVar));",
  "float wadiTrace = smoothstep(0.64, 0.86, sFbm(vSinaiWorldPos.xz * 0.0055 + vec2(12.0, -7.0)));",
  "plainTint = mix(plainTint, wadiLightSand, wadiTrace * 0.35);",
  "vec3 groundCol = plainTint * (0.62 + 0.78 * sandTex) * mix(0.75, 1.05, sandAo);",
  // South Sinai Precambrian granite massif: pink/red-brown + weathered grey-brown + dark dikes
  "vec3 graniteTint = mix(greyGranite, pinkGranite, smoothstep(0.24, 0.76, macroVar * 0.65 + midVar * 0.35));",
  "graniteTint = mix(graniteTint, redBrownGranite, smoothstep(0.52, 0.84, midVar) * 0.58);",
  "graniteTint = mix(graniteTint, darkDike, dikeMask * 0.75);",
  "vec3 rockCol = graniteTint * (0.35 + 1.45 * cliffTex) * mix(0.45, 1.08, cliffAo);",
  // Scree/talus apron blending granite slopes onto the er-Raha plain
  "float screeMask = smoothstep(0.055, 0.22, slope + elev * 0.00055 + (midVar - 0.5) * 0.06);",
  "float cliffMask = smoothstep(0.14, 0.36, slope + (midVar - 0.5) * 0.05);",
  "vec3 screeCol = mix(groundCol * 0.84, rockCol * 0.92, 0.48);",
  "vec3 col = mix(groundCol, screeCol, screeMask);",
  "col = mix(col, rockCol, cliffMask);",
  "diffuseColor.rgb = col;"
].join("\n");

const FRAG_ROUGHNESS_PATCH = [
  "#include <roughnessmap_fragment>",
  "vec3 rn = normalize(vSinaiWorldNormal);",
  "vec3 rtw = triplanarWeights(rn);",
  "float rSlope = 1.0 - clamp(rn.y, 0.0, 1.0);",
  "float sandR = texture2D(uSandRough, vSinaiWorldPos.xz * 0.05).r;",
  "float cliffR = sampleTriplanar(uCliffRough, vSinaiWorldPos, rtw, 0.022).r;",
  "float roughBlend = mix(0.86 + sandR * 0.12, 0.76 + cliffR * 0.20, smoothstep(0.12, 0.36, rSlope));",
  "roughnessFactor = clamp(roughBlend, 0.74, 0.98);"
].join("\n");

const FRAG_NORMAL_PATCH = [
  "#include <normal_fragment_maps>",
  "vec3 nWn = normalize(vSinaiWorldNormal);",
  "vec3 nTw = triplanarWeights(nWn);",
  "float nSlope = 1.0 - clamp(nWn.y, 0.0, 1.0);",
  "float nCamDist = length(cameraPosition - vSinaiWorldPos);",
  "float nNear = 1.0 - smoothstep(40.0, 260.0, nCamDist);",
  "vec3 sandNWorld = sampleTriplanarNormal(uSandNor, vSinaiWorldPos, nWn, nTw, mix(0.020, 0.12, nNear), mix(0.85, 1.45, nNear));",
  "vec3 cliffNWorld = sampleTriplanarNormal(uCliffNor, vSinaiWorldPos, nWn, nTw, mix(0.012, 0.048, nNear), 2.25);",
  "vec3 blendedWorldN = normalize(mix(sandNWorld, cliffNWorld, smoothstep(0.10, 0.32, nSlope)));",
  "normal = normalize((viewMatrix * vec4(blendedWorldN, 0.0)).xyz);"
].join("\n");

const FRAG_AERIAL_FOG_PATCH = [
  "#include <dithering_fragment>",
  "// Physically-inspired height fog + Rayleigh aerial perspective (distant ridges fade to hazy blue-grey)",
  "float fogDist = length(cameraPosition - vSinaiWorldPos);",
  "float effectiveDist = max(0.0, fogDist - 850.0);",
  "float heightAtten = exp(-max(0.0, vSinaiWorldPos.y - 25.0) * 0.0018);",
  "float aerialAmount = 1.0 - exp(-effectiveDist * (0.00016 + 0.00014 * heightAtten));",
  "vec3 viewDir = normalize(vSinaiWorldPos - cameraPosition);",
  "float sunAlign = max(dot(viewDir, normalize(uSunDir)), 0.0);",
  "vec3 coolHaze = vec3(0.50, 0.60, 0.74);",
  "vec3 warmSunHaze = vec3(0.88, 0.70, 0.52);",
  "vec3 hazeColor = mix(coolHaze, warmSunHaze, pow(sunAlign, 4.0) * 0.55);",
  "gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, clamp(aerialAmount * 0.72, 0.0, 0.75));"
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

  material.customProgramCacheKey = () => "sinai-dem-triplanar-pbr-v2";
  return material;
}

/** Non-uniform coordinate warp: concentrates vertex density near er-Raha & Ras es-Safsafeh */
function warpGridCoord(t: number, halfExtent: number): number {
  // t in [-1, 1]; cubic blend keeps inner 1.8 km dense while reaching full 3.2 km range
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
    // Angular fractured granite block vs weathered slab vs cobble
    const angular = variant === 0 ? Math.sign(n1) * Math.pow(Math.abs(n1), 0.72) : n1;
    const flatY = variant === 1 ? 0.52 : v.y < 0 ? 0.65 : 0.88;
    const s = 0.80 + angular * 0.36;
    v.set(v.x * s, v.y * s * flatY, v.z * s);
    pos.setXYZ(i, v.x, v.y, v.z);

    // Baked ground-contact ambient occlusion at the buried base so stones sit naturally in sand
    const baseAo = THREE.MathUtils.clamp(0.46 + (v.y + 0.6) * 0.62, 0.42, 1.0);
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
    color: 0xffffff,
    map: textures.cliffDiff,
    normalMap: textures.cliffNor,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures.cliffRough,
    aoMap: textures.cliffAo,
    roughness: 0.92,
    metalness: 0.0,
    vertexColors: true
  });

  const geometries = [buildBoulderGeometry(0), buildBoulderGeometry(1), buildBoulderGeometry(2)];
  const meshes: THREE.InstancedMesh[] = [];
  const rand = seededRandom(20270102);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // Authentic South Sinai boulder colors from scene-brief.md
  const palette = [
    new THREE.Color(0xa59684),
    new THREE.Color(0x98745a),
    new THREE.Color(0x7c5a46),
    new THREE.Color(0x63574e),
    new THREE.Color(0x3a3533)
  ];

  const perVariant = Math.max(20, Math.floor(totalCount / 3));
  for (let vIdx = 0; vIdx < 3; vIdx++) {
    const mesh = new THREE.InstancedMesh(geometries[vIdx]!, mat, perVariant);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    let placed = 0;
    let attempts = 0;
    while (placed < perVariant && attempts < perVariant * 10) {
      attempts++;
      // Place naturally around camera foreground, er-Raha margins, and Ras es-Safsafeh talus fans
      const band = rand();
      let x = 0;
      let z = 0;
      if (band < 0.58) {
        // Foreground er-Raha plain margins, wadi edges & around opening camera (-210, -230)
        const a = rand() * Math.PI * 2;
        const r = 34 + rand() * 290;
        x = Math.cos(a) * r - 120;
        z = Math.sin(a) * r - 120;
      } else {
        // Talus & scree aprons along the base of Ras es-Safsafeh and valley flanks
        x = -350 + rand() * 1450;
        z = -200 + rand() * 1350;
      }

      // Leave the 45.72 x 22.86 m Tabernacle courtyard footprint (+ buffer) clear of large boulders
      if (Math.abs(x) < 42 && Math.abs(z) < 32) continue;

      const slope = sampleSlope(x, z);
      if (slope > 0.65) continue; // avoid sticking onto vertical cliffs

      const y = sampleHeight(x, z);
      const isCobble = vIdx === 2;
      const sx = isCobble ? 0.18 + Math.pow(rand(), 1.8) * 0.65 : 0.65 + Math.pow(rand(), 2.2) * 3.8;
      const sy = sx * (0.45 + rand() * 0.48);
      const sz = sx * (0.68 + rand() * 0.62);

      // Embed 38–52% deep into the sandy gravel so zero rocks float or look pasted on
      dummy.position.set(x, y - sy * (0.38 + rand() * 0.14), z);
      dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);

      const base = palette[Math.floor(rand() * palette.length)]!;
      col.copy(base).offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.09);
      mesh.setColorAt(placed, col);
      placed++;
    }

    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    meshes.push(mesh);
    group.add(mesh);
  }

  return {
    group,
    dispose: () => {
      for (const g of geometries) g.dispose();
      mat.dispose();
    }
  };
}

function createSparseSinaiShrubs(
  count: number,
  sampleHeight: (x: number, z: number) => number,
  sampleSlope: (x: number, z: number) => number
): { mesh: THREE.InstancedMesh; dispose: () => void } {
  // Very sparse arid Sinai shrubs (Artemisia herba-alba / Zilla spinosa) along dry wadis
  const geo = new THREE.DodecahedronGeometry(0.42, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const tuft = 0.65 + Math.abs(Math.sin(v.x * 8.2 + v.z * 7.4)) * 0.52;
    v.set(v.x * tuft * 1.4, Math.max(-0.06, v.y * tuft * 0.58 + 0.14), v.z * tuft * 1.4);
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

  const rand = seededRandom(88429);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const shrubPalette = [0x78745b, 0x847a5e, 0x696752, 0x7d765c];

  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 10) {
    attempts++;
    const a = rand() * Math.PI * 2;
    const r = 55 + rand() * 380;
    const x = Math.cos(a) * r - 40;
    const z = Math.sin(a) * r - 20;
    if (Math.abs(x) < 48 && Math.abs(z) < 38) continue;
    if (sampleSlope(x, z) > 0.18) continue;

    const y = sampleHeight(x, z);
    if (y > 45) continue;

    const s = 0.55 + rand() * 1.15;
    dummy.position.set(x, y - 0.05, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.65 + rand() * 0.35), s);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    col.setHex(shrubPalette[Math.floor(rand() * shrubPalette.length)]!);
    col.offsetHSL(0, (rand() - 0.5) * 0.04, (rand() - 0.5) * 0.05);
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
    const ux = pos.getX(i); // [-1, 1]
    const uz = pos.getZ(i); // [-1, 1]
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

  // Very sparse arid Sinai shrubs (scene-brief: sparse vegetation on stony alluvium)
  const shrubs = createSparseSinaiShrubs(
    Math.floor(profile.shrubCount * 0.55),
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
      shrubs.dispose();
      textures.dispose();
    }
  };
}
