import type { QualityProfile, QualityTier } from "./types.ts";

export interface DeviceSignals {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly devicePixelRatio: number;
  readonly hardwareConcurrency?: number;
  readonly userAgent?: string;
}

const MOBILE_UA_PATTERN = /Android|iPhone|iPad|iPod|Mobile/i;

export function getQualityProfile(tier: QualityTier, devicePixelRatio = 1): QualityProfile {
  switch (tier) {
    case "low":
      return {
        tier: "low",
        pixelRatio: Math.min(devicePixelRatio, 1.25),
        shadowMapSize: 1024,
        terrainSegments: 144,
        enablePostProcessing: false,
        enableDust: false,
        rockCount: 160,
        shrubCount: 45,
        anisotropy: 2
      };
    case "medium":
      return {
        tier: "medium",
        pixelRatio: Math.min(devicePixelRatio, 1.5),
        shadowMapSize: 2048,
        terrainSegments: 224,
        enablePostProcessing: true,
        enableDust: false,
        rockCount: 320,
        shrubCount: 90,
        anisotropy: 4
      };
    case "high":
      return {
        tier: "high",
        pixelRatio: Math.min(devicePixelRatio, 2),
        shadowMapSize: 4096,
        terrainSegments: 304,
        enablePostProcessing: true,
        enableDust: false,
        rockCount: 520,
        shrubCount: 140,
        anisotropy: 8
      };
  }
}

export function detectQualityProfile(signals: DeviceSignals): QualityProfile {
  const isMobileUa = MOBILE_UA_PATTERN.test(signals.userAgent ?? "");
  const isSmallScreen = Math.min(signals.viewportWidth, signals.viewportHeight) <= 640;
  const cores = signals.hardwareConcurrency ?? 4;

  if (isMobileUa || isSmallScreen) {
    const tier: QualityTier = cores >= 6 && signals.viewportWidth >= 390 ? "medium" : "low";
    return getQualityProfile(tier, signals.devicePixelRatio);
  }

  if (cores <= 2) {
    return getQualityProfile("medium", signals.devicePixelRatio);
  }

  return getQualityProfile("high", signals.devicePixelRatio);
}
