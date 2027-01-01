import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface RawItemRow {
  readonly id: string;
  readonly ref: string;
  readonly chapter: number;
  readonly verse: number;
  readonly sectionHeading: string;
  readonly label: string;
  readonly parentId: string | null;
  readonly claim: "[T]" | "[I]" | "[R]";
  readonly visualNote: string;
  readonly flagged: boolean;
  readonly verseText: string;
}

interface VerseRecord {
  readonly ref: string;
  readonly text: string;
}

// Canonical ESV section headings mapped to their starting chapter:verse in Exodus 25-28, 30
const SECTION_BOUNDARIES: readonly { readonly chapter: number; readonly verse: number; readonly heading: string }[] = [
  { chapter: 25, verse: 1, heading: "Contributions for the Sanctuary" },
  { chapter: 25, verse: 10, heading: "The Ark of the Covenant" },
  { chapter: 25, verse: 23, heading: "The Table for Bread" },
  { chapter: 25, verse: 31, heading: "The Golden Lampstand" },
  { chapter: 26, verse: 1, heading: "The Tabernacle" },
  { chapter: 27, verse: 1, heading: "The Bronze Altar" },
  { chapter: 27, verse: 9, heading: "The Court of the Tabernacle" },
  { chapter: 27, verse: 20, heading: "Oil for the Lamp" },
  { chapter: 28, verse: 1, heading: "The Priests’ Garments" },
  { chapter: 28, verse: 6, heading: "The Ephod" },
  { chapter: 28, verse: 15, heading: "The Breastpiece" },
  { chapter: 30, verse: 1, heading: "The Altar of Incense" },
  { chapter: 30, verse: 11, heading: "The Census Tax" },
  { chapter: 30, verse: 17, heading: "The Bronze Basin" },
  { chapter: 30, verse: 22, heading: "The Anointing Oil and Incense" }
];

function resolveSectionHeading(chapter: number, verse: number): string {
  let current = SECTION_BOUNDARIES[0]!.heading;
  for (const b of SECTION_BOUNDARIES) {
    if (b.chapter < chapter || (b.chapter === chapter && b.verse <= verse)) {
      current = b.heading;
    }
  }
  return current;
}

export function parseItemsAndVerses(textsDir: string): RawItemRow[] {
  const itemsMd = fs.readFileSync(path.join(textsDir, "items.md"), "utf8");
  const versesJsonl = fs.readFileSync(path.join(textsDir, "verses.jsonl"), "utf8");

  const verseByRef = new Map<string, VerseRecord>();
  for (const line of versesJsonl.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const rec = JSON.parse(trimmed) as VerseRecord;
    verseByRef.set(rec.ref.trim(), rec);
  }

  const rows: RawItemRow[] = [];
  for (const line of itemsMd.split(/\r?\n/)) {
    if (!/^\|\s*E\d+-\d+\s*\|/.test(line)) continue;
    const cols = line.split("|").slice(1, -1).map((c) => c.trim());
    const id = cols[0] ?? "";
    const ref = cols[1] ?? "";
    const label = cols[2] ?? "";
    const parentRaw = cols[3] ?? "";
    const claimRaw = (cols[4] ?? "[T]") as "[T]" | "[I]" | "[R]";
    const visualNote = cols[5] ?? "";

    const refMatch = ref.match(/^(\d+):(\d+)(?:[–-](\d+))?/);
    if (!refMatch) {
      throw new Error(`Invalid ref "${ref}" on item ${id}`);
    }
    const chapter = Number(refMatch[1]);
    const verse = Number(refMatch[2]);
    const verseEnd = refMatch[3] ? Number(refMatch[3]) : verse;
    const parts: string[] = [];
    for (let v = verse; v <= verseEnd; v++) {
      const rec = verseByRef.get(`${chapter}:${v}`);
      if (!rec) {
        throw new Error(`Missing verse ${chapter}:${v} in verses.jsonl for item ${id}`);
      }
      parts.push(rec.text.trim());
    }
    const verseRec = { ref, text: parts.join(" ") };

    rows.push({
      id,
      ref,
      chapter,
      verse,
      sectionHeading: resolveSectionHeading(chapter, verse),
      label,
      parentId: parentRaw.length > 0 ? parentRaw : null,
      claim: claimRaw,
      visualNote,
      flagged: visualNote.includes("⚑"),
      verseText: verseRec.text
    });
  }

  return rows;
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const textsDir = path.join(rootDir, "texts");
  const outFile = path.join(rootDir, "src", "projects", "tabernacle", "generatedItems.ts");

  const rows = parseItemsAndVerses(textsDir);
  const content = [
    "// AUTO-GENERATED from texts/items.md and texts/verses.jsonl by scripts/generate-items.ts",
    "// Verified in sync by src/tests/itemsCatalog.test.ts. Do not hand-edit.",
    "",
    "export interface GeneratedTabernacleItem {",
    "  readonly id: string;",
    "  readonly ref: string;",
    "  readonly chapter: number;",
    "  readonly verse: number;",
    "  readonly sectionHeading: string;",
    "  readonly label: string;",
    "  readonly parentId: string | null;",
    '  readonly claim: "[T]" | "[I]" | "[R]";',
    "  readonly visualNote: string;",
    "  readonly flagged: boolean;",
    "  readonly verseText: string;",
    "}",
    "",
    `export const GENERATED_TABERNACLE_ITEMS: readonly GeneratedTabernacleItem[] = ${JSON.stringify(rows, null, 2)};`,
    ""
  ].join("\n");

  fs.writeFileSync(outFile, content, "utf8");
  console.log(`Generated ${rows.length} items -> ${outFile}`);
}
