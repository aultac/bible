import "./styles.css";
import { bindTeachingHotkeys } from "../engine/input.ts";
import { createEngine } from "../engine/renderer.ts";
import type { CameraPose, ProjectDefinition } from "../engine/types.ts";
import { futureProjectPlaceholders, tabernacleProject } from "../projects/tabernacle/project.ts";
import { createAboutModal } from "./aboutModal.ts";
import { createProjectChooser } from "./chooser.ts";
import { createSceneHud } from "./hud.ts";

interface DebugBridge {
  readonly openScene: () => void;
  readonly openChooser: () => void;
  readonly openAbout: () => void;
  readonly closeAbout: () => void;
  readonly jumpToPose: (pose: CameraPose) => void;
  readonly jumpToPreset: (presetId: string) => void;
  readonly toggleSummitGlow: () => boolean;
}

declare global {
  interface Window {
    __tabernacleDebug?: DebugBridge;
  }
}

async function bootstrap(): Promise<void> {
  const viewportRoot = document.getElementById("viewport-root");
  const uiRoot = document.getElementById("ui-root");
  if (!viewportRoot || !uiRoot) {
    throw new Error("Missing #viewport-root or #ui-root mount elements.");
  }

  const allProjects: readonly ProjectDefinition[] = [
    tabernacleProject,
    ...futureProjectPlaceholders
  ];

  const engine = await createEngine(viewportRoot, tabernacleProject);
  const aboutModal = createAboutModal();

  let inScene = false;

  const hud = createSceneHud(
    tabernacleProject,
    engine,
    () => {
      inScene = false;
      hud.hide();
      chooser.show();
      engine.cameraController.setChooserDrift(true);
    },
    () => aboutModal.open()
  );

  const chooser = createProjectChooser(
    allProjects,
    (project) => {
      inScene = true;
      chooser.hide();
      hud.show();
      engine.loadProject(project);
    },
    () => aboutModal.open()
  );

  uiRoot.appendChild(chooser.element);
  uiRoot.appendChild(hud.element);
  uiRoot.appendChild(aboutModal.element);

  bindTeachingHotkeys({
    isActive: () => inScene && !aboutModal.isOpen(),
    onNextItem: () => engine.stepNextItem(),
    onPrevItem: () => engine.stepPrevItem(),
    onToggleHighlight: () => {
      engine.itemRegistry.toggleHighlightAll();
    },
    onToggleCameraMode: () => {
      const next = engine.cameraController.getMode() === "auto" ? "manual" : "auto";
      engine.cameraController.setMode(next);
    },
    onEscape: () => {
      if (aboutModal.isOpen()) {
        aboutModal.close();
      }
    }
  });

  window.__tabernacleDebug = {
    openScene: () => {
      inScene = true;
      chooser.hide();
      hud.show();
      engine.loadProject(tabernacleProject);
    },
    openChooser: () => {
      inScene = false;
      hud.hide();
      chooser.show();
      engine.cameraController.setChooserDrift(true);
    },
    openAbout: () => aboutModal.open(),
    closeAbout: () => aboutModal.close(),
    jumpToPose: (pose: CameraPose) => engine.jumpToPose(pose),
    jumpToPreset: (presetId: string) => {
      const preset = tabernacleProject.scenes[0]?.presets.find((p) => p.id === presetId);
      if (preset) {
        engine.jumpToPose(preset.cameraPose);
      }
    },
    toggleSummitGlow: () => engine.toggleSummitGlow()
  };
}

void bootstrap();
