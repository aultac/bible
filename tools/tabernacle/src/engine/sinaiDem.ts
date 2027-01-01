import { fbm2D, ridgedMultifractal2D, smoothstep } from "./noise.ts";

export interface SinaiDemMeta {
  readonly source: string;
  readonly tile: string;
  readonly license: string;
  readonly size: number;
  readonly minElevationMeters: number;
  readonly maxElevationMeters: number;
  readonly worldWidthMeters: number;
  readonly worldDepthMeters: number;
  readonly centerLatLon: readonly [number, number];
  readonly landmarks: {
    readonly erRahaPlain: readonly [number, number, number, number];
    readonly rasEsSafsafeh: readonly [number, number, number, number];
    readonly jebelMusa: readonly [number, number, number, number];
  };
}

export interface SinaiDemData {
  readonly meta: SinaiDemMeta;
  readonly size: number;
  readonly heights: Float32Array;
  readonly originOffsetX: number;
  readonly originOffsetZ: number;
  readonly baseElevation: number;
  readonly sampleRawDem: (x: number, z: number) => number;
  readonly sampleHeight: (x: number, z: number) => number;
  readonly sampleDemSlope: (x: number, z: number) => number;
}

/**
 * High-frequency geological detail layered onto the real 30 m Copernicus GLO-30 DEM:
 * - Preserves the open, gently undulating Tabernacle site on the Plain of er-Raha
 * - Carves shallow dry braided wadi channels across the sandy-gravel plain
 * - Sharpens the talus-apron-to-sheer-cliff transition on Ras es-Safsafeh and surrounding Sinai peaks
 * - Adds vertical fractured granite buttresses, couloirs, stepped rock ledges, and jagged ridgelines
 */
function proceduralMicroRelief(
  x: number,
  z: number,
  demSlope: number,
  demElev: number
): number {
  // Keep the 45.72 x 22.86 m Tabernacle courtyard footprint near (0,0) flat & realistic
  const siteDist = Math.hypot(x * 0.85, z * 1.15);
  const siteMask = smoothstep(38, 115, siteDist);

  // Subtle shallow dry braided wadi channels across the er-Raha plain
  const wadiWarp = fbm2D(x * 0.0032, z * 0.0032, 2, 2.0, 0.5, 311) * 2.4;
  const wadiWave = Math.sin(x * 0.0072 - z * 0.0058 + wadiWarp);
  const wadiChannel =
    Math.pow(Math.max(0, 1 - Math.abs(wadiWave) * 3.6), 2) *
    -1.25 *
    siteMask *
    (1 - smoothstep(0.07, 0.20, demSlope));

  // Fine gravelly plain micro-undulation (shallow hummocks & desert pavement ripples)
  const plainMicro =
    fbm2D(x * 0.022, z * 0.022, 3, 2.1, 0.48, 211) * 0.38 * (0.20 + 0.80 * siteMask);

  // Steep-cliff geological sculpting:
  // 30 m satellite DEM rounds off vertical granite faces into smooth cones; restore
  // abrupt talus-to-cliff pitch, stepped granite buttresses, and vertical couloirs.
  const massifMask = smoothstep(30, 110, demElev);
  const cliffMask = smoothstep(0.11, 0.38, demSlope) * massifMask;

  // Concave talus apron at base (35..105m) pitching sharply into sheer upper buttresses (115..460m)
  const baseScreeDip =
    -14 *
    smoothstep(22, 62, demElev) *
    (1 - smoothstep(68, 140, demElev)) *
    smoothstep(0.09, 0.28, demSlope);
  const upperCliffBoost =
    58 * smoothstep(105, 320, demElev) * smoothstep(0.16, 0.44, demSlope);

  // Vertical fractured granite buttresses & couloirs (anisotropic along radial massif flanks)
  const cragBroad = ridgedMultifractal2D(x * 0.0052, z * 0.0052, 4, 2.18, 0.55, 4201);
  const cragSharp = ridgedMultifractal2D(x * 0.0155 + 11.3, z * 0.0155 - 7.1, 4, 2.12, 0.52, 5107);
  const cragFine = ridgedMultifractal2D(x * 0.036 - 4.7, z * 0.036 + 9.2, 3, 2.05, 0.5, 6311);

  // Couloir gullies carved vertically down the face of Ras es-Safsafeh (centered ~1125, 1297)
  const dxRas = x - 1125;
  const dzRas = z - 1297;
  const rasDist = Math.hypot(dxRas, dzRas);
  const rasAngle = Math.atan2(dzRas, dxRas);
  const couloirWave = Math.sin(
    rasAngle * 19 + fbm2D(x * 0.006, z * 0.006, 2, 2.0, 0.5, 7711) * 2.1
  );
  const couloirCut =
    -26 *
    Math.pow(Math.max(0, couloirWave), 2.4) *
    smoothstep(90, 220, rasDist) *
    (1 - smoothstep(540, 860, rasDist)) *
    cliffMask;

  // Stepped horizontal/tilted Precambrian granite joint ledges
  const ledgePhase = (demElev + cragBroad * 28) * 0.058;
  const ledgeStep = (Math.sin(ledgePhase * Math.PI * 2) * 0.5 + 0.5) * 9.5 * cliffMask;

  // Serrated jagged ridgeline crests near peaks
  const crestMask = smoothstep(210, 390, demElev);
  const jaggedCrest = (Math.pow(cragSharp, 1.5) * 32 + cragFine * 12) * crestMask;

  const graniteDetail =
    baseScreeDip +
    upperCliffBoost +
    couloirCut +
    ledgeStep +
    jaggedCrest +
    ((cragBroad - 0.36) * 52 + (cragSharp - 0.42) * 19 + (cragFine - 0.45) * 6.5) * cliffMask;

  return wadiChannel + plainMicro + graniteDetail;
}

function sampleBilinearGrid(
  heights: Float32Array,
  size: number,
  u: number,
  v: number
): number {
  const cx = Math.min(size - 1.001, Math.max(0, u * (size - 1)));
  const cz = Math.min(size - 1.001, Math.max(0, v * (size - 1)));
  const ix = Math.floor(cx);
  const iz = Math.floor(cz);
  const fx = cx - ix;
  const fz = cz - iz;

  const h00 = heights[iz * size + ix]!;
  const h10 = heights[iz * size + ix + 1]!;
  const h01 = heights[(iz + 1) * size + ix]!;
  const h11 = heights[(iz + 1) * size + ix + 1]!;

  const hx0 = h00 + (h10 - h00) * fx;
  const hx1 = h01 + (h11 - h01) * fx;
  return hx0 + (hx1 - hx0) * fz;
}

export function createSinaiDemSampler(meta: SinaiDemMeta, heights: Float32Array): SinaiDemData {
  const { size, worldWidthMeters, worldDepthMeters } = meta;
  const originOffsetX = meta.landmarks.erRahaPlain[0];
  const originOffsetZ = meta.landmarks.erRahaPlain[2];
  const baseElevation = meta.landmarks.erRahaPlain[3];

  function sampleRawDem(x: number, z: number): number {
    const cropX = x + originOffsetX;
    const cropZ = z + originOffsetZ;
    const u = cropX / worldWidthMeters + 0.5;
    const v = cropZ / worldDepthMeters + 0.5;
    return sampleBilinearGrid(heights, size, u, v) - baseElevation;
  }

  function sampleDemSlope(x: number, z: number): number {
    const step = 18;
    const hx = (sampleRawDem(x + step, z) - sampleRawDem(x - step, z)) / (step * 2);
    const hz = (sampleRawDem(x, z + step) - sampleRawDem(x, z - step)) / (step * 2);
    return Math.hypot(hx, hz);
  }

  function sampleHeight(x: number, z: number): number {
    const raw = sampleRawDem(x, z);
    const slope = sampleDemSlope(x, z);
    return raw + proceduralMicroRelief(x, z, slope, raw);
  }

  return {
    meta,
    size,
    heights,
    originOffsetX,
    originOffsetZ,
    baseElevation,
    sampleRawDem,
    sampleHeight,
    sampleDemSlope
  };
}

export async function loadSinaiDem(baseUrl = "./"): Promise<SinaiDemData> {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const [metaRes, imgBlob] = await Promise.all([
    fetch(`${normalizedBase}assets/terrain/sinai-dem-meta.json`),
    fetch(`${normalizedBase}assets/terrain/sinai-dem-512.png`).then((r) => {
      if (!r.ok) throw new Error(`Failed to load Sinai DEM PNG: ${r.status}`);
      return r.blob();
    })
  ]);

  if (!metaRes.ok) {
    throw new Error(`Failed to load Sinai DEM metadata: ${metaRes.status}`);
  }
  const meta = (await metaRes.json()) as SinaiDemMeta;

  const bitmap = await createImageBitmap(imgBlob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create 2D context to decode Sinai DEM.");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const count = canvas.width * canvas.height;
  const heights = new Float32Array(count);
  const range = meta.maxElevationMeters - meta.minElevationMeters;

  for (let i = 0; i < count; i++) {
    const r = rgba[i * 4]!;
    const g = rgba[i * 4 + 1]!;
    const u16 = (r << 8) | g;
    heights[i] = meta.minElevationMeters + (u16 / 65535) * range;
  }

  return createSinaiDemSampler(meta, heights);
}

/**
 * Pure analytical fallback heightfield (used in headless Node unit tests without DOM/fetch).
 */
export function sampleFallbackSinaiHeight(x: number, z: number): number {
  const siteMask = smoothstep(45, 130, Math.hypot(x * 0.8, z * 1.1));
  const plainRoll = fbm2D(x * 0.004, z * 0.004, 3, 2.0, 0.5, 101) * 1.4 * (0.15 + 0.85 * siteMask);
  const rasDist = Math.hypot((x - 1125) * 0.7, (z - 1297) * 0.7);
  const rasMask = Math.exp(-(rasDist * rasDist) / 420000);
  const ridge = ridgedMultifractal2D(x * 0.0022, z * 0.0022, 4, 2.1, 0.52, 4201);
  return plainRoll + rasMask * siteMask * (290 + 185 * ridge);
}
