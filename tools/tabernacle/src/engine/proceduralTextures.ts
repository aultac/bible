import * as THREE from "three";
import { fbm2D, valueNoise2D } from "./noise.ts";

function buildNormalTextureFromHeight(
  size: number,
  heightFn: (u: number, v: number) => number,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number
): THREE.DataTexture {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      heights[y * size + x] = heightFn(u, v);
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heights[y * size + xm]!;
      const hR = heights[y * size + xp]!;
      const hD = heights[ym * size + x]!;
      const hU = heights[yp * size + x]!;

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((dx * invLen) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((dy * invLen) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createDesertNormalTexture(anisotropy: number): THREE.DataTexture {
  const size = 256;
  const twoPi = Math.PI * 2;
  return buildNormalTextureFromHeight(
    size,
    (u, v) => {
      const warp =
        0.26 * Math.sin(twoPi * (u * 1 + v * 2)) +
        0.15 * Math.cos(twoPi * (u * 2 - v * 1));
      const ripples = Math.sin(twoPi * (v * 6 + u * 1 + warp)) * 0.24;
      const grain =
        fbm2D(Math.cos(twoPi * u) * 4.5 + 12, Math.sin(twoPi * v) * 4.5 + 12, 4, 2.1, 0.5, 911) * 0.65 +
        valueNoise2D(Math.cos(twoPi * u) * 16 + 31, Math.sin(twoPi * v) * 16 + 31, 977) * 0.24;
      return ripples + grain;
    },
    1.55,
    52,
    52,
    anisotropy
  );
}

export function createGraniteNormalTexture(anisotropy: number): THREE.DataTexture {
  const size = 128;
  const twoPi = Math.PI * 2;
  return buildNormalTextureFromHeight(
    size,
    (u, v) => {
      const nx = Math.cos(twoPi * u) * 2.5 + 7;
      const nz = Math.sin(twoPi * v) * 2.5 + 7;
      const strata = Math.sin(twoPi * (v * 5 + fbm2D(nx, nz, 3, 2.0, 0.5, 313) * 0.6)) * 0.45;
      const fractures = Math.abs(fbm2D(nx * 2.4, nz * 2.4, 4, 2.1, 0.52, 619)) * 0.75;
      return strata - fractures;
    },
    3.2,
    2,
    2,
    anisotropy
  );
}

export function createDustSpriteTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const half = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const r = Math.hypot(dx, dy);
      const alpha = Math.max(0, 1 - r);
      const soft = alpha * alpha * (3 - 2 * alpha);

      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 236;
      data[idx + 2] = 204;
      data[idx + 3] = Math.round(soft * 255);
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}
