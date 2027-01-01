# Tabernacle 3D Teaching Tool — Imagination Score Rubric

**Purpose:** Every one of the 232 reveal items in `items.md` receives an **Imagination Score** displayed in the app as a three-segment colored meter: `text` + `referenced` + `imagined` = **100** (all integers). This rubric defines the three buckets, aligns them with Aaron's four-level evidence hierarchy, sets calibration anchors, and establishes rounding and parent/child rules so all 232 items are scored consistently.

---

## 1. Evidence Hierarchy (Standing Project Rule)

Every interpretive or visual question is resolved in strict priority order:
1. **Immediate context** of Exodus 25–28 and 30 (ESV base text; Masoretic Hebrew / BDB–HALOT fallback stated when used).
2. **Wider Scripture** — consistency with the rest of the Bible. *(Caveat: if immediate context is unclear and another biblical passage is much clearer, the clearer passage governs.)*
3. **Outside historical/traditional sources** — Talmud, Mishnah, Josephus, Rashi, Maimonides, and standard commentaries.
4. **Historical and cultural evidence** — archaeology and Late Bronze Age (LBA) Egypt/Levant material culture.

---

## 2. Bucket Definitions

| Bucket | What Counts Toward It | Typical Visual Inputs |
|---|---|---|
| **`text`** | Details explicitly stated in the immediate passage (Exodus 25–28, 30) — mapped to claim label `[T]` and direct textual inferences `[I]` forced by the wording itself. | Explicit dimensions (cubits/spans), material, count, color/dye, placement, orientation, attachment mechanism (rings, hooks, clasps, cords), inscription text, and explicit structural form (e.g., "four-square," "doubled," "hollow with boards"). |
| **`referenced`** | Details not stated in the immediate verse, but constrained by **Level 2** (another biblical passage, e.g., Lev 24:5–9 for 12 loaves; Exod 31:18 for two stone tablets; Exod 38:25–28 for silver bases), **Level 3** (classical Jewish/historical sources), or **Level 4** (LBA Egypt/Levant archaeology, e.g., Canaanite amphorae, hacksilber, Egyptian goldwork, Murex/Kermes dyes). | Vessel profiles grounded in LBA Levantine/Egyptian parallels; weight/measure conversions (shekel ≈ 11 g, hin ≈ 3.5 L, common cubit ≈ 18 in); botanical/zoological appearances of named spices; structural reconstructions (e.g., Kennedy's open frames vs. Talmudic solid beams). |
| **`imagined`** | Anything unconstrained by Scripture or strong external evidence that the 3D artist must fill in to produce a concrete mesh, texture, or scene cue. | Exact anatomy/faces of cherubim; exact wall-frame thickness; molding and decorative profiles; exact joinery and clasp silhouettes; unspecified utensil shapes; precise floral styling of lampstand cups/calyxes; uncertain material identities (e.g., *tachash*, *qeneh-bosem*, *shechelet*, Urim and Thummim); exact spatial layout of offering piles. |

---

## 3. Calibration Anchors

| Target Split (`text / referenced / imagined`) | Anchor Item | Why This Score |
|---|---|---|
| **`90 / 5 / 5`** | **E25-020** — *Ark: four cast gold rings on its four feet (two on one side, two on the other)* (Exod 25:12) | Material (cast gold), count (4), exact placement (on its four feet, 2 per side), and form (rings) are all explicitly stated in 25:12. Only LBA casting finish (5%) and exact ring diameter/mounting lug geometry (5%) are outside the text. |
| **`60 / 20 / 20`** | **E25-016** — *Ark of acacia wood, 2.5 × 1.5 × 1.5 cubits* (Exod 25:10) | Material (acacia wood) and all three exterior dimensions are explicitly given (60%). Acacia wood grain/color and LBA Egyptian shrine-box joinery supply strong historical reference (20%). Board thickness, corner joints, and base/foot profile are filled in (20%). |
| **`30 / 30 / 40`** | **E25-044–E25-048** (e.g., **E25-044** *Table: plates*, **E25-045** *dishes for incense*, **E25-046** *flagons*, **E25-047** *bowls*) (Exod 25:29) | Material (pure gold), function (drink offerings/table service), and four vessel categories are stated (30%). LBA Egyptian and Levantine gold/metal cultic bowls, jugs, and platters give plausible period silhouettes (30%). Exact counts, sizes, and individual vessel profiles are unstated (40%). |
| **`10 / 20 / 70`** | **E25-027** — *Two cherubim of hammered gold at the two ends of the mercy seat* (Exod 25:18) | Text gives only count (2), material/technique (hammered gold), and position (at the two ends of the mercy seat) — no height, body form, or facial features (10%). Ezekiel 1/10, 1 Kings 6, and ANE winged sphinx/guardian iconography offer partial reference without fixing Exodus's form (20%). Almost the entire sculptural anatomy, posture, and proportions must be artistically filled in (70%). |

---

## 4. Rounding & Floor Rules

1. **Integers summing to 100:** Every item's `text + referenced + imagined` must equal `100`, with each value an integer in `[0, 100]`.
2. **Multiples of 5 preferred:** Score in increments of 5 (e.g., `85/10/5`, `70/15/15`) so the UI meter communicates clear bands rather than false precision.
3. **Physical-object floor (`imagined >= 5`):** Any rendered 3D physical object has at least `5%` imagined, because Exodus never specifies millimeter-level tolerances, surface micro-texture, or exact joinery.
4. **Non-physical / UI / lighting / assembly cues:** Items that are purely spatial labels, camera/assembly states, or light/text cues (such as Exod 25:22's meeting-place highlight, where God is **never** depicted) are scored by how much of the cue's content is textually specified vs. UI convention. A pure text highlight or room label stated in the text can have high `text` and low `referenced`, with `imagined` reflecting purely visual presentation choices (typically `5–15%`).
5. **Never depict God:** For 25:22 (E25-033) and similar divine-presence references, only a subtle light or text highlight is permitted; no anthropomorphic or symbolic figure of God is ever rendered.

---

## 5. Parent–Child Scoring Rules

1. **Score each item for what is revealed at its own step:** A parent item's score reflects the specificity of the parent's own defining verse(s) when it first appears — **not** an arithmetic average of its children.
2. **Children can score higher or lower than their parent:**
   - *Higher `text` than parent:* **E25-027** (*Two cherubim of hammered gold*, 25:18) scores `10/20/70` because cherub anatomy is unstated. Its child **E25-030** (*Cherubim: wings spread out above, overshadowing the mercy seat*, 25:20) scores higher on `text` (`65/10/25`) because 25:20 explicitly states the wing posture, direction, and function.
   - *Lower `text` than parent:* A well-dimensioned parent like the **Tabernacle court** (27:9–18) can have a child like **E27-033** (*All the utensils of the tabernacle for every use, of bronze*, 27:19) that scores much lower on `text` because the verse names no specific shapes or counts.
3. **Inherited context without double-counting:** When a child attaches to a parent whose material or placement was already scored on the parent, the child's `text` score credits the explicit attachment, count, and material stated in the child's own verse, while its `imagined` score reflects the remaining unconstrained geometry of that specific child feature.

---

## 6. UI Display Bands (for Summary Reporting)

- **Mostly Text:** `text >= 60`
- **Mixed:** `30 <= text < 60`
- **Mostly Imagined / Low Text:** `text < 30` (or `imagined >= 50`; both counts reported in summaries so the developer can map colors cleanly).
