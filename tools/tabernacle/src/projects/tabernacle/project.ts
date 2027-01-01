import type { ItemDefinition, ProjectDefinition } from "../../engine/types.ts";
import { ARK_ITEM_IDS } from "./arkBuilder.ts";
import { resolveItemCameraShot } from "./cameraShots.ts";
import { GENERATED_TABERNACLE_ITEMS } from "./generatedItems.ts";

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
      visualNote:
        raw.id === "E25-027"
          ? "Gold, hammered work, one at each end, one piece with the mercy seat; wings spread above; faces toward each other and toward the mercy seat [T 25:18–20]. The upright human-like form draws on 2 Chr 3:13 and Ezek 1:5 [I]. Size, face, robe, and feather details are reconstructed for display."
          : raw.visualNote,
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
      hasModel: ARK_ITEM_IDS.has(raw.id),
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
      // Monumental portrait FOV (34 deg) + lower eye height (8.5 m) so Ras es-Safsafeh (~430 m) towers naturally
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
