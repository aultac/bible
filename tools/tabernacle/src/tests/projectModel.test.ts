import { describe, expect, it } from "vitest";
import { DEFAULT_INVERT_LOOK_DRAG } from "../engine/cameraController.ts";
import { createItemRegistry } from "../engine/itemRegistry.ts";
import { detectQualityProfile } from "../engine/quality.ts";
import { createRevealSystem } from "../engine/revealSystem.ts";
import { sampleFallbackSinaiHeight } from "../engine/sinaiDem.ts";
import { LAMPSTAND_COUNTS, LAMPSTAND_ITEM_IDS } from "../projects/tabernacle/lampstandBuilder.ts";
import { tabernacleProject } from "../projects/tabernacle/project.ts";
import { TABLE_ITEM_IDS } from "../projects/tabernacle/tableBuilder.ts";

describe("Tabernacle project model & engine core", () => {
  it("keeps the central er-Raha Tabernacle plain flat and rises dramatically at Ras es-Safsafeh", () => {
    const center = sampleFallbackSinaiHeight(0, 0);
    const plainEdge = sampleFallbackSinaiHeight(30, 20);
    const peak = sampleFallbackSinaiHeight(1125, 1297);

    expect(Math.abs(center)).toBeLessThan(2);
    expect(Math.abs(plainEdge)).toBeLessThan(3);
    expect(peak).toBeGreaterThan(250);
  });

  it("steps forward and backward cleanly through the 232-item reveal stack at both ends", () => {
    const registry = createItemRegistry(tabernacleProject.items);
    expect(registry.getState().revealedCount).toBe(0);
    expect(registry.stepPrev()).toBeNull();

    const first = registry.stepNext();
    expect(first?.id).toBe("E25-001");
    expect(registry.getState().revealedCount).toBe(1);
    expect(registry.getState().revealedIds.has("E25-001")).toBe(true);

    const second = registry.stepNext();
    expect(second?.id).toBe("E25-002");
    expect(registry.getState().revealedCount).toBe(2);

    const hidden = registry.stepPrev();
    expect(hidden?.id).toBe("E25-002");
    expect(registry.getState().revealedCount).toBe(1);
    expect(registry.getState().activeItemId).toBe("E25-001");

    const hiddenFirst = registry.stepPrev();
    expect(hiddenFirst?.id).toBe("E25-001");
    expect(registry.getState().revealedCount).toBe(0);
    expect(registry.stepPrev()).toBeNull();

    // Jump to end and confirm stepNext stops cleanly at 232
    const lastItem = tabernacleProject.items[tabernacleProject.items.length - 1]!;
    registry.revealThrough(lastItem.id);
    expect(registry.getState().revealedCount).toBe(232);
    expect(registry.stepNext()).toBeNull();
  });

  it("resolves 3D mesh tags back to their teaching item and toggles highlight", () => {
    const registry = createItemRegistry(tabernacleProject.items);
    expect(registry.resolveItemByMeshTag("E25-026")).toBe("E25-026");

    expect(registry.toggleHighlightAll()).toBe(true);
    expect(registry.getState().highlightAll).toBe(true);
    expect(registry.toggleHighlightAll()).toBe(false);
  });

  it("detects appropriate quality tiers for desktop vs mobile devices", () => {
    const desktop = detectQualityProfile({
      viewportWidth: 1920,
      viewportHeight: 1080,
      devicePixelRatio: 2,
      hardwareConcurrency: 8,
      userAgent: "Mozilla/5.0 (X11; Linux x86_64)"
    });
    expect(desktop.tier).toBe("high");
    expect(desktop.enablePostProcessing).toBe(true);

    const mobile = detectQualityProfile({
      viewportWidth: 390,
      viewportHeight: 844,
      devicePixelRatio: 3,
      hardwareConcurrency: 4,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148"
    });
    expect(mobile.tier).toBe("low");
    expect(mobile.shadowMapSize).toBeLessThanOrEqual(1024);
  });

  it("defaults mouse/touch look-drag to Grab World (inverted from 001)", () => {
    expect(DEFAULT_INVERT_LOOK_DRAG).toBe(true);
  });

  it("maps every Exodus 25 Table and Lampstand item to a 3D model with interior camera shots", () => {
    expect(TABLE_ITEM_IDS.size).toBe(16);
    expect(LAMPSTAND_ITEM_IDS.size).toBe(14);
    for (const id of [...TABLE_ITEM_IDS, ...LAMPSTAND_ITEM_IDS]) {
      const item = tabernacleProject.items.find((i) => i.id === id);
      expect(item, `missing item ${id}`).toBeDefined();
      expect(item?.hasModel, `expected hasModel=true for ${id}`).toBe(true);
      expect(item?.isInterior, `expected isInterior=true for ${id}`).toBe(true);
      expect(item?.cameraPose, `missing cameraPose for ${id}`).toBeDefined();
    }
    // Verify Exodus 25:31-37 exact lampstand botanical counts
    expect(LAMPSTAND_COUNTS.branches).toBe(6);
    expect(LAMPSTAND_COUNTS.branchCupsEast + LAMPSTAND_COUNTS.branchCupsWest).toBe(18);
    expect(LAMPSTAND_COUNTS.totalCups).toBe(22);
    expect(LAMPSTAND_COUNTS.totalFlowers).toBe(22);
    expect(LAMPSTAND_COUNTS.totalCalyxes).toBe(25);
    expect(LAMPSTAND_COUNTS.lamps).toBe(7);
  });

  it("drives bell-shaped fire reveal intensity and auto-expires", () => {
    const reveals = createRevealSystem();
    reveals.update(0);
    reveals.triggerReveal("E25-016", "sacred-fire", 1.5);

    reveals.update(0.6);
    expect(reveals.getRevealIntensity("E25-016")).toBeGreaterThan(0.5);

    reveals.update(1.6);
    expect(reveals.getRevealIntensity("E25-016")).toBe(0);
  });
});
