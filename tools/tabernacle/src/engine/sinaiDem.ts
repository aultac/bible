import { fbm2D, ridgedMultifractal2D, smoothstep } from "./noise.ts";

export interface SinaiDemMeta {
  readonly source: string;
  readonly license: string;
  readonly size: number;
  readonly worldWidthMeters: number;
  readonly worldDepthMeters: number;
  readonly minElevationMeters: number;
  readonly maxElevationMeters: number;
  readonly landmarks: {
    readonly erRahaPlain: readonly [number, number, number, number];
    readonly rasEsSafsafeh: readonly [number, number, number, number];
    readonly jebelMusa: readonly [number, number, number, number];
    readonly stCatherine: readonly [number, number, number, number];
  };
}

export interface SinaiDemData {
  readonly meta: SinaiDemMeta;
  readonly size: number;
  readonly heights: Float32Array;
  readonly originOffsetX: number;
  readonly originOffsetZ: number;
  readonly baseElevation: number;
  readonly sampleHeight: (x: number, z: number) => number;
  readonly sampleDemSlope: (x: number, z: number) => number;
}

/**
 * Computes high-frequency fractured granite micro-relief on top of the 30 m Copernicus DEM:
 * sharp ridged granite crags, vertical erosion couloirs, and blocky Precambrian jointing on slopes,
 * while keeping the central er-Raha plain gently level with subtle shallow braided wadi traces.
 */
function proceduralMicroRelief(x: number, z: number, demSlope: number, demElev: number): number {
  // Keep central Tabernacle construction site (45.72m x 22.86m + buffer) gently natural & buildable
  const siteDist = Math.hypot(x * 0.85, z * 1.15);
  const siteMask = smoothstep(38, 115, siteDist);

  // Subtle shallow dry braided wadi channels across the er-Raha plain
  const wadiWave = Math.sin(x * 0.0065 - z * 0.0055 + fbm2D(x * 0.003, z * 0.003, 2, 2.0, 0.5, 311) * 2.2);
  const wadiChannel = Math.pow(Math.max(0, 1 - Math.abs(wadiWave) * 3.8), 2) * -1.15 * siteMask * (1 - smoothstep(0.08, 0.22, demSlope));

  // Fine gravelly plain micro-undulation
  const plainMicro = fbm2D(x * 0.018, z * 0.018, 3, 2.1, 0.48, 211) * 0.45 * (0.25 + 0.75 * siteMask);

  // High-frequency fractured granite crags & vertical couloirs on mountain slopes (>14% grade)
  const cliffMask = smoothstep(0.14, 0.48, demSlope) * smoothstep(25, 110, demElev);
  const crag1 = ridgedMultifractal2D(x * 0.0075, z * 0.0075, 4, 2.15, 0.54, 4201);
  const crag2 = ridgedMultifractal2D(x * 0.022 + 11.3, z * 0.022 - 7.1, 3, 2.1, 0.5, 5107);
  // Angular fractured ledges & steep eroded gullies
  const graniteDetail = ((crag1 - 0.38) * 34 + (crag2 - 0.42) * 11) * cliffMask;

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
  // Place world origin (0, 0, 0) at the heart of the Plain of er-Raha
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
    sampleHeight,
    sampleDemSlope
  };
}

/**
 * Loads the 16-bit RG-encoded Copernicus GLO-30 DEM PNG + metadata JSON in the browser.
 */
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
  // Ras es-Safsafeh SE massif (~1125, 1297)
  const rasDist = Math.hypot((x - 1125) * 0.7, (z - 1297) * 0.7);
  const rasMask = Math.exp(-(rasDist * rasDist) / 420000);
  const ridge = ridgedMultifractal2D(x * 0.0022, z * 0.0022, 4, 2.1, 0.52, 4201);
  return plainRoll + rasMask * siteMask * (290 + 185 * ridge);
}
