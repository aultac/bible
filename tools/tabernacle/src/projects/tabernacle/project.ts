import type { ProjectDefinition } from "../../engine/types.ts";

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
        position: [-210, 18, -230],
        target: [1125, 245, 1297],
        fov: 45
      },
      presets: [
        {
          id: "plain-overview",
          label: "er-Raha Overview",
          description: "View across the Plain of er-Raha southeast toward Ras es-Safsafeh and Jebel Musa",
          cameraPose: {
            position: [-210, 18, -230],
            target: [1125, 245, 1297],
            fov: 45
          }
        },
        {
          id: "massif-vista",
          label: "Ras es-Safsafeh Cliff",
          description: "Closer look at the fractured granite cliff face and summit cloud (Exod 24:15–18)",
          cameraPose: {
            position: [260, 58, 320],
            target: [1125, 315, 1297],
            fov: 44
          }
        },
        {
          id: "tabernacle-site",
          label: "Tabernacle Site",
          description: "Ground-level view across the open sandy-gravel court site on the plain",
          cameraPose: {
            position: [-74, 5.2, -56],
            target: [980, 195, 1150],
            fov: 48
          }
        },
        {
          id: "valley-vista",
          label: "High Valley Vista",
          description: "Elevated panorama showing er-Raha, Ras es-Safsafeh, and Jebel Musa behind",
          cameraPose: {
            position: [-640, 235, -690],
            target: [1080, 210, 1280],
            fov: 46
          }
        }
      ]
    }
  ],
  items: [
    {
      id: "ex25-ark",
      order: 1,
      label: "Ark of the Testimony",
      group: "Exodus 25 · Sanctuary Furnishings",
      verseRefs: [{ book: "Exodus", chapter: 25, verseStart: 10, verseEnd: 16, display: "Exod 25:10–16" }],
      textExcerpt:
        "Canonical ESV reference stored in texts/exodus-25-28.esv.txt (verse-split linkage and 3D acacia/gold mesh arrive in Milestone 002).",
      componentMeshTags: ["ark-chest", "ark-rings", "ark-poles"],
      revealStyle: "sacred-fire",
      implemented: false,
      cameraShot: {
        id: "shot-ark",
        waypoints: [{ position: [14, 8, 38], target: [-6, 2.5, 0] }],
        restingPose: { position: [-4, 4.2, 16], target: [-10, 1.8, 0], fov: 44 },
        durationSec: 2.4,
        easing: "easeInOutCubic",
        interior: true
      }
    },
    {
      id: "ex25-mercy-seat",
      order: 2,
      label: "Mercy Seat & Cherubim",
      group: "Exodus 25 · Sanctuary Furnishings",
      parentId: "ex25-ark",
      verseRefs: [{ book: "Exodus", chapter: 25, verseStart: 17, verseEnd: 22, display: "Exod 25:17–22" }],
      textExcerpt:
        "Pure gold mercy seat with two hammered cherubim facing one another (3D mesh arrives in Milestone 002).",
      componentMeshTags: ["mercy-seat", "cherubim-pair"],
      revealStyle: "golden-forge",
      implemented: false,
      cameraShot: {
        id: "shot-mercy-seat",
        waypoints: [],
        restingPose: { position: [-6, 3.6, 11], target: [-10, 2.2, 0], fov: 40 },
        durationSec: 1.8,
        easing: "easeInOutCubic",
        interior: true
      }
    },
    {
      id: "ex25-table",
      order: 3,
      label: "Table for Bread of the Presence",
      group: "Exodus 25 · Sanctuary Furnishings",
      verseRefs: [{ book: "Exodus", chapter: 25, verseStart: 23, verseEnd: 30, display: "Exod 25:23–30" }],
      textExcerpt:
        "Acacia table overlaid with pure gold on the north side of the Holy Place (3D mesh arrives in Milestone 002).",
      componentMeshTags: ["showbread-table", "showbread-vessels"],
      revealStyle: "golden-forge",
      implemented: false,
      cameraShot: {
        id: "shot-table",
        waypoints: [{ position: [4, 4.5, 14], target: [2, 1.8, -3] }],
        restingPose: { position: [6, 3.8, 12], target: [2, 1.6, -3], fov: 44 },
        durationSec: 2.0,
        easing: "easeInOutCubic",
        interior: true
      }
    },
    {
      id: "ex25-lampstand",
      order: 4,
      label: "Golden Lampstand (Menorah)",
      group: "Exodus 25 · Sanctuary Furnishings",
      verseRefs: [{ book: "Exodus", chapter: 25, verseStart: 31, verseEnd: 40, display: "Exod 25:31–40" }],
      textExcerpt:
        "One piece of hammered pure gold with six branches and almond-blossom cups (3D mesh arrives in Milestone 002).",
      componentMeshTags: ["lampstand-body", "lampstand-lamps"],
      revealStyle: "sacred-fire",
      implemented: false,
      cameraShot: {
        id: "shot-lampstand",
        waypoints: [],
        restingPose: { position: [7, 3.6, -11], target: [2, 1.9, 3], fov: 44 },
        durationSec: 2.0,
        easing: "easeInOutCubic",
        interior: true
      }
    },
    {
      id: "ex26-curtains",
      order: 5,
      label: "Ten Curtains of Fine Linen",
      group: "Exodus 26 · Tabernacle Structure",
      verseRefs: [{ book: "Exodus", chapter: 26, verseStart: 1, verseEnd: 6, display: "Exod 26:1–6" }],
      textExcerpt:
        "Fine twined linen in blue, purple, and scarlet yarns with skillfully worked cherubim (3D mesh arrives in Milestone 002).",
      componentMeshTags: ["linen-curtains", "gold-clasps"],
      revealStyle: "woven-veil",
      implemented: false,
      cameraShot: {
        id: "shot-curtains",
        waypoints: [{ position: [22, 12, 34], target: [-2, 4, 0] }],
        restingPose: { position: [18, 11, 28], target: [-3, 4.5, 0], fov: 48 },
        durationSec: 2.2,
        easing: "easeInOutCubic",
        interior: false
      }
    },
    {
      id: "ex26-frames-veil",
      order: 6,
      label: "Frames, Bars, Tent Coverings & Veil",
      group: "Exodus 26 · Tabernacle Structure",
      verseRefs: [{ book: "Exodus", chapter: 26, verseStart: 7, verseEnd: 37, display: "Exod 26:7–37" }],
      textExcerpt:
        "Goat-hair tent, ram & goat skins, upright acacia frames in silver bases, and the dividing veil (3D mesh arrives in Milestone 002).",
      componentMeshTags: ["acacia-frames", "silver-bases", "tent-coverings", "inner-veil"],
      revealStyle: "sacred-fire",
      implemented: false,
      cameraShot: {
        id: "shot-frames",
        waypoints: [],
        restingPose: { position: [26, 10, 34], target: [-4, 4, 0], fov: 48 },
        durationSec: 2.1,
        easing: "easeInOutCubic",
        interior: false
      }
    },
    {
      id: "ex27-bronze-altar",
      order: 7,
      label: "Bronze Altar & Courtyard Hangings",
      group: "Exodus 27 · The Courtyard",
      verseRefs: [{ book: "Exodus", chapter: 27, verseStart: 1, verseEnd: 19, display: "Exod 27:1–19" }],
      textExcerpt:
        "Five-cubit square acacia altar overlaid with bronze and the 100×50 cubit linen courtyard (3D mesh arrives in Milestone 003).",
      componentMeshTags: ["bronze-altar", "courtyard-hangings", "courtyard-pillars"],
      revealStyle: "sacred-fire",
      implemented: false,
      cameraShot: {
        id: "shot-courtyard",
        waypoints: [{ position: [52, 16, 48], target: [8, 4, 0] }],
        restingPose: { position: [62, 18, 56], target: [4, 4, 0], fov: 48 },
        durationSec: 2.4,
        easing: "easeInOutCubic",
        interior: false
      }
    },
    {
      id: "ex28-garments",
      order: 8,
      label: "Priestly Garments of Aaron",
      group: "Exodus 28 · Holy Garments",
      verseRefs: [{ book: "Exodus", chapter: 28, verseStart: 1, verseEnd: 43, display: "Exod 28:1–43" }],
      textExcerpt:
        "Ephod, breastpiece of judgment with twelve stones, blue robe with pomegranates and bells, and golden plate ‘Holy to the LORD.’ (3D model arrives in Milestone 004).",
      componentMeshTags: ["priest-ephod", "priest-breastpiece", "priest-robe", "priest-turban"],
      revealStyle: "woven-veil",
      implemented: false,
      cameraShot: {
        id: "shot-garments",
        waypoints: [],
        restingPose: { position: [38, 6.2, 22], target: [26, 3.2, 4], fov: 42 },
        durationSec: 2.0,
        easing: "easeInOutCubic",
        interior: false
      }
    },
    {
      id: "ex30-incense-basin",
      order: 9,
      label: "Altar of Incense & Bronze Basin",
      group: "Exodus 30 · Final Furnishings",
      verseRefs: [{ book: "Exodus", chapter: 30, verseStart: 1, verseEnd: 21, display: "Exod 30:1–21" }],
      textExcerpt:
        "Gold-overlaid altar of incense before the veil and the bronze washing basin between tent and altar (3D meshes arrive in Milestone 003).",
      componentMeshTags: ["incense-altar", "bronze-basin"],
      revealStyle: "sacred-fire",
      implemented: false,
      cameraShot: {
        id: "shot-incense-basin",
        waypoints: [],
        restingPose: { position: [30, 8.5, 24], target: [12, 2.5, 0], fov: 46 },
        durationSec: 2.0,
        easing: "easeInOutCubic",
        interior: false
      }
    }
  ]
};

export const futureProjectPlaceholders: readonly ProjectDefinition[] = [
  {
    id: "solomons-temple-planned",
    title: "Solomon’s Temple (1 Kings 6–7)",
    subtitle: "Future Visualization · Reusable Engine",
    scriptureScope: "1 Kings 6–7 (Planned)",
    description:
      "The core engine—camera paths, scripture item list, sacred-fire reveals, and interactive inspection—is designed to host future biblical visualizations.",
    status: "coming-soon",
    scenes: [],
    items: []
  }
];
