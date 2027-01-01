# ESV Reference Texts

## Canonical Reference Files

- `exodus-25-28.esv.txt` — Exodus chapters 25–28 (Offerings, Ark, Table, Lampstand, Tabernacle Curtains & Frames, Bronze Altar & Courtyard, Priestly Garments)
- `exodus-30.esv.txt` — Exodus chapter 30 (Altar of Incense, Census Silver, Bronze Basin, Anointing Oil, Incense)
- `verses.jsonl` — 179 verse-split records (Exodus 25: 40, 26: 37, 27: 21, 28: 43, 30: 38), verified as exact substrings that reconstruct both verbatim files minus section headings.
- `items.md` — 232 individual construction items and design features extracted by BibleResearchTheologian (37 flagged pending Aaron’s decision).

*(Exodus 29 is intentionally skipped because it focuses primarily on performing the ordination sacrifices rather than construction and garments.)*

## Provenance & Verification

- **Source:** English Standard Version (ESV), pasted by Aaron on **2027-01-01** and **verified word-for-word against esv.org on 2027-01-01** (including curly apostrophes, `LORD’s`, the Exodus 30:1 opening quote, and headings *Contributions for the Sanctuary* and *The Altar of Incense*).
- **Verbatim Policy:** Both `.esv.txt` files are kept byte-for-byte verbatim as the canonical reference. Automated integrity checks run in Vitest (`src/tests/versesIntegrity.test.ts`).

## Copyright Notice

Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.
