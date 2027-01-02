import * as THREE from "three";
import { patchSacredFireMaterial, type SacredFireUniforms } from "../../engine/sacredFireReveal.ts";
import type { QualityProfile } from "../../engine/types.ts";
import { CUBIT_SPECS, TABERNACLE_ZONES, holyPlaceFurnitureZ, type CubitStandard } from "./cubitConfig.ts";
import {
  createContactShadowTexture,
  createFlameGlowTexture,
  createHammeredGoldTextures
} from "./tabernacleMaterials.ts";

export interface LampstandController {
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

export const LAMPSTAND_ITEM_IDS = new Set<string>([
  "E25-050", "E25-051", "E25-052", "E25-053", "E25-054", "E25-055",
  "E25-056", "E25-057", "E25-058", "E25-059", "E25-060", "E25-061",
  "E25-062", "E25-063"
]);

const LAMPSTAND_ORIENTATION_ITEM_ID = "E25-061";
/** Change this single ID to E27-036 to light the lamps at 27:20–21 instead; Aaron is deciding. */
export const LAMPSTAND_FLAMES_ITEM_ID: string = "E25-061";

export const LAMPSTAND_COUNTS = {
  branches: 6,
  branchCupsEast: 9,
  branchCupsWest: 9,
  stemCups: 4,
  junctionCalyxes: 3,
  totalCups: 22,
  totalFlowers: 22,
  totalCalyxes: 25,
  lamps: 7
} as const;

function tagHierarchy(root: THREE.Object3D, itemId: string): void {
  root.traverse((obj) => {
    obj.userData["itemId"] = itemId;
  });
}

/**
 * Builds a tapered circular tube along a 3D curve so branches swell seamlessly
 * out of the central stem and taper gracefully toward each oil lamp.
 */
function createTaperedTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radialSegments: number,
  radiusStart: number,
  radiusEnd: number
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    // Smoothly taper radius with a slight flare right at the stem root (t < 0.08)
    const rootFlare = t < 0.08 ? (1 - t / 0.08) * 0.012 : 0;
    const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, t) + rootFlare;
    const normal = frames.normals[i]!;
    const binormal = frames.binormals[i]!;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      N.set(
        cos * normal.x + sin * binormal.x,
        cos * normal.y + sin * binormal.y,
        cos * normal.z + sin * binormal.z
      ).normalize();

      v.copy(P).addScaledVector(N, radius);
      positions.push(v.x, v.y, v.z);
      normals.push(N.x, N.y, N.z);
      uvs.push(u, t * 4);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Adds subtle botanical fluting (lobes) radially to a LatheGeometry so calyxes and
 * almond-blossom cups catch rich sculpted highlights.
 */
function applyBotanicalFluting(geo: THREE.BufferGeometry, lobes: number, amplitude: number): THREE.BufferGeometry {
  const pos = geo.attributes["position"]!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.002) {
      const angle = Math.atan2(z, x);
      const scale = 1 + amplitude * Math.cos(angle * lobes);
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a Late Bronze Age pinched-spout oil-lamp saucer geometry with its wick nozzle
 * pointing along -Z (North, toward the center of the Holy Place and Table of Bread).
 */
function createPinchedOilLampGeometry(radialSegments: number): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.042, 0.0),
    new THREE.Vector2(0.064, 0.012),
    new THREE.Vector2(0.088, 0.036),
    new THREE.Vector2(0.098, 0.062),
    new THREE.Vector2(0.091, 0.068),
    new THREE.Vector2(0.076, 0.040),
    new THREE.Vector2(0.046, 0.018),
    new THREE.Vector2(0.0, 0.016)
  ];
  const geo = new THREE.LatheGeometry(profile, radialSegments);
  const pos = geo.attributes["position"]!;

  // Pinch the -Z rim forward into an authentic LBA oil-lamp wick spout
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.01 && y > 0.014) {
      const angle = Math.atan2(x, -z); // 0 along -Z (North)
      const spoutWeight = Math.exp(-(angle * angle) / 0.16) * THREE.MathUtils.clamp((y - 0.014) / 0.052, 0, 1);
      // Pull spout forward in -Z and narrow it slightly into a channel
      const newZ = z - spoutWeight * 0.048;
      const newX = x * (1 - spoutWeight * 0.34);
      const newY = y - spoutWeight * 0.008;
      pos.setXYZ(i, newX, newY, newZ);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the Golden Lampstand (Menorah, Exodus 25:31–40) in cubit-local units:
 * - Placed on the south side of the Holy Place (TABERNACLE_ZONES.goldenLampstand, 3 cubits south of the centerline),
 *   opposite the Table of Bread, with its 6 branches spread East–West (along X) and all 7 lamps
 *   facing North (-Z) to illuminate the space in front of it (Exod 25:37; 26:35).
 * - Reconstructed height ≈ 3.0 cubits (~1.37 m common / ~1.57 m royal [R]), total weight 1 talent (~34 kg [T]).
 * - Exact botanical counts: 6 branches (3 east, 3 west), 18 branch cups/calyxes/flowers (9+9),
 *   4 central stem cups/calyxes/flowers, 3 branch-pair junction calyxes (22 cups, 22 flowers, 25 calyxes),
 *   7 oil lamps with animated warm flames + real-time point lighting, and pure gold tongs & trays.
 */
export function createGoldenLampstand(
  sampleGroundY: (x: number, z: number) => number,
  initialCubit: CubitStandard = "common-18in",
  quality?: QualityProfile
): LampstandController {
  const root = new THREE.Group();
  root.name = "golden-lampstand-root";

  const [lx, , lz] = TABERNACLE_ZONES.goldenLampstand;
  const ly = sampleGroundY(lx, lz);
  root.position.set(lx, ly, lz);

  const cubitPivot = new THREE.Group();
  cubitPivot.name = "lampstand-cubit-pivot";
  cubitPivot.scale.setScalar(CUBIT_SPECS[initialCubit].meters);
  root.add(cubitPivot);

  const isLow = quality?.tier === "low";
  const radialSegs = isLow ? 14 : 24;
  const branchTubularSegs = isLow ? 18 : 28;
  const branchRadialSegs = isLow ? 8 : 12;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const goldTex = createHammeredGoldTextures(253140);
  const shadowTex = createContactShadowTexture();
  const flameGlowTex = createFlameGlowTexture();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  function makeHammeredGoldMat(minY: number, maxY: number, normalStr = 0.28, roughness = 0.21): {
    mat: THREE.MeshStandardMaterial;
    sf: SacredFireUniforms;
  } {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf6c74e,
        metalness: 1.0,
        roughness,
        normalMap: goldTex.normalMap,
        normalScale: new THREE.Vector2(normalStr, normalStr),
        roughnessMap: goldTex.roughnessMap,
        envMapIntensity: 1.25
      })
    );
    const sf = patchSacredFireMaterial(mat, minY, maxY);
    return { mat, sf };
  }

  const parts = new Map<string, TrackedPart>();
  const bodyUniforms: SacredFireUniforms[] = [];
  const allGoldUniforms: SacredFireUniforms[] = [];

  const registerPart = (
    itemId: string,
    group: THREE.Group,
    uniforms: SacredFireUniforms[],
    isBody = true
  ): void => {
    tagHierarchy(group, itemId);
    group.visible = false;
    parts.set(itemId, {
      itemId,
      group,
      uniforms,
      revealProgress: 0,
      targetReveal: 0
    });
    if (isBody) bodyUniforms.push(...uniforms);
    allGoldUniforms.push(...uniforms);
  };

  // Soft ground contact shadow
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    })
  );
  const contactShadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.45, 1.45)), contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.006, 0);
  contactShadow.renderOrder = 1;
  cubitPivot.add(contactShadow);

  // Key vertical coordinates in cubits (total height to lamp rim ≈ 2.94 cubits ≈ 1.34 m common)
  const lampY = 2.86;
  const branchSpecs = [
    { junctionY: 1.08, outerX: 1.06, ctrlX: 0.78, ctrlY: 1.28 },
    { junctionY: 1.54, outerX: 0.72, ctrlX: 0.56, ctrlY: 1.72 },
    { junctionY: 2.00, outerX: 0.38, ctrlX: 0.31, ctrlY: 2.16 }
  ] as const;

  const eastCurves: THREE.CatmullRomCurve3[] = [];
  const westCurves: THREE.CatmullRomCurve3[] = [];

  for (const spec of branchSpecs) {
    const makeCurve = (sign: 1 | -1): THREE.CatmullRomCurve3 =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, spec.junctionY, 0),
        new THREE.Vector3(sign * spec.ctrlX * 0.58, spec.junctionY + 0.06, 0),
        new THREE.Vector3(sign * spec.outerX * 0.94, spec.ctrlY + 0.42, 0),
        new THREE.Vector3(sign * spec.outerX, (spec.ctrlY + lampY) * 0.56, 0),
        new THREE.Vector3(sign * spec.outerX, lampY, 0)
      ]);
    eastCurves.push(makeCurve(1));
    westCurves.push(makeCurve(-1));
  }

  // Shared sculpted Almond-Blossom Cup + Calyx + 5-Petal Flower geometries
  const calyxGeo = trackGeo(
    applyBotanicalFluting(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.032, -0.055),
          new THREE.Vector2(0.052, -0.038),
          new THREE.Vector2(0.064, -0.008),
          new THREE.Vector2(0.060, 0.022),
          new THREE.Vector2(0.042, 0.042),
          new THREE.Vector2(0.034, 0.048)
        ],
        isLow ? 12 : 18
      ),
      6,
      0.08
    )
  );

  const cupGeo = trackGeo(
    applyBotanicalFluting(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.034, 0.044),
          new THREE.Vector2(0.046, 0.068),
          new THREE.Vector2(0.060, 0.105),
          new THREE.Vector2(0.068, 0.132),
          new THREE.Vector2(0.062, 0.138),
          new THREE.Vector2(0.048, 0.118),
          new THREE.Vector2(0.032, 0.060)
        ],
        isLow ? 12 : 18
      ),
      5,
      0.07
    )
  );

  // Single curved almond-blossom petal (repeated 5x around the top of each cup)
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, 0);
  petalShape.quadraticCurveTo(0.024, 0.022, 0.018, 0.056);
  petalShape.quadraticCurveTo(0.0, 0.076, 0.0, 0.078);
  petalShape.quadraticCurveTo(0.0, 0.076, -0.018, 0.056);
  petalShape.quadraticCurveTo(-0.024, 0.022, 0, 0);

  const petalGeo = trackGeo(
    new THREE.ExtrudeGeometry(petalShape, {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
      curveSegments: isLow ? 4 : 7
    })
  );
  // Gently curl petal outward along its length
  {
    const pPos = petalGeo.attributes["position"]!;
    for (let i = 0; i < pPos.count; i++) {
      const py = pPos.getY(i);
      const pz = pPos.getZ(i);
      const curl = py * py * 4.8;
      pPos.setZ(i, pz + curl);
    }
    pPos.needsUpdate = true;
    petalGeo.computeVertexNormals();
  }

  function createAlmondBlossomUnit(mat: THREE.Material, scale = 1.0): THREE.Group {
    const unit = new THREE.Group();
    const calyx = new THREE.Mesh(calyxGeo, mat);
    calyx.castShadow = true;
    calyx.receiveShadow = true;
    unit.add(calyx);

    const cup = new THREE.Mesh(cupGeo, mat);
    cup.castShadow = true;
    cup.receiveShadow = true;
    unit.add(cup);

    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const petalPivot = new THREE.Group();
      petalPivot.rotation.y = a;
      const petal = new THREE.Mesh(petalGeo, mat);
      petal.position.set(0, 0.124, 0.052);
      petal.rotation.x = 0.42;
      petal.castShadow = true;
      petalPivot.add(petal);
      unit.add(petalPivot);
    }

    unit.scale.setScalar(scale);
    return unit;
  }

  // ---------------------------------------------------------------------------
  // E25-050: Lampstand of pure gold, hammered work (lower hammered foot ring)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-050-lampstand-hammered-plinth";
    const { mat, sf } = makeHammeredGoldMat(0, 0.1, 0.30, 0.21);

    const footRing = new THREE.Mesh(
      trackGeo(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.0, 0.0),
            new THREE.Vector2(0.39, 0.0),
            new THREE.Vector2(0.395, 0.022),
            new THREE.Vector2(0.365, 0.045),
            new THREE.Vector2(0.33, 0.052),
            new THREE.Vector2(0.0, 0.052)
          ],
          radialSegs
        )
      ),
      mat
    );
    footRing.castShadow = true;
    footRing.receiveShadow = true;
    g.add(footRing);

    cubitPivot.add(g);
    registerPart("E25-050", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-051: Lampstand base (yarek — flared conical-bell hammered pedestal with 3 foot-lobes [R])
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-051-lampstand-base";
    const { mat, sf } = makeHammeredGoldMat(0, 0.60, 0.30, 0.21);

    const baseGeo = trackGeo(
      applyBotanicalFluting(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.365, 0.040),
            new THREE.Vector2(0.345, 0.088),
            new THREE.Vector2(0.275, 0.165),
            new THREE.Vector2(0.185, 0.265),
            new THREE.Vector2(0.125, 0.375),
            new THREE.Vector2(0.095, 0.455),
            new THREE.Vector2(0.080, 0.500),
            new THREE.Vector2(0.070, 0.545),
            new THREE.Vector2(0.068, 0.565)
          ],
          radialSegs
        ),
        6,
        0.035
      )
    );
    const baseMesh = new THREE.Mesh(baseGeo, mat);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    g.add(baseMesh);

    // Three subtle hammered foot-scroll buttresses at 120° intervals grounded cleanly on y=0
    const footCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.13, 0.32, 0),
      new THREE.Vector3(0.26, 0.17, 0),
      new THREE.Vector3(0.36, 0.06, 0),
      new THREE.Vector3(0.41, 0.025, 0)
    ]);
    const footGeo = trackGeo(createTaperedTubeGeometry(footCurve, 12, isLow ? 8 : 10, 0.034, 0.026));
    for (let k = 0; k < 3; k++) {
      const foot = new THREE.Mesh(footGeo, mat);
      foot.rotation.y = (k / 3) * Math.PI * 2 + Math.PI / 6;
      foot.castShadow = true;
      foot.receiveShadow = true;
      g.add(foot);
    }

    cubitPivot.add(g);
    registerPart("E25-051", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-052: Central stem (qaneh)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-052-lampstand-stem";
    const { mat, sf } = makeHammeredGoldMat(0.5, 2.9, 0.28, 0.20);

    const stemGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.068, 0.54),
          new THREE.Vector2(0.062, 0.90),
          new THREE.Vector2(0.058, 1.45),
          new THREE.Vector2(0.053, 2.05),
          new THREE.Vector2(0.048, 2.65),
          new THREE.Vector2(0.046, 2.82),
          new THREE.Vector2(0.046, lampY),
          new THREE.Vector2(0.0, lampY)
        ],
        radialSegs
      )
    );
    const stem = new THREE.Mesh(stemGeo, mat);
    stem.castShadow = true;
    stem.receiveShadow = true;
    g.add(stem);

    cubitPivot.add(g);
    registerPart("E25-052", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-053: Cups, calyxes and flowers of one piece (introductory highlight cue only)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-053-floral-work-intro";
    cubitPivot.add(g);
    registerPart("E25-053", g, [], false);
  }

  // ---------------------------------------------------------------------------
  // E25-054: Six branches, three out of each side
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-054-six-branches";
    const { mat, sf } = makeHammeredGoldMat(1.0, 2.9, 0.26, 0.20);

    for (const curve of [...eastCurves, ...westCurves]) {
      const geo = trackGeo(createTaperedTubeGeometry(curve, branchTubularSegs, branchRadialSegs, 0.046, 0.032));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }

    cubitPivot.add(g);
    registerPart("E25-054", g, [sf]);
  }

  // Helper to orient an almond-blossom unit tangent to a branch curve at parameter t
  const upVec = new THREE.Vector3(0, 1, 0);
  function addBranchBlossoms(
    curves: readonly THREE.CatmullRomCurve3[],
    mat: THREE.Material,
    parent: THREE.Group
  ): void {
    const tPositions = [0.28, 0.58, 0.85] as const;
    for (const curve of curves) {
      for (const t of tPositions) {
        const pt = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t).normalize();
        const unit = createAlmondBlossomUnit(mat, 0.86);
        unit.position.copy(pt);
        unit.quaternion.setFromUnitVectors(upVec, tangent);
        parent.add(unit);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // E25-055: Three almond-blossom cups (calyx + cup + flower) on each East branch (9 total)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-055-east-branch-cups";
    const { mat, sf } = makeHammeredGoldMat(-0.1, 0.25, 0.26, 0.19);
    addBranchBlossoms(eastCurves, mat, g);
    cubitPivot.add(g);
    registerPart("E25-055", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-056: Three almond-blossom cups (calyx + cup + flower) on each West branch (9 total)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-056-west-branch-cups";
    const { mat, sf } = makeHammeredGoldMat(-0.1, 0.25, 0.26, 0.19);
    addBranchBlossoms(westCurves, mat, g);
    cubitPivot.add(g);
    registerPart("E25-056", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-057: Four almond-blossom cups (calyx + cup + flower) on the central stem
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-057-central-stem-cups";
    const { mat, sf } = makeHammeredGoldMat(-0.1, 0.25, 0.26, 0.19);
    const stemCupHeights = [0.76, 1.30, 1.76, 2.38] as const;
    for (const cy of stemCupHeights) {
      const unit = createAlmondBlossomUnit(mat, 1.04);
      unit.position.set(0, cy, 0);
      g.add(unit);
    }
    cubitPivot.add(g);
    registerPart("E25-057", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-058: Three calyxes, one under each pair of the six branches
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-058-branch-junction-calyxes";
    const { mat, sf } = makeHammeredGoldMat(-0.1, 0.12, 0.28, 0.19);
    const junctionCalyxGeo = trackGeo(
      applyBotanicalFluting(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.056, -0.072),
            new THREE.Vector2(0.088, -0.048),
            new THREE.Vector2(0.104, -0.008),
            new THREE.Vector2(0.098, 0.028),
            new THREE.Vector2(0.070, 0.055)
          ],
          radialSegs
        ),
        8,
        0.07
      )
    );
    for (const spec of branchSpecs) {
      const c = new THREE.Mesh(junctionCalyxGeo, mat);
      c.position.set(0, spec.junctionY - 0.032, 0);
      c.castShadow = true;
      c.receiveShadow = true;
      g.add(c);
    }
    cubitPivot.add(g);
    registerPart("E25-058", g, [sf]);
  }

  // ---------------------------------------------------------------------------
  // E25-059: One piece of hammered pure gold (seamless fabrication cue)
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-059-one-piece-cue";
    cubitPivot.add(g);
    registerPart("E25-059", g, [], false);
  }

  // ---------------------------------------------------------------------------
  // E25-060: Seven LBA pinched-spout pure-gold oil lamps facing North (-Z)
  // ---------------------------------------------------------------------------
  const lampXPositions = [-1.06, -0.72, -0.38, 0.0, 0.38, 0.72, 1.06] as const;
  {
    const g = new THREE.Group();
    g.name = "E25-060-seven-lamps";
    const { mat, sf } = makeHammeredGoldMat(0, 0.12, 0.24, 0.18);

    const lampGeo = trackGeo(createPinchedOilLampGeometry(radialSegs));
    const oilMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c4110,
        roughness: 0.14,
        metalness: 0.08
      })
    );
    const sfOil = patchSacredFireMaterial(oilMat, -0.02, 0.04);
    const oilGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.056, 0.012, 16));

    const wickMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x261d14,
        roughness: 0.92,
        metalness: 0
      })
    );
    const wickGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.008, 0.045, 6));

    for (const x of lampXPositions) {
      const lampHolder = new THREE.Group();
      lampHolder.position.set(x, lampY, 0);

      // The lamp rests directly on the top of its branch or the central stem
      const bowl = new THREE.Mesh(lampGeo, mat);
      bowl.castShadow = true;
      bowl.receiveShadow = true;
      lampHolder.add(bowl);

      const oil = new THREE.Mesh(oilGeo, oilMat);
      oil.position.set(0, 0.028, -0.005);
      lampHolder.add(oil);

      const wick = new THREE.Mesh(wickGeo, wickMat);
      wick.position.set(0, 0.054, -0.098);
      wick.rotation.x = -0.35;
      lampHolder.add(wick);

      g.add(lampHolder);
    }

    cubitPivot.add(g);
    registerPart("E25-060", g, [sf, sfOil]);
  }

  // ---------------------------------------------------------------------------
  // LAMPSTAND_FLAMES_ITEM_ID: Lamps set up to give light on the space in front (-Z) — 7 animated flames + point lights
  // ---------------------------------------------------------------------------
  interface FlameEntry {
    readonly group: THREE.Group;
    readonly haloMat: THREE.SpriteMaterial;
    readonly phase: number;
  }
  const flames: FlameEntry[] = [];
  const lampLights: THREE.PointLight[] = [];

  {
    const g = new THREE.Group();
    g.name = LAMPSTAND_FLAMES_ITEM_ID + "-lit-lamps-forward-light";

    const outerFlameGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.024, 0.024),
          new THREE.Vector2(0.026, 0.056),
          new THREE.Vector2(0.015, 0.105),
          new THREE.Vector2(0.0, 0.152)
        ],
        10
      )
    );
    const innerFlameGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.006),
          new THREE.Vector2(0.013, 0.028),
          new THREE.Vector2(0.011, 0.062),
          new THREE.Vector2(0.0, 0.094)
        ],
        8
      )
    );

    const outerFlameMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffa634,
        transparent: true,
        opacity: 0.90,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    const innerFlameMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfff8d8,
        transparent: true,
        opacity: 0.98,
        depthWrite: false
      })
    );

    for (let i = 0; i < lampXPositions.length; i++) {
      const x = lampXPositions[i]!;
      const fGroup = new THREE.Group();
      fGroup.position.set(x, lampY + 0.064, -0.108);

      const outer = new THREE.Mesh(outerFlameGeo, outerFlameMat);
      const inner = new THREE.Mesh(innerFlameGeo, innerFlameMat);
      fGroup.add(outer, inner);

      const haloMat = trackMat(
        new THREE.SpriteMaterial({
          map: flameGlowTex,
          color: 0xffc660,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(0, 0.062, 0);
      halo.scale.set(0.32, 0.36, 1);
      fGroup.add(halo);

      g.add(fGroup);
      flames.push({ group: fGroup, haloMat, phase: i * 1.37 + 0.4 });
    }

    // Mobile-friendly warm real-time lights positioned forward (-Z) to illuminate the space in front
    const lightXCoords = isLow ? [0.0] : [-0.54, 0.54];
    for (const lxLocal of lightXCoords) {
      const pt = new THREE.PointLight(0xffbe62, 0, 7.5, 1.7);
      pt.position.set(lxLocal, lampY + 0.22, -0.34);
      g.add(pt);
      lampLights.push(pt);
    }

    cubitPivot.add(g);
    registerPart(LAMPSTAND_FLAMES_ITEM_ID, g, [], false);
    if (LAMPSTAND_FLAMES_ITEM_ID !== LAMPSTAND_ORIENTATION_ITEM_ID) {
      const cue = new THREE.Group();
      cue.name = LAMPSTAND_ORIENTATION_ITEM_ID + "-forward-lamps-cue";
      cubitPivot.add(cue);
      registerPart(LAMPSTAND_ORIENTATION_ITEM_ID, cue, [], false);
    }
  }

  // ---------------------------------------------------------------------------
  // E25-062: Pure gold tongs and their trays beside the lampstand base
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-062-tongs-and-trays";
    const { mat, sf } = makeHammeredGoldMat(0, 0.14, 0.22, 0.19);

    const utensilBase = new THREE.Group();
    utensilBase.position.set(0.68, 0.0, -0.22);

    // Two shallow flanged pure-gold snuff trays (LatheGeometry wide dish)
    const trayGeo = trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.006),
          new THREE.Vector2(0.14, 0.006),
          new THREE.Vector2(0.155, 0.0),
          new THREE.Vector2(0.168, 0.0),
          new THREE.Vector2(0.185, 0.022),
          new THREE.Vector2(0.195, 0.036),
          new THREE.Vector2(0.185, 0.040),
          new THREE.Vector2(0.155, 0.018),
          new THREE.Vector2(0.0, 0.016)
        ],
        radialSegs
      )
    );

    const tray1 = new THREE.Mesh(trayGeo, mat);
    tray1.scale.set(1.15, 1.0, 0.82);
    tray1.castShadow = true;
    tray1.receiveShadow = true;
    utensilBase.add(tray1);

    const tray2 = new THREE.Mesh(trayGeo, mat);
    tray2.position.set(-0.08, 0, 0.34);
    tray2.rotation.y = 0.35;
    tray2.scale.set(0.95, 1.0, 0.78);
    tray2.castShadow = true;
    tray2.receiveShadow = true;
    utensilBase.add(tray2);

    // Pure-gold spring-bow wick tongs resting neatly across tray 1
    const tongsCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, 0.028, 0.042),
      new THREE.Vector3(-0.02, 0.032, 0.034),
      new THREE.Vector3(0.15, 0.030, 0.024),
      new THREE.Vector3(0.20, 0.032, 0.0),
      new THREE.Vector3(0.15, 0.030, -0.024),
      new THREE.Vector3(-0.02, 0.032, -0.034),
      new THREE.Vector3(-0.18, 0.028, -0.042)
    ]);
    const tongsGeo = trackGeo(new THREE.TubeGeometry(tongsCurve, 24, 0.0085, 8, false));
    const tongs = new THREE.Mesh(tongsGeo, mat);
    tongs.position.set(0.01, 0.016, 0.0);
    tongs.rotation.y = -0.32;
    tongs.castShadow = true;
    utensilBase.add(tongs);

    // Flattened gripping pincer tips at the ends of the tongs
    const tipGeo = trackGeo(new THREE.BoxGeometry(0.034, 0.005, 0.022));
    for (const sz of [-1, 1]) {
      const tip = new THREE.Mesh(tipGeo, mat);
      tip.position.set(-0.18, 0.028, sz * 0.042);
      tongs.add(tip);
    }

    g.add(utensilBase);
    cubitPivot.add(g);
    registerPart("E25-062", g, [sf], false);
  }

  // ---------------------------------------------------------------------------
  // E25-063: Talent of pure gold (~75 lb / 34 kg) weight cue
  // ---------------------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = "E25-063-talent-of-gold-cue";
    cubitPivot.add(g);
    registerPart("E25-063", g, [], false);
  }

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
      const z = holyPlaceFurnitureZ("lampstand", standard);
      root.position.set(root.position.x, sampleGroundY(root.position.x, z), z);
    },

    syncState({ revealedIds, activeItemId, hoveredItemId, highlightAll, newlyRevealedId }): void {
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
      const basePart = parts.get("E25-050");
      const shadowTarget = basePart && basePart.targetReveal > 0 ? 0.65 : 0.0;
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

      // Cue highlights for E25-059 (one piece) and E25-063 (talent of pure gold)
      if (activeId === "E25-053" || activeId === "E25-059") {
        const pulse = 0.65 + 0.25 * Math.sin(elapsedSec * 4.0);
        for (const sf of bodyUniforms) sf.uHighlight.value = pulse;
      } else if (activeId === LAMPSTAND_ORIENTATION_ITEM_ID && LAMPSTAND_FLAMES_ITEM_ID !== activeId) {
        const pulse = 0.65 + 0.25 * Math.sin(elapsedSec * 4.0);
        for (const sf of parts.get("E25-060")?.uniforms ?? []) sf.uHighlight.value = pulse;
      } else if (activeId === "E25-063") {
        const pulse = 0.65 + 0.25 * Math.sin(elapsedSec * 3.8);
        for (const sf of allGoldUniforms) sf.uHighlight.value = pulse;
      }

      // Animated subtle oil-lamp flame flicker + warm real-time lighting
      const litPart = parts.get(LAMPSTAND_FLAMES_ITEM_ID);
      const litLevel = litPart ? litPart.revealProgress : 0;

      for (const f of flames) {
        const flicker =
          0.92 +
          0.06 * Math.sin(elapsedSec * 7.8 + f.phase) +
          0.04 * Math.sin(elapsedSec * 14.3 + f.phase * 1.9);
        const swayX = 0.04 * Math.sin(elapsedSec * 5.2 + f.phase);
        const s = litLevel * flicker;
        f.group.scale.set(s * 0.96, s * 1.04, s * 0.96);
        f.group.rotation.z = swayX;
        f.haloMat.opacity = litLevel * (0.68 + 0.14 * flicker);
      }

      const lightFlicker = 0.93 + 0.05 * Math.sin(elapsedSec * 8.4) + 0.02 * Math.sin(elapsedSec * 16.1);
      const baseIntensity = isLow ? 4.4 : 2.9;
      for (const pt of lampLights) {
        pt.intensity = litLevel * baseIntensity * lightFlicker;
      }
    },

    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      goldTex.dispose();
      shadowTex.dispose();
      flameGlowTex.dispose();
    }
  };
}
