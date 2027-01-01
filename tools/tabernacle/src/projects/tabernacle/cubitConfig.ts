export type CubitStandard = "common-18in" | "royal-20.6in";

export interface CubitSpec {
  readonly id: CubitStandard;
  readonly label: string;
  readonly shortLabel: string;
  readonly meters: number;
  readonly inches: number;
  readonly note: string;
}

export const CUBIT_SPECS: Readonly<Record<CubitStandard, CubitSpec>> = {
  "common-18in": {
    id: "common-18in",
    label: "Common Cubit (18 in / 45.7 cm)",
    shortLabel: "18 in",
    meters: 0.4572,
    inches: 18,
    note: "ESV footnote default (~18 inches / 45.7 centimeters)"
  },
  "royal-20.6in": {
    id: "royal-20.6in",
    label: "Royal Cubit (20.6 in / 52.3 cm)",
    shortLabel: "Royal 20.6 in",
    meters: 0.52324,
    inches: 20.6,
    note: "Egyptian/Ezekiel royal cubit (~7 handbreadths / 20.6 in / 52.3 cm)"
  }
};

export function cubitsToMeters(cubits: number, standard: CubitStandard = "common-18in"): number {
  return cubits * CUBIT_SPECS[standard].meters;
}

/**
 * Canonical Tabernacle site coordinates on the Plain of er-Raha:
 * - Courtyard center: (0, y, 0), entrance facing East (+X), Sanctuary toward West (-X)
 * - Most Holy Place (10 x 10 cubits) center: West end of the tent (~ -13.7 m, 0)
 * - Ark of the Covenant stands at the center of the Most Holy Place, facing East (+X)
 */
export const TABERNACLE_ZONES = {
  courtyardCenter: [0, 0, 0] as const,
  bronzeAltar: [11.4, 0, 0] as const,
  bronzeBasin: [4.6, 0, 0] as const,
  contributionsPile: [18.5, 0, 6.5] as const,
  holyPlaceCenter: [-6.8, 0, 0] as const,
  tableOfBread: [-6.8, 0, -2.0] as const,
  goldenLampstand: [-6.8, 0, 2.0] as const,
  altarOfIncense: [-10.4, 0, 0] as const,
  mostHolyPlace: [-13.7, 0, 0] as const,
  priestsZone: [8.0, 0, -4.5] as const
};
