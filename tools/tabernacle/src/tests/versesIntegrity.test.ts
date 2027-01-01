import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

interface VerseRow {
  readonly ref: string;
  readonly text: string;
}

const TEXTS_DIR = resolve(process.cwd(), "texts");

const EXPECTED_CHAPTER_COUNTS: Readonly<Record<string, number>> = {
  "25": 40,
  "26": 37,
  "27": 21,
  "28": 43,
  "30": 38
};

const EXPECTED_HEADINGS = new Set<string>([
  "Contributions for the Sanctuary",
  "The Ark of the Covenant",
  "The Table for Bread",
  "The Golden Lampstand",
  "The Tabernacle",
  "The Bronze Altar",
  "The Court of the Tabernacle",
  "Oil for the Lamp",
  "The Priests’ Garments",
  "The Altar of Incense",
  "The Census Tax",
  "The Bronze Basin",
  "The Anointing Oil and Incense"
]);

function loadVerses(): VerseRow[] {
  const raw = readFileSync(resolve(TEXTS_DIR, "verses.jsonl"), "utf8");
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as VerseRow);
}

describe("ESV verbatim text & verses.jsonl integrity", () => {
  it("contains 179 verses with exact Exodus 25/26/27/28/30 counts (40/37/21/43/38)", () => {
    const rows = loadVerses();
    expect(rows.length).toBe(179);

    const counts: Record<string, number> = {};
    for (const row of rows) {
      const [ch] = row.ref.split(":");
      expect(ch).toBeDefined();
      counts[ch!] = (counts[ch!] ?? 0) + 1;
      expect(row.text.trim().length).toBeGreaterThan(0);
    }

    expect(counts).toEqual(EXPECTED_CHAPTER_COUNTS);
  });

  it("verifies every verse is an exact substring and concatenates to reproduce both verbatim files", () => {
    const rows = loadVerses();
    const groups: readonly { file: string; chapters: readonly string[] }[] = [
      { file: "exodus-25-28.esv.txt", chapters: ["25", "26", "27", "28"] },
      { file: "exodus-30.esv.txt", chapters: ["30"] }
    ];

    for (const { file, chapters } of groups) {
      const src = readFileSync(resolve(TEXTS_DIR, file), "utf8");
      const groupRows = rows.filter((r) => chapters.includes(r.ref.split(":")[0]!));

      for (const r of groupRows) {
        expect(src.includes(r.text), `${r.ref} must be an exact substring of ${file}`).toBe(true);
      }

      const body = src
        .split("\n")
        .filter((line) => !EXPECTED_HEADINGS.has(line))
        .join("");

      const reconstructed = groupRows.map((r) => r.text).join("");
      expect(reconstructed).toBe(body);
    }
  });
});
