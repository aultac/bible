import type { CameraPose } from "../../engine/types.ts";
import { TABERNACLE_ZONES } from "./cubitConfig.ts";
import type { GeneratedTabernacleItem } from "./generatedItems.ts";

const [arkX, , arkZ] = TABERNACLE_ZONES.mostHolyPlace;
const [tableX, , tableZ] = TABERNACLE_ZONES.tableOfBread;
const [lampX, , lampZ] = TABERNACLE_ZONES.goldenLampstand;

/**
 * Returns a sensible, data-driven camera shot (resting pose, no looping) for every one
 * of the 232 Tabernacle items:
 * - Sculptural close-up shots tailored to the Ark (E25-016..E25-033),
 *   Table for the Bread of the Presence (E25-034..E25-049),
 *   and Golden Lampstand (E25-050..E25-063)
 * - Interior shots for sanctuary furniture/curtains/veil
 * - Exterior shots for contributions, courtyard, bronze altar, bronze basin, and outer coverings
 */
export function resolveItemCameraShot(
  item: GeneratedTabernacleItem,
  groundYAt = (_x: number, _z: number) => 0
): { readonly cameraPose: CameraPose; readonly isInterior: boolean } {
  const ay = groundYAt(arkX, arkZ);
  const ty = groundYAt(tableX, tableZ);
  const ly = groundYAt(lampX, lampZ);

  // Tailored close-up sculptural shots for Exodus 25 furniture (Ark, Table, Lampstand)
  switch (item.id) {
    // --- Ark of the Covenant (Exod 25:10–22) ---
    case "E25-016": // Acacia wood chest
    case "E25-017": // Gold overlay outside
    case "E25-019": // Gold molding
      return {
        isInterior: true,
        cameraPose: {
          position: [arkX + 2.05, ay + 1.15, arkZ + 1.55],
          target: [arkX, ay + 0.45, arkZ],
          fov: 38
        }
      };
    case "E25-018": // Gold overlay inside
    case "E25-025": // Testimony tablets placed inside
      return {
        isInterior: true,
        cameraPose: {
          position: [arkX + 1.75, ay + 1.65, arkZ + 1.20],
          target: [arkX - 0.05, ay + 0.38, arkZ],
          fov: 38
        }
      };
    case "E25-020": // Four cast gold rings on its four feet
      return {
        isInterior: true,
        cameraPose: {
          position: [arkX + 1.65, ay + 0.52, arkZ + 1.38],
          target: [arkX + 0.20, ay + 0.18, arkZ + 0.25],
          fov: 36
        }
      };
    case "E25-021": // Acacia poles
    case "E25-022": // Poles overlaid with gold
    case "E25-023": // Poles put into rings
    case "E25-024": // Poles remain in rings
      return {
        isInterior: true,
        cameraPose: {
          position: [arkX + 2.65, ay + 1.05, arkZ + 2.25],
          target: [arkX + 0.10, ay + 0.30, arkZ + 0.20],
          fov: 38
        }
      };
    case "E25-026": // Mercy seat
    case "E25-027": // Two cherubim hammered work
    case "E25-028": // One cherub on each end
    case "E25-029": // One piece with mercy seat
      return {
        isInterior: true,
        cameraPose: {
          position: [arkX + 2.25, ay + 1.48, arkZ + 1.45],
          target: [arkX, ay + 1.05, arkZ],
          fov: 36
        }
      };
    case "E25-031": // Faces toward each other & toward the mercy seat
      return {
        isInterior: true,
        cameraPose: {
          position: [arkX + 1.65, ay + 1.42, arkZ + 0.62],
          target: [arkX, ay + 1.22, arkZ],
          fov: 34
        }
      };
    case "E25-030": // Wings spread out above
    case "E25-032": // Mercy seat put on top of ark
    case "E25-033": // Soft radiance between cherubim
      return {
        isInterior: true,
        cameraPose: {
          position: [arkX + 2.85, ay + 1.52, arkZ + 1.65],
          target: [arkX, ay + 0.85, arkZ],
          fov: 38
        }
      };

    // --- Table for the Bread of the Presence (Exod 25:23–30) ---
    // Table stands on the north side (3 cubits north of the centerline), facing south (+Z) into the Holy Place
    case "E25-034": // Bare acacia wood table
    case "E25-035": // Pure gold overlay
      return {
        isInterior: true,
        cameraPose: {
          position: [tableX + 1.45, ty + 1.28, tableZ + 1.98],
          target: [tableX + 0.16, ty + 0.45, tableZ],
          fov: 38
        }
      };
    case "E25-036": // Gold molding around top of table
      return {
        isInterior: true,
        cameraPose: {
          position: [tableX + 1.15, ty + 1.24, tableZ + 1.45],
          target: [tableX + 0.14, ty + 0.68, tableZ],
          fov: 34
        }
      };
    case "E25-037": // Handbreadth rim/frame
    case "E25-038": // Gold molding around the rim
      return {
        isInterior: true,
        cameraPose: {
          position: [tableX + 1.12, ty + 0.78, tableZ + 1.38],
          target: [tableX + 0.18, ty + 0.56, tableZ + 0.12],
          fov: 34
        }
      };
    case "E25-039": // Four gold rings at four corners at its four legs
    case "E25-040": // Rings close to frame, holders for poles
      return {
        isInterior: true,
        cameraPose: {
          position: [tableX + 1.02, ty + 0.68, tableZ + 1.14],
          target: [tableX + 0.32, ty + 0.55, tableZ + 0.18],
          fov: 32
        }
      };
    case "E25-041": // Acacia carrying poles
    case "E25-042": // Poles overlaid with gold
    case "E25-043": // Carried with the poles
      return {
        isInterior: true,
        cameraPose: {
          position: [tableX + 1.75, ty + 1.18, tableZ + 2.28],
          target: [tableX + 0.18, ty + 0.48, tableZ + 0.05],
          fov: 38
        }
      };
    case "E25-044": // Plates
    case "E25-045": // Dishes for incense
    case "E25-046": // Flagons
    case "E25-047": // Bowls for pouring drink offerings
    case "E25-048": // Table utensils of pure gold
      return {
        isInterior: true,
        cameraPose: {
          position: [tableX + 1.08, ty + 1.38, tableZ + 1.18],
          target: [tableX + 0.30, ty + 0.78, tableZ],
          fov: 34
        }
      };
    case "E25-049": // Bread of the Presence (12 loaves in 2 piles + frankincense) — Table Hero
      return {
        isInterior: true,
        cameraPose: {
          position: [tableX + 1.38, ty + 1.44, tableZ + 1.92],
          target: [tableX + 0.18, ty + 0.68, tableZ],
          fov: 36
        }
      };

    // --- Golden Lampstand (Exod 25:31–40) ---
    // Lampstand stands on the south side (3 cubits south of the centerline), facing north (-Z) toward the Table
    case "E25-050": // Lampstand of pure gold, hammered work
    case "E25-051": // Lampstand base
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX + 0.78, ly + 0.52, lampZ - 1.18],
          target: [lampX - 0.12, ly + 0.22, lampZ],
          fov: 36
        }
      };
    case "E25-052": // Central stem
    case "E25-053": // Cups, calyxes & flowers of one piece
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX + 0.92, ly + 0.98, lampZ - 1.85],
          target: [lampX - 0.16, ly + 0.72, lampZ],
          fov: 38
        }
      };
    case "E25-054": // Six branches, three out of each side
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX + 0.95, ly + 1.08, lampZ - 2.15],
          target: [lampX - 0.18, ly + 0.86, lampZ],
          fov: 38
        }
      };
    case "E25-055": // Three almond-blossom cups on East branches
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX + 0.68, ly + 1.02, lampZ - 0.98],
          target: [lampX + 0.20, ly + 0.92, lampZ],
          fov: 32
        }
      };
    case "E25-056": // Three almond-blossom cups on West branches
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX - 0.68, ly + 1.02, lampZ - 0.98],
          target: [lampX - 0.36, ly + 0.92, lampZ],
          fov: 32
        }
      };
    case "E25-057": // Four almond-blossom cups on central shaft
    case "E25-058": // Calyx under each pair of branches
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX + 0.44, ly + 0.86, lampZ - 0.88],
          target: [lampX - 0.08, ly + 0.76, lampZ],
          fov: 32
        }
      };
    case "E25-059": // Single piece of hammered pure gold
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX + 1.05, ly + 1.05, lampZ - 2.18],
          target: [lampX - 0.18, ly + 0.76, lampZ],
          fov: 38
        }
      };
    case "E25-060": // Seven oil lamps
    case "E25-061": // Seven lamps lit, giving light in front (-Z)
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX + 0.72, ly + 1.62, lampZ - 1.38],
          target: [lampX - 0.12, ly + 1.32, lampZ - 0.04],
          fov: 34
        }
      };
    case "E25-062": // Pure gold tongs and trays
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX + 0.86, ly + 0.52, lampZ - 0.78],
          target: [lampX + 0.24, ly + 0.06, lampZ - 0.08],
          fov: 32
        }
      };
    case "E25-063": // Talent of pure gold — Lampstand Hero
      return {
        isInterior: true,
        cameraPose: {
          position: [lampX + 1.16, ly + 1.06, lampZ - 2.68],
          target: [lampX - 0.24, ly + 0.78, lampZ],
          fov: 38
        }
      };
  }

  // Data-driven default shots by section heading for all other items
  const heading = item.sectionHeading;

  if (heading === "Contributions for the Sanctuary") {
    const [cx, , cz] = TABERNACLE_ZONES.contributionsPile;
    const cy = groundYAt(cx, cz);
    return {
      isInterior: false,
      cameraPose: { position: [cx + 8, cy + 4.2, cz + 9], target: [cx, cy + 0.8, cz], fov: 40 }
    };
  }
  if (heading === "The Table for Bread") {
    return {
      isInterior: true,
      cameraPose: { position: [tableX + 1.15, ty + 1.24, tableZ + 1.48], target: [tableX, ty + 0.66, tableZ], fov: 36 }
    };
  }
  if (heading === "The Golden Lampstand" || heading === "Oil for the Lamp") {
    return {
      isInterior: true,
      cameraPose: { position: [lampX + 1.15, ly + 1.05, lampZ - 2.15], target: [lampX, ly + 0.76, lampZ], fov: 38 }
    };
  }
  if (heading === "The Altar of Incense" || heading === "The Anointing Oil and Incense") {
    const [ix, , iz] = TABERNACLE_ZONES.altarOfIncense;
    const iy = groundYAt(ix, iz);
    return {
      isInterior: true,
      cameraPose: { position: [ix + 3.0, iy + 1.5, iz + 2.2], target: [ix, iy + 0.8, iz], fov: 40 }
    };
  }
  if (heading === "The Tabernacle") {
    const [hx, , hz] = TABERNACLE_ZONES.holyPlaceCenter;
    const hy = groundYAt(hx, hz);
    const isOuter = /goats|rams|skins|frame|bar|base|pillar|screen/i.test(item.label);
    return {
      isInterior: !isOuter,
      cameraPose: isOuter
        ? { position: [hx + 18, hy + 6.5, hz + 16], target: [hx, hy + 2.4, hz], fov: 38 }
        : { position: [hx + 5.5, hy + 2.1, hz + 1.8], target: [hx - 4.0, hy + 1.8, hz], fov: 42 }
    };
  }
  if (heading === "The Bronze Altar") {
    const [bx, , bz] = TABERNACLE_ZONES.bronzeAltar;
    const by = groundYAt(bx, bz);
    return {
      isInterior: false,
      cameraPose: { position: [bx + 7.5, by + 3.2, bz + 6.5], target: [bx, by + 1.1, bz], fov: 38 }
    };
  }
  if (heading === "The Bronze Basin" || heading === "The Census Tax") {
    const [bx, , bz] = TABERNACLE_ZONES.bronzeBasin;
    const by = groundYAt(bx, bz);
    return {
      isInterior: false,
      cameraPose: { position: [bx + 5.5, by + 2.5, bz + 5.2], target: [bx, by + 0.9, bz], fov: 38 }
    };
  }
  if (heading === "The Priests’ Garments" || heading === "The Ephod" || heading === "The Breastpiece") {
    const [px, , pz] = TABERNACLE_ZONES.priestsZone;
    const py = groundYAt(px, pz);
    return {
      isInterior: false,
      cameraPose: { position: [px + 3.4, py + 1.65, pz + 2.6], target: [px, py + 1.25, pz], fov: 38 }
    };
  }

  const cy = groundYAt(0, 0);
  return {
    isInterior: false,
    cameraPose: { position: [28, cy + 9.5, 26], target: [0, cy + 1.6, 0], fov: 38 }
  };
}
