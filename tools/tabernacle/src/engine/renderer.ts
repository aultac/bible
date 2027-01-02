import * as THREE from "three";
import { createCameraController, type CameraController } from "./cameraController.ts";
import { loadItemScores, type ItemImaginationScore } from "./imaginationMeter.ts";
import { createItemRegistry, type ItemRegistry } from "./itemRegistry.ts";
import { createPostProcessing } from "./postProcessing.ts";
import { detectQualityProfile } from "./quality.ts";
import { createRevealSystem, type RevealSystem } from "./revealSystem.ts";
import { createEmberBurstSystem } from "./sacredFireReveal.ts";
import { loadSinaiDem } from "./sinaiDem.ts";
import { createSinaiEnvironment } from "./sinaiTerrain.ts";
import { createSinaiAtmosphere } from "./skyAtmosphere.ts";
import { createSummitCloud } from "./summitCloud.ts";
import type { CameraPose, ProjectDefinition, QualityProfile } from "./types.ts";
import { createArkOfTheCovenant } from "../projects/tabernacle/arkBuilder.ts";
import { createGoldenLampstand } from "../projects/tabernacle/lampstandBuilder.ts";
import { createTableOfBread } from "../projects/tabernacle/tableBuilder.ts";
import type { CubitStandard } from "../projects/tabernacle/cubitConfig.ts";
import { buildTabernacleItems } from "../projects/tabernacle/project.ts";

export interface EngineInstance {
  readonly quality: QualityProfile;
  readonly cameraController: CameraController;
  readonly itemRegistry: ItemRegistry;
  readonly revealSystem: RevealSystem;
  readonly getItemScores: () => ReadonlyMap<string, ItemImaginationScore>;
  readonly loadProject: (project: ProjectDefinition) => void;
  readonly selectItemById: (itemId: string, options?: { expand?: boolean; ensureRevealed?: boolean; flyCamera?: boolean }) => void;
  readonly revealThroughItem: (itemId: string) => void;
  readonly stepNextItem: () => void;
  readonly stepPrevItem: () => void;
  readonly flyToPreset: (presetId: string) => void;
  readonly jumpToPose: (pose: CameraPose) => void;
  readonly toggleSummitGlow: () => boolean;
  readonly isSummitGlowEnabled: () => boolean;
  readonly setCubitStandard: (standard: CubitStandard) => void;
  readonly getCubitStandard: () => CubitStandard;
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
    initialSceneDef.defaultPose.fov ?? 34,
    width / height,
    0.15,
    18000
  );

  const atmosphere = createSinaiAtmosphere(scene, renderer, quality);
  const [dem, itemScores] = await Promise.all([loadSinaiDem("./"), loadItemScores("./")]);
  const sinai = await createSinaiEnvironment(quality, dem, atmosphere.sunDirection);
  scene.add(sinai.group);

  // Seated orographic summit cloud resting on & wrapping Ras es-Safsafeh's upper crags (Exod 24:15–18)
  const summitCloud = createSummitCloud([1135, 412, 1315], atmosphere.sunDirection);
  scene.add(summitCloud.group);

  // Sacred-fire rising ember particle pool for item reveals
  const emberBursts = createEmberBurstSystem(quality);
  scene.add(emberBursts.group);

  // Build ground-accurate 232-item catalog and Ark of the Covenant geometry
  let cubitStandard: CubitStandard = "common-18in";
  const groundedItems = buildTabernacleItems(sinai.sampleHeight);
  let currentProject: ProjectDefinition = {
    ...initialProject,
    items: groundedItems
  };

  const taggedMeshesGroup = new THREE.Group();
  taggedMeshesGroup.name = "project-components-root";
  scene.add(taggedMeshesGroup);

  const ark = createArkOfTheCovenant(sinai.sampleHeight, cubitStandard, quality);
  const table = createTableOfBread(sinai.sampleHeight, cubitStandard, quality);
  const lampstand = createGoldenLampstand(sinai.sampleHeight, cubitStandard, quality);
  taggedMeshesGroup.add(ark.group, table.group, lampstand.group);

  const postProcessing = createPostProcessing(renderer, scene, camera, width, height, quality);
  const cameraController = createCameraController(
    camera,
    renderer.domElement,
    sinai.sampleHeight,
    initialSceneDef.defaultPose
  );

  const itemRegistry = createItemRegistry(currentProject.items);
  const revealSystem = createRevealSystem();

  // Sync Ark 3D visibility, dissolve, and highlights whenever registry state updates
  let lastNewlyRevealedId: string | null = null;
  let lastNewlyHiddenId: string | null = null;

  const unsubscribeRegistry = itemRegistry.subscribe((state) => {
    const syncPayload = {
      revealedIds: state.revealedIds,
      activeItemId: state.activeItemId,
      hoveredItemId: state.hoveredItemId,
      highlightAll: state.highlightAll,
      newlyRevealedId: lastNewlyRevealedId,
      newlyHiddenId: lastNewlyHiddenId
    };
    ark.syncState(syncPayload);
    table.syncState(syncPayload);
    lampstand.syncState(syncPayload);
    lastNewlyRevealedId = null;
    lastNewlyHiddenId = null;
  });

  // 3D Hover & Click Raycasting for Ark components
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let pointerDownX = 0;
  let pointerDownY = 0;

  function resolvePickedItemId(clientX: number, clientY: number): string | null {
    if (taggedMeshesGroup.children.length === 0) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const hits = raycaster.intersectObjects(taggedMeshesGroup.children, true);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      let node: THREE.Object3D | null = hit.object;
      let visibleChain = true;
      while (node) {
        if (!node.visible) {
          visibleChain = false;
          break;
        }
        const tag = node.userData["itemId"] as string | undefined;
        if (tag && visibleChain) {
          return itemRegistry.resolveItemByMeshTag(tag);
        }
        node = node.parent;
      }
    }
    return null;
  }

  function onPointerDown(ev: PointerEvent): void {
    pointerDownX = ev.clientX;
    pointerDownY = ev.clientY;
  }

  function onPointerMove(ev: PointerEvent): void {
    const picked = resolvePickedItemId(ev.clientX, ev.clientY);
    itemRegistry.setHoveredItem(picked);
    renderer.domElement.style.cursor = picked ? "pointer" : "";
  }

  function onPointerUp(ev: PointerEvent): void {
    // Ignore drags (camera look)
    if (Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY) > 6) return;
    const picked = resolvePickedItemId(ev.clientX, ev.clientY);
    if (picked) {
      itemRegistry.selectItem(picked, { expand: true });
    }
  }

  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerup", onPointerUp);

  function spawnItemEmbers(itemId: string): void {
    const box = ark.getItemBoundingBox(itemId) ?? table.getItemBoundingBox(itemId) ?? lampstand.getItemBoundingBox(itemId);
    if (box) {
      emberBursts.spawnBurst(box, 1.0);
    }
  }

  function flyToItemIfAuto(pose: CameraPose | undefined): void {
    if (pose && cameraController.getMode() === "auto") {
      cameraController.flyToPose(pose, 1.35);
    }
  }

  function stepNextItem(): void {
    const stateBefore = itemRegistry.getState();
    const upcoming = stateBefore.items[stateBefore.revealedCount];
    if (!upcoming) return;
    lastNewlyRevealedId = upcoming.id;
    const next = itemRegistry.stepNext();
    if (!next) return;
    revealSystem.triggerReveal(next.id, next.revealStyle ?? "sacred-fire", 1.35);
    spawnItemEmbers(next.id);
    flyToItemIfAuto(next.cameraPose);
  }

  function stepPrevItem(): void {
    const stateBefore = itemRegistry.getState();
    if (stateBefore.revealedCount <= 0) return;
    const hiding = stateBefore.items[stateBefore.revealedCount - 1]!;
    lastNewlyHiddenId = hiding.id;
    const hidden = itemRegistry.stepPrev();
    if (!hidden) return;
    revealSystem.cancelReveal(hidden.id);
    spawnItemEmbers(hidden.id);
    const afterState = itemRegistry.getState();
    const active = afterState.activeItemId
      ? afterState.items.find((i) => i.id === afterState.activeItemId)
      : null;
    if (active?.cameraPose) {
      flyToItemIfAuto(active.cameraPose);
    }
  }

  function selectItemById(
    itemId: string,
    options?: { expand?: boolean; ensureRevealed?: boolean; flyCamera?: boolean }
  ): void {
    const prevRevealed = itemRegistry.getState().revealedIds;
    if (options?.ensureRevealed && !prevRevealed.has(itemId)) {
      lastNewlyRevealedId = itemId;
    }
    const item = itemRegistry.selectItem(itemId, options);
    if (!item) return;
    if (options?.ensureRevealed && !prevRevealed.has(itemId)) {
      revealSystem.triggerReveal(item.id, item.revealStyle ?? "sacred-fire", 1.35);
      spawnItemEmbers(item.id);
    }
    if (options?.flyCamera !== false) {
      flyToItemIfAuto(item.cameraPose);
    }
  }

  function revealThroughItem(itemId: string): void {
    lastNewlyRevealedId = itemId;
    const newly = itemRegistry.revealThrough(itemId);
    const target = itemRegistry.getState().items.find((i) => i.id === itemId);
    if (newly.length > 0 && target) {
      revealSystem.triggerReveal(target.id, target.revealStyle ?? "sacred-fire", 1.35);
      spawnItemEmbers(target.id);
    }
    if (target?.cameraPose) {
      flyToItemIfAuto(target.cameraPose);
    }
  }

  function loadProject(project: ProjectDefinition): void {
    currentProject =
      project.id === "tabernacle-construction"
        ? { ...project, items: buildTabernacleItems(sinai.sampleHeight) }
        : project;
    itemRegistry.setItems(currentProject.items);
    const sceneDef = currentProject.scenes[0];
    if (sceneDef) {
      cameraController.setChooserDrift(false);
      cameraController.setMode("auto");
      cameraController.flyToPose(sceneDef.defaultPose, 1.4);
    }
  }

  function flyToPreset(presetId: string): void {
    const sceneDef = currentProject.scenes[0];
    const preset = sceneDef?.presets.find((p) => p.id === presetId);
    if (preset) {
      cameraController.setMode("auto");
      cameraController.flyToPose(preset.cameraPose, 1.45);
    }
  }

  function jumpToPose(pose: CameraPose): void {
    cameraController.setChooserDrift(false);
    cameraController.jumpToPose(pose);
  }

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
  let lastTimeMs = performance.now();
  const startTimeMs = lastTimeMs;

  function animate(nowMs: number): void {
    rafId = window.requestAnimationFrame(animate);
    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
    lastTimeMs = nowMs;
    const elapsedSec = (nowMs - startTimeMs) / 1000;

    cameraController.update(dtSec, elapsedSec);
    atmosphere.update(elapsedSec);
    summitCloud.update(elapsedSec);
    revealSystem.update(elapsedSec);
    ark.update(dtSec, elapsedSec);
    table.update(dtSec, elapsedSec);
    lampstand.update(dtSec, elapsedSec);
    emberBursts.update(dtSec);
    postProcessing.render();
  }

  rafId = window.requestAnimationFrame(animate);

  return {
    quality,
    cameraController,
    itemRegistry,
    revealSystem,
    getItemScores: () => itemScores,
    loadProject,
    selectItemById,
    revealThroughItem,
    stepNextItem,
    stepPrevItem,
    flyToPreset,
    jumpToPose,
    toggleSummitGlow: () => {
      const next = !summitCloud.isGloryGlowEnabled();
      summitCloud.setGloryGlow(next);
      return next;
    },
    isSummitGlowEnabled: () => summitCloud.isGloryGlowEnabled(),
    setCubitStandard: (standard: CubitStandard) => {
      cubitStandard = standard;
      ark.setCubitStandard(standard);
      table.setCubitStandard(standard);
      lampstand.setCubitStandard(standard);
    },
    getCubitStandard: () => cubitStandard,
    dispose: () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      unsubscribeRegistry();
      cameraController.dispose();
      postProcessing.dispose();
      ark.dispose();
      table.dispose();
      lampstand.dispose();
      emberBursts.dispose();
      summitCloud.dispose();
      sinai.dispose();
      atmosphere.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
