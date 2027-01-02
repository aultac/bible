import * as THREE from "three";
import { seededRandom } from "../../engine/noise.ts";

/**
 * Generates broad, irregular hand-hammered 24K gold normal + roughness maps.
 * Roughness sits in 0.18..0.30 so hammered facets catch rich environment reflections
 * without looking like chrome or flat yellow paint.
 */
export function createHammeredGoldTextures(seed = 77319): {
  readonly normalMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly dispose: () => void;
} {
  const size = 256;
  const hData = new Float32Array(size * size);
  const rand = seededRandom(seed);
  const facetCount = 290;

  for (let i = 0; i < facetCount; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 9 + rand() * 14;
    const depth = 0.24 + rand() * 0.34;
    const rCeil = Math.ceil(rad);
    for (let dy = -rCeil; dy <= rCeil; dy++) {
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        const d = Math.hypot(dx, dy) / rad;
        if (d < 1) {
          const x = (Math.floor(cx) + dx + size) % size;
          const y = (Math.floor(cy) + dy + size) % size;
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

      const h = hData[y * size + x]!;
      const rFloat = THREE.MathUtils.clamp(0.19 + h * 0.11, 0.18, 0.30);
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

/** Rich desert acacia wood grain albedo + normal maps */
export function createAcaciaWoodTextures(): {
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

/** Hearth-baked fine-flour flatbread crust texture (horizontally seamless for LatheGeometry UVs) */
export function createBakedBreadTextures(): {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly dispose: () => void;
} {
  const size = 256;
  const diffCanvas = document.createElement("canvas");
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext("2d")!;

  // Vertical baked-crust gradient along V (bottom=pale hearth floor, side=golden tan, top=rich toasted crown)
  const vGrad = ctx.createLinearGradient(0, size, 0, 0);
  vGrad.addColorStop(0.0, "#b88448");
  vGrad.addColorStop(0.28, "#d4a666");
  vGrad.addColorStop(0.62, "#c6904c");
  vGrad.addColorStop(0.86, "#ae7434");
  vGrad.addColorStop(1.0, "#c89756");
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d")!;
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, size, size);

  const rand = seededRandom(55109);
  // Tileable oven blisters and fine flour dusting (wrapped across X so seam is invisible)
  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.5 + rand() * 5.0;
    const isFlour = rand() < 0.36;
    ctx.fillStyle = isFlour ? "rgba(246, 232, 202, 0.20)" : "rgba(104, 58, 22, 0.14)";
    bCtx.fillStyle = isFlour ? "rgba(195, 195, 195, 0.24)" : "rgba(92, 92, 92, 0.24)";
    for (const ox of [-size, 0, size]) {
      ctx.beginPath();
      ctx.arc(x + ox, y, r, 0, Math.PI * 2);
      ctx.fill();
      bCtx.beginPath();
      bCtx.arc(x + ox, y, r * 0.9, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    }
  };
}

/** Soft elliptical contact shadow texture for grounding furniture on sand/gravel */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0.0, "rgba(22, 14, 8, 0.52)");
  grad.addColorStop(0.55, "rgba(28, 18, 10, 0.28)");
  grad.addColorStop(1.0, "rgba(28, 18, 10, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Warm radial glow sprite texture for oil-lamp flames */
export function createFlameGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, "rgba(255, 252, 224, 1.0)");
  grad.addColorStop(0.22, "rgba(255, 210, 112, 0.80)");
  grad.addColorStop(0.55, "rgba(255, 145, 42, 0.28)");
  grad.addColorStop(1.0, "rgba(235, 95, 15, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
