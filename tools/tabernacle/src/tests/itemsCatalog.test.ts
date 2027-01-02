import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseItemsAndVerses } from "../../scripts/generate-items.ts";
import { parseItemScoresJsonl, validateItemScore } from "../engine/imaginationMeter.ts";
import { ARK_ITEM_IDS } from "../projects/tabernacle/arkBuilder.ts";
import { LAMPSTAND_ITEM_IDS } from "../projects/tabernacle/lampstandBuilder.ts";
import { TABLE_ITEM_IDS } from "../projects/tabernacle/tableBuilder.ts";
import { cubitsToMeters } from "../projects/tabernacle/cubitConfig.ts";
import { GENERATED_TABERNACLE_ITEMS } from "../projects/tabernacle/generatedItems.ts";
import { tabernacleProject } from "../projects/tabernacle/project.ts";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const textsDir = path.join(rootDir, "texts");

describe("Tabernacle 232-item catalog, meter validation & camera shots", () => {
  it("keeps generatedItems.ts 100% in sync with texts/items.md and texts/verses.jsonl", () => {
    const liveParsed = parseItemsAndVerses(textsDir);
    expect(liveParsed.length).toBe(232);
    expect(GENERATED_TABERNACLE_ITEMS.length).toBe(232);
    expect(GENERATED_TABERNACLE_ITEMS).toEqual(liveParsed);

    // Confirm all 37 flagged items are preserved (Aaron decided to keep all)
    const flagged = GENERATED_TABERNACLE_ITEMS.filter((i) => i.flagged);
    expect(flagged.length).toBe(37);

    // Confirm every parentId references a valid earlier item ID
    const seenIds = new Set<string>();
    for (const item of GENERATED_TABERNACLE_ITEMS) {
      if (item.parentId !== null) {
        expect(seenIds.has(item.parentId)).toBe(true);
      }
      expect(item.verseText.length).toBeGreaterThan(5);
      seenIds.add(item.id);
    }
  });

  it("marks all 48 Exodus 25 modeled items (Ark, Table, Lampstand: E25-016..E25-063) as modeled and others pending", () => {
    expect(ARK_ITEM_IDS.size).toBe(18);
    expect(TABLE_ITEM_IDS.size).toBe(16);
    expect(LAMPSTAND_ITEM_IDS.size).toBe(14);
    const modeled = tabernacleProject.items.filter((i) => i.hasModel);
    expect(modeled.length).toBe(48);
    expect(modeled[0]?.id).toBe("E25-016");
    expect(modeled[modeled.length - 1]?.id).toBe("E25-063");
    const pending = tabernacleProject.items.filter((i) => !i.hasModel);
    expect(pending.length).toBe(232 - 48);
  });

  it("assigns valid, finite data-driven camera shots to all 232 items", () => {
    expect(tabernacleProject.items.length).toBe(232);
    for (const item of tabernacleProject.items) {
      expect(item.cameraPose).toBeDefined();
      const pose = item.cameraPose!;
      for (const n of [...pose.position, ...pose.target]) {
        expect(Number.isFinite(n)).toBe(true);
      }
      expect(pose.fov).toBeGreaterThan(20);
      expect(pose.fov).toBeLessThan(70);
    }

    // Spot-check interior vs exterior classification
    const ark = tabernacleProject.items.find((i) => i.id === "E25-016");
    const contrib = tabernacleProject.items.find((i) => i.id === "E25-001");
    expect(ark?.isInterior).toBe(true);
    expect(contrib?.isInterior).toBe(false);
  });

  it("validates Imagination Meter scores (integers summing to 100) and parses JSONL", () => {
    expect(
      validateItemScore({
        id: "E25-020",
        text: 90,
        referenced: 5,
        imagined: 5,
        rationale: "Calibration anchor from rubric.md",
        sources: ["Exodus 25:12"]
      }).valid
    ).toBe(true);

    expect(
      validateItemScore({
        id: "E25-020",
        text: 60,
        referenced: 20,
        imagined: 15,
        rationale: "Bad sum = 95",
        sources: []
      }).valid
    ).toBe(false);

    const jsonl = [
      JSON.stringify({ id: "E25-016", text: 60, referenced: 20, imagined: 20, rationale: "Ark chest", sources: ["Exod 25:10"] }),
      JSON.stringify({ id: "E25-BAD", text: 50, referenced: 50, imagined: 10, rationale: "Sum 110", sources: [] })
    ].join("\n");
    const parsed = parseItemScoresJsonl(jsonl);
    expect(parsed.scores.size).toBe(1);
    expect(parsed.scores.get("E25-016")?.text).toBe(60);
    expect(parsed.errors.length).toBe(1);
  });

  it("validates all 232 theologian scores in research/item-scores.jsonl (every item sums to 100)", () => {
    const raw = fs.readFileSync(path.join(rootDir, "research", "item-scores.jsonl"), "utf8");
    const { scores, errors } = parseItemScoresJsonl(raw);
    expect(errors).toEqual([]);
    expect(scores.size).toBe(232);
    for (const item of GENERATED_TABERNACLE_ITEMS) {
      const s = scores.get(item.id);
      expect(s).toBeDefined();
      expect(s!.text + s!.referenced + s!.imagined).toBe(100);
    }
  });

  it("computes accurate cubit conversions for Common (18 in) and Royal (20.6 in) standards", () => {
    expect(cubitsToMeters(2.5, "common-18in")).toBeCloseTo(1.143, 3);
    expect(cubitsToMeters(1.5, "common-18in")).toBeCloseTo(0.6858, 3);
    expect(cubitsToMeters(2.5, "royal-20.6in")).toBeCloseTo(1.3081, 3);
  });
});
