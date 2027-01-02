import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { seededRandom } from "../../engine/noise.ts";
import { patchSacredFireMaterial, type SacredFireUniforms } from "../../engine/sacredFireReveal.ts";
import type { QualityProfile } from "../../engine/types.ts";
import { CUBIT_SPECS, TABERNACLE_ZONES, type CubitStandard } from "./cubitConfig.ts";

export interface ArkController {
  readonly group: THREE.Group;
  readonly getItemBoundingBox: (itemId: string) => THREE.Box3 | null;
  readonly setCubitStandard: (standard: CubitStandard) => void;
  readonly syncState: (params: {
    readonly revealedIds: ReadonlySet<string>;
    readonly activeItemId: string | null;
    readonly hoveredItemId: string | null;
    readonly highlightAll: boolean;
    readonly newlyRevealedId?: string | null;
    readonly newlyHiddenId?: string | null;
  }) => void;
  readonly update: (dtSec: number, elapsedSec: number) => void;
  readonly dispose: () => void;
}

interface TrackedPart {
  readonly itemId: string;
  readonly group: THREE.Group;
  readonly uniforms: SacredFireUniforms[];
  revealProgress: number;
  targetReveal: number;
}

export const ARK_ITEM_IDS = new Set<string>([
  "E25-016", "E25-017", "E25-018", "E25-019", "E25-020", "E25-021",
  "E25-022", "E25-023", "E25-024", "E25-025", "E25-026", "E25-027",
  "E25-028", "E25-029", "E25-030", "E25-031", "E25-032", "E25-033"
]);

/**
 * Generates broad, irregular hand-hammered 24K gold normal + roughness maps.
 * Uses a seamless toroidal cellular (Voronoi-like) dimple field so flat sheets and
 * sculpted surfaces catch authentic hammered-metal specular facets with roughness 0.18-0.30.
 */
function createHammeredGoldTextures(): {
  readonly normalMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly dispose: () => void;
} {
  const size = 256;
  const hData = new Float32Array(size * size);

  // Broad, genuinely irregular hand-hammered facets (seeded PRNG — zero diagonal grid)
  const rand = seededRandom(77319);
  const facetCount = 290;
  const ptsX = new Float32Array(facetCount);
  const ptsY = new Float32Array(facetCount);
  const ptsR = new Float32Array(facetCount);
  const ptsD = new Float32Array(facetCount);

  for (let i = 0; i < facetCount; i++) {
    ptsX[i] = rand() * size;
    ptsY[i] = rand() * size;
    ptsR[i] = 9 + rand() * 14;
    ptsD[i] = 0.24 + rand() * 0.34;
  }

  for (let i = 0; i < facetCount; i++) {
    const cx = ptsX[i]!;
    const cy = ptsY[i]!;
    const rad = ptsR[i]!;
    const depth = ptsD[i]!;
    const rCeil = Math.ceil(rad);
    for (let dy = -rCeil; dy <= rCeil; dy++) {
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        const d = Math.hypot(dx, dy) / rad;
        if (d < 1) {
          const x = (Math.floor(cx) + dx + size) % size;
          const y = (Math.floor(cy) + dy + size) % size;
          // Smooth concave hammered dimple with crisp ridge at cell boundary
          const bowl = (1 - d * d) * (1 - d * d) * depth;
          const cur = hData[y * size + x]!;
          if (bowl > cur) {
            hData[y * size + x] = cur * 0.35 + bowl * 0.65;
          }
        }
      }
    }
  }

  const norCanvas = document.createElement("canvas");
  norCanvas.width = size;
  norCanvas.height = size;
  const nCtx = norCanvas.getContext("2d")!;
  const nImg = nCtx.createImageData(size, size);

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d")!;
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = hData[y * size + ((x - 1 + size) % size)]!;
      const hR = hData[y * size + ((x + 1) % size)]!;
      const hU = hData[((y - 1 + size) % size) * size + x]!;
      const hD = hData[((y + 1) % size) * size + x]!;
      const dx = (hL - hR) * 2.1;
      const dy = (hU - hD) * 2.1;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      // Exact physical roughness range 0.18..0.30 (46..77 in 0..255), slightly smoother on high ridges,
      // slightly rougher inside hammered dimple troughs
      const h = hData[y * size + x]!;
      const rFloat = THREE.MathUtils.clamp(0.19 + h * 0.11, 0.18, 0.31);
      const rVal = Math.round(rFloat * 255);
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(norCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2.5, 2.5);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.5, 2.5);

  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    }
  };
}

/** Procedurally generates rich desert acacia wood grain albedo + normal maps */
function createAcaciaWoodTextures(): {
  readonly map: THREE.CanvasTexture;
  readonly normalMap: THREE.CanvasTexture;
  readonly dispose: () => void;
} {
  const w = 256;
  const h = 256;
  const diffCanvas = document.createElement("canvas");
  diffCanvas.width = w;
  diffCanvas.height = h;
  const ctx = diffCanvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);

  const norCanvas = document.createElement("canvas");
  norCanvas.width = w;
  norCanvas.height = h;
  const nCtx = norCanvas.getContext("2d")!;
  const nImg = nCtx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      const grain =
        Math.sin(v * 52 + Math.sin(u * 9.5) * 2.4) * 0.5 +
        Math.sin(v * 140 + u * 16) * 0.25 +
        Math.sin((u * 4 + v * 3) * Math.PI * 2) * 0.25;
      const t = THREE.MathUtils.clamp(grain * 0.5 + 0.5, 0, 1);
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.round(78 + t * 56);
      img.data[idx + 1] = Math.round(45 + t * 34);
      img.data[idx + 2] = Math.round(24 + t * 18);
      img.data[idx + 3] = 255;

      const ny = Math.cos(v * 52 + Math.sin(u * 9.5) * 2.4) * 0.35;
      nImg.data[idx] = 128;
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = 240;
      nImg.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const normalMap = new THREE.CanvasTexture(norCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;

  return {
    map,
    normalMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
    }
  };
}

/** Pale limestone texture with subtle incised ancient-script lines for the rectangular tablets */
function createStoneTabletTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 384;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#c8beb0";
  ctx.fillRect(0, 0, w, h);

  // Subtle limestone grain speckle
  for (let i = 0; i < 650; i++) {
    const x = ((i * 73.1) % 1) * w;
    const y = ((i * 41.7) % 1) * h;
    ctx.fillStyle = i % 2 === 0 ? "rgba(95,85,72,0.10)" : "rgba(245,238,225,0.12)";
    ctx.fillRect(x, y, 3, 2);
  }

  // Subtle incised horizontal script rows (paleo-Hebrew inspired strokes, non-legible decorative marks)
  ctx.strokeStyle = "rgba(62,54,46,0.52)";
  ctx.lineWidth = 2.0;
  for (let row = 0; row < 12; row++) {
    const y = 34 + row * 27;
    ctx.beginPath();
    for (let x = 24; x < w - 24; x += 11) {
      const jitter = Math.sin(x * 0.41 + row * 2.1) * 3.5;
      ctx.moveTo(x, y + jitter);
      ctx.lineTo(x + 6, y - jitter * 0.6);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial golden-white radiance sprite texture for Exodus 25:22 (abstract light, zero figure) */
function createShekinahGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, "rgba(255, 250, 228, 1.0)");
  grad.addColorStop(0.24, "rgba(255, 226, 152, 0.78)");
  grad.addColorStop(0.55, "rgba(248, 186, 78, 0.28)");
  grad.addColorStop(1.0, "rgba(240, 160, 40, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft grounded contact-shadow / ambient-occlusion decal texture beneath the Ark */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Normalized -1..1
      const nx = (x / (size - 1)) * 2 - 1;
      const ny = (y / (size - 1)) * 2 - 1;
      // Soft rounded-rectangle distance matching the 1.5 x 2.5 ark footprint
      const dx = Math.max(0, Math.abs(nx) - 0.36);
      const dy = Math.max(0, Math.abs(ny) - 0.50);
      const dist = Math.hypot(dx, dy);
      const alpha = THREE.MathUtils.clamp(1.0 - dist / 0.48, 0, 1);
      const smooth = alpha * alpha * (3 - 2 * alpha);
      const idx = (y * size + x) * 4;
      img.data[idx] = 28;
      img.data[idx + 1] = 20;
      img.data[idx + 2] = 14;
      img.data[idx + 3] = Math.round(smooth * 155);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function tagTree(obj: THREE.Object3D, itemId: string): void {
  obj.traverse((child) => {
    child.userData["itemId"] = itemId;
  });
}

export function createArkOfTheCovenant(
  sampleHeight: (x: number, z: number) => number,
  initialCubit: CubitStandard = "common-18in",
  quality?: QualityProfile
): ArkController {
  const root = new THREE.Group();
  root.name = "ark-of-the-covenant-root";

  const [arkX, , arkZ] = TABERNACLE_ZONES.mostHolyPlace;
  const groundY = sampleHeight(arkX, arkZ);
  root.position.set(arkX, groundY, arkZ);

  const cubitPivot = new THREE.Group();
  cubitPivot.name = "ark-cubit-pivot";
  cubitPivot.scale.setScalar(CUBIT_SPECS[initialCubit].meters);
  root.add(cubitPivot);

  const goldTex = createHammeredGoldTextures();
  const acaciaTex = createAcaciaWoodTextures();
  const tabletTex = createStoneTabletTexture();
  const glowTex = createShekinahGlowTexture();
  const shadowTex = createContactShadowTexture();

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const parts = new Map<string, TrackedPart>();

  function trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    geometries.push(g);
    return g;
  }

  /**
   * Hammered 24K pure gold PBR material (cherubim-brief.md §7):
   * Base color #F6CE78, metalness 1.0, roughness 0.18-0.30 via roughnessMap,
   * broad hammer facets in normalMap, rich desert-sky environment reflections.
   */
  function makeGoldMat(
    minY: number,
    maxY: number,
    options?: {
      readonly normalStrength?: number;
      readonly roughnessScale?: number;
      readonly transparent?: boolean;
      readonly vertexColors?: boolean;
      readonly envMapIntensity?: number;
    }
  ): {
    mat: THREE.MeshStandardMaterial;
    sf: SacredFireUniforms;
  } {
    const ns = options?.normalStrength ?? 0.30;
    const roughScale = options?.roughnessScale ?? 1.0;
    const transparent = options?.transparent ?? false;
    const vertexColors = options?.vertexColors ?? false;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf0ba48,
      metalness: 1.0,
      roughness: roughScale, // Multiplied by roughnessMap (0.18..0.31)
      normalMap: ns > 0.01 ? goldTex.normalMap : null,
      normalScale: new THREE.Vector2(ns, ns),
      roughnessMap: goldTex.roughnessMap,
      envMapIntensity: options?.envMapIntensity ?? 1.80,
      vertexColors,
      transparent,
      side: transparent ? THREE.DoubleSide : THREE.FrontSide
    });
    const sf = patchSacredFireMaterial(mat, minY, maxY);
    materials.push(mat);
    return { mat, sf };
  }

  function makeAcaciaMat(minY: number, maxY: number, transparent = false): {
    mat: THREE.MeshStandardMaterial;
    sf: SacredFireUniforms;
  } {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: acaciaTex.map,
      normalMap: acaciaTex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.74,
      metalness: 0.04,
      transparent
    });
    const sf = patchSacredFireMaterial(mat, minY, maxY);
    materials.push(mat);
    return { mat, sf };
  }

  function registerPart(itemId: string, grp: THREE.Group, uniforms: SacredFireUniforms[]): void {
    grp.visible = false;
    tagTree(grp, itemId);
    parts.set(itemId, {
      itemId,
      group: grp,
      uniforms,
      revealProgress: 0,
      targetReveal: 0
    });
  }

  // Exact Biblical exterior dimensions (Exodus 25:10, 25:12, 25:17):
  // Total height H = 1.5 cubits (68.58 cm) INCLUDING the four shallow plain feet (no plinth!).
  const L = 2.5;
  const B = 1.5;
  const H = 1.5;
  const footH = 0.20;   // Plain corner feet tall enough to carry the rings (Exod 25:12); total height stays 1.5 cubits
  const footW = 0.16;
  const boxH = H - footH;
  const outSkin = 0.018; // Gold overlay thickness taken from INSIDE the 2.5 x 1.5 x 1.5 envelope
  const woodB = B - outSkin * 2;
  const woodL = L - outSkin * 2;
  const wallT = 0.088;
  const cutawayUniforms: SacredFireUniforms[] = [];

  // Soft ground contact shadow / AO plane directly beneath the Ark
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  materials.push(contactShadowMat);
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(B * 2.1, L * 1.7)),
    contactShadowMat
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.008, 0);
  contactShadow.renderOrder = 1;
  cubitPivot.add(contactShadow);

  // --- E25-016: Acacia wood chest + four shallow plain feet (total height = 1.5 cubits including feet) ---
  {
    const g = new THREE.Group();
    const { mat: woodMat, sf: sfWood } = makeAcaciaMat(0, H);
    const { mat: woodFrontMat, sf: sfWoodFront } = makeAcaciaMat(0, H, true);
    cutawayUniforms.push(sfWoodFront);

    // Four small, plain, shallow acacia corner feet (inset by outSkin so gold-overlaid feet sit flush)
    const footWoodW = footW - outSkin * 2;
    const footGeo = trackGeo(new THREE.BoxGeometry(footWoodW, footH, footWoodW));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const ft = new THREE.Mesh(footGeo, woodMat);
        ft.position.set(
          sx * (woodB / 2 - footWoodW / 2),
          footH / 2,
          sz * (woodL / 2 - footWoodW / 2)
        );
        ft.castShadow = true;
        ft.receiveShadow = true;
        g.add(ft);
      }
    }

    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(woodB, wallT, woodL)), woodMat);
    floor.position.set(0, footH + wallT / 2, 0);
    floor.castShadow = true;
    floor.receiveShadow = true;
    g.add(floor);

    const westWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, boxH - wallT, woodL)), woodMat);
    westWall.position.set(-woodB / 2 + wallT / 2, footH + wallT + (boxH - wallT) / 2, 0);
    westWall.castShadow = true;
    westWall.receiveShadow = true;
    g.add(westWall);

    const eastWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, boxH - wallT, woodL)), woodFrontMat);
    eastWall.position.set(woodB / 2 - wallT / 2, footH + wallT + (boxH - wallT) / 2, 0);
    eastWall.castShadow = true;
    g.add(eastWall);

    for (const s of [-1, 1]) {
      const endWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(woodB - wallT * 2, boxH - wallT, wallT)), woodMat);
      endWall.position.set(0, footH + wallT + (boxH - wallT) / 2, s * (woodL / 2 - wallT / 2));
      endWall.castShadow = true;
      endWall.receiveShadow = true;
      g.add(endWall);
    }

    cubitPivot.add(g);
    registerPart("E25-016", g, [sfWood, sfWoodFront]);
  }

  // --- E25-017: Pure gold overlay, outside (smooth sheet gold per Exod 25:11; hammered texture reserved for cherubim) ---
  {
    const g = new THREE.Group();
    const { mat: goldOut, sf: sfOut } = makeGoldMat(0, H, { normalStrength: 0.035, roughnessScale: 0.82 });
    const { mat: goldOutFront, sf: sfOutFront } = makeGoldMat(0, H, {
      normalStrength: 0.035,
      roughnessScale: 0.82,
      transparent: true
    });
    cutawayUniforms.push(sfOutFront);

    // Gold-overlaid four small, plain, shallow corner feet (flush inside B x L, no plinth; total height = 1.5 cubits)
    const goldFootGeo = trackGeo(new THREE.BoxGeometry(footW, footH, footW));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const ft = new THREE.Mesh(goldFootGeo, goldOut);
        ft.position.set(
          sx * (B / 2 - footW / 2),
          footH / 2,
          sz * (L / 2 - footW / 2)
        );
        ft.castShadow = true;
        ft.receiveShadow = true;
        g.add(ft);
      }
    }

    // Bottom sheet gold face of chest between the feet
    const bottomSheet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B, outSkin, L)), goldOut);
    bottomSheet.position.set(0, footH + outSkin / 2, 0);
    g.add(bottomSheet);

    // West & East long walls (exact outer X = ±B/2, y = footH..H)
    const wSheet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(outSkin, boxH, L)), goldOut);
    wSheet.position.set(-B / 2 + outSkin / 2, footH + boxH / 2, 0);
    wSheet.castShadow = true;
    wSheet.receiveShadow = true;
    g.add(wSheet);

    const eSheet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(outSkin, boxH, L)), goldOutFront);
    eSheet.position.set(B / 2 - outSkin / 2, footH + boxH / 2, 0);
    eSheet.castShadow = true;
    eSheet.receiveShadow = true;
    g.add(eSheet);

    // North & South short walls (exact outer Z = ±L/2, y = footH..H)
    for (const s of [-1, 1]) {
      const endSheet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B - outSkin * 2, boxH, outSkin)), goldOut);
      endSheet.position.set(0, footH + boxH / 2, s * (L / 2 - outSkin / 2));
      endSheet.castShadow = true;
      endSheet.receiveShadow = true;
      g.add(endSheet);
    }

    // Subtle rounded vertical corner arris strips (flush within B x L)
    const cornerGeo = trackGeo(new THREE.CylinderGeometry(outSkin * 0.52, outSkin * 0.52, boxH, 10));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const edge = new THREE.Mesh(cornerGeo, sx > 0 ? goldOutFront : goldOut);
        edge.position.set(sx * (B / 2 - outSkin * 0.5), footH + boxH / 2, sz * (L / 2 - outSkin * 0.5));
        g.add(edge);
      }
    }

    cubitPivot.add(g);
    registerPart("E25-017", g, [sfOut, sfOutFront]);
  }

  // --- E25-018: Pure gold overlay, inside (smooth sheet gold) ---
  {
    const g = new THREE.Group();
    const { mat: goldIn, sf: sfIn } = makeGoldMat(footH, H, { normalStrength: 0.04, roughnessScale: 0.85 });
    const { mat: goldInFront, sf: sfInFront } = makeGoldMat(footH, H, {
      normalStrength: 0.04,
      roughnessScale: 0.85,
      transparent: true
    });
    cutawayUniforms.push(sfInFront);

    const skin = 0.015;
    const inL = woodL - wallT * 2;
    const inB = woodB - wallT * 2;
    const inH = boxH - wallT;

    const floorIn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(inB, skin, inL)), goldIn);
    floorIn.position.set(0, footH + wallT + skin / 2, 0);
    g.add(floorIn);

    const wIn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(skin, inH, inL)), goldIn);
    wIn.position.set(-inB / 2 + skin / 2, footH + wallT + inH / 2, 0);
    g.add(wIn);

    const eIn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(skin, inH, inL)), goldInFront);
    eIn.position.set(inB / 2 - skin / 2, footH + wallT + inH / 2, 0);
    g.add(eIn);

    for (const s of [-1, 1]) {
      const nIn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(inB, inH, skin)), goldIn);
      nIn.position.set(0, footH + wallT + inH / 2, s * (inL / 2 - skin / 2));
      g.add(nIn);
    }

    cubitPivot.add(g);
    registerPart("E25-018", g, [sfIn, sfInFront]);
  }

  // --- E25-019: Simple continuous gold rim molding around the top perimeter (zer; Exod 25:11) ---
  {
    const g = new THREE.Group();
    const { mat: moldMat, sf: sfMold } = makeGoldMat(H - 0.1, H + 0.15, { normalStrength: 0.045, roughnessScale: 0.84 });
    const rimH = 0.078;
    const rimT = 0.048;

    for (const s of [-1, 1]) {
      const longBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rimT, rimH, L + rimT * 1.2)), moldMat);
      longBar.position.set(s * (B / 2 + rimT * 0.18), H + rimH * 0.25, 0);
      longBar.castShadow = true;
      longBar.receiveShadow = true;
      g.add(longBar);

      const shortBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B + rimT * 1.2, rimH, rimT)), moldMat);
      shortBar.position.set(0, H + rimH * 0.25, s * (L / 2 + rimT * 0.18));
      shortBar.castShadow = true;
      shortBar.receiveShadow = true;
      g.add(shortBar);
    }

    cubitPivot.add(g);
    registerPart("E25-019", g, [sfMold]);
  }

  // --- E25-020: Four cast gold rings low on its four feet (Exod 25:12) ---
  const ringY = 0.100; // Ring centre on the foot block itself (foot top = footH = 0.20)
  const ringX = B / 2 + 0.088;
  const ringZ = L / 2 - footW * 0.65; // Aligned directly with the four corner feet
  {
    const g = new THREE.Group();
    const { mat: ringMat, sf: sfRing } = makeGoldMat(0.0, 0.35, { normalStrength: 0.08, roughnessScale: 0.85 });
    // Hole axis along Z so the pole (which runs along Z) passes through the ring.
    // Inner radius 0.080 clears the gold sheath (radius 0.060); outer radius 0.094 stays above the ground.
    const torusGeo = trackGeo(new THREE.TorusGeometry(0.080, 0.014, 18, 36));
    const lugGeo = trackGeo(new THREE.CylinderGeometry(0.046, 0.058, 0.085, 16));
    lugGeo.rotateZ(Math.PI / 2);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lug = new THREE.Mesh(lugGeo, ringMat);
        lug.position.set(sx * (B / 2 + 0.012), ringY, sz * ringZ);
        lug.castShadow = true;
        g.add(lug);

        const ring = new THREE.Mesh(torusGeo, ringMat);
        ring.position.set(sx * ringX, ringY, sz * ringZ);
        ring.castShadow = true;
        g.add(ring);
      }
    }

    cubitPivot.add(g);
    registerPart("E25-020", g, [sfRing]);
  }

  // --- Poles pivot ---
  const poleLen = 5.4;
  const poleRadius = 0.052;
  const polesRoot = new THREE.Group();
  cubitPivot.add(polesRoot);

  const polesUnseatedOffset = new THREE.Vector3(0, -ringY + poleRadius + 0.01, 1.35);
  const polesSeatedOffset = new THREE.Vector3(0, 0, 0);
  let polesAssemblyT = 0;

  // --- E25-021: Poles of acacia wood ---
  {
    const g = new THREE.Group();
    const { mat: poleWood, sf: sfPoleWood } = makeAcaciaMat(-0.2, 0.5);
    const cylGeo = trackGeo(new THREE.CylinderGeometry(poleRadius, poleRadius, poleLen, 18));
    cylGeo.rotateX(Math.PI / 2);

    for (const sx of [-1, 1]) {
      const pole = new THREE.Mesh(cylGeo, poleWood);
      pole.position.set(sx * ringX, ringY, 0);
      pole.castShadow = true;
      g.add(pole);
    }

    polesRoot.add(g);
    registerPart("E25-021", g, [sfPoleWood]);
  }

  // --- E25-022: Poles overlaid with gold (plain rounded gold-covered ends; no collars/ball finials, QA #9) ---
  let polesGoldUniforms: SacredFireUniforms | null = null;
  {
    const g = new THREE.Group();
    const { mat: poleGold, sf: sfPoleGold } = makeGoldMat(-0.2, 0.5, { normalStrength: 0.05, roughnessScale: 0.84 });
    polesGoldUniforms = sfPoleGold;
    const sheathR = poleRadius + 0.008;
    const sheathGeo = trackGeo(new THREE.CylinderGeometry(sheathR, sheathR, poleLen, 20));
    sheathGeo.rotateX(Math.PI / 2);
    const endCapGeo = trackGeo(new THREE.SphereGeometry(sheathR, 16, 12));

    for (const sx of [-1, 1]) {
      const sheath = new THREE.Mesh(sheathGeo, poleGold);
      sheath.position.set(sx * ringX, ringY, 0);
      sheath.castShadow = true;
      sheath.receiveShadow = true;
      g.add(sheath);

      for (const sz of [-1, 1]) {
        const cap = new THREE.Mesh(endCapGeo, poleGold);
        cap.position.set(sx * ringX, ringY, sz * (poleLen / 2));
        cap.castShadow = true;
        g.add(cap);
      }
    }

    polesRoot.add(g);
    registerPart("E25-022", g, [sfPoleGold]);
  }

  const polesCueGroup = new THREE.Group();
  cubitPivot.add(polesCueGroup);
  registerPart("E25-023", polesCueGroup, []);
  registerPart("E25-024", polesCueGroup, []);

  // --- E25-025: The testimony placed inside (two rectangular Sinai limestone tablets, QA #4) ---
  const tabletsGroup = new THREE.Group();
  let tabletsSeatedT = 0;
  {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tabletTex,
      roughness: 0.88,
      metalness: 0.02
    });
    const sfStone = patchSacredFireMaterial(stoneMat, 0, 1.2);
    materials.push(stoneMat);

    // Plain rectangular stone slabs (design-decisions.md:228 — NOT rounded medieval arches)
    const tw = 0.50;
    const th = 0.72;
    const tabShape = new THREE.Shape();
    tabShape.moveTo(-tw / 2, -th / 2);
    tabShape.lineTo(tw / 2, -th / 2);
    tabShape.lineTo(tw / 2, th / 2);
    tabShape.lineTo(-tw / 2, th / 2);
    tabShape.closePath();

    const tabGeo = trackGeo(
      new THREE.ExtrudeGeometry(tabShape, {
        depth: 0.070,
        bevelEnabled: true,
        bevelThickness: 0.010,
        bevelSize: 0.008,
        bevelSegments: 2
      })
    );
    tabGeo.center();

    for (const s of [-1, 1]) {
      const tablet = new THREE.Mesh(tabGeo, stoneMat);
      tablet.rotation.x = Math.PI / 2;
      // Seat the lower tablet on the inside floor (floor top = footH + wallT + 0.015);
      // tablet half-thickness is 0.045 (0.070 extrusion + 0.010 bevel on each side).
      const floorTop = footH + wallT + 0.015;
      const halfTablet = 0.045;
      tablet.position.set(0, floorTop + halfTablet + (s > 0 ? 0.090 : 0), s * 0.36);
      tablet.castShadow = true;
      tabletsGroup.add(tablet);
    }

    cubitPivot.add(tabletsGroup);
    registerPart("E25-025", tabletsGroup, [sfStone]);
  }

  // --- Mercy Seat + Cherubim Assembly Pivot ---
  const mercySeatAssembly = new THREE.Group();
  cubitPivot.add(mercySeatAssembly);
  let mercySeatSeatedT = 0;
  const msThick = 0.09;

  // --- E25-026: Mercy seat of pure gold (exact 2.5 x 1.5 cubits footprint, QA #5) ---
  let mercySeatUniforms: SacredFireUniforms | null = null;
  {
    const g = new THREE.Group();
    const { mat: msMat, sf: sfMs } = makeGoldMat(0, 0.25, { normalStrength: 0.05, roughnessScale: 0.84 });
    mercySeatUniforms = sfMs;

    // Exact 2.5 x 1.5 cubits solid hammered-gold slab with subtle chamfered top/bottom bevel within footprint
    const bevel = 0.014;
    const msShape = new THREE.Shape();
    msShape.moveTo(-(B / 2 - bevel), -(L / 2 - bevel));
    msShape.lineTo(B / 2 - bevel, -(L / 2 - bevel));
    msShape.lineTo(B / 2 - bevel, L / 2 - bevel);
    msShape.lineTo(-(B / 2 - bevel), L / 2 - bevel);
    msShape.closePath();

    const slabGeo = trackGeo(
      new THREE.ExtrudeGeometry(msShape, {
        depth: msThick - bevel * 2,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2
      })
    );
    slabGeo.rotateX(-Math.PI / 2);
    slabGeo.translate(0, bevel, 0);

    const slab = new THREE.Mesh(slabGeo, msMat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    mercySeatAssembly.add(g);
    registerPart("E25-026", g, [sfMs]);
  }

  // --- E25-027..E25-031: Sculpted Hammered-Gold Cherubim (loaded from Blender GLB, cherubim-brief.md §7) ---
  // Standing upright adult figures (~60 cm body, ~78 cm wing tops), seamlessly emerging from mercy seat
  // with NO pedestals and NO weld rings (QA #1, #2, #3).
  const cherubBodyGroup = new THREE.Group();
  const cherubWingsGroup = new THREE.Group();
  const { mat: cherubBodyMat, sf: sfCherubBody } = makeGoldMat(0.0, 1.45, {
    normalStrength: 0.26, // Hammered gold work on cherubim only (Exod 25:18)
    roughnessScale: 1.35,
    envMapIntensity: 0.85,
    vertexColors: true
  });
  const { mat: cherubWingsMat, sf: sfCherubWings } = makeGoldMat(0.55, 1.85, {
    normalStrength: 0.34, // Stronger hammered relief on 4-tier feathered wings
    roughnessScale: 1.28,
    envMapIntensity: 0.95,
    vertexColors: true
  });

  mercySeatAssembly.add(cherubBodyGroup);
  mercySeatAssembly.add(cherubWingsGroup);

  // Register E25-027 (bodies rising from mercy seat) and E25-030 (wings spread above)
  registerPart("E25-027", cherubBodyGroup, [sfCherubBody]);
  registerPart("E25-030", cherubWingsGroup, [sfCherubWings]);

  // Cue groups for E25-028 (one on each end), E25-029 (of one piece with mercy seat), E25-031 (faces inward/down)
  const cherubEndCue = new THREE.Group();
  const cherubOnePieceCue = new THREE.Group();
  const cherubFacesCue = new THREE.Group();
  mercySeatAssembly.add(cherubEndCue, cherubOnePieceCue, cherubFacesCue);
  registerPart("E25-028", cherubEndCue, []);
  registerPart("E25-029", cherubOnePieceCue, []);
  registerPart("E25-031", cherubFacesCue, []);

  // Load desktop high-LOD (28.0k tris/cherub) or mobile low-LOD (12.6k tris/cherub) GLB
  const cherubUrl = quality?.tier === "low" ? "./assets/models/cherub-low.glb" : "./assets/models/cherub-high.glb";
  const gltfLoader = new GLTFLoader();
  // Placed at ±0.87 cubits -> forward tips at local Y=0.8015 -> world ±0.0685 cubits -> 6.26 cm opposing gap,
  // 55.6 cm wingspan, +14.2 deg outer wing angle, strictly inside the 114.3 x 68.6 cm mercy-seat footprint.
  const cherubZ = L / 2 - 0.38;

  gltfLoader.load(
    cherubUrl,
    (gltf) => {
      let bodyGeo: THREE.BufferGeometry | null = null;
      let wingsGeo: THREE.BufferGeometry | null = null;

      gltf.scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          if (m.name.includes("Body") || m.name.includes("Robe")) {
            bodyGeo = m.geometry;
          } else if (m.name.includes("Wing")) {
            wingsGeo = m.geometry;
          }
        }
      });

      if (bodyGeo) {
        geometries.push(bodyGeo);
        for (const sz of [1, -1]) {
          const mesh = new THREE.Mesh(bodyGeo, cherubBodyMat);
          mesh.position.set(0, msThick, sz * cherubZ);
          // At +Z end (sz=1): faces -Z (rotation.y = 0). At -Z end (sz=-1): faces +Z (rotation.y = PI).
          mesh.rotation.y = sz > 0 ? 0 : Math.PI;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData["itemId"] = "E25-027";
          cherubBodyGroup.add(mesh);
        }
      }

      if (wingsGeo) {
        geometries.push(wingsGeo);
        for (const sz of [1, -1]) {
          const mesh = new THREE.Mesh(wingsGeo, cherubWingsMat);
          mesh.position.set(0, msThick, sz * cherubZ);
          mesh.rotation.y = sz > 0 ? 0 : Math.PI;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData["itemId"] = "E25-030";
          cherubWingsGroup.add(mesh);
        }
      }
    },
    undefined,
    (err) => {
      console.error("Failed to load cherubim GLB:", cherubUrl, err);
    }
  );

  // --- E25-032: Mercy seat put on top of the ark (assembly cue) ---
  const seatCueGroup = new THREE.Group();
  cubitPivot.add(seatCueGroup);
  registerPart("E25-032", seatCueGroup, []);

  // --- E25-033: "There I will meet with you... from between the two cherubim" ---
  // Abstract golden-white radiance ONLY — strictly NO figure (Deut 4:15-16; cherubim-brief.md §5).
  const shekinahGroup = new THREE.Group();
  const shekinahLight = new THREE.PointLight(0xffe096, 0, 5.2, 1.5);
  shekinahLight.position.set(0, msThick + 0.96, 0);
  shekinahGroup.add(shekinahLight);

  const glowSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xfff0c4,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  materials.push(glowSpriteMat);

  const innerGlow = new THREE.Sprite(glowSpriteMat);
  innerGlow.position.set(0, msThick + 0.94, 0);
  innerGlow.scale.set(0.95, 0.95, 1);
  shekinahGroup.add(innerGlow);

  const outerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffc864,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  materials.push(outerGlowMat);

  const outerGlow = new THREE.Sprite(outerGlowMat);
  outerGlow.position.set(0, msThick + 0.98, 0);
  outerGlow.scale.set(1.75, 1.45, 1);
  shekinahGroup.add(outerGlow);

  mercySeatAssembly.add(shekinahGroup);
  registerPart("E25-033", shekinahGroup, []);

  // Live animation state
  let currentRevealed: ReadonlySet<string> = new Set();
  let activeId: string | null = null;
  let hoveredId: string | null = null;
  let highlightAllFlag = false;
  let cutawayTimer = 0;

  return {
    group: root,

    getItemBoundingBox(itemId: string): THREE.Box3 | null {
      const p = parts.get(itemId);
      if (!p) return null;
      const box = new THREE.Box3().setFromObject(p.group);
      if (box.isEmpty()) {
        return new THREE.Box3().setFromObject(cubitPivot);
      }
      return box;
    },

    setCubitStandard(standard: CubitStandard): void {
      const s = CUBIT_SPECS[standard].meters;
      cubitPivot.scale.setScalar(s);
    },

    syncState({ revealedIds, activeItemId, hoveredItemId, highlightAll, newlyRevealedId }): void {
      currentRevealed = revealedIds;
      activeId = activeItemId;
      hoveredId = hoveredItemId;
      highlightAllFlag = highlightAll;

      for (const [id, part] of parts.entries()) {
        const shouldShow = revealedIds.has(id);
        part.targetReveal = shouldShow ? 1 : 0;
        if (shouldShow && newlyRevealedId === id) {
          part.revealProgress = 0.02;
          part.group.visible = true;
        } else if (shouldShow && part.revealProgress === 0) {
          part.revealProgress = 1;
          part.group.visible = true;
        }
      }

      if (newlyRevealedId === "E25-018" || newlyRevealedId === "E25-025") {
        cutawayTimer = 4.5;
      }
    },

    update(dtSec: number, elapsedSec: number): void {
      // Fade in ground contact shadow once the chest is revealed
      const chestPart = parts.get("E25-016");
      const shadowTarget = chestPart && chestPart.targetReveal > 0 ? 0.72 : 0.0;
      contactShadowMat.opacity = THREE.MathUtils.lerp(contactShadowMat.opacity, shadowTarget, Math.min(1, dtSec * 4));

      for (const [id, part] of parts.entries()) {
        const speed = part.targetReveal > part.revealProgress ? 0.85 : 1.8;
        if (part.revealProgress < part.targetReveal) {
          part.revealProgress = Math.min(part.targetReveal, part.revealProgress + dtSec * speed);
        } else if (part.revealProgress > part.targetReveal) {
          part.revealProgress = Math.max(part.targetReveal, part.revealProgress - dtSec * speed);
        }

        part.group.visible = part.revealProgress > 0.005;

        // Differentiate active/hovered (crisp 1.0 rim) from highlightAll (gentle 0.35 rim that preserves gold color, QA #10)
        const isDirectlyFocused = id === activeId || id === hoveredId;
        const hiTarget = isDirectlyFocused ? 1.0 : highlightAllFlag && part.revealProgress > 0.5 ? 0.35 : 0.0;

        for (const sf of part.uniforms) {
          sf.uReveal.value = part.revealProgress;
          sf.uTime.value = elapsedSec;
          sf.uHighlight.value = THREE.MathUtils.lerp(sf.uHighlight.value, hiTarget, Math.min(1, dtSec * 8));
        }
      }

      // Cue highlights for text-emphasis steps without adding unstated geometry
      if (polesGoldUniforms && activeId === "E25-024") {
        polesGoldUniforms.uHighlight.value = 0.75 + 0.25 * Math.sin(elapsedSec * 4.5);
      }
      if (activeId === "E25-028" || activeId === "E25-031") {
        sfCherubBody.uHighlight.value = 0.68 + 0.20 * Math.sin(elapsedSec * 4.0);
      }
      if (activeId === "E25-029" && mercySeatUniforms) {
        sfCherubBody.uHighlight.value = 0.55;
        mercySeatUniforms.uHighlight.value = 0.55;
      }

      if (cutawayTimer > 0) {
        cutawayTimer = Math.max(0, cutawayTimer - dtSec);
      }
      const keepCutaway = activeId === "E25-018" || activeId === "E25-025";
      const cutawayAlpha = keepCutaway || cutawayTimer > 0 ? 0.16 : 1.0;
      for (const sf of cutawayUniforms) {
        sf.uCutawayAlpha.value = THREE.MathUtils.lerp(sf.uCutawayAlpha.value, cutawayAlpha, Math.min(1, dtSec * 6));
      }

      const polesTarget = currentRevealed.has("E25-023") ? 1 : 0;
      polesAssemblyT = THREE.MathUtils.lerp(polesAssemblyT, polesTarget, Math.min(1, dtSec * 3.8));
      if (Math.abs(polesAssemblyT - polesTarget) < 0.004) polesAssemblyT = polesTarget;
      polesRoot.position.lerpVectors(polesUnseatedOffset, polesSeatedOffset, polesAssemblyT);

      const tabTarget = currentRevealed.has("E25-025") ? 1 : 0;
      tabletsSeatedT = THREE.MathUtils.lerp(tabletsSeatedT, tabTarget, Math.min(1, dtSec * 3.2));
      if (Math.abs(tabletsSeatedT - tabTarget) < 0.004) tabletsSeatedT = tabTarget;
      tabletsGroup.position.y = THREE.MathUtils.lerp(1.65, 0, tabletsSeatedT);

      const msTarget = currentRevealed.has("E25-032") ? 1 : 0;
      mercySeatSeatedT = THREE.MathUtils.lerp(mercySeatSeatedT, msTarget, Math.min(1, dtSec * 3.0));
      if (Math.abs(mercySeatSeatedT - msTarget) < 0.004) mercySeatSeatedT = msTarget;
      mercySeatAssembly.position.y = H + THREE.MathUtils.lerp(0.55, 0, mercySeatSeatedT);

      // Abstract golden-white radiance for Exodus 25:22 (clearly visible between cherubim, zero figure)
      const v22Part = parts.get("E25-033");
      const radLevel = v22Part ? v22Part.revealProgress : 0;
      const breathe = 0.88 + 0.12 * Math.sin(elapsedSec * 1.9);
      shekinahLight.intensity = radLevel * 5.2 * breathe;
      glowSpriteMat.opacity = radLevel * 0.88 * breathe;
      outerGlowMat.opacity = radLevel * 0.48 * breathe;
      innerGlow.scale.set(0.88 + 0.12 * breathe, 0.88 + 0.12 * breathe, 1);
    },

    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      goldTex.dispose();
      acaciaTex.dispose();
      tabletTex.dispose();
      glowTex.dispose();
      shadowTex.dispose();
    }
  };
}
