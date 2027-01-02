import * as THREE from "three";
import { seededRandom } from "../../engine/noise.ts";
import { patchSacredFireMaterial, type SacredFireUniforms } from "../../engine/sacredFireReveal.ts";
import type { QualityProfile } from "../../engine/types.ts";
import { CUBIT_SPECS, TABERNACLE_ZONES, holyPlaceFurnitureZ, type CubitStandard } from "./cubitConfig.ts";
import {
  createAcaciaWoodTextures,
  createBakedBreadTextures,
  createContactShadowTexture,
  createHammeredGoldTextures
} from "./tabernacleMaterials.ts";

export interface TableController {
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

export const TABLE_ITEM_IDS = new Set<string>([
  "E25-034", "E25-035", "E25-036", "E25-037", "E25-038", "E25-039",
  "E25-040", "E25-041", "E25-042", "E25-043", "E25-044", "E25-045",
  "E25-046", "E25-047", "E25-048", "E25-049"
]);

function tagHierarchy(root: THREE.Object3D, itemId: string): void {
  root.traverse((obj) => {
    obj.userData["itemId"] = itemId;
  });
}

/**
 * Builds the Table for the Bread of the Presence (Exodus 25:23–30) in cubit-local units:
 * - Long axis X = 2.0 cubits (East–West along north side of Holy Place, Exod 26:35)
 * - Short axis Z = 1.0 cubit (North–South)
 * - Total height Y = 1.5 cubits to top of tabletop
 * - Handbreadth apron rim/frame (misgeret) = 1/6 cubit (0.1667 cubit ≈ 3 in / 7.6 cm)
 *   wrapping all four sides directly beneath the tabletop, with gold molding around the rim,
 *   and four cast gold rings on the four corner legs close to the frame (25:25–27).
 * - Vessels of pure gold (25:29): plates, dishes for incense, flagons, bowls for pouring.
 * - Bread of the Presence (25:30; Lev 24:5–7): 12 plain oval loaves in 2 piles of 6 with frankincense.
 */
export function createTableOfBread(
  sampleGroundY: (x: number, z: number) => number,
  initialCubit: CubitStandard = "common-18in",
  quality?: QualityProfile
): TableController {
  const root = new THREE.Group();
  root.name = "table-of-bread-root";

  const [tx, , tz] = TABERNACLE_ZONES.tableOfBread;
  const ty = sampleGroundY(tx, tz);
  root.position.set(tx, ty, tz);

  const cubitPivot = new THREE.Group();
  cubitPivot.name = "table-cubit-pivot";
  cubitPivot.scale.setScalar(CUBIT_SPECS[initialCubit].meters);
  root.add(cubitPivot);

  const segs = quality?.tier === "low" ? 16 : 28;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const goldTex = createHammeredGoldTextures(81143);
  const acaciaTex = createAcaciaWoodTextures();
  const breadTex = createBakedBreadTextures();
  const shadowTex = createContactShadowTexture();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  function makeAcaciaMat(minY: number, maxY: number): {
    mat: THREE.MeshStandardMaterial;
    sf: SacredFireUniforms;
  } {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: acaciaTex.map,
        normalMap: acaciaTex.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.64,
        metalness: 0.02
      })
    );
    const sf = patchSacredFireMaterial(mat, minY, maxY);
    return { mat, sf };
  }

  function makeSheetGoldMat(minY: number, maxY: number, roughness = 0.22): {
    mat: THREE.MeshStandardMaterial;
    sf: SacredFireUniforms;
  } {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4c44e,
        metalness: 1.0,
        roughness,
        normalMap: goldTex.normalMap,
        normalScale: new THREE.Vector2(0.08, 0.08),
        roughnessMap: goldTex.roughnessMap,
        envMapIntensity: 1.18
      })
    );
    const sf = patchSacredFireMaterial(mat, minY, maxY);
    return { mat, sf };
  }

  function makeCastGoldMat(minY: number, maxY: number, roughness = 0.24): {
    mat: THREE.MeshStandardMaterial;
    sf: SacredFireUniforms;
  } {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf2bf44,
        metalness: 1.0,
        roughness,
        normalMap: goldTex.normalMap,
        normalScale: new THREE.Vector2(0.26, 0.26),
        roughnessMap: goldTex.roughnessMap,
        envMapIntensity: 1.22
      })
    );
    const sf = patchSacredFireMaterial(mat, minY, maxY);
    return { mat, sf };
  }

  const parts = new Map<string, TrackedPart>();
  const registerPart = (itemId: string, group: THREE.Group, uniforms: SacredFireUniforms[]): void => {
    tagHierarchy(group, itemId);
    group.visible = false;
    parts.set(itemId, {
      itemId,
      group,
      uniforms,
      revealProgress: 0,
      targetReveal: 0
    });
  };

  // Finished outer dimensions in cubits (Exod 25:23, 25:25).
  // As with the Ark, the gold overlay thickness is taken from inside this envelope.
  const L = 2.0; // East–West length
  const W = 1.0; // North–South width
  const H = 1.5; // Height to top of tabletop
  const skin = 0.008;
  const topThick = 0.085;
  const topCenterY = H - topThick / 2;
  const legW = 0.115;
  const legH = H - topThick;
  const legInsetX = L / 2 - legW / 2 - 0.04;
  const legInsetZ = W / 2 - legW / 2 - 0.04;
  const handbreadth = 1 / 6; // 0.1667 cubit ≈ 3 in / 7.62 cm (Exod 25:25)
  const rimTopY = H - topThick;
  const rimCenterY = rimTopY - handbreadth / 2;
  const rimThick = 0.036;

  // Soft ground contact shadow
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    })
  );
  const contactShadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(L * 1.45, W * 1.85)), contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.006, 0);
  contactShadow.renderOrder = 1;
  cubitPivot.add(contactShadow);

  const cornerSigns: readonly [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ];

  // ---------------------------------------------------------------------------
  // E25-034: Bare acacia wood table (2 × 1 × 1.5 cubits)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-034-table-acacia";
    const { mat, sf } = makeAcaciaMat(-0.75, 0.75);

    const topMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(L - skin * 2, topThick - skin * 2, W - skin * 2)),
      mat
    );
    topMesh.position.set(0, topCenterY, 0);
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    g.add(topMesh);

    // Subtle wooden structural stretchers under tabletop + 4 sturdy square-tapered legs
    const woodLegH = legH + skin;
    const legGeo = trackGeo(new THREE.BoxGeometry(legW - skin * 2, woodLegH, legW - skin * 2));
    for (const [sx, sz] of cornerSigns) {
      const leg = new THREE.Mesh(legGeo, mat);
      leg.position.set(sx * legInsetX, woodLegH / 2, sz * legInsetZ);
      leg.castShadow = true;
      leg.receiveShadow = true;
      g.add(leg);
    }

    // Subtle lower foot-pads flush at y=0 for architectural grounding
    const footGeo = trackGeo(new THREE.BoxGeometry(legW * 1.12 - skin * 2, 0.045, legW * 1.12 - skin * 2));
    for (const [sx, sz] of cornerSigns) {
      const foot = new THREE.Mesh(footGeo, mat);
      foot.position.set(sx * legInsetX, 0.0225, sz * legInsetZ);
      foot.castShadow = true;
      foot.receiveShadow = true;
      g.add(foot);
    }

    cubitPivot.add(g);
    registerPart("E25-034", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-035: Pure gold overlay on the table (covers tabletop & all four legs)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-035-table-gold-overlay";
    const { mat, sf } = makeSheetGoldMat(-0.75, 0.75, 0.21);

    const topGold = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(L, topThick, W)), mat);
    topGold.position.set(0, topCenterY, 0);
    topGold.castShadow = true;
    topGold.receiveShadow = true;
    g.add(topGold);

    const legGoldGeo = trackGeo(new THREE.BoxGeometry(legW, legH, legW));
    const footGoldGeo = trackGeo(new THREE.BoxGeometry(legW * 1.12, 0.048, legW * 1.12));
    for (const [sx, sz] of cornerSigns) {
      for (const [geo, height] of [[legGoldGeo, legH], [footGoldGeo, 0.048]] as const) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(sx * legInsetX, height / 2, sz * legInsetZ);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        g.add(mesh);
      }
    }

    cubitPivot.add(g);
    registerPart("E25-035", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-036: Gold molding (zer zahav) around the top perimeter of the table
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-036-table-molding";
    const { mat, sf } = makeCastGoldMat(-0.1, 0.1, 0.20);

    // Raised perimeter molding, flush with the finished outer edge of the tabletop
    const layers = [
      { width: 0.026, height: 0.032, bottom: H, inset: 0.002 },
      { width: 0.030, height: 0.012, bottom: H + 0.030, inset: 0 }
    ] as const;
    for (const layer of layers) {
      const { width, height, bottom, inset } = layer;
      const edgeX = L / 2 - inset;
      const edgeZ = W / 2 - inset;
      const bars: readonly [number, number, number, number][] = [
        [edgeX * 2, width, 0, edgeZ - width / 2],
        [edgeX * 2, width, 0, -edgeZ + width / 2],
        [width, edgeZ * 2 - width * 2, edgeX - width / 2, 0],
        [width, edgeZ * 2 - width * 2, -edgeX + width / 2, 0]
      ];
      for (const [w, d, x, z] of bars) {
        const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, height, d)), mat);
        mesh.position.set(x, bottom + height / 2, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        g.add(mesh);
      }
    }

    cubitPivot.add(g);
    registerPart("E25-036", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-037: Handbreadth rim/frame (misgeret, 1/6 cubit ≈ 3 in) around the table
  // Positioned as a continuous structural apron rail beneath the tabletop joining the 4 legs,
  // matching 25:27 ("close to the frame the rings shall be, as holders for the poles").
  // ---------------------------------------------------------------------------
  let rimUniforms: SacredFireUniforms | null = null;
  {
    const g = new THREE.Group();
    g.name = "E25-037-handbreadth-rim";
    const { mat, sf } = makeSheetGoldMat(-0.15, 0.15, 0.22);
    rimUniforms = sf;

    const spanX = legInsetX * 2 + legW + 0.028;
    const spanZ = legInsetZ * 2 + legW + 0.028;
    const railZ = legInsetZ + legW / 2 + 0.004;
    const railX = legInsetX + legW / 2 + 0.004;

    const frontRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanX, handbreadth, rimThick)), mat);
    frontRail.position.set(0, rimCenterY, railZ);
    frontRail.castShadow = true;
    frontRail.receiveShadow = true;
    g.add(frontRail);

    const backRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanX, handbreadth, rimThick)), mat);
    backRail.position.set(0, rimCenterY, -railZ);
    backRail.castShadow = true;
    backRail.receiveShadow = true;
    g.add(backRail);

    const eastRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rimThick, handbreadth, spanZ - rimThick * 2)), mat);
    eastRail.position.set(railX, rimCenterY, 0);
    eastRail.castShadow = true;
    eastRail.receiveShadow = true;
    g.add(eastRail);

    const westRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rimThick, handbreadth, spanZ - rimThick * 2)), mat);
    westRail.position.set(-railX, rimCenterY, 0);
    westRail.castShadow = true;
    westRail.receiveShadow = true;
    g.add(westRail);

    cubitPivot.add(g);
    registerPart("E25-037", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-038: Molding of gold around the handbreadth rim
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-038-rim-molding";
    const { mat, sf } = makeCastGoldMat(-0.08, 0.08, 0.19);

    const mH = 0.028;
    const mT = 0.022;
    const railZ = legInsetZ + legW / 2 + rimThick / 2 + 0.006;
    const railX = legInsetX + legW / 2 + rimThick / 2 + 0.006;
    const spanX = railX * 2 + mT;
    const spanZ = railZ * 2 - mT;

    // Lower & upper ornamental molding bands framing the handbreadth rim
    for (const bandY of [rimCenterY - handbreadth / 2 + mH * 0.4, rimCenterY + handbreadth / 2 - mH * 0.4]) {
      const f = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanX, mH, mT)), mat);
      f.position.set(0, bandY, railZ);
      f.castShadow = true;
      g.add(f);

      const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(spanX, mH, mT)), mat);
      b.position.set(0, bandY, -railZ);
      b.castShadow = true;
      g.add(b);

      const e = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(mT, mH, spanZ)), mat);
      e.position.set(railX, bandY, 0);
      e.castShadow = true;
      g.add(e);

      const w = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(mT, mH, spanZ)), mat);
      w.position.set(-railX, bandY, 0);
      w.castShadow = true;
      g.add(w);
    }

    cubitPivot.add(g);
    registerPart("E25-038", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-039: Four cast gold rings on the four corners at its four legs
  // ---------------------------------------------------------------------------
  const ringRadius = 0.068;
  const ringTube = 0.017;
  // Positioned right below/adjacent to the handbreadth frame on the 4 corner legs (25:26-27)
  const ringY = rimCenterY - handbreadth * 0.46;
  const ringZ = legInsetZ + legW / 2 + rimThick * 0.5 + ringRadius * 0.72;
  const ringX = legInsetX;

  let ringsUniforms: SacredFireUniforms | null = null;
  {
    const g = new THREE.Group();
    g.name = "E25-039-four-gold-rings";
    const { mat, sf } = makeCastGoldMat(-0.12, 0.12, 0.22);
    ringsUniforms = sf;

    const torusGeo = trackGeo(new THREE.TorusGeometry(ringRadius, ringTube, 12, segs));
    const stapleGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.055, 0.065));

    for (const [sx, sz] of cornerSigns) {
      // Ring loop oriented so East-West carrying pole passes cleanly along X
      const ring = new THREE.Mesh(torusGeo, mat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(sx * ringX, ringY, sz * ringZ);
      ring.castShadow = true;
      ring.receiveShadow = true;
      g.add(ring);

      // Cast staple attaching ring directly into the corner leg right beside the frame
      const staple = new THREE.Mesh(stapleGeo, mat);
      staple.position.set(sx * ringX, ringY, sz * (legInsetZ + legW / 2 + 0.02));
      staple.castShadow = true;
      g.add(staple);
    }

    cubitPivot.add(g);
    registerPart("E25-039", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-040: Rings close to the frame, as holders for the poles (collar bosses + cue)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-040-frame-ring-holders";
    const { mat, sf } = makeCastGoldMat(-0.1, 0.1, 0.20);
    const bossGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.042, 0.032, 14));
    for (const [sx, sz] of cornerSigns) {
      const boss = new THREE.Mesh(bossGeo, mat);
      boss.rotation.x = Math.PI / 2;
      boss.position.set(sx * ringX, ringY, sz * (legInsetZ + legW / 2 + 0.015));
      g.add(boss);
    }
    cubitPivot.add(g);
    registerPart("E25-040", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-041 (Acacia poles), E25-042 (Gold overlay on poles), E25-043 (Seated in rings)
  // ---------------------------------------------------------------------------
  const poleLen = 3.35;
  const poleRadius = 0.036;
  const polesRoot = new THREE.Group();
  polesRoot.name = "table-poles-root";
  cubitPivot.add(polesRoot);

  const polesUnseatedOffset = new THREE.Vector3(0, -ringY + poleRadius + 0.01, 0.62);
  const polesSeatedOffset = new THREE.Vector3(0, 0, 0);
  let polesAssemblyT = 0;

  // E25-041: Bare acacia poles
  {
    const g = new THREE.Group();
    g.name = "E25-041-poles-acacia";
    const { mat, sf } = makeAcaciaMat(-0.1, 0.1);
    const poleGeo = trackGeo(new THREE.CylinderGeometry(poleRadius * 0.94, poleRadius, poleLen, 16));
    poleGeo.rotateZ(Math.PI / 2);

    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(poleGeo, mat);
      p.position.set(0, ringY, sz * ringZ);
      p.castShadow = true;
      p.receiveShadow = true;
      g.add(p);
    }
    polesRoot.add(g);
    registerPart("E25-041", g, [sf]);
  }

  // E25-042: Gold overlay on poles
  let polesGoldUniforms: SacredFireUniforms | null = null;
  {
    const g = new THREE.Group();
    g.name = "E25-042-poles-gold";
    const { mat, sf } = makeSheetGoldMat(-0.1, 0.1, 0.21);
    polesGoldUniforms = sf;

    const poleGoldGeo = trackGeo(
      new THREE.CylinderGeometry(poleRadius * 0.94 + 0.004, poleRadius + 0.004, poleLen + 0.012, 18)
    );
    poleGoldGeo.rotateZ(Math.PI / 2);
    const capGeo = trackGeo(new THREE.SphereGeometry(poleRadius + 0.003, 12, 8));

    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(poleGoldGeo, mat);
      p.position.set(0, ringY, sz * ringZ);
      p.castShadow = true;
      p.receiveShadow = true;
      g.add(p);

      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(capGeo, mat);
        cap.position.set(sx * (poleLen / 2 + 0.004), ringY, sz * ringZ);
        g.add(cap);
      }
    }
    polesRoot.add(g);
    registerPart("E25-042", g, [sf]);
  }

  // E25-043: Assembly cue ("with these the table shall be carried")
  {
    const g = new THREE.Group();
    g.name = "E25-043-poles-seated-cue";
    cubitPivot.add(g);
    registerPart("E25-043", g, []);
  }

  // Tabletop resting Y (flush atop the gold overlay)
  const surfaceY = H;

  // Utensil uniforms collected so E25-048 can highlight all pure-gold utensils together
  const utensilUniforms: SacredFireUniforms[] = [];

  // ---------------------------------------------------------------------------
  // E25-044: Plates (two broad shallow pure-gold platters under the two bread piles)
  // ---------------------------------------------------------------------------
  // [R] Plain oval loaves, shaped to fit the 2 × 1-cubit table with room for the vessels.
  // Sizes below are defined on the common 18-inch cubit and scale with the chosen cubit.
  const commonCm = (cm: number): number => cm / (CUBIT_SPECS["common-18in"].meters * 100);
  const loafRX = commonCm(30) / 2;
  const loafRZ = commonCm(28) / 2;
  const loafH = commonCm(6.2);
  const plateRX = commonCm(31.6) / 2;
  const plateRZ = commonCm(29.6) / 2;
  const pileXPositions = [-0.365, 0.365] as const;
  const pileZ = -0.144;
  const plateLift = 0.016;
  const plateTopY = surfaceY + plateLift;
  {
    const g = new THREE.Group();
    g.name = "E25-044-table-plates";
    const { mat, sf } = makeCastGoldMat(0, 0.1, 0.19);
    utensilUniforms.push(sf);

    // Broad flat center supporting the loaf, with a narrow raised lip
    const plateProfile = [
      new THREE.Vector2(0.0, 0.008),
      new THREE.Vector2(0.86, 0.008),
      new THREE.Vector2(0.875, 0.000),
      new THREE.Vector2(0.91, 0.000),
      new THREE.Vector2(0.970, 0.012),
      new THREE.Vector2(1.0, 0.028),
      new THREE.Vector2(0.985, 0.032),
      new THREE.Vector2(0.965, 0.022),
      new THREE.Vector2(0.950, plateLift),
      new THREE.Vector2(0.0, plateLift)
    ];
    const plateGeo = trackGeo(new THREE.LatheGeometry(plateProfile, segs * 2));
    plateGeo.scale(plateRX, 1, plateRZ);

    for (const px of pileXPositions) {
      const plate = new THREE.Mesh(plateGeo, mat);
      plate.name = "table-plate";
      plate.position.set(px, surfaceY, pileZ);
      plate.castShadow = true;
      plate.receiveShadow = true;
      g.add(plate);
    }

    cubitPivot.add(g);
    registerPart("E25-044", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-045: Dishes for incense (two pure-gold incense cups/dishes)
  // ---------------------------------------------------------------------------
  // Incense dishes stand at the west and east ends; flagons and bowls form a row on the
  // priest-facing south edge, in front of the two bread piles.
  const incensePositions: readonly [number, number][] = [
    [-0.842, pileZ],
    [0.842, pileZ]
  ];
  {
    const g = new THREE.Group();
    g.name = "E25-045-incense-dishes";
    const { mat, sf } = makeCastGoldMat(0, 0.15, 0.18);
    utensilUniforms.push(sf);

    const dishProfile = [
      new THREE.Vector2(0.0, 0.008),
      new THREE.Vector2(0.045, 0.008),
      new THREE.Vector2(0.052, 0.0),
      new THREE.Vector2(0.060, 0.0),
      new THREE.Vector2(0.068, 0.024),
      new THREE.Vector2(0.088, 0.072),
      new THREE.Vector2(0.098, 0.092),
      new THREE.Vector2(0.090, 0.096),
      new THREE.Vector2(0.074, 0.068),
      new THREE.Vector2(0.048, 0.024),
      new THREE.Vector2(0.0, 0.022)
    ];
    const dishGeo = trackGeo(new THREE.LatheGeometry(dishProfile, segs));

    for (const [dx, dz] of incensePositions) {
      const dish = new THREE.Mesh(dishGeo, mat);
      dish.name = "table-incense-dish";
      dish.position.set(dx, surfaceY, dz);
      dish.castShadow = true;
      dish.receiveShadow = true;
      g.add(dish);
    }

    cubitPivot.add(g);
    registerPart("E25-045", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-046: Flagons (two graceful LBA pure-gold pitchers with curved handles)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-046-flagons";
    const { mat, sf } = makeCastGoldMat(0, 0.42, 0.18);
    utensilUniforms.push(sf);

    const flagonProfile = [
      new THREE.Vector2(0.0, 0.006),
      new THREE.Vector2(0.072, 0.006),
      new THREE.Vector2(0.080, 0.0),
      new THREE.Vector2(0.088, 0.014),
      new THREE.Vector2(0.076, 0.042),
      new THREE.Vector2(0.118, 0.125),
      new THREE.Vector2(0.124, 0.195),
      new THREE.Vector2(0.094, 0.255),
      new THREE.Vector2(0.056, 0.295),
      new THREE.Vector2(0.052, 0.345),
      new THREE.Vector2(0.078, 0.388),
      new THREE.Vector2(0.070, 0.394),
      new THREE.Vector2(0.044, 0.342),
      new THREE.Vector2(0.048, 0.285),
      new THREE.Vector2(0.098, 0.185),
      new THREE.Vector2(0.0, 0.025)
    ];
    const flagonGeo = trackGeo(new THREE.LatheGeometry(flagonProfile, segs));

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.068, 0.365, 0),
      new THREE.Vector3(0.145, 0.355, 0),
      new THREE.Vector3(0.168, 0.265, 0),
      new THREE.Vector3(0.142, 0.185, 0),
      new THREE.Vector3(0.115, 0.168, 0)
    ]);
    const handleGeo = trackGeo(new THREE.TubeGeometry(handleCurve, 18, 0.011, 8, false));

    const flagonSpecs: readonly { x: number; z: number; scale: number; rotY: number }[] = [
      { x: -0.30, z: 0.324, scale: 1.0, rotY: Math.PI },
      { x: 0.30, z: 0.324, scale: 1.0, rotY: 0 }
    ];

    for (const fs of flagonSpecs) {
      const fGroup = new THREE.Group();
      fGroup.name = "table-flagon";
      const body = new THREE.Mesh(flagonGeo, mat);
      body.castShadow = true;
      body.receiveShadow = true;
      const handle = new THREE.Mesh(handleGeo, mat);
      handle.castShadow = true;
      fGroup.add(body, handle);
      fGroup.position.set(fs.x, surfaceY, fs.z);
      fGroup.scale.setScalar(fs.scale);
      fGroup.rotation.y = fs.rotY;
      g.add(fGroup);
    }

    cubitPivot.add(g);
    registerPart("E25-046", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-047: Bowls for pouring drink offerings (two pure-gold libation bowls)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-047-pouring-bowls";
    const { mat, sf } = makeCastGoldMat(0, 0.18, 0.19);
    utensilUniforms.push(sf);

    const bowlProfile = [
      new THREE.Vector2(0.0, 0.006),
      new THREE.Vector2(0.056, 0.006),
      new THREE.Vector2(0.064, 0.0),
      new THREE.Vector2(0.072, 0.012),
      new THREE.Vector2(0.098, 0.048),
      new THREE.Vector2(0.126, 0.096),
      new THREE.Vector2(0.138, 0.132),
      new THREE.Vector2(0.130, 0.138),
      new THREE.Vector2(0.114, 0.095),
      new THREE.Vector2(0.082, 0.042),
      new THREE.Vector2(0.0, 0.022)
    ];
    const bowlGeo = trackGeo(new THREE.LatheGeometry(bowlProfile, segs));

    const bowlCoords: readonly [number, number, number][] = [
      [-0.745, 0.324, 0.94],
      [0.745, 0.324, 0.94]
    ];
    for (const [bx, bz, sc] of bowlCoords) {
      const bowl = new THREE.Mesh(bowlGeo, mat);
      bowl.name = "table-pouring-bowl";
      bowl.position.set(bx, surfaceY, bz);
      bowl.scale.setScalar(sc);
      bowl.castShadow = true;
      bowl.receiveShadow = true;
      g.add(bowl);
    }

    cubitPivot.add(g);
    registerPart("E25-047", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-048: Utensils made of pure gold (material confirmation cue)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-048-utensils-pure-gold-cue";
    cubitPivot.add(g);
    registerPart("E25-048", g, []);
  }

  // ---------------------------------------------------------------------------
  // E25-049: Bread of the Presence — 12 oval loaves in 2 piles of 6 (Lev 24:5–7)
  // with pale pure frankincense resting on top of each pile
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-049-bread-of-presence";

    const breadMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: breadTex.map,
        bumpMap: breadTex.bumpMap,
        bumpScale: 0.9,
        roughness: 0.86,
        metalness: 0.0
      })
    );
    const sfBread = patchSacredFireMaterial(breadMat, -0.05, 0.16);

    const frankMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf0e4c2,
        roughness: 0.52,
        metalness: 0.02
      })
    );
    const sfFrank = patchSacredFireMaterial(frankMat, -0.05, 0.05);

    // Hand-shaped oval loaf: rounded sides, gently domed crown, and a shallow underside
    // that rests closely on the crown of the loaf beneath it.
    const domeDrop = 0.10;
    const shoulder = 0.84;
    const topAt = (u: number): number => 1 - domeDrop * Math.pow(u / shoulder, 2);
    const loafProfile: THREE.Vector2[] = [];
    for (let k = 0; k <= 8; k++) {
      const u = (shoulder * k) / 8;
      loafProfile.push(new THREE.Vector2(u, topAt(u) - (1 - domeDrop)));
    }
    for (let k = 1; k < 16; k++) {
      const a = -Math.PI / 2 + (Math.PI * k) / 16;
      const mid = (1 - domeDrop) / 2;
      loafProfile.push(
        new THREE.Vector2(shoulder + (1 - shoulder) * Math.pow(Math.cos(a), 0.65), mid + mid * Math.sin(a))
      );
    }
    for (let k = 8; k >= 0; k--) {
      const u = (shoulder * k) / 8;
      loafProfile.push(new THREE.Vector2(u, topAt(u)));
    }
    const loafGeo = trackGeo(new THREE.LatheGeometry(loafProfile, quality?.tier === "low" ? 32 : 64));
    const lp = loafGeo.attributes["position"]!;
    const luv = loafGeo.attributes["uv"]!;
    const crust = new Float32Array(lp.count * 3);
    const paleCrust = new THREE.Color(0xe8c79d);
    const toastedCrust = new THREE.Color(0xc9955d);
    const crustColor = new THREE.Color();
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i);
      const y = lp.getY(i);
      const z = lp.getZ(i);
      const angle = Math.atan2(z, x);
      const handmade = 1 - 0.008 * (1 + Math.sin(3 * angle + 0.7)) - 0.004 * (1 + Math.cos(5 * angle));
      lp.setXYZ(i, x * loafRX * handmade, y * loafH, z * loafRZ * handmade);
      luv.setXY(i, 0.5 + x * 0.48, 0.5 + z * 0.48);
      const toast = THREE.MathUtils.smoothstep(y, 0.35, 1.0);
      crustColor.copy(paleCrust).lerp(toastedCrust, toast);
      crustColor.toArray(crust, i * 3);
    }
    loafGeo.computeBoundingBox();
    const loafBounds = loafGeo.boundingBox!;
    const loafSize = loafBounds.getSize(new THREE.Vector3());
    loafGeo.scale((loafRX * 2) / loafSize.x, 1, (loafRZ * 2) / loafSize.z);
    loafGeo.setAttribute("color", new THREE.BufferAttribute(crust, 3));
    loafGeo.computeVertexNormals();
    breadMat.vertexColors = true;

    const tearGeo = trackGeo(new THREE.IcosahedronGeometry(0.018, 1));
    const rand = seededRandom(240507);
    const stackStep = loafH * (1 - domeDrop);

    for (let pileIdx = 0; pileIdx < pileXPositions.length; pileIdx++) {
      const px = pileXPositions[pileIdx]!;
      let curY = plateTopY;

      for (let i = 0; i < 6; i++) {
        const loaf = new THREE.Mesh(loafGeo, breadMat);
        loaf.name = "table-loaf-" + pileIdx + "-" + i;
        // Keep the undersides and crowns aligned; only tiny shifts give a handmade stack.
        const jitterX = (rand() - 0.5) * 0.004;
        const jitterZ = (rand() - 0.5) * 0.004;
        loaf.rotation.y = (rand() - 0.5) * 0.05;
        loaf.position.set(px + jitterX, curY, pileZ + jitterZ);
        loaf.castShadow = true;
        loaf.receiveShadow = true;
        g.add(loaf);
        curY += stackStep;
      }

      // Small cluster of pure pale frankincense resin tears atop each pile (Lev 24:7)
      const crownBase = curY - stackStep;
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * Math.PI * 2 + rand() * 0.4;
        const r = k === 0 ? 0 : 0.018 + rand() * 0.042;
        const tear = new THREE.Mesh(tearGeo, frankMat);
        const tearY = 0.55 + rand() * 0.45;
        tear.scale.set(0.75 + rand() * 0.55, tearY, 0.75 + rand() * 0.55);
        const u = Math.hypot((Math.cos(a) * r) / loafRX, (Math.sin(a) * r) / loafRZ);
        tear.position.set(
          px + Math.cos(a) * r,
          crownBase + loafH * topAt(u) + 0.018 * tearY * 0.65 + (k === 0 ? 0.008 : 0),
          pileZ + Math.sin(a) * r
        );
        tear.rotation.set(rand() * 3, rand() * 3, rand() * 3);
        tear.castShadow = true;
        g.add(tear);
      }
    }

    // Also place a pinch of frankincense inside the two incense dishes
    for (const [dx, dz] of incensePositions) {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const r = k === 0 ? 0 : 0.018 + rand() * 0.024;
        const tear = new THREE.Mesh(tearGeo, frankMat);
        tear.scale.setScalar(0.68 + rand() * 0.35);
        tear.position.set(dx + Math.cos(a) * r, surfaceY + 0.036 + (k < 2 ? 0.008 : 0), dz + Math.sin(a) * r);
        g.add(tear);
      }
    }

    cubitPivot.add(g);
    registerPart("E25-049", g, [sfBread, sfFrank]);
  }

  let currentRevealed: ReadonlySet<string> = new Set();
  let activeId: string | null = null;
  let hoveredId: string | null = null;
  let highlightAllFlag = false;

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
      cubitPivot.scale.setScalar(CUBIT_SPECS[standard].meters);
      const z = holyPlaceFurnitureZ("table", standard);
      root.position.set(root.position.x, sampleGroundY(root.position.x, z), z);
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
    },

    update(dtSec: number, elapsedSec: number): void {
      const basePart = parts.get("E25-034");
      const shadowTarget = basePart && basePart.targetReveal > 0 ? 0.68 : 0.0;
      contactShadowMat.opacity = THREE.MathUtils.lerp(
        contactShadowMat.opacity,
        shadowTarget,
        Math.min(1, dtSec * 4)
      );

      for (const [id, part] of parts.entries()) {
        const speed = part.targetReveal > part.revealProgress ? 0.85 : 1.8;
        if (part.revealProgress < part.targetReveal) {
          part.revealProgress = Math.min(part.targetReveal, part.revealProgress + dtSec * speed);
        } else if (part.revealProgress > part.targetReveal) {
          part.revealProgress = Math.max(part.targetReveal, part.revealProgress - dtSec * speed);
        }

        part.group.visible = part.revealProgress > 0.005;

        const isDirectlyFocused = id === activeId || id === hoveredId;
        const hiTarget = isDirectlyFocused ? 1.0 : highlightAllFlag && part.revealProgress > 0.5 ? 0.35 : 0.0;

        for (const sf of part.uniforms) {
          sf.uReveal.value = part.revealProgress;
          sf.uTime.value = elapsedSec;
          sf.uHighlight.value = THREE.MathUtils.lerp(sf.uHighlight.value, hiTarget, Math.min(1, dtSec * 8));
        }
      }

      // Cue highlights for text-emphasis items
      if (activeId === "E25-040") {
        const pulse = 0.68 + 0.24 * Math.sin(elapsedSec * 4.2);
        if (ringsUniforms) ringsUniforms.uHighlight.value = pulse;
        if (rimUniforms) rimUniforms.uHighlight.value = pulse * 0.65;
      }
      if (activeId === "E25-043" && polesGoldUniforms) {
        polesGoldUniforms.uHighlight.value = 0.72 + 0.22 * Math.sin(elapsedSec * 4.2);
      }
      if (activeId === "E25-048") {
        const pulse = 0.72 + 0.24 * Math.sin(elapsedSec * 4.5);
        for (const sf of utensilUniforms) {
          sf.uHighlight.value = pulse;
        }
      }

      // Smoothly slide poles into the four corner rings once E25-043 is revealed
      const polesTarget = currentRevealed.has("E25-043") ? 1 : 0;
      polesAssemblyT = THREE.MathUtils.lerp(polesAssemblyT, polesTarget, Math.min(1, dtSec * 3.8));
      if (Math.abs(polesAssemblyT - polesTarget) < 0.004) polesAssemblyT = polesTarget;
      polesRoot.position.lerpVectors(polesUnseatedOffset, polesSeatedOffset, polesAssemblyT);
    },

    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      goldTex.dispose();
      acaciaTex.dispose();
      breadTex.dispose();
      shadowTex.dispose();
    }
  };
}
