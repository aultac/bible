export type Vec3 = readonly [number, number, number];

export type CameraMode = "auto" | "manual";

export type QualityTier = "high" | "medium" | "low";

export type RevealStyle = "sacred-fire" | "instant";

export type ClaimLabel = "[T]" | "[I]" | "[R]";

export interface QualityProfile {
  readonly tier: QualityTier;
  readonly pixelRatio: number;
  readonly shadowMapSize: number;
  readonly terrainSegments: number;
  readonly enablePostProcessing: boolean;
  readonly enableDust: boolean;
  readonly rockCount: number;
  readonly shrubCount: number;
  readonly anisotropy: number;
}

export interface CameraPose {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov?: number;
}

export interface CameraPreset {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly cameraPose: CameraPose;
}

export interface ScriptureRef {
  readonly book: string;
  readonly chapter: number;
  readonly verseStart: number;
  readonly verseEnd?: number;
  readonly display: string;
}

export interface ItemDefinition {
  readonly id: string;
  readonly order: number;
  readonly ref: string;
  readonly chapter: number;
  readonly verse: number;
  readonly sectionHeading: string;
  readonly label: string;
  readonly parentId: string | null;
  readonly claim: ClaimLabel;
  readonly visualNote: string;
  readonly flagged: boolean;
  readonly verseText: string;
  readonly group: string;
  readonly verseRefs: readonly ScriptureRef[];
  readonly textExcerpt: string;
  readonly hasModel: boolean;
  readonly isInterior: boolean;
  readonly cameraPose?: CameraPose;
  readonly revealStyle?: RevealStyle;
  readonly meshTags?: readonly string[];
}

export interface SceneDefinition {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly environment: "sinai-desert" | "temple-mount";
  readonly defaultPose: CameraPose;
  readonly presets: readonly CameraPreset[];
}

export interface ProjectDefinition {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly scriptureScope: string;
  readonly description: string;
  readonly status: "active" | "planned";
  readonly scenes: readonly SceneDefinition[];
  readonly items: readonly ItemDefinition[];
}

export type EasingName =
  | "linear"
  | "easeInOutSine"
  | "easeInOutCubic"
  | "easeOutQuart"
  | "smoothstep";

export interface CameraPathWaypoint {
  readonly position: Vec3;
  readonly target: Vec3;
}

export interface CameraShot {
  readonly id: string;
  readonly waypoints: readonly CameraPathWaypoint[];
  readonly restingPose: CameraPose;
  readonly durationSec: number;
  readonly easing?: EasingName;
  readonly interior?: boolean;
}
