import * as THREE from "three";
import { patchSacredFireMaterial, type SacredFireUniforms } from "../../engine/sacredFireReveal.ts";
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

/** Procedurally generates hand-hammered 24K pure-gold normal + roughness maps */
function createHammeredGoldTextures(): {
  readonly normalMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly dispose: () => void;
} {
  const size = 256;
  const hData = new Float32Array(size * size);

  for (let i = 0; i < 520; i++) {
    const cx = ((i * 73.13) % 1) * size;
    const cy = ((i * 37.89) % 1) * size;
    const rad = 4 + ((i * 19.3) % 6);
    const depth = 0.20 + ((i * 11.7) % 0.35);
    const rCeil = Math.ceil(rad);
    for (let dy = -rCeil; dy <= rCeil; dy++) {
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        const d = Math.hypot(dx, dy) / rad;
        if (d < 1) {
          const x = (Math.floor(cx) + dx + size) % size;
          const y = (Math.floor(cy) + dy + size) % size;
          const bowl = (1 - d * d) * depth;
          hData[y * size + x] = Math.min(1, hData[y * size + x]! + bowl * 0.35);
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
      const dx = (hL - hR) * 1.6;
      const dy = (hU - hD) * 1.6;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const rVal = Math.round(THREE.MathUtils.clamp(48 + hData[y * size + x]! * 44, 38, 102));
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
  normalMap.repeat.set(3, 3);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);

  return {
    normalMap,
    roughnessMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
    }
  };
}

/** Procedurally generates warm Sinai acacia wood grain albedo + normal maps */
function createAcaciaWoodTextures(): {
  readonly map: THREE.CanvasTexture;
  readonly normalMap: THREE.CanvasTexture;
  readonly dispose: () => void;
} {
  const size = 256;
  const colCanvas = document.createElement("canvas");
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext("2d")!;
  const cImg = cCtx.createImageData(size, size);

  const norCanvas = document.createElement("canvas");
  norCanvas.width = size;
  norCanvas.height = size;
  const nCtx = norCanvas.getContext("2d")!;
  const nImg = nCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const wave = Math.sin((v * 26 + Math.sin(u * Math.PI * 4) * 1.4) * Math.PI) * 0.5 + 0.5;
      const fine = Math.sin((v * 95 + u * 6) * Math.PI) * 0.5 + 0.5;
      const grain = wave * 0.68 + fine * 0.32;

      const r = Math.round(88 + grain * 64);
      const g = Math.round(48 + grain * 42);
      const b = Math.round(24 + grain * 22);
      const idx = (y * size + x) * 4;
      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      nImg.data[idx] = 128;
      nImg.data[idx + 1] = Math.round(128 + (fine - 0.5) * 42);
      nImg.data[idx + 2] = 248;
      nImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(2, 2);

  const normalMap = new THREE.CanvasTexture(norCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2, 2);

  return {
    map,
    normalMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
    }
  };
}

/** Carved warm-grey Sinai stone texture with subtle archaic incised script lines for the Testimony tablets */
function createStoneTabletTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#b5a894";
  ctx.fillRect(0, 0, 256, 256);

  // Subtle mineral speckles
  for (let i = 0; i < 900; i++) {
    const x = ((i * 67.3) % 1) * 256;
    const y = ((i * 41.7) % 1) * 256;
    ctx.fillStyle = i % 2 === 0 ? "rgba(90,78,66,0.12)" : "rgba(235,226,210,0.12)";
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle horizontal incised archaic script bands (stylized, reverent)
  ctx.strokeStyle = "rgba(62, 52, 42, 0.42)";
  ctx.lineWidth = 2;
  for (let row = 0; row < 8; row++) {
    const y = 52 + row * 22;
    ctx.beginPath();
    ctx.moveTo(42, y);
    for (let seg = 0; seg < 12; seg++) {
      const x = 42 + seg * 14;
      const jig = ((row * 13 + seg * 7) % 5) - 2;
      ctx.lineTo(x + 10, y + jig * 1.1);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial glow texture for Exod 25:22 Shekinah light between the cherubim (strictly no figure) */
function createShekinahGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, "rgba(255, 252, 236, 1.0)");
  grad.addColorStop(0.24, "rgba(255, 226, 156, 0.72)");
  grad.addColorStop(0.58, "rgba(245, 178, 72, 0.24)");
  grad.addColorStop(1, "rgba(245, 150, 40, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Builds a single sculpted golden feather pinion blade for multi-tiered feathered cherubim wings */
function buildFeatherBladeGeometry(length: number, width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(length * 0.25, width * 0.75, length * 0.72, width * 0.65, length, width * 0.08);
  shape.bezierCurveTo(length * 0.76, -width * 0.42, length * 0.28, -width * 0.48, 0, 0);

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 12
  });
}

function tagTree(obj: THREE.Object3D, itemId: string): void {
  obj.traverse((child) => {
    child.userData["itemId"] = itemId;
  });
}

export function createArkOfTheCovenant(
  sampleHeight: (x: number, z: number) => number,
  initialCubit: CubitStandard = "common-18in"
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

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const parts = new Map<string, TrackedPart>();

  function trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    geometries.push(g);
    return g;
  }

  function makeGoldMat(minY: number, maxY: number, polished = false, transparent = false): {
    mat: THREE.MeshStandardMaterial;
    sf: SacredFireUniforms;
  } {
    const mat = new THREE.MeshStandardMaterial({
      color: polished ? 0xffcf54 : 0xf2bc3e,
      metalness: 0.96,
      roughness: polished ? 0.16 : 0.23,
      normalMap: goldTex.normalMap,
      normalScale: new THREE.Vector2(polished ? 0.14 : 0.28, polished ? 0.14 : 0.28),
      roughnessMap: goldTex.roughnessMap,
      envMapIntensity: 1.45,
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
      normalScale: new THREE.Vector2(0.6, 0.6),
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

  const L = 2.5;
  const B = 1.5;
  const H = 1.5;
  const wallT = 0.095;
  const cutawayUniforms: SacredFireUniforms[] = [];

  // --- E25-016: Acacia wood chest (2.5 x 1.5 x 1.5 cubits) ---
  {
    const g = new THREE.Group();
    const { mat: woodMat, sf: sfWood } = makeAcaciaMat(0, H);
    const { mat: woodFrontMat, sf: sfWoodFront } = makeAcaciaMat(0, H, true);
    cutawayUniforms.push(sfWoodFront);

    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B, wallT, L)), woodMat);
    floor.position.set(0, wallT / 2, 0);
    floor.castShadow = true;
    g.add(floor);

    const westWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, H - wallT, L)), woodMat);
    westWall.position.set(-B / 2 + wallT / 2, wallT + (H - wallT) / 2, 0);
    westWall.castShadow = true;
    g.add(westWall);

    const eastWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, H - wallT, L)), woodFrontMat);
    eastWall.position.set(B / 2 - wallT / 2, wallT + (H - wallT) / 2, 0);
    eastWall.castShadow = true;
    g.add(eastWall);

    for (const s of [-1, 1]) {
      const endWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B - wallT * 2, H - wallT, wallT)), woodMat);
      endWall.position.set(0, wallT + (H - wallT) / 2, s * (L / 2 - wallT / 2));
      endWall.castShadow = true;
      g.add(endWall);
    }

    cubitPivot.add(g);
    registerPart("E25-016", g, [sfWood, sfWoodFront]);
  }

  // --- E25-017: Pure gold overlay, outside (with recessed architectural panel trim & stepped plinth) ---
  {
    const g = new THREE.Group();
    const { mat: goldOut, sf: sfOut } = makeGoldMat(0, H, false, false);
    const { mat: goldOutFront, sf: sfOutFront } = makeGoldMat(0, H, false, true);
    cutawayUniforms.push(sfOutFront);

    const skin = 0.020;
    const wSheet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(skin, H, L + skin * 2)), goldOut);
    wSheet.position.set(-B / 2 - skin / 2, H / 2, 0);
    wSheet.castShadow = true;
    g.add(wSheet);

    const eSheet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(skin, H, L + skin * 2)), goldOutFront);
    eSheet.position.set(B / 2 + skin / 2, H / 2, 0);
    eSheet.castShadow = true;
    g.add(eSheet);

    // Sculpted raised panel frames on the East front & West back walls
    const railHGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.055, L - 0.24));
    const stileGeo = trackGeo(new THREE.BoxGeometry(0.024, H - 0.36, 0.055));
    for (const [sx, m] of [[-1, goldOut], [1, goldOutFront]] as const) {
      const fx = sx * (B / 2 + skin + 0.008);
      for (const py of [0.22, H - 0.16]) {
        const rail = new THREE.Mesh(railHGeo, m);
        rail.position.set(fx, py, 0);
        g.add(rail);
      }
      for (const pz of [-L / 2 + 0.15, 0, L / 2 - 0.15]) {
        const stile = new THREE.Mesh(stileGeo, m);
        stile.position.set(fx, H / 2 + 0.03, pz);
        g.add(stile);
      }
    }

    for (const s of [-1, 1]) {
      const endSheet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B + skin * 2, H, skin)), goldOut);
      endSheet.position.set(0, H / 2, s * (L / 2 + skin / 2));
      endSheet.castShadow = true;
      g.add(endSheet);
    }

    // Two-step beveled gold base plinth
    const plinth1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B + 0.12, 0.055, L + 0.12)), goldOut);
    plinth1.position.set(0, 0.0275, 0);
    plinth1.castShadow = true;
    g.add(plinth1);

    const plinth2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B + 0.075, 0.055, L + 0.075)), goldOut);
    plinth2.position.set(0, 0.0825, 0);
    g.add(plinth2);

    cubitPivot.add(g);
    registerPart("E25-017", g, [sfOut, sfOutFront]);
  }

  // --- E25-018: Pure gold overlay, inside ---
  {
    const g = new THREE.Group();
    const { mat: goldIn, sf: sfIn } = makeGoldMat(0, H, true, false);
    const { mat: goldInFront, sf: sfInFront } = makeGoldMat(0, H, true, true);
    cutawayUniforms.push(sfInFront);

    const skin = 0.015;
    const inL = L - wallT * 2;
    const inB = B - wallT * 2;
    const inH = H - wallT;

    const floorIn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(inB, skin, inL)), goldIn);
    floorIn.position.set(0, wallT + skin / 2, 0);
    g.add(floorIn);

    const wIn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(skin, inH, inL)), goldIn);
    wIn.position.set(-inB / 2 + skin / 2, wallT + inH / 2, 0);
    g.add(wIn);

    const eIn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(skin, inH, inL)), goldInFront);
    eIn.position.set(inB / 2 - skin / 2, wallT + inH / 2, 0);
    g.add(eIn);

    for (const s of [-1, 1]) {
      const nIn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(inB, inH, skin)), goldIn);
      nIn.position.set(0, wallT + inH / 2, s * (inL / 2 - skin / 2));
      g.add(nIn);
    }

    cubitPivot.add(g);
    registerPart("E25-018", g, [sfIn, sfInFront]);
  }

  // --- E25-019: Ornate stepped crown molding of gold around the top perimeter (zer) ---
  {
    const g = new THREE.Group();
    const { mat: moldMat, sf: sfMold } = makeGoldMat(H - 0.1, H + 0.18, true, false);
    const rimH = 0.11;
    const rimT = 0.072;

    for (const s of [-1, 1]) {
      const longBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rimT, rimH, L + 0.16)), moldMat);
      longBar.position.set(s * (B / 2 + 0.03), H + rimH * 0.35, 0);
      longBar.castShadow = true;
      g.add(longBar);

      const capBead = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.032, L + 0.16, 14)), moldMat);
      capBead.rotation.x = Math.PI / 2;
      capBead.position.set(s * (B / 2 + 0.052), H + rimH * 0.88, 0);
      g.add(capBead);

      const shortBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B + 0.16, rimH, rimT)), moldMat);
      shortBar.position.set(0, H + rimH * 0.35, s * (L / 2 + 0.03));
      shortBar.castShadow = true;
      g.add(shortBar);

      const shortBead = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.032, B + 0.16, 14)), moldMat);
      shortBead.rotation.z = Math.PI / 2;
      shortBead.position.set(0, H + rimH * 0.88, s * (L / 2 + 0.052));
      g.add(shortBead);
    }

    // Subtle decorative corner finials on the crown molding
    const cornerBossGeo = trackGeo(new THREE.OctahedronGeometry(0.055, 1));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const boss = new THREE.Mesh(cornerBossGeo, moldMat);
        boss.position.set(sx * (B / 2 + 0.055), H + rimH * 0.92, sz * (L / 2 + 0.055));
        g.add(boss);
      }
    }

    cubitPivot.add(g);
    registerPart("E25-019", g, [sfMold]);
  }

  // --- E25-020: Four cast gold rings on its four feet ---
  const ringY = 0.25;
  const ringX = B / 2 + 0.095;
  const ringZ = L / 2 - 0.30;
  {
    const g = new THREE.Group();
    const { mat: ringMat, sf: sfRing } = makeGoldMat(0.05, 0.45, true, false);
    const torusGeo = trackGeo(new THREE.TorusGeometry(0.11, 0.028, 16, 32));
    const lugGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 0.10, 14));
    lugGeo.rotateZ(Math.PI / 2);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lug = new THREE.Mesh(lugGeo, ringMat);
        lug.position.set(sx * (B / 2 + 0.03), ringY, sz * ringZ);
        lug.castShadow = true;
        g.add(lug);

        const ring = new THREE.Mesh(torusGeo, ringMat);
        ring.rotation.y = Math.PI / 2;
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
    const cylGeo = trackGeo(new THREE.CylinderGeometry(poleRadius, poleRadius, poleLen, 16));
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

  // --- E25-022: Poles overlaid with gold ---
  let polesGoldUniforms: SacredFireUniforms | null = null;
  {
    const g = new THREE.Group();
    const { mat: poleGold, sf: sfPoleGold } = makeGoldMat(-0.2, 0.5, false, false);
    polesGoldUniforms = sfPoleGold;
    const sheathGeo = trackGeo(new THREE.CylinderGeometry(poleRadius + 0.008, poleRadius + 0.008, poleLen + 0.04, 18));
    sheathGeo.rotateX(Math.PI / 2);
    const collarGeo = trackGeo(new THREE.TorusGeometry(poleRadius + 0.014, 0.012, 10, 20));
    const finialGeo = trackGeo(new THREE.SphereGeometry(poleRadius + 0.024, 14, 12));

    for (const sx of [-1, 1]) {
      const sheath = new THREE.Mesh(sheathGeo, poleGold);
      sheath.position.set(sx * ringX, ringY, 0);
      sheath.castShadow = true;
      g.add(sheath);

      for (const sz of [-1, 1]) {
        const collar = new THREE.Mesh(collarGeo, poleGold);
        collar.position.set(sx * ringX, ringY, sz * (poleLen / 2 - 0.06));
        g.add(collar);

        const finial = new THREE.Mesh(finialGeo, poleGold);
        finial.position.set(sx * ringX, ringY, sz * (poleLen / 2 + 0.025));
        finial.castShadow = true;
        g.add(finial);
      }
    }

    polesRoot.add(g);
    registerPart("E25-022", g, [sfPoleGold]);
  }

  const polesCueGroup = new THREE.Group();
  cubitPivot.add(polesCueGroup);
  registerPart("E25-023", polesCueGroup, []);
  registerPart("E25-024", polesCueGroup, []);

  // --- E25-025: The testimony placed inside (two incised Sinai stone tablets) ---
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

    const tabShape = new THREE.Shape();
    const tw = 0.48;
    const th = 0.68;
    tabShape.moveTo(-tw / 2, 0);
    tabShape.lineTo(tw / 2, 0);
    tabShape.lineTo(tw / 2, th * 0.78);
    tabShape.absarc(0, th * 0.78, tw / 2, 0, Math.PI, false);
    tabShape.closePath();

    const tabGeo = trackGeo(
      new THREE.ExtrudeGeometry(tabShape, {
        depth: 0.075,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 2
      })
    );
    tabGeo.center();

    for (const s of [-1, 1]) {
      const tablet = new THREE.Mesh(tabGeo, stoneMat);
      tablet.rotation.x = Math.PI / 2;
      tablet.position.set(0, wallT + 0.16 + (s > 0 ? 0.095 : 0), s * 0.34);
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

  // --- E25-026: Mercy seat of pure gold (2.5 x 1.5 cubits) ---
  {
    const g = new THREE.Group();
    const { mat: msMat, sf: sfMs } = makeGoldMat(0, 0.25, true, false);
    const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B + 0.04, msThick, L + 0.04)), msMat);
    slab.position.set(0, msThick / 2, 0);
    slab.castShadow = true;
    g.add(slab);

    const bevelTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(B + 0.09, 0.032, L + 0.09)), msMat);
    bevelTrim.position.set(0, 0.016, 0);
    g.add(bevelTrim);

    mercySeatAssembly.add(g);
    registerPart("E25-026", g, [sfMs]);
  }

  // --- E25-027: Hammered-gold sculpted pedestals rising from the two ends of the mercy seat ---
  {
    const g = new THREE.Group();
    const { mat: cBaseMat, sf: sfCBase } = makeGoldMat(0, 0.5, false, false);
    const step1 = trackGeo(new THREE.CylinderGeometry(0.24, 0.31, 0.10, 24));
    const step2 = trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.12, 24));

    for (const sz of [-1, 1]) {
      const p1 = new THREE.Mesh(step1, cBaseMat);
      p1.position.set(0, msThick + 0.05, sz * (L / 2 - 0.38));
      p1.castShadow = true;
      g.add(p1);

      const p2 = new THREE.Mesh(step2, cBaseMat);
      p2.position.set(0, msThick + 0.16, sz * (L / 2 - 0.38));
      p2.castShadow = true;
      g.add(p2);
    }

    mercySeatAssembly.add(g);
    registerPart("E25-027", g, [sfCBase]);
  }

  // --- E25-028: One cherub on each end (dignified sculpted kneeling/robed guardian silhouettes) ---
  {
    const g = new THREE.Group();
    const { mat: cBodyMat, sf: sfCBody } = makeGoldMat(0.15, 1.35, false, false);

    // Sculpted draped-robe torso with defined waist, chest, and mantle shoulders
    const profilePts = [
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.21, 0.18),
      new THREE.Vector2(0.15, 0.44),
      new THREE.Vector2(0.18, 0.68),
      new THREE.Vector2(0.23, 0.80),
      new THREE.Vector2(0.16, 0.88),
      new THREE.Vector2(0.08, 0.94)
    ];
    const bodyGeo = trackGeo(new THREE.LatheGeometry(profilePts, 24));
    const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.12, 16, 14));
    const mantleGeo = trackGeo(new THREE.TorusGeometry(0.165, 0.042, 12, 24));
    mantleGeo.rotateX(Math.PI / 2);

    for (const sz of [-1, 1]) {
      const zPos = sz * (L / 2 - 0.38);
      const fig = new THREE.Group();
      fig.position.set(0, msThick + 0.18, zPos);
      // Slight reverent forward lean toward the mercy seat
      fig.rotation.x = sz * 0.14;

      const torso = new THREE.Mesh(bodyGeo, cBodyMat);
      torso.scale.set(1.12, 1.0, 0.86);
      torso.castShadow = true;
      fig.add(torso);

      const collar = new THREE.Mesh(mantleGeo, cBodyMat);
      collar.position.set(0, 0.80, 0);
      fig.add(collar);

      for (const sx of [-1, 1]) {
        const sh = new THREE.Mesh(shoulderGeo, cBodyMat);
        sh.position.set(sx * 0.18, 0.78, -sz * 0.02);
        sh.scale.set(1.1, 0.85, 0.9);
        fig.add(sh);
      }

      g.add(fig);
    }

    mercySeatAssembly.add(g);
    registerPart("E25-028", g, [sfCBody]);
  }

  // --- E25-029: Cherubim of one piece with the mercy seat (forged continuous gold fillet welds) ---
  {
    const g = new THREE.Group();
    const { mat: weldMat, sf: sfWeld } = makeGoldMat(0, 0.35, false, false);
    const filletGeo = trackGeo(new THREE.TorusGeometry(0.28, 0.055, 14, 28));
    filletGeo.rotateX(Math.PI / 2);

    for (const sz of [-1, 1]) {
      const fillet = new THREE.Mesh(filletGeo, weldMat);
      fillet.position.set(0, msThick + 0.015, sz * (L / 2 - 0.38));
      g.add(fillet);
    }

    mercySeatAssembly.add(g);
    registerPart("E25-029", g, [sfWeld]);
  }

  // --- E25-030: Multi-tiered sculpted golden wings spread upward & forward, overshadowing the mercy seat ---
  {
    const g = new THREE.Group();
    const { mat: wingMat, sf: sfWing } = makeGoldMat(0.6, 2.3, true, false);

    // 7 overlapping sculpted primary & secondary feathers fanned gracefully per wing!
    const featherGeos = [
      trackGeo(buildFeatherBladeGeometry(1.06, 0.115)),
      trackGeo(buildFeatherBladeGeometry(0.96, 0.110)),
      trackGeo(buildFeatherBladeGeometry(0.84, 0.105)),
      trackGeo(buildFeatherBladeGeometry(0.72, 0.100)),
      trackGeo(buildFeatherBladeGeometry(0.58, 0.095)),
      trackGeo(buildFeatherBladeGeometry(0.45, 0.088)),
      trackGeo(buildFeatherBladeGeometry(0.34, 0.080))
    ];

    for (const sz of [-1, 1]) {
      const zBase = sz * (L / 2 - 0.38);
      for (const sx of [-1, 1]) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(sx * 0.16, msThick + 0.92, zBase - sz * 0.04);
        // Orient wings sweeping upward and inward toward the center (-sz), slightly cupped outward (+sx)
        wingPivot.rotation.y = sz > 0 ? Math.PI / 2 - sx * 0.20 : -Math.PI / 2 + sx * 0.20;

        for (let f = 0; f < featherGeos.length; f++) {
          const blade = new THREE.Mesh(featherGeos[f]!, wingMat);
          const pitch = 0.62 - f * 0.115; // Upper primary feathers arch high, lower coverts fan below
          blade.rotation.z = pitch;
          blade.rotation.y = sx * (0.04 + f * 0.025);
          blade.position.set(0, -f * 0.025, sx * f * 0.008);
          blade.castShadow = true;
          wingPivot.add(blade);
        }

        g.add(wingPivot);
      }
    }

    mercySeatAssembly.add(g);
    registerPart("E25-030", g, [sfWing]);
  }

  // --- E25-031: Cherubim faces toward each other and bowed toward the mercy seat ---
  {
    const g = new THREE.Group();
    const { mat: headMat, sf: sfHead } = makeGoldMat(0.95, 1.55, true, false);
    const headGeo = trackGeo(new THREE.SphereGeometry(0.115, 20, 18));
    const diademGeo = trackGeo(new THREE.TorusGeometry(0.112, 0.018, 10, 24));
    diademGeo.rotateX(Math.PI / 2);

    for (const sz of [-1, 1]) {
      const headPivot = new THREE.Group();
      headPivot.position.set(0, msThick + 1.18, sz * (L / 2 - 0.44));
      headPivot.rotation.x = sz * 0.52; // Bowed reverently toward the mercy seat

      const head = new THREE.Mesh(headGeo, headMat);
      head.scale.set(0.86, 1.14, 0.94);
      head.castShadow = true;
      headPivot.add(head);

      const diadem = new THREE.Mesh(diademGeo, headMat);
      diadem.position.set(0, 0.045, 0);
      headPivot.add(diadem);

      g.add(headPivot);
    }

    mercySeatAssembly.add(g);
    registerPart("E25-031", g, [sfHead]);
  }

  const seatCueGroup = new THREE.Group();
  mercySeatAssembly.add(seatCueGroup);
  registerPart("E25-032", seatCueGroup, []);

  // --- E25-033: Soft reverent radiance between the cherubim (Exod 25:22 — strictly NO figure!) ---
  const radianceGroup = new THREE.Group();
  const shekinahLight = new THREE.PointLight(0xffe29c, 0, 14, 1.5);
  shekinahLight.position.set(0, msThick + 1.05, 0);
  radianceGroup.add(shekinahLight);

  const glowSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffebb8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  materials.push(glowSpriteMat);

  const innerGlow = new THREE.Sprite(glowSpriteMat);
  innerGlow.position.set(0, msThick + 1.02, 0);
  innerGlow.scale.set(0.88, 0.88, 1);
  radianceGroup.add(innerGlow);

  const outerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffc660,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  materials.push(outerGlowMat);

  const outerGlow = new THREE.Sprite(outerGlowMat);
  outerGlow.position.set(0, msThick + 1.08, 0);
  outerGlow.scale.set(1.75, 1.38, 1);
  radianceGroup.add(outerGlow);

  mercySeatAssembly.add(radianceGroup);
  registerPart("E25-033", radianceGroup, []);

  let currentRevealed = new Set<string>();
  let activeId: string | null = null;
  let hoveredId: string | null = null;
  let highlightAllFlag = false;
  let cutawayTimer = 0;

  return {
    group: root,

    getItemBoundingBox(itemId: string): THREE.Box3 | null {
      const part = parts.get(itemId);
      if (!part) return null;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(part.group);
      if (box.isEmpty()) {
        const c = new THREE.Vector3(arkX, groundY + 0.65, arkZ);
        box.setFromCenterAndSize(c, new THREE.Vector3(0.9, 0.8, 1.3));
      }
      return box;
    },

    setCubitStandard(standard: CubitStandard): void {
      cubitPivot.scale.setScalar(CUBIT_SPECS[standard].meters);
    },

    syncState({
      revealedIds,
      activeItemId,
      hoveredItemId,
      highlightAll,
      newlyRevealedId
    }): void {
      currentRevealed = new Set(revealedIds);
      activeId = activeItemId;
      hoveredId = hoveredItemId;
      highlightAllFlag = highlightAll;

      for (const [id, part] of parts.entries()) {
        const shouldShow = currentRevealed.has(id);
        part.targetReveal = shouldShow ? 1 : 0;
        if (shouldShow) {
          part.group.visible = true;
        }
      }

      if (
        newlyRevealedId === "E25-018" ||
        newlyRevealedId === "E25-025" ||
        activeItemId === "E25-018" ||
        activeItemId === "E25-025"
      ) {
        cutawayTimer = 3.8;
      }
    },

    update(dtSec: number, elapsedSec: number): void {
      for (const [id, part] of parts.entries()) {
        const speed = part.targetReveal > part.revealProgress ? 1 / 1.35 : 1 / 0.45;
        if (part.revealProgress < part.targetReveal) {
          part.revealProgress = Math.min(part.targetReveal, part.revealProgress + dtSec * speed);
        } else if (part.revealProgress > part.targetReveal) {
          part.revealProgress = Math.max(part.targetReveal, part.revealProgress - dtSec * speed);
          if (part.revealProgress <= 0.001) {
            part.group.visible = false;
          }
        }

        const isSelected = id === activeId || (activeId === "E25-016" && highlightAllFlag && currentRevealed.has(id));
        const isHovered = id === hoveredId;
        const hiTarget = isHovered
          ? 1.15
          : isSelected
            ? highlightAllFlag
              ? 0.95
              : 0.30
            : highlightAllFlag && currentRevealed.has(id)
              ? 0.55
              : 0.0;

        for (const sf of part.uniforms) {
          sf.uReveal.value = part.revealProgress;
          sf.uTime.value = elapsedSec;
          sf.uHighlight.value = THREE.MathUtils.lerp(sf.uHighlight.value, hiTarget, Math.min(1, dtSec * 10));
        }
      }

      if (polesGoldUniforms && activeId === "E25-024") {
        polesGoldUniforms.uHighlight.value = 0.75 + 0.25 * Math.sin(elapsedSec * 5.0);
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
      polesRoot.position.lerpVectors(polesUnseatedOffset, polesSeatedOffset, polesAssemblyT);

      const tabTarget = currentRevealed.has("E25-025") ? 1 : 0;
      tabletsSeatedT = THREE.MathUtils.lerp(tabletsSeatedT, tabTarget, Math.min(1, dtSec * 3.2));
      tabletsGroup.position.y = THREE.MathUtils.lerp(1.65, 0, tabletsSeatedT);

      const msTarget = currentRevealed.has("E25-032") ? 1 : 0;
      mercySeatSeatedT = THREE.MathUtils.lerp(mercySeatSeatedT, msTarget, Math.min(1, dtSec * 3.0));
      mercySeatAssembly.position.y = H + THREE.MathUtils.lerp(0.55, 0, mercySeatSeatedT);

      const v22Part = parts.get("E25-033");
      const radLevel = v22Part ? v22Part.revealProgress : 0;
      const breathe = 0.88 + 0.12 * Math.sin(elapsedSec * 1.9);
      shekinahLight.intensity = radLevel * 3.4 * breathe;
      glowSpriteMat.opacity = radLevel * 0.75 * breathe;
      outerGlowMat.opacity = radLevel * 0.40 * breathe;
      innerGlow.scale.setScalar(0.84 + 0.14 * breathe);
    },

    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      goldTex.dispose();
      acaciaTex.dispose();
      tabletTex.dispose();
      glowTex.dispose();
    }
  };
}
