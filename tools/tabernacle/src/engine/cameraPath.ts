import type { CameraPathWaypoint, CameraPose, CameraShot, EasingName, Vec3 } from "./types.ts";

export interface CameraTransition {
  readonly shotId: string;
  readonly points: readonly CameraPathWaypoint[];
  readonly startFov: number;
  readonly endFov: number;
  readonly restingPose: CameraPose;
  readonly durationSec: number;
  readonly easing: EasingName;
}

export interface CameraTransitionSample {
  readonly pose: CameraPose;
  readonly progress: number;
  readonly finished: boolean;
}

export function applyEasing(t: number, easing: EasingName = "easeInOutCubic"): number {
  const u = Math.min(1, Math.max(0, t));
  switch (easing) {
    case "linear":
      return u;
    case "easeInOutSine":
      return 0.5 * (1 - Math.cos(Math.PI * u));
    case "easeInOutCubic":
      return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    case "easeOutQuart":
      return 1 - Math.pow(1 - u, 4);
    case "smoothstep":
      return u * u * (3 - 2 * u);
  }
}

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function sampleCatmullRomVec3(points: readonly Vec3[], t: number): Vec3 {
  if (points.length === 0) {
    return [0, 0, 0];
  }
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (points.length === 1 || t <= 0) {
    return first;
  }
  if (t >= 1) {
    return last;
  }

  const segments = points.length - 1;
  const scaled = t * segments;
  const segIdx = Math.min(segments - 1, Math.floor(scaled));
  const localT = scaled - segIdx;

  const p0 = points[Math.max(0, segIdx - 1)]!;
  const p1 = points[segIdx]!;
  const p2 = points[Math.min(points.length - 1, segIdx + 1)]!;
  const p3 = points[Math.min(points.length - 1, segIdx + 2)]!;

  return [
    catmullRom1D(p0[0], p1[0], p2[0], p3[0], localT),
    catmullRom1D(p0[1], p1[1], p2[1], p3[1], localT),
    catmullRom1D(p0[2], p1[2], p2[2], p3[2], localT)
  ];
}

export function createCameraTransition(
  fromPose: CameraPose,
  shot: CameraShot,
  defaultFov = 50
): CameraTransition {
  const points: CameraPathWaypoint[] = [
    { position: fromPose.position, target: fromPose.target },
    ...shot.waypoints,
    { position: shot.restingPose.position, target: shot.restingPose.target }
  ];

  return {
    shotId: shot.id,
    points,
    startFov: fromPose.fov ?? defaultFov,
    endFov: shot.restingPose.fov ?? defaultFov,
    restingPose: shot.restingPose,
    durationSec: Math.max(0, shot.durationSec),
    easing: shot.easing ?? "easeInOutCubic"
  };
}

/**
 * Evaluates an Auto-mode camera transition at elapsedSec.
 * Intentionally clamps at the resting pose (never loops) so the view stays
 * calm and steady while reading scripture aloud.
 */
export function evaluateCameraTransition(
  transition: CameraTransition,
  elapsedSec: number
): CameraTransitionSample {
  if (transition.durationSec <= 0 || elapsedSec >= transition.durationSec) {
    return {
      pose: {
        position: transition.restingPose.position,
        target: transition.restingPose.target,
        fov: transition.endFov
      },
      progress: 1,
      finished: true
    };
  }

  const rawProgress = Math.max(0, elapsedSec / transition.durationSec);
  const eased = applyEasing(rawProgress, transition.easing);

  const positions = transition.points.map((pt) => pt.position);
  const targets = transition.points.map((pt) => pt.target);

  const position = sampleCatmullRomVec3(positions, eased);
  const target = sampleCatmullRomVec3(targets, eased);
  const fov = transition.startFov + (transition.endFov - transition.startFov) * eased;

  return {
    pose: { position, target, fov },
    progress: rawProgress,
    finished: false
  };
}
