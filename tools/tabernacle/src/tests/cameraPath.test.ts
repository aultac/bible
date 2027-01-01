import { describe, expect, it } from "vitest";
import {
  applyEasing,
  createCameraTransition,
  evaluateCameraTransition,
  sampleCatmullRomVec3
} from "../engine/cameraPath.ts";
import type { CameraPose, CameraShot } from "../engine/types.ts";

describe("cameraPath utilities", () => {
  it("evaluates all easing functions cleanly at boundaries and midpoint", () => {
    const easings = ["linear", "easeInOutSine", "easeInOutCubic", "easeOutQuart", "smoothstep"] as const;
    for (const easing of easings) {
      expect(applyEasing(0, easing)).toBeCloseTo(0, 6);
      expect(applyEasing(1, easing)).toBeCloseTo(1, 6);
      expect(applyEasing(-0.5, easing)).toBe(0);
      expect(applyEasing(2.0, easing)).toBe(1);
    }
    expect(applyEasing(0.5, "easeInOutCubic")).toBeCloseTo(0.5, 6);
    expect(applyEasing(0.5, "easeOutQuart")).toBeGreaterThan(0.5);
  });

  it("samples Catmull-Rom spline smoothly through start, waypoints, and end", () => {
    const pts = [
      [0, 10, 100],
      [20, 15, 50],
      [10, 6, 15]
    ] as const;

    expect(sampleCatmullRomVec3(pts, 0)).toEqual([0, 10, 100]);
    expect(sampleCatmullRomVec3(pts, 1)).toEqual([10, 6, 15]);

    const mid = sampleCatmullRomVec3(pts, 0.5);
    expect(mid[0]).toBeCloseTo(20, 5);
    expect(mid[1]).toBeCloseTo(15, 5);
    expect(mid[2]).toBeCloseTo(50, 5);
  });

  it("flies smoothly to restingPose and holds without looping past duration", () => {
    const from: CameraPose = { position: [30, 20, 120], target: [0, 40, -300], fov: 50 };
    const shot: CameraShot = {
      id: "shot-ark-test",
      waypoints: [{ position: [12, 8, 40], target: [-4, 4, 0] }],
      restingPose: { position: [-4, 4, 16], target: [-10, 2, 0], fov: 42 },
      durationSec: 2.0,
      easing: "easeInOutCubic",
      interior: true
    };

    const transition = createCameraTransition(from, shot);

    const startSample = evaluateCameraTransition(transition, 0);
    expect(startSample.finished).toBe(false);
    expect(startSample.pose.position).toEqual([30, 20, 120]);
    expect(startSample.pose.fov).toBeCloseTo(50, 5);

    const midSample = evaluateCameraTransition(transition, 1.0);
    expect(midSample.finished).toBe(false);
    expect(midSample.progress).toBeCloseTo(0.5, 5);
    expect(midSample.pose.fov).toBeCloseTo(46, 5);

    const endSample = evaluateCameraTransition(transition, 2.0);
    expect(endSample.finished).toBe(true);
    expect(endSample.progress).toBe(1);
    expect(endSample.pose.position).toEqual([-4, 4, 16]);
    expect(endSample.pose.target).toEqual([-10, 2, 0]);
    expect(endSample.pose.fov).toBeCloseTo(42, 5);

    // Must NOT loop after resting
    const wayPastEnd = evaluateCameraTransition(transition, 15.0);
    expect(wayPastEnd.finished).toBe(true);
    expect(wayPastEnd.pose.position).toEqual([-4, 4, 16]);
    expect(wayPastEnd.pose.target).toEqual([-10, 2, 0]);
  });
});
