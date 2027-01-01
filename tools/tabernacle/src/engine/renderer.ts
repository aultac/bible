import * as THREE from "three";
import { createCameraController, type CameraController } from "./cameraController.ts";
import { createItemRegistry, type ItemRegistry } from "./itemRegistry.ts";
import { createPostProcessing } from "./postProcessing.ts";
import { detectQualityProfile } from "./quality.ts";
import { createRevealSystem, type RevealSystem } from "./revealSystem.ts";
import { loadSinaiDem } from "./sinaiDem.ts";
import { createSinaiEnvironment } from "./sinaiTerrain.ts";
import { createSinaiAtmosphere } from "./skyAtmosphere.ts";
import { createSummitCloud } from "./summitCloud.ts";
import type { CameraPose, ProjectDefinition, QualityProfile } from "./types.ts";

export interface EngineInstance {
  readonly quality: QualityProfile;
  readonly cameraController: CameraController;
  readonly itemRegistry: ItemRegistry;
  readonly revealSystem: RevealSystem;
  readonly loadProject: (project: ProjectDefinition) => void;
  readonly activateItemById: (itemId: string) => void;
  readonly stepNextItem: () => void;
  readonly stepPrevItem: () => void;
  readonly flyToPreset: (presetId: string) => void;
  readonly jumpToPose: (pose: CameraPose) => void;
  readonly toggleSummitGlow: () => boolean;
  readonly isSummitGlowEnabled: () => boolean;
  readonly dispose: () => void;
}

export async function createEngine(
  container: HTMLElement,
  initialProject: ProjectDefinition
): Promise<EngineInstance> {
  const width = Math.max(container.clientWidth, window.innerWidth || 1280);
  const height = Math.max(container.clientHeight, window.innerHeight || 720);

  const quality = detectQualityProfile({
    viewportWidth: width,
    viewportHeight: height,
    devicePixelRatio: window.devicePixelRatio || 1,
    hardwareConcurrency: navigator.hardwareConcurrency,
    userAgent: navigator.userAgent
  });

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true
  });
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.setClearColor(0xc4cdd8, 1);
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const initialSceneDef = initialProject.scenes[0]!;
  const camera = new THREE.PerspectiveCamera(
    initialSceneDef.defaultPose.fov ?? 45,
    width / height,
    0.5,
    18000
  );

  const atmosphere = createSinaiAtmosphere(scene, renderer, quality);
  const dem = await loadSinaiDem("./");
  const sinai = await createSinaiEnvironment(quality, dem, atmosphere.sunDirection);
  scene.add(sinai.group);

  // Volumetric-looking cloud resting on the summit of Ras es-Safsafeh / Jebel Musa (Exod 24:15–18)
  const summitCloud = createSummitCloud([1135, 472, 1310], atmosphere.sunDirection);
  scene.add(summitCloud.group);

  const postProcessing = createPostProcessing(renderer, scene, camera, width, height, quality);
  const cameraController = createCameraController(
    camera,
    renderer.domElement,
    sinai.sampleHeight,
    initialSceneDef.defaultPose
  );

  let currentProject = initialProject;
  const itemRegistry = createItemRegistry(initialProject.items);
  const revealSystem = createRevealSystem();

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const taggedMeshesGroup = new THREE.Group();
  taggedMeshesGroup.name = "project-components-root";
  scene.add(taggedMeshesGroup);

  function resolvePickedItemId(clientX: number, clientY: number): string | null {
    if (taggedMeshesGroup.children.length === 0) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(taggedMeshesGroup.children, true);
    for (const hit of hits) {
      const tag = hit.object.userData["itemMeshTag"];
      if (typeof tag === "string") {
        const matched = itemRegistry.resolveMeshTagToItem(tag);
        if (matched) return matched.id;
      }
    }
    return null;
  }

  function onCanvasMove(e: PointerEvent): void {
    const hovered = resolvePickedItemId(e.clientX, e.clientY);
    itemRegistry.setHoveredItem(hovered);
    renderer.domElement.style.cursor = hovered ? "pointer" : "grab";
  }

  function onCanvasClick(e: MouseEvent): void {
    const picked = resolvePickedItemId(e.clientX, e.clientY);
    if (picked) {
      const item = itemRegistry.selectItem(picked);
      if (item && cameraController.getMode() === "auto") {
        cameraController.flyToShot(item.cameraShot);
      }
    }
  }

  renderer.domElement.addEventListener("pointermove", onCanvasMove);
  renderer.domElement.addEventListener("click", onCanvasClick);

  function onResize(): void {
    const w = Math.max(container.clientWidth, window.innerWidth || 1280);
    const h = Math.max(container.clientHeight, window.innerHeight || 720);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    postProcessing.setSize(w, h);
  }
  window.addEventListener("resize", onResize);

  let rafId = 0;
  let lastTime = performance.now();
  const startTime = lastTime;

  function frame(now: number): void {
    rafId = window.requestAnimationFrame(frame);
    const dtSec = (now - lastTime) * 0.001;
    const elapsedSec = (now - startTime) * 0.001;
    lastTime = now;

    cameraController.update(dtSec, elapsedSec);
    atmosphere.update(elapsedSec);
    summitCloud.update(elapsedSec);
    revealSystem.update(elapsedSec);
    postProcessing.render();
  }
  rafId = window.requestAnimationFrame(frame);

  return {
    quality,
    cameraController,
    itemRegistry,
    revealSystem,

    loadProject(project: ProjectDefinition): void {
      currentProject = project;
      itemRegistry.resetToEmptyPlain();
      const firstScene = project.scenes[0];
      if (firstScene) {
        cameraController.setChooserDrift(false);
        cameraController.flyToPose(firstScene.defaultPose, 1.8);
      }
    },

    activateItemById(itemId: string): void {
      const item = itemRegistry.selectItem(itemId);
      if (!item) return;
      revealSystem.triggerReveal(item.id, item.revealStyle ?? "sacred-fire");
      if (cameraController.getMode() === "auto") {
        cameraController.flyToShot(item.cameraShot);
      }
    },

    stepNextItem(): void {
      const item = itemRegistry.stepNext();
      if (!item) return;
      revealSystem.triggerReveal(item.id, item.revealStyle ?? "sacred-fire");
      if (cameraController.getMode() === "auto") {
        cameraController.flyToShot(item.cameraShot);
      }
    },

    stepPrevItem(): void {
      const item = itemRegistry.stepPrev();
      if (!item) {
        const firstScene = currentProject.scenes[0];
        if (firstScene && cameraController.getMode() === "auto") {
          cameraController.flyToPose(firstScene.defaultPose, 1.6);
        }
        return;
      }
      if (cameraController.getMode() === "auto") {
        cameraController.flyToShot(item.cameraShot);
      }
    },

    flyToPreset(presetId: string): void {
      const firstScene = currentProject.scenes[0];
      const preset = firstScene?.presets.find((p) => p.id === presetId);
      if (!preset) return;
      cameraController.flyToPose(preset.cameraPose, 2.0);
    },

    jumpToPose(pose: CameraPose): void {
      cameraController.setChooserDrift(false);
      cameraController.jumpToPose(pose);
    },

    toggleSummitGlow(): boolean {
      const next = !summitCloud.isGloryGlowEnabled();
      summitCloud.setGloryGlow(next);
      return next;
    },

    isSummitGlowEnabled: () => summitCloud.isGloryGlowEnabled(),

    dispose(): void {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointermove", onCanvasMove);
      renderer.domElement.removeEventListener("click", onCanvasClick);
      cameraController.dispose();
      postProcessing.dispose();
      summitCloud.dispose();
      atmosphere.dispose();
      sinai.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
