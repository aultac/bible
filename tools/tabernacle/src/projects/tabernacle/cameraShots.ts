import type { CameraPose } from "../../engine/types.ts";
import { TABERNACLE_ZONES } from "./cubitConfig.ts";
import type { GeneratedTabernacleItem } from "./generatedItems.ts";

const [arkX, , arkZ] = TABERNACLE_ZONES.mostHolyPlace;

/**
 * Returns a sensible, data-driven camera shot (resting pose, no looping) for every one
 * of the 232 Tabernacle items:
 * - Sculptural close-up shots tailored to each Ark item (E25-016..E25-033)
 * - Interior shots for sanctuary furniture/curtains/veil
 * - Exterior shots for contributions, courtyard, bronze altar, bronze basin, and outer coverings
 */
export function resolveItemCameraShot(
  item: GeneratedTabernacleItem,
  groundYAt = (_x: number, _z: number) => 0
): { readonly cameraPose: CameraPose; readonly isInterior: boolean } {
  const ay = groundYAt(arkX, arkZ);

  // Tailored close-up sculptural shots for the complete Ark of the Covenant sequence (Exod 25:10–22)
  switch (item.id) {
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
    case "E25-018": // Gold overlay inside (higher cutaway angle looking into chest)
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
    case "E25-031": // Faces toward each other & toward the mercy seat (closer sculptural portrait)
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
    case "E25-033": // "There I will meet with you..." soft radiance between cherubim
      return {
        isInterior: true,
        cameraPose: {
          position: [arkX + 2.85, ay + 1.52, arkZ + 1.65],
          target: [arkX, ay + 0.85, arkZ],
          fov: 38
        }
      };
  }

  // Data-driven default shots by section heading for all other items (placeholder entries until their milestones)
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
    const [tx, , tz] = TABERNACLE_ZONES.tableOfBread;
    const ty = groundYAt(tx, tz);
    return {
      isInterior: true,
      cameraPose: { position: [tx + 3.2, ty + 1.6, tz + 2.6], target: [tx, ty + 0.7, tz], fov: 40 }
    };
  }
  if (heading === "The Golden Lampstand" || heading === "Oil for the Lamp") {
    const [lx, , lz] = TABERNACLE_ZONES.goldenLampstand;
    const ly = groundYAt(lx, lz);
    return {
      isInterior: true,
      cameraPose: { position: [lx + 3.2, ly + 1.7, lz - 2.4], target: [lx, ly + 0.9, lz], fov: 40 }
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

  // The Court of the Tabernacle & general exterior fallback
  const cy = groundYAt(0, 0);
  return {
    isInterior: false,
    cameraPose: { position: [28, cy + 9.5, 26], target: [0, cy + 1.6, 0], fov: 38 }
  };
}
