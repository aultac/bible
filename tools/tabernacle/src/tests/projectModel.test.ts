import { describe, expect, it } from "vitest";
import { createItemRegistry } from "../engine/itemRegistry.ts";
import { detectQualityProfile } from "../engine/quality.ts";
import { createRevealSystem } from "../engine/revealSystem.ts";
import { sampleFallbackSinaiHeight } from "../engine/sinaiDem.ts";
import { tabernacleProject } from "../projects/tabernacle/project.ts";

describe("Tabernacle project model & engine core", () => {
  it("keeps the central er-Raha Tabernacle plain flat and rises dramatically at Ras es-Safsafeh", () => {
    const center = sampleFallbackSinaiHeight(0, 0);
    const plainEdge = sampleFallbackSinaiHeight(30, 20);
    const peak = sampleFallbackSinaiHeight(1125, 1297);

    expect(Math.abs(center)).toBeLessThan(2);
    expect(Math.abs(plainEdge)).toBeLessThan(3);
    expect(peak).toBeGreaterThan(250);
  });

  it("steps forward and backward cleanly through ordered teaching items", () => {
    const registry = createItemRegistry(tabernacleProject.items);
    expect(registry.getState().activeIndex).toBe(-1);
    expect(registry.getState().visibleItemIds.size).toBe(0);

    const first = registry.stepNext();
    expect(first?.id).toBe("ex25-ark");
    expect(registry.getState().visibleItemIds.has("ex25-ark")).toBe(true);

    const second = registry.stepNext();
    expect(second?.id).toBe("ex25-mercy-seat");
    expect(registry.getState().visibleItemIds.size).toBe(2);

    const prev = registry.stepPrev();
    expect(prev?.id).toBe("ex25-ark");
    expect(registry.getState().visibleItemIds.size).toBe(1);

    const backToEmpty = registry.stepPrev();
    expect(backToEmpty).toBeNull();
    expect(registry.getState().activeIndex).toBe(-1);
  });

  it("resolves 3D mesh tags back to their teaching item and toggles highlight", () => {
    const registry = createItemRegistry(tabernacleProject.items);
    const matched = registry.resolveMeshTagToItem("mercy-seat");
    expect(matched?.id).toBe("ex25-mercy-seat");

    expect(registry.toggleHighlightAll()).toBe(true);
    expect(registry.getState().highlightAllTagged).toBe(true);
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

  it("drives bell-shaped fire reveal intensity and auto-expires", () => {
    const reveals = createRevealSystem();
    reveals.update(0);
    reveals.triggerReveal("ex25-ark", "sacred-fire", 1.5);

    reveals.update(0.6);
    expect(reveals.getRevealIntensity("ex25-ark")).toBeGreaterThan(0.5);

    reveals.update(1.6);
    expect(reveals.getRevealIntensity("ex25-ark")).toBe(0);
  });
});
