import type { EngineInstance } from "../engine/renderer.ts";
import type { CameraMode, ProjectDefinition } from "../engine/types.ts";

export interface HudController {
  readonly element: HTMLElement;
  readonly show: () => void;
  readonly hide: () => void;
  readonly isVisible: () => boolean;
}

export function createSceneHud(
  project: ProjectDefinition,
  engine: EngineInstance,
  onBackToChooser: () => void,
  onOpenAbout: () => void
): HudController {
  const hud = document.createElement("div");
  hud.className = "hud-layer hidden";
  hud.setAttribute("data-screen", "scene-hud");

  const sceneDef = project.scenes[0]!;
  let drawerOpen = window.innerWidth > 768;
  let activePresetId = sceneDef.presets[0]?.id ?? "";

  // --- Top Bar ---
  const topBar = document.createElement("div");
  topBar.className = "hud-top-bar";

  const titlePill = document.createElement("div");
  titlePill.className = "hud-title-pill";
  titlePill.innerHTML = [
    '<button type="button" class="icon-btn" data-action="back" title="Back to Project Chooser">← Projects</button>',
    '<div class="hud-title-text">',
    `  <span class="hud-title-main">${project.title}</span>`,
    `  <span class="hud-title-sub">${sceneDef.title}</span>`,
    '</div>'
  ].join("\n");
  titlePill.querySelector('[data-action="back"]')?.addEventListener("click", onBackToChooser);

  const topActions = document.createElement("div");
  topActions.className = "hud-top-actions";

  const aboutBtn = document.createElement("button");
  aboutBtn.type = "button";
  aboutBtn.className = "btn-ghost";
  aboutBtn.textContent = "About";
  aboutBtn.addEventListener("click", onOpenAbout);

  const drawerToggleBtn = document.createElement("button");
  drawerToggleBtn.type = "button";
  drawerToggleBtn.className = "btn-ghost";
  drawerToggleBtn.textContent = drawerOpen ? "Hide List" : "Exodus List";

  topActions.appendChild(aboutBtn);
  topActions.appendChild(drawerToggleBtn);

  topBar.appendChild(titlePill);
  topBar.appendChild(topActions);

  // --- Right-hand Teaching Drawer ---
  const drawer = document.createElement("aside");
  drawer.className = drawerOpen ? "teaching-drawer" : "teaching-drawer collapsed";

  const drawerHeader = document.createElement("div");
  drawerHeader.className = "drawer-header";
  drawerHeader.innerHTML = [
    '<div class="drawer-header-row">',
    '  <h2 class="drawer-title">Exodus 25–28, 30 Items</h2>',
    '  <div class="drawer-step-controls">',
    '    <button type="button" class="icon-btn" data-action="step-prev" title="Previous Item (↑)">↑</button>',
    '    <button type="button" class="icon-btn" data-action="step-next" title="Next Item (↓)">↓</button>',
    '  </div>',
    '</div>',
    '<div class="drawer-subtitle">Press ↓ / ↑ while reading · 3D models arrive in Milestone 002+</div>'
  ].join("\n");

  drawerHeader.querySelector('[data-action="step-prev"]')?.addEventListener("click", () => engine.stepPrevItem());
  drawerHeader.querySelector('[data-action="step-next"]')?.addEventListener("click", () => engine.stepNextItem());

  const itemListEl = document.createElement("div");
  itemListEl.className = "item-list";

  drawer.appendChild(drawerHeader);
  drawer.appendChild(itemListEl);

  drawerToggleBtn.addEventListener("click", () => {
    drawerOpen = !drawerOpen;
    drawer.classList.toggle("collapsed", !drawerOpen);
    drawerToggleBtn.textContent = drawerOpen ? "Hide List" : "Exodus List";
  });

  // --- Bottom Bar (Camera Mode, Highlight Toggle, Scene Presets) ---
  const bottomBar = document.createElement("div");
  bottomBar.className = "hud-bottom-bar";

  const controls = document.createElement("div");
  controls.className = "control-cluster";

  const modeBtn = document.createElement("button");
  modeBtn.type = "button";
  modeBtn.className = "btn-ghost";
  modeBtn.setAttribute("data-action", "toggle-camera-mode");
  modeBtn.addEventListener("click", () => {
    const next: CameraMode = engine.cameraController.getMode() === "auto" ? "manual" : "auto";
    engine.cameraController.setMode(next);
  });

  const highlightBtn = document.createElement("button");
  highlightBtn.type = "button";
  highlightBtn.className = "btn-ghost";
  highlightBtn.setAttribute("data-action", "toggle-highlight");
  highlightBtn.addEventListener("click", () => {
    engine.itemRegistry.toggleHighlightAll();
  });

  const presetStrip = document.createElement("div");
  presetStrip.className = "preset-strip";
  const presetButtons = new Map<string, HTMLButtonElement>();

  for (const preset of sceneDef.presets) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = preset.id === activePresetId ? "preset-btn active" : "preset-btn";
    btn.textContent = preset.label;
    btn.title = preset.description;
    btn.addEventListener("click", () => {
      activePresetId = preset.id;
      for (const [id, b] of presetButtons.entries()) {
        b.classList.toggle("active", id === activePresetId);
      }
      engine.flyToPreset(preset.id);
    });
    presetButtons.set(preset.id, btn);
    presetStrip.appendChild(btn);
  }

  const hint = document.createElement("div");
  hint.className = "control-hint";
  hint.textContent = "WASD + Drag: Fly · ↓/↑: Step Items · H: Highlight · M: Auto/Manual";

  const glowBtn = document.createElement("button");
  glowBtn.type = "button";
  glowBtn.className = "btn-ghost";
  glowBtn.setAttribute("data-action", "toggle-summit-glow");
  glowBtn.textContent = "Cloud Glow: Off";
  glowBtn.title = "Optional restrained fiery glow inside the summit cloud (Exod 24:17)";
  glowBtn.addEventListener("click", () => {
    const on = engine.toggleSummitGlow();
    glowBtn.textContent = on ? "Cloud Glow: On" : "Cloud Glow: Off";
    glowBtn.classList.toggle("active", on);
  });

  controls.appendChild(modeBtn);
  controls.appendChild(highlightBtn);
  controls.appendChild(glowBtn);
  controls.appendChild(presetStrip);
  controls.appendChild(hint);
  bottomBar.appendChild(controls);

  hud.appendChild(topBar);
  hud.appendChild(drawer);
  hud.appendChild(bottomBar);

  // Subscribe to camera mode changes
  engine.cameraController.subscribeMode((mode) => {
    modeBtn.textContent = mode === "auto" ? "Camera: Auto (M)" : "Camera: Manual (M)";
    modeBtn.classList.toggle("active", mode === "manual");
  });

  // Subscribe to item registry updates
  engine.itemRegistry.subscribe((state) => {
    highlightBtn.textContent = state.highlightAllTagged ? "Highlight: On (H)" : "Highlight: Off (H)";
    highlightBtn.classList.toggle("active", state.highlightAllTagged);

    itemListEl.innerHTML = "";
    for (const item of state.items) {
      const isVisible = state.visibleItemIds.has(item.id);
      const isSelected = state.selectedItemId === item.id;

      const card = document.createElement("button");
      card.type = "button";
      card.className = [
        "item-card",
        isVisible ? "visible" : "",
        isSelected ? "selected" : ""
      ]
        .filter(Boolean)
        .join(" ");

      const refLabel = item.verseRefs[0]?.display ?? "";
      card.innerHTML = [
        '<div class="item-card-top">',
        `  <span class="item-label">${item.order}. ${item.label}</span>`,
        `  <span class="item-ref">${refLabel}</span>`,
        '</div>',
        `<div class="item-group">${item.group}</div>`,
        isSelected && item.textExcerpt ? `<div class="item-excerpt">${item.textExcerpt}</div>` : ""
      ].join("\n");

      card.addEventListener("click", () => {
        engine.activateItemById(item.id);
      });

      itemListEl.appendChild(card);
    }
  });

  return {
    element: hud,
    show: () => hud.classList.remove("hidden"),
    hide: () => hud.classList.add("hidden"),
    isVisible: () => !hud.classList.contains("hidden")
  };
}
