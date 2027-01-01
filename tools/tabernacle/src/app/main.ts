import "./styles.css";
import { createEngine } from "../engine/renderer.ts";
import type { CameraPose, ProjectDefinition } from "../engine/types.ts";
import type { CubitStandard } from "../projects/tabernacle/cubitConfig.ts";
import { tabernacleProject } from "../projects/tabernacle/project.ts";
import { createAboutModal } from "./aboutModal.ts";
import { createProjectChooser } from "./chooser.ts";
import { createSceneHud } from "./hud.ts";
import { bindTeachingHotkeys } from "../engine/input.ts";

declare global {
  interface Window {
    __tabernacleDebug?: {
      openScene: () => void;
      openChooser: () => void;
      openAbout: () => void;
      closeAbout: () => void;
      openMeterLegend: () => void;
      jumpToPose: (pose: CameraPose) => void;
      jumpToPreset: (presetId: string) => void;
      toggleSummitGlow: () => boolean;
      stepNext: () => void;
      stepPrev: () => void;
      revealThrough: (itemId: string) => void;
      expandItem: (itemId: string) => void;
      toggleHighlight: () => boolean;
      setCubitStandard: (standard: CubitStandard) => void;
    };
  }
}

const plannedTempleProject: ProjectDefinition = {
  id: "solomons-temple",
  title: "Solomon’s Temple (1 Kings 6–7)",
  subtitle: "Mount Moriah, Jerusalem",
  scriptureScope: "1 Kings 6–7 (Planned)",
  description:
    "The core engine—camera paths, scripture item list, sacred-fire reveals, and interactive inspection—is designed to host future biblical visualizations.",
  status: "planned",
  scenes: [],
  items: []
};

async function bootstrap(): Promise<void> {
  const viewportRoot = document.getElementById("viewport-root");
  const uiRoot = document.getElementById("ui-root");
  if (!viewportRoot || !uiRoot) {
    throw new Error("Missing #viewport-root or #ui-root mount elements.");
  }

  const allProjects: readonly ProjectDefinition[] = [
    tabernacleProject,
    plannedTempleProject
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
    openMeterLegend: () => hud.openMeterLegend(),
    jumpToPose: (pose: CameraPose) => engine.jumpToPose(pose),
    jumpToPreset: (presetId: string) => {
      const preset = tabernacleProject.scenes[0]?.presets.find((p) => p.id === presetId);
      if (preset) {
        engine.jumpToPose(preset.cameraPose);
      }
    },
    toggleSummitGlow: () => engine.toggleSummitGlow(),
    stepNext: () => engine.stepNextItem(),
    stepPrev: () => engine.stepPrevItem(),
    revealThrough: (itemId: string) => engine.revealThroughItem(itemId),
    expandItem: (itemId: string) => engine.itemRegistry.selectItem(itemId, { expand: true }),
    toggleHighlight: () => engine.itemRegistry.toggleHighlightAll(),
    setCubitStandard: (standard: CubitStandard) => {
      engine.setCubitStandard(standard);
      hud.syncCubitLabel();
    }
  };
}

void bootstrap();
