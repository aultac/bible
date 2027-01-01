export type Vec3 = readonly [number, number, number];

export type EasingName =
  | "linear"
  | "easeInOutSine"
  | "easeInOutCubic"
  | "easeOutQuart"
  | "smoothstep";

export interface CameraPose {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov?: number;
}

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

export interface VerseRef {
  readonly book: string;
  readonly chapter: number;
  readonly verseStart: number;
  readonly verseEnd?: number;
  readonly display: string;
}

export type RevealStyle = "sacred-fire" | "golden-forge" | "woven-veil" | "instant";

export interface ProjectItem {
  readonly id: string;
  readonly order: number;
  readonly label: string;
  readonly group: string;
  readonly parentId?: string;
  readonly verseRefs: readonly VerseRef[];
  readonly textExcerpt?: string;
  readonly componentMeshTags: readonly string[];
  readonly cameraShot: CameraShot;
  readonly revealStyle?: RevealStyle;
  readonly implemented?: boolean;
}

export interface ScenePreset {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly cameraPose: CameraPose;
}

export interface ProjectSceneDefinition {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly environment: "sinai-desert";
  readonly defaultPose: CameraPose;
  readonly presets: readonly ScenePreset[];
}

export interface ProjectDefinition {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly scriptureScope: string;
  readonly description: string;
  readonly status: "active" | "coming-soon";
  readonly scenes: readonly ProjectSceneDefinition[];
  readonly items: readonly ProjectItem[];
}

export type QualityTier = "low" | "medium" | "high";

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

export type CameraMode = "auto" | "manual";
