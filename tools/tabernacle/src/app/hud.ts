import type { ItemImaginationScore } from "../engine/imaginationMeter.ts";
import type { EngineInstance } from "../engine/renderer.ts";
import type { ItemDefinition, ProjectDefinition } from "../engine/types.ts";
import { CUBIT_SPECS, type CubitStandard } from "../projects/tabernacle/cubitConfig.ts";

export interface SceneHud {
  readonly element: HTMLElement;
  readonly show: () => void;
  readonly hide: () => void;
  readonly openMeterLegend: () => void;
  readonly syncCubitLabel: () => void;
  readonly dispose: () => void;
}

interface SectionGroup {
  readonly chapter: number;
  readonly sectionHeading: string;
  readonly items: ItemDefinition[];
}

function groupItemsByChapterAndSection(items: readonly ItemDefinition[]): readonly SectionGroup[] {
  const groups: SectionGroup[] = [];
  let current: SectionGroup | null = null;
  for (const item of items) {
    if (!current || current.chapter !== item.chapter || current.sectionHeading !== item.sectionHeading) {
      current = {
        chapter: item.chapter,
        sectionHeading: item.sectionHeading,
        items: []
      };
      groups.push(current);
    }
    current.items.push(item);
  }
  return groups;
}

function formatVerseDisplay(verseText: string): string {
  const trimmed = verseText.trim();
  const startsQuoted = trimmed.startsWith("“") || trimmed.startsWith('"');
  const endsQuoted = trimmed.endsWith("”") || trimmed.endsWith('"');
  if (startsQuoted && endsQuoted) return trimmed;
  if (startsQuoted) return trimmed;
  return `“${trimmed}”`;
}

function buildMeterBarHtml(score: ItemImaginationScore | undefined): {
  readonly html: string;
  readonly tooltip: string;
} {
  if (!score) {
    return {
      tooltip: "Imagination Meter: Unscored (awaiting theologian item-scores.jsonl)",
      html: '<div class="meter-bar meter-unscored" title="Imagination Meter: Unscored (awaiting item-scores.jsonl)"><span>Unscored</span></div>'
    };
  }
  const tip = `From the text ${score.text}% · Referenced ${score.referenced}% · Imagined ${score.imagined}%`;
  return {
    tooltip: tip,
    html: [
      `<div class="meter-bar" title="${tip}">`,
      `<span class="meter-seg meter-text" style="width:${score.text}%"></span>`,
      `<span class="meter-seg meter-ref" style="width:${score.referenced}%"></span>`,
      `<span class="meter-seg meter-img" style="width:${score.imagined}%"></span>`,
      "</div>"
    ].join("")
  };
}

function createMeterLegendOverlay(): {
  readonly element: HTMLElement;
  readonly open: () => void;
  readonly close: () => void;
} {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop hidden";
  backdrop.innerHTML = [
    '<div class="modal-card legend-card" role="dialog" aria-modal="true" aria-label="Imagination Meter Legend">',
    '  <div class="modal-header">',
    '    <h2>Imagination Meter Legend</h2>',
    '    <button type="button" class="pill-btn legend-close">Close</button>',
    '  </div>',
    '  <p class="legend-intro">Every one of the 232 reveal items receives an integer split summing to <strong>100%</strong>, showing how much of what you see comes directly from Exodus 25–28 &amp; 30 versus wider Scripture/history versus 3D artistic reconstruction.</p>',
    '  <div class="legend-rows">',
    '    <div class="legend-row"><span class="legend-swatch meter-text"></span><div><strong>From the text</strong> — Explicitly described in Exodus 25–28, 30 (dimensions, materials, counts, placement, attachments).</div></div>',
    '    <div class="legend-row"><span class="legend-swatch meter-ref"></span><div><strong>Referenced</strong> — Constrained by wider Scripture (e.g., Exod 31:18 two tablets), classical Jewish/historical sources, or Late Bronze Age archaeology.</div></div>',
    '    <div class="legend-row"><span class="legend-swatch meter-img"></span><div><strong>Imagined</strong> — Unconstrained visual details the 3D artist must fill in (e.g., exact cherubim form, molding profiles, joinery).</div></div>',
    '    <div class="legend-row"><span class="legend-swatch meter-unscored-swatch"></span><div><strong>Unscored</strong> — Shown honestly until <code>research/item-scores.jsonl</code> is finalized; no placeholder numbers are fabricated.</div></div>',
    '  </div>',
    '</div>'
  ].join("");

  const close = () => backdrop.classList.add("hidden");
  backdrop.querySelector(".legend-close")?.addEventListener("click", close);
  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) close();
  });

  return {
    element: backdrop,
    open: () => backdrop.classList.remove("hidden"),
    close
  };
}

export function createSceneHud(
  project: ProjectDefinition,
  engine: EngineInstance,
  onBackToProjects: () => void,
  onOpenAbout: () => void
): SceneHud {
  const root = document.createElement("div");
  root.className = "scene-hud hidden";

  // Top bar
  const topBar = document.createElement("header");
  topBar.className = "hud-topbar";

  const leftGroup = document.createElement("div");
  leftGroup.className = "hud-top-left";

  const backBtn = document.createElement("button");
  backBtn.type = "button";
  backBtn.className = "pill-btn";
  backBtn.textContent = "← Projects";
  backBtn.addEventListener("click", onBackToProjects);

  const titleWrap = document.createElement("div");
  titleWrap.className = "hud-title-wrap";
  const titleEl = document.createElement("div");
  titleEl.className = "hud-title";
  titleEl.textContent = project.title;
  const subEl = document.createElement("div");
  subEl.className = "hud-subtitle";
  subEl.textContent = project.scenes[0]?.title ?? project.subtitle;
  titleWrap.append(titleEl, subEl);
  leftGroup.append(backBtn, titleWrap);

  const rightGroup = document.createElement("div");
  rightGroup.className = "hud-top-right";

  const aboutBtn = document.createElement("button");
  aboutBtn.type = "button";
  aboutBtn.className = "pill-btn";
  aboutBtn.textContent = "About";
  aboutBtn.addEventListener("click", onOpenAbout);

  const togglePanelBtn = document.createElement("button");
  togglePanelBtn.type = "button";
  togglePanelBtn.className = "pill-btn";
  togglePanelBtn.textContent = "Hide List";

  rightGroup.append(aboutBtn, togglePanelBtn);
  topBar.append(leftGroup, rightGroup);

  // Right-hand teaching panel (becomes a collapsible bottom sheet on mobile <= 820px)
  const panel = document.createElement("aside");
  panel.className = "item-panel";

  const panelHeader = document.createElement("div");
  panelHeader.className = "item-panel-header";

  const headerTopRow = document.createElement("div");
  headerTopRow.className = "panel-header-top";

  const headerTitleWrap = document.createElement("div");
  const panelTitle = document.createElement("h3");
  panelTitle.textContent = "Exodus 25–28, 30 Reveal List";
  const progressCounter = document.createElement("div");
  progressCounter.className = "panel-progress";
  progressCounter.textContent = "Revealed 0 / 232";
  headerTitleWrap.append(panelTitle, progressCounter);

  const stepControls = document.createElement("div");
  stepControls.className = "step-controls";

  const legendBtn = document.createElement("button");
  legendBtn.type = "button";
  legendBtn.className = "icon-btn legend-btn";
  legendBtn.title = "Imagination Meter Legend";
  legendBtn.textContent = "?";

  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "icon-btn";
  prevBtn.title = "Hide last item (Up arrow)";
  prevBtn.textContent = "↑";
  prevBtn.addEventListener("click", () => engine.stepPrevItem());

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "icon-btn";
  nextBtn.title = "Reveal next item (Down arrow)";
  nextBtn.textContent = "↓";
  nextBtn.addEventListener("click", () => engine.stepNextItem());

  stepControls.append(legendBtn, prevBtn, nextBtn);
  headerTopRow.append(headerTitleWrap, stepControls);

  const panelHint = document.createElement("p");
  panelHint.className = "item-panel-hint";
  panelHint.textContent = "↓ reveal next · ↑ hide last · Click any item for ESV verse, notes & Imagination Meter";

  panelHeader.append(headerTopRow, panelHint);

  const itemListEl = document.createElement("div");
  itemListEl.className = "item-list";

  panel.append(panelHeader, itemListEl);

  const legendOverlay = createMeterLegendOverlay();
  legendBtn.addEventListener("click", () => legendOverlay.open());

  let panelOpen = window.innerWidth > 820;
  function syncPanelVisibility(): void {
    panel.classList.toggle("collapsed", !panelOpen);
    togglePanelBtn.textContent = panelOpen ? "Hide List" : "Exodus List";
  }
  syncPanelVisibility();
  togglePanelBtn.addEventListener("click", () => {
    panelOpen = !panelOpen;
    syncPanelVisibility();
  });

  // Bottom bar: Camera Mode, Highlight (H), Cubit Switch, Cloud Glow, Presets
  const bottomBar = document.createElement("footer");
  bottomBar.className = "hud-bottombar";

  const modeBtn = document.createElement("button");
  modeBtn.type = "button";
  modeBtn.className = "pill-btn";
  modeBtn.addEventListener("click", () => {
    const next = engine.cameraController.getMode() === "auto" ? "manual" : "auto";
    engine.cameraController.setMode(next);
  });

  const highlightBtn = document.createElement("button");
  highlightBtn.type = "button";
  highlightBtn.className = "pill-btn";
  highlightBtn.addEventListener("click", () => {
    engine.itemRegistry.toggleHighlightAll();
  });

  const cubitBtn = document.createElement("button");
  cubitBtn.type = "button";
  cubitBtn.className = "pill-btn";
  cubitBtn.title = "Switch biblical cubit length (18 in Common vs 20.6 in Royal)";
  function syncCubitLabel(): void {
    const spec = CUBIT_SPECS[engine.getCubitStandard()];
    cubitBtn.textContent = `Cubit: ${spec.shortLabel}`;
  }
  syncCubitLabel();
  cubitBtn.addEventListener("click", () => {
    const next: CubitStandard = engine.getCubitStandard() === "common-18in" ? "royal-20.6in" : "common-18in";
    engine.setCubitStandard(next);
    syncCubitLabel();
  });

  const glowBtn = document.createElement("button");
  glowBtn.type = "button";
  glowBtn.className = "pill-btn";
  glowBtn.title = "Toggle subtle Exodus 24:17 glory glow inside the summit cloud";
  glowBtn.textContent = "Cloud Glow: Off";
  glowBtn.addEventListener("click", () => {
    const active = engine.toggleSummitGlow();
    glowBtn.textContent = active ? "Cloud Glow: On" : "Cloud Glow: Off";
    glowBtn.classList.toggle("active", active);
  });

  const presetWrap = document.createElement("div");
  presetWrap.className = "preset-strip";
  const presets = project.scenes[0]?.presets ?? [];
  const presetButtons: HTMLButtonElement[] = [];

  for (const preset of presets) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-btn";
    btn.textContent = preset.label;
    btn.title = preset.description;
    btn.addEventListener("click", () => {
      engine.flyToPreset(preset.id);
      for (const b of presetButtons) b.classList.toggle("active", b === btn);
    });
    presetButtons.push(btn);
    presetWrap.appendChild(btn);
  }
  presetButtons[0]?.classList.add("active");

  const dragDirBtn = document.createElement("button");
  dragDirBtn.type = "button";
  dragDirBtn.className = "pill-btn";
  dragDirBtn.title = "Invert mouse/touch look-drag direction (persisted)";
  dragDirBtn.addEventListener("click", () => {
    engine.cameraController.toggleInvertLookDrag();
  });
  bottomBar.append(modeBtn, dragDirBtn, highlightBtn, cubitBtn, glowBtn, presetWrap);

  root.append(topBar, panel, bottomBar, legendOverlay.element);

  // Build grouped DOM once, then patch active/revealed/expanded classes & details smoothly
  const rowMap = new Map<string, HTMLElement>();
  const detailMap = new Map<string, HTMLElement>();
  let renderedCount = -1;

  function buildItemListDom(items: readonly ItemDefinition[]): void {
    itemListEl.innerHTML = "";
    rowMap.clear();
    detailMap.clear();

    const scores = engine.getItemScores();
    const groups = groupItemsByChapterAndSection(items);
    let lastChapter = -1;

    for (const grp of groups) {
      if (grp.chapter !== lastChapter) {
        lastChapter = grp.chapter;
        const chHead = document.createElement("div");
        chHead.className = "list-chapter-header";
        chHead.textContent = `Exodus ${grp.chapter}`;
        itemListEl.appendChild(chHead);
      }

      const secHead = document.createElement("div");
      secHead.className = "list-section-header";
      secHead.textContent = grp.sectionHeading;
      itemListEl.appendChild(secHead);

      for (const item of grp.items) {
        const isChild = item.parentId !== null;
        const score = scores.get(item.id);
        const meter = buildMeterBarHtml(score);

        const row = document.createElement("div");
        row.className = `item-row${isChild ? " is-child" : ""}`;
        row.dataset["itemId"] = item.id;

        const headerBtn = document.createElement("button");
        headerBtn.type = "button";
        headerBtn.className = "item-row-btn";
        headerBtn.innerHTML = [
          '<div class="item-row-main">',
          '  <span class="reveal-pip" aria-hidden="true"></span>',
          `  <span class="item-label">${item.label}</span>`,
          `  <span class="item-ref">${item.ref}</span>`,
          '</div>',
          '<div class="item-row-sub">',
          `  <span class="claim-badge">${item.claim}</span>`,
          item.hasModel ? '<span class="model-badge ready">3D</span>' : '<span class="model-badge pending">Model pending</span>',
          item.flagged ? '<span class="flag-badge" title="Flagged note">⚑</span>' : "",
          meter.html,
          '</div>'
        ].join("");

        headerBtn.addEventListener("click", () => {
          engine.itemRegistry.toggleExpand(item.id);
          engine.selectItemById(item.id, { flyCamera: true });
        });

        const detail = document.createElement("div");
        detail.className = "item-detail hidden";

        const scoreBreakdownHtml = score
          ? [
              '<div class="detail-meter-breakdown">',
              `  <div class="detail-meter-nums"><span class="m-txt">From the text ${score.text}%</span> · <span class="m-ref">Referenced ${score.referenced}%</span> · <span class="m-img">Imagined ${score.imagined}%</span></div>`,
              score.rationale ? `  <p class="detail-rationale">${score.rationale}</p>` : "",
              score.sources.length > 0 ? `  <p class="detail-sources"><strong>Sources:</strong> ${score.sources.join("; ")}</p>` : "",
              '</div>'
            ].join("")
          : '<div class="detail-meter-breakdown unscored">Imagination Meter: <strong>Unscored</strong> (pending theologian <code>item-scores.jsonl</code>)</div>';

        detail.innerHTML = [
          `<blockquote class="detail-verse"><span class="detail-verse-ref">Exodus ${item.ref} (ESV)</span> ${formatVerseDisplay(item.verseText)}</blockquote>`,
          `<div class="detail-meta"><span>Claim: <strong>${item.claim}</strong></span> · <span>ID: <code>${item.id}</code></span></div>`,
          item.visualNote ? `<p class="detail-note">${item.visualNote}</p>` : "",
          scoreBreakdownHtml
        ].join("");

        row.append(headerBtn, detail);
        itemListEl.appendChild(row);
        rowMap.set(item.id, row);
        detailMap.set(item.id, detail);
      }
    }
    renderedCount = items.length;
  }

  let lastScrolledId: string | null = null;

  const unsubscribeItems = engine.itemRegistry.subscribe((state) => {
    if (state.items.length !== renderedCount) {
      buildItemListDom(state.items);
    }

    progressCounter.textContent = `Revealed ${state.revealedCount} / ${state.items.length}`;
    highlightBtn.textContent = state.highlightAll ? "Highlight: On (H)" : "Highlight: Off (H)";
    highlightBtn.classList.toggle("active", state.highlightAll);
    prevBtn.disabled = state.revealedCount <= 0;
    nextBtn.disabled = state.revealedCount >= state.items.length;

    for (const [id, row] of rowMap.entries()) {
      const isRevealed = state.revealedIds.has(id);
      const isActive = state.activeItemId === id;
      const isHovered = state.hoveredItemId === id;
      const isExpanded = state.expandedItemId === id;

      row.classList.toggle("revealed", isRevealed);
      row.classList.toggle("dimmed", !isRevealed);
      row.classList.toggle("active", isActive);
      row.classList.toggle("hovered", isHovered);

      const detail = detailMap.get(id);
      if (detail) {
        detail.classList.toggle("hidden", !isExpanded);
      }
    }

    if (state.activeItemId && state.activeItemId !== lastScrolledId) {
      lastScrolledId = state.activeItemId;
      const activeRow = rowMap.get(state.activeItemId);
      activeRow?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });

  const unsubscribeMode = engine.cameraController.subscribeMode((mode) => {
    modeBtn.textContent = mode === "auto" ? "Camera: Auto (M)" : "Camera: Manual (M)";
    modeBtn.classList.toggle("manual", mode === "manual");
  });
  const unsubscribeInvert = engine.cameraController.subscribeInvertLookDrag((inverted) => {
    dragDirBtn.textContent = inverted ? "Drag: Grab World" : "Drag: Turn Head";
  });

  return {
    element: root,
    show: () => root.classList.remove("hidden"),
    hide: () => root.classList.add("hidden"),
    openMeterLegend: () => legendOverlay.open(),
    syncCubitLabel,
    dispose: () => {
      unsubscribeItems();
      unsubscribeMode();
      unsubscribeInvert();
      root.remove();
    }
  };
}
