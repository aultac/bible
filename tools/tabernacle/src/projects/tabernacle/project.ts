import type { ItemDefinition, ProjectDefinition } from "../../engine/types.ts";
import { ARK_ITEM_IDS } from "./arkBuilder.ts";
import { TABERNACLE_ZONES } from "./cubitConfig.ts";
import { resolveItemCameraShot } from "./cameraShots.ts";
import { GENERATED_TABERNACLE_ITEMS } from "./generatedItems.ts";
import { LAMPSTAND_FLAMES_ITEM_ID, LAMPSTAND_ITEM_IDS } from "./lampstandBuilder.ts";
import { TABLE_ITEM_IDS } from "./tableBuilder.ts";

const CUSTOM_VISUAL_NOTES: Readonly<Record<string, string>> = {
  "E25-027":
    "Gold, hammered work, one at each end, one piece with the mercy seat; wings spread above; faces toward each other and toward the mercy seat [T 25:18–20]. The upright human-like form draws on 2 Chr 3:13 and Ezek 1:5 [I]. Size, face, robe, and feather details are reconstructed for display.",
  "E25-037":
    "Rim/frame (Heb. misgeret) a handbreadth wide (~3 in / 7.6 cm, ESV fn.) around the table [T 25:25]. Rendered as a continuous horizontal apron frame beneath the tabletop joining the four legs so the rings sit 'close to the frame' at the four legs (25:27) [R].",
  "E25-049":
    "Bread of the Presence set regularly on the table [T 25:30]. Twelve loaves of fine flour arranged in two piles of six with pure frankincense on each pile come from Lev 24:5–7 [T]; 'one per tribe' is inferred from Lev 24:8 and Exod 28:21 [I]; the plain oval hearth-baked shape and size are reconstructed [R]: each loaf is about 30 × 28 cm and 6.2 cm thick, estimated from the two-tenths of an ephah of fine flour (about 4 L) used for each loaf (Lev 24:5). Neither shape nor thickness is given in Scripture. The two piles stand side by side toward the north edge of the 2 × 1-cubit table, leaving room on the south edge and at the ends for the vessels.",
  "E25-050":
    "Lampstand of pure gold, hammered work [T 25:31]. No dimensions are given in Scripture; rendered at ~3 cubits (~1.37 m common / ~1.57 m royal) height [R], consistent with the one-talent (~34 kg) weight in 25:39 [T].",
  "E25-051":
    "Base (Heb. yarek) stated [T 25:31], shape unstated. Rendered as a flared conical-bell hammered pedestal with three subtle foot-lobes rather than the much-later Roman Arch of Titus stepped base [R].",
  "E25-034":
    "Table of acacia wood, 2 × 1 × 1½ cubits [T 25:23]. The wood is sized so that the finished gold-covered table measures exactly these dimensions on the outside. The table stands on the north side of the Holy Place opposite the lampstand [T 26:35]; its distance from the wall is not stated and leaves room for a priest to serve [R].",
  "E25-054":
    "Six branches, three out of each side [T 25:32]. Gracefully curved branches rising to a level lamp line are a traditional reconstruction [R] (curvature is not specified in the text).",
  "E25-063":
    "Made with all its utensils out of a talent of pure gold (≈75 lb / 34 kg, ESV fn.) [T 25:39]. Overall height (~3 cubits / ~1.37 m common) is reconstructed [R] since Scripture gives no dimensions."
};

export function buildTabernacleItems(
  groundYAt: (x: number, z: number) => number = () => 0
): readonly ItemDefinition[] {
  return GENERATED_TABERNACLE_ITEMS.map((raw, idx) => {
    const shot = resolveItemCameraShot(raw, groundYAt);
    return {
      id: raw.id,
      order: idx + 1,
      ref: raw.ref,
      chapter: raw.chapter,
      verse: raw.verse,
      sectionHeading: raw.sectionHeading,
      label: raw.label,
      parentId: raw.parentId,
      claim: raw.claim,
      visualNote: CUSTOM_VISUAL_NOTES[raw.id] ?? raw.visualNote,
      flagged: raw.flagged,
      verseText: raw.verseText,
      group: `Exodus ${raw.chapter} · ${raw.sectionHeading}`,
      verseRefs: [
        {
          book: "Exodus",
          chapter: raw.chapter,
          verseStart: raw.verse,
          display: `Exod ${raw.ref}`
        }
      ],
      textExcerpt: raw.verseText,
      hasModel: ARK_ITEM_IDS.has(raw.id) || TABLE_ITEM_IDS.has(raw.id) || LAMPSTAND_ITEM_IDS.has(raw.id) || LAMPSTAND_FLAMES_ITEM_ID === raw.id,
      isInterior: shot.isInterior,
      cameraPose: shot.cameraPose,
      revealStyle: "sacred-fire",
      meshTags: [raw.id]
    };
  });
}

export const tabernacleProject: ProjectDefinition = {
  id: "tabernacle-construction",
  title: "The Tabernacle & Priestly Garments",
  subtitle: "Wilderness of Sinai · Exodus 25–28, 30",
  scriptureScope: "Exodus 25, 26, 27, 28, 30 (ESV)",
  description:
    "Step verse-by-verse through God's instructions to Moses on Mount Sinai—from the empty desert plain of Wadi er-Raha to the Ark, the Sanctuary tent, the bronze courtyard, and the holy garments of Aaron.",
  status: "active",
  scenes: [
    {
      id: "sinai-plain",
      title: "Traditional setting: er-Raha & Ras es-Safsafeh (Jebel Musa)",
      subtitle: "Exodus 19–25 · Copernicus GLO-30 Topography",
      environment: "sinai-desert",
      defaultPose: {
        position: [-145, 8.5, -155],
        target: [1125, 255, 1297],
        fov: 34
      },
      presets: [
        {
          id: "plain-overview",
          label: "er-Raha Overview",
          description: "View across the Plain of er-Raha southeast toward Ras es-Safsafeh and Jebel Musa",
          cameraPose: {
            position: [-145, 8.5, -155],
            target: [1125, 255, 1297],
            fov: 34
          }
        },
        {
          id: "massif-vista",
          label: "Ras es-Safsafeh Cliff",
          description: "Closer look at the fractured granite cliff face and summit cloud (Exod 24:15–18)",
          cameraPose: {
            position: [240, 48, 300],
            target: [1125, 310, 1297],
            fov: 31
          }
        },
        {
          id: "tabernacle-site",
          label: "Tabernacle Site",
          description: "Ground-level view across the open sandy-gravel court site with Ras es-Safsafeh towering ahead",
          cameraPose: {
            position: [-68, 3.2, -52],
            target: [1080, 235, 1260],
            fov: 35
          }
        },
        {
          id: "ark-closeup",
          label: "Ark of the Covenant",
          description: "Close-up view of the Ark in the Most Holy Place (west end of the site)",
          cameraPose: {
            position: [-10.85, 1.52, 1.65],
            target: [-13.7, 0.85, 0],
            fov: 38
          }
        },
        {
          id: "table-closeup",
          label: "Table for Bread",
          description: "Close-up of the Table for the Bread of the Presence on the north side of the Holy Place",
          cameraPose: {
            position: [-5.42, 1.44, TABERNACLE_ZONES.tableOfBread[2] + 1.92],
            target: [-6.62, 0.78, TABERNACLE_ZONES.tableOfBread[2]],
            fov: 36
          }
        },
        {
          id: "lampstand-closeup",
          label: "Golden Lampstand",
          description: "Close-up of the Golden Lampstand on the south side of the Holy Place",
          cameraPose: {
            position: [-5.64, 1.06, TABERNACLE_ZONES.goldenLampstand[2] - 2.68],
            target: [-7.04, 0.78, TABERNACLE_ZONES.goldenLampstand[2]],
            fov: 38
          }
        },
        {
          id: "holy-place-overview",
          label: "Sanctuary Furniture",
          description: "Overview of the Ark (west), Table (north), and Golden Lampstand (south) in position",
          cameraPose: {
            position: [1.2, 3.15, 0.9],
            target: [-9.6, 0.78, -0.55],
            fov: 44
          }
        },
        {
          id: "valley-vista",
          label: "High Valley Vista",
          description: "Elevated panorama showing er-Raha, Ras es-Safsafeh, and Jebel Musa behind",
          cameraPose: {
            position: [-580, 210, -620],
            target: [1080, 210, 1280],
            fov: 38
          }
        }
      ]
    }
  ],
  items: buildTabernacleItems()
};
