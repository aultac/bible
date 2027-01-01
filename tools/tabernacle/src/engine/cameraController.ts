import * as THREE from "three";
import {
  createCameraTransition,
  evaluateCameraTransition,
  type CameraTransition
} from "./cameraPath.ts";
import type { CameraMode, CameraPose, CameraShot, Vec3 } from "./types.ts";

/**
 * Single setting constant controlling look-drag direction across mouse & 1-finger touch.
 * true  = "Grab World" (Aaron's preferred direction, inverted on both axes from 001)
 * false = "Turn Head"  (original 001 direction)
 */
export const DEFAULT_INVERT_LOOK_DRAG = true;
const INVERT_LOOK_STORAGE_KEY = "tabernacle:invertLookDrag";

function loadPersistedInvertLookDrag(): boolean {
  try {
    const raw = window.localStorage.getItem(INVERT_LOOK_STORAGE_KEY);
    if (raw === "true") return true;
    if (raw === "false") return false;
  } catch {
    // Ignore storage unavailability (private mode / headless)
  }
  return DEFAULT_INVERT_LOOK_DRAG;
}

export interface CameraController {
  readonly getMode: () => CameraMode;
  readonly setMode: (mode: CameraMode) => void;
  readonly getPose: () => CameraPose;
  readonly jumpToPose: (pose: CameraPose) => void;
  readonly flyToShot: (shot: CameraShot) => void;
  readonly flyToPose: (pose: CameraPose, durationSec?: number) => void;
  readonly setChooserDrift: (enabled: boolean) => void;
  readonly update: (dtSec: number, elapsedSec: number) => void;
  readonly subscribeMode: (listener: (mode: CameraMode) => void) => () => void;
  readonly getInvertLookDrag: () => boolean;
  readonly setInvertLookDrag: (inverted: boolean) => void;
  readonly toggleInvertLookDrag: () => boolean;
  readonly subscribeInvertLookDrag: (listener: (inverted: boolean) => void) => () => void;
  readonly dispose: () => void;
}

const MIN_GROUND_CLEARANCE = 0.35;
const MAX_PITCH = THREE.MathUtils.degToRad(78);
const MIN_PITCH = THREE.MathUtils.degToRad(-72);

function toVec3(v: THREE.Vector3): Vec3 {
  return [v.x, v.y, v.z];
}

export function createCameraController(
  camera: THREE.PerspectiveCamera,
  domElement: HTMLElement,
  sampleHeight: (x: number, z: number) => number,
  initialPose: CameraPose
): CameraController {
  let mode: CameraMode = "auto";
  let chooserDrift = true;
  let activeTransition: CameraTransition | null = null;
  let transitionElapsed = 0;

  // Manual fly state
  const targetVec = new THREE.Vector3(...initialPose.target);
  const lookDir = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  let yaw = 0;
  let pitch = 0;

  const keysHeld = new Set<string>();
  let isDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  // Touch state for mobile orbit/pan/zoom
  let touchMode: "none" | "look" | "pinch-pan" = "none";
  let lastTouchDist = 0;
  let lastTouchMidX = 0;
  let lastTouchMidY = 0;

  const modeListeners = new Set<(m: CameraMode) => void>();
  let invertLookDrag = loadPersistedInvertLookDrag();
  const invertListeners = new Set<(inverted: boolean) => void>();
  function setInvertLookDrag(inverted: boolean): void {
    if (invertLookDrag === inverted) return;
    invertLookDrag = inverted;
    try { window.localStorage.setItem(INVERT_LOOK_STORAGE_KEY, String(inverted)); } catch {}
    for (const fn of invertListeners) fn(invertLookDrag);
  }

  function syncAnglesFromCamera(): void {
    camera.getWorldDirection(lookDir);
    yaw = Math.atan2(-lookDir.x, -lookDir.z);
    pitch = Math.asin(THREE.MathUtils.clamp(lookDir.y, -0.999, 0.999));
  }

  function applyPose(pose: CameraPose): void {
    camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    targetVec.set(pose.target[0], pose.target[1], pose.target[2]);
    const minGround = sampleHeight(camera.position.x, camera.position.z) + MIN_GROUND_CLEARANCE;
    if (camera.position.y < minGround) {
      camera.position.y = minGround;
    }
    if (pose.fov !== undefined && Math.abs(camera.fov - pose.fov) > 0.01) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(targetVec);
    syncAnglesFromCamera();
  }

  function getCurrentPose(): CameraPose {
    camera.getWorldDirection(lookDir);
    const lookTarget = camera.position.clone().addScaledVector(lookDir, 45);
    return {
      position: toVec3(camera.position),
      target: toVec3(lookTarget),
      fov: camera.fov
    };
  }

  function emitMode(): void {
    for (const fn of modeListeners) {
      fn(mode);
    }
  }

  function setMode(next: CameraMode): void {
    if (mode === next) return;
    mode = next;
    if (mode === "manual") {
      activeTransition = null;
      syncAnglesFromCamera();
    }
    emitMode();
  }

  function applyYawPitch(): void {
    pitch = THREE.MathUtils.clamp(pitch, MIN_PITCH, MAX_PITCH);
    const cosP = Math.cos(pitch);
    lookDir.set(-Math.sin(yaw) * cosP, Math.sin(pitch), -Math.cos(yaw) * cosP).normalize();
    targetVec.copy(camera.position).addScaledVector(lookDir, 45);
    camera.lookAt(targetVec);
  }

  function clampAboveTerrain(): void {
    const floor = sampleHeight(camera.position.x, camera.position.z) + MIN_GROUND_CLEARANCE;
    if (camera.position.y < floor) {
      camera.position.y = floor;
    }
    // Keep within scenic 6.6 km Sinai valley bounds
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -2400, 2400);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -2400, 2400);
    camera.position.y = Math.min(camera.position.y, 950);
  }

  // --- Desktop & Mobile Input Handlers ---
  function onKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;
    // Arrow keys are intentionally NOT bound to camera movement (reserved for teaching item list)
    if (
      code === "KeyW" ||
      code === "KeyA" ||
      code === "KeyS" ||
      code === "KeyD" ||
      code === "KeyQ" ||
      code === "KeyE" ||
      code === "ShiftLeft" ||
      code === "ShiftRight"
    ) {
      keysHeld.add(code);
      if (!chooserDrift && mode === "auto") {
        setMode("manual");
      }
    }
  }

  function onKeyUp(e: KeyboardEvent): void {
    keysHeld.delete(e.code);
  }

  function onPointerDown(e: PointerEvent): void {
    if (e.pointerType === "touch") return; // handled by touch events for multi-touch
    if (e.button !== 0 && e.button !== 2) return;
    isDragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    if (!chooserDrift && mode === "auto") {
      setMode("manual");
    }
  }

  function onPointerMove(e: PointerEvent): void {
    if (!isDragging || e.pointerType === "touch") return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    const sensitivity = 0.0034;
    const dragSign = invertLookDrag ? -1 : 1;
    yaw -= dx * sensitivity * dragSign;
    pitch -= dy * sensitivity * dragSign;
    applyYawPitch();
  }

  function onPointerUp(): void {
    isDragging = false;
  }

  function onWheel(e: WheelEvent): void {
    if (chooserDrift) return;
    e.preventDefault();
    if (mode === "auto") setMode("manual");
    camera.getWorldDirection(forward);
    const step = -Math.sign(e.deltaY) * Math.min(28, Math.max(3, camera.position.y * 0.25));
    camera.position.addScaledVector(forward, step);
    clampAboveTerrain();
    applyYawPitch();
  }

  function onContextMenu(e: MouseEvent): void {
    e.preventDefault();
  }

  function onTouchStart(e: TouchEvent): void {
    if (chooserDrift) return;
    if (e.touches.length === 1) {
      touchMode = "look";
      lastPointerX = e.touches[0]!.clientX;
      lastPointerY = e.touches[0]!.clientY;
      if (mode === "auto") setMode("manual");
    } else if (e.touches.length === 2) {
      touchMode = "pinch-pan";
      const t0 = e.touches[0]!;
      const t1 = e.touches[1]!;
      lastTouchDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      lastTouchMidX = (t0.clientX + t1.clientX) * 0.5;
      lastTouchMidY = (t0.clientY + t1.clientY) * 0.5;
      if (mode === "auto") setMode("manual");
    }
  }

  function onTouchMove(e: TouchEvent): void {
    if (chooserDrift) return;
    if (e.touches.length === 1 && touchMode === "look") {
      e.preventDefault();
      const t = e.touches[0]!;
      const dx = t.clientX - lastPointerX;
      const dy = t.clientY - lastPointerY;
      lastPointerX = t.clientX;
      lastPointerY = t.clientY;
      const dragSign = invertLookDrag ? -1 : 1;
      yaw -= dx * 0.0042 * dragSign;
      pitch -= dy * 0.0042 * dragSign;
      applyYawPitch();
    } else if (e.touches.length === 2 && touchMode === "pinch-pan") {
      e.preventDefault();
      const t0 = e.touches[0]!;
      const t1 = e.touches[1]!;
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const midX = (t0.clientX + t1.clientX) * 0.5;
      const midY = (t0.clientY + t1.clientY) * 0.5;

      const deltaDist = dist - lastTouchDist;
      const deltaX = midX - lastTouchMidX;
      const deltaY = midY - lastTouchMidY;
      lastTouchDist = dist;
      lastTouchMidX = midX;
      lastTouchMidY = midY;

      camera.getWorldDirection(forward);
      right.crossVectors(forward, up).normalize();
      camera.position.addScaledVector(forward, deltaDist * 0.35);
      camera.position.addScaledVector(right, -deltaX * 0.18);
      camera.position.y += deltaY * 0.16;
      clampAboveTerrain();
      applyYawPitch();
    }
  }

  function onTouchEnd(e: TouchEvent): void {
    if (e.touches.length === 0) {
      touchMode = "none";
    } else if (e.touches.length === 1) {
      touchMode = "look";
      lastPointerX = e.touches[0]!.clientX;
      lastPointerY = e.touches[0]!.clientY;
    }
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  domElement.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  domElement.addEventListener("wheel", onWheel, { passive: false });
  domElement.addEventListener("contextmenu", onContextMenu);
  domElement.addEventListener("touchstart", onTouchStart, { passive: true });
  domElement.addEventListener("touchmove", onTouchMove, { passive: false });
  domElement.addEventListener("touchend", onTouchEnd);

  applyPose(initialPose);

  return {
    getMode: () => mode,
    getInvertLookDrag: () => invertLookDrag,
    setInvertLookDrag,
    toggleInvertLookDrag: () => {
      setInvertLookDrag(!invertLookDrag);
      return invertLookDrag;
    },
    subscribeInvertLookDrag: (listener: (inverted: boolean) => void) => {
      invertListeners.add(listener);
      listener(invertLookDrag);
      return () => { invertListeners.delete(listener); };
    },
    setMode,
    getPose: getCurrentPose,

    jumpToPose(pose: CameraPose): void {
      activeTransition = null;
      applyPose(pose);
    },

    flyToShot(shot: CameraShot): void {
      if (mode !== "auto") setMode("auto");
      activeTransition = createCameraTransition(getCurrentPose(), shot, camera.fov);
      transitionElapsed = 0;
    },

    flyToPose(pose: CameraPose, durationSec = 2.2): void {
      const shot: CameraShot = {
        id: "preset-fly",
        waypoints: [],
        restingPose: pose,
        durationSec,
        easing: "easeInOutCubic"
      };
      if (mode !== "auto") setMode("auto");
      activeTransition = createCameraTransition(getCurrentPose(), shot, camera.fov);
      transitionElapsed = 0;
    },

    setChooserDrift(enabled: boolean): void {
      chooserDrift = enabled;
      if (enabled) {
        activeTransition = null;
      }
    },

    update(dtSec: number, elapsedSec: number): void {
      const clampedDt = Math.min(dtSec, 0.1);

      if (chooserDrift) {
        // Serene, slow cinematic drift across the Plain of Assembly toward Mount Sinai
        const angle = Math.sin(elapsedSec * 0.065) * 0.24;
        const x = -220 + Math.sin(angle) * 85;
        const z = -240 + Math.cos(angle) * 70;
        const y = 24 + Math.sin(elapsedSec * 0.11) * 4.0;
        applyPose({
          position: [x, y, z],
          target: [1125, 255, 1297],
          fov: 45
        });
        return;
      }

      if (mode === "auto" && activeTransition) {
        transitionElapsed += clampedDt;
        const sample = evaluateCameraTransition(activeTransition, transitionElapsed);
        applyPose(sample.pose);
        if (sample.finished) {
          activeTransition = null;
        }
        return;
      }

      if (mode === "manual" && keysHeld.size > 0) {
        const boost = keysHeld.has("ShiftLeft") || keysHeld.has("ShiftRight") ? 2.6 : 1.0;
        const speed = (26 + Math.min(55, camera.position.y * 0.4)) * boost * clampedDt;

        camera.getWorldDirection(forward);
        right.crossVectors(forward, up).normalize();

        if (keysHeld.has("KeyW")) camera.position.addScaledVector(forward, speed);
        if (keysHeld.has("KeyS")) camera.position.addScaledVector(forward, -speed);
        if (keysHeld.has("KeyD")) camera.position.addScaledVector(right, speed);
        if (keysHeld.has("KeyA")) camera.position.addScaledVector(right, -speed);
        if (keysHeld.has("KeyE")) camera.position.y += speed * 0.85;
        if (keysHeld.has("KeyQ")) camera.position.y -= speed * 0.85;

        clampAboveTerrain();
        applyYawPitch();
      }
    },

    subscribeMode(listener: (m: CameraMode) => void): () => void {
      modeListeners.add(listener);
      listener(mode);
      return () => {
        modeListeners.delete(listener);
      };
    },

    dispose(): void {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      domElement.removeEventListener("wheel", onWheel);
      domElement.removeEventListener("contextmenu", onContextMenu);
      domElement.removeEventListener("touchstart", onTouchStart);
      domElement.removeEventListener("touchmove", onTouchMove);
      domElement.removeEventListener("touchend", onTouchEnd);
    }
  };
}
