import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CUBIT_SPECS, HOLY_PLACE_LAYOUT, type CubitStandard } from "../projects/tabernacle/cubitConfig.ts";
import {
  createGoldenLampstand,
  LAMPSTAND_FLAMES_ITEM_ID
} from "../projects/tabernacle/lampstandBuilder.ts";
import { createTableOfBread } from "../projects/tabernacle/tableBuilder.ts";

function stubCanvas(): unknown {
  const context = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
    fillRect: () => {}
  };
  return { width: 0, height: 0, getContext: () => context };
}

function part(root: THREE.Object3D, id: string): THREE.Object3D {
  let found: THREE.Object3D | undefined;
  root.traverse((o) => {
    if (!found && o.name.startsWith(id + "-")) found = o;
  });
  if (!found) throw new Error("Missing part " + id);
  return found;
}

function bounds(o: THREE.Object3D): THREE.Box3 {
  o.updateWorldMatrix(true, true);
  return new THREE.Box3().setFromObject(o, true);
}

function volume(mesh: THREE.Mesh): number {
  const g = mesh.geometry;
  const p = g.attributes["position"]!;
  const index = g.index;
  const count = index ? index.count : p.count;
  const v = (i: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(p, index ? index.getX(i) : i);
  let sum = 0;
  for (let i = 0; i < count; i += 3) {
    sum += v(i).dot(v(i + 1).cross(v(i + 2))) / 6;
  }
  return Math.abs(sum);
}

describe("Holy Place table and lampstand", () => {
  beforeEach(() => {
    vi.stubGlobal("document", { createElement: stubCanvas });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(["common-18in", "royal-20.6in"] as CubitStandard[])(
    "leaves room between the furniture and both side walls (%s)",
    (standard) => {
      const table = createTableOfBread(() => 0);
      const lamp = createGoldenLampstand(() => 0);
      table.setCubitStandard(standard);
      lamp.setCubitStandard(standard);
      const c = CUBIT_SPECS[standard].meters;
      const wall = HOLY_PLACE_LAYOUT.wallInnerZ * c;

      expect(table.group.position.x).toBe(lamp.group.position.x);
      expect(table.group.position.z).toBeLessThan(0);
      expect(lamp.group.position.z).toBeCloseTo(-table.group.position.z, 6);

      // Poles are seated once E25-043 is revealed; measure them at their final seated position.
      const seated = new Set<string>();
      for (let n = 34; n <= 49; n++) seated.add("E25-0" + n);
      table.syncState({ revealedIds: seated, activeItemId: null, hoveredItemId: null, highlightAll: false });
      for (let n = 0; n < 100; n++) table.update(0.05, n * 0.05);

      let tableOuter = 0;
      for (let n = 34; n <= 49; n++) {
        const b = bounds(part(table.group, "E25-0" + n));
        if (!b.isEmpty()) tableOuter = Math.max(tableOuter, Math.abs(b.min.z), Math.abs(b.max.z));
      }
      let lampOuter = 0;
      for (let n = 50; n <= 63; n++) {
        lamp.group.traverse((o) => {
          if (o instanceof THREE.Mesh && String(o.userData["itemId"]) === "E25-0" + n) {
            const b = bounds(o);
            lampOuter = Math.max(lampOuter, Math.abs(b.min.z), Math.abs(b.max.z));
          }
        });
      }
      expect((wall - tableOuter) / c).toBeGreaterThan(1.3);
      expect((wall - lampOuter) / c).toBeGreaterThan(1.3);
      table.dispose();
      lamp.dispose();
    }
  );

  it("keeps the finished gold table within exactly 2 × 1 cubits, with its top at 1.5 cubits", () => {
    const table = createTableOfBread(() => 0);
    const c = CUBIT_SPECS["common-18in"].meters;
    const gold = bounds(part(table.group, "E25-035"));
    const wood = bounds(part(table.group, "E25-034"));
    const size = gold.getSize(new THREE.Vector3()).divideScalar(c);
    expect(size.x).toBeCloseTo(2, 5);
    expect(size.z).toBeCloseTo(1, 5);
    expect(size.y).toBeCloseTo(1.5, 5);
    expect(gold.min.y / c).toBeCloseTo(0, 5);
    expect(wood.min.x).toBeGreaterThan(gold.min.x);
    expect(wood.max.x).toBeLessThan(gold.max.x);
    expect(wood.min.z).toBeGreaterThan(gold.min.z);
    expect(wood.max.z).toBeLessThan(gold.max.z);
    expect(wood.max.y).toBeLessThan(gold.max.y);

    for (const id of ["E25-036", "E25-037", "E25-038"]) {
      const b = bounds(part(table.group, id));
      expect(b.min.x).toBeGreaterThanOrEqual(gold.min.x - 1e-6);
      expect(b.max.x).toBeLessThanOrEqual(gold.max.x + 1e-6);
      expect(b.min.z).toBeGreaterThanOrEqual(gold.min.z - 1e-6);
      expect(b.max.z).toBeLessThanOrEqual(gold.max.z + 1e-6);
    }
    table.dispose();
  });

  it("separates the vessels and fits two piles of six full-sized loaves on the tabletop", () => {
    const table = createTableOfBread(() => 0);
    const gold = bounds(part(table.group, "E25-035"));
    const vessels: THREE.Object3D[] = [];
    const loaves: THREE.Mesh[] = [];
    table.group.traverse((o) => {
      if (/^table-(plate|incense-dish|flagon|pouring-bowl)$/.test(o.name)) vessels.push(o);
      if (o instanceof THREE.Mesh && o.name.startsWith("table-loaf-")) loaves.push(o);
    });
    expect(vessels).toHaveLength(8);
    expect(loaves).toHaveLength(12);

    const vb = vessels.map(bounds);
    for (let i = 0; i < vb.length; i++) {
      const a = vb[i]!;
      expect(a.min.x).toBeGreaterThan(gold.min.x);
      expect(a.max.x).toBeLessThan(gold.max.x);
      expect(a.min.z).toBeGreaterThan(gold.min.z);
      expect(a.max.z).toBeLessThan(gold.max.z);
      expect(a.min.y).toBeCloseTo(gold.max.y, 5);
      for (let j = i + 1; j < vb.length; j++) {
        const b = vb[j]!;
        const overlapX = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
        const overlapZ = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
        // A shared bounding rectangle alone is not an intersection; require actual separation
        // or check the projected elliptical footprint below.
        if (overlapX > 0 && overlapZ > 0) {
          const samples = (o: THREE.Object3D): THREE.Vector2[] => {
            const out: THREE.Vector2[] = [];
            o.updateWorldMatrix(true, true);
            o.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                const p = child.geometry.attributes["position"]!;
                for (let k = 0; k < p.count; k++) {
                  const w = new THREE.Vector3().fromBufferAttribute(p, k).applyMatrix4(child.matrixWorld);
                  out.push(new THREE.Vector2(w.x, w.z));
                }
              }
            });
            return out;
          };
          // Bounding boxes of neighboring vessels may overlap at corners. Use the supporting
          // separating axes across all vertex projections to verify their footprints are distinct.
          const va = samples(vessels[i]!);
          const vOther = samples(vessels[j]!);
          let separated = false;
          for (let k = 0; k < 36 && !separated; k++) {
            const axis = new THREE.Vector2(Math.cos((k * Math.PI) / 36), Math.sin((k * Math.PI) / 36));
            let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
            for (const p of va) { const d = p.dot(axis); amin = Math.min(amin, d); amax = Math.max(amax, d); }
            for (const p of vOther) { const d = p.dot(axis); bmin = Math.min(bmin, d); bmax = Math.max(bmax, d); }
            separated = amax < bmin || bmax < amin;
          }
          expect(separated, vessels[i]!.name + " intersects " + vessels[j]!.name).toBe(true);
        }
      }
    }

    for (const loaf of loaves) {
      loaf.geometry.computeBoundingBox();
      const size = loaf.geometry.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(
        CUBIT_SPECS["common-18in"].meters * 100
      );
      expect(size.x).toBeGreaterThanOrEqual(28);
      expect(size.x).toBeLessThanOrEqual(32);
      expect(size.z).toBeGreaterThanOrEqual(28);
      expect(size.z).toBeLessThanOrEqual(32);
      expect(size.y).toBeGreaterThanOrEqual(5);
      expect(size.y).toBeLessThanOrEqual(7);
      const b = bounds(loaf);
      expect(b.min.x).toBeGreaterThan(gold.min.x);
      expect(b.max.x).toBeLessThan(gold.max.x);
      expect(b.min.z).toBeGreaterThan(gold.min.z);
      expect(b.max.z).toBeLessThan(gold.max.z);
    }
    for (let pile = 0; pile < 2; pile++) {
      const stack = loaves.filter((l) => l.name.startsWith("table-loaf-" + pile + "-"));
      expect(stack).toHaveLength(6);
      for (let i = 1; i < stack.length; i++) {
        expect(stack[i]!.position.y).toBeGreaterThan(stack[i - 1]!.position.y);
      }
    }
    const liters = volume(loaves[0]!) * Math.pow(CUBIT_SPECS["common-18in"].meters, 3) * 1000;
    expect(liters).toBeGreaterThan(3);
    expect(liters).toBeLessThan(5);

    // Bread piles must not overlap any serving vessel.
    for (const loaf of loaves) {
      const a = bounds(loaf);
      for (let j = 0; j < vessels.length; j++) {
        if (vessels[j]!.name === "table-plate") continue;
        const b = vb[j]!;
        const overlapX = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
        const overlapZ = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
        expect(overlapX > 0 && overlapZ > 0, loaf.name + " overlaps " + vessels[j]!.name).toBe(false);
      }
    }
    table.dispose();
  });

  it("adds no separate ornament at the introductory floral step and keeps the current flame timing", () => {
    const lamp = createGoldenLampstand(() => 0);
    let introMeshes = 0;
    part(lamp.group, "E25-053").traverse((o) => {
      if (o instanceof THREE.Mesh) introMeshes++;
    });
    expect(introMeshes).toBe(0);
    expect(LAMPSTAND_FLAMES_ITEM_ID).toBe("E25-061");
    const show = (ids: string[]): boolean => {
      lamp.syncState({ revealedIds: new Set(ids), activeItemId: null, hoveredItemId: null, highlightAll: false });
      lamp.update(2, 2);
      return part(lamp.group, "E25-061").visible;
    };
    expect(show(["E25-060"])).toBe(false);
    expect(show(["E25-060", "E25-061"])).toBe(true);
    lamp.dispose();
  });
});
