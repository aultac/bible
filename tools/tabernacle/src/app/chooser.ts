import type { ProjectDefinition } from "../engine/types.ts";

export interface ChooserController {
  readonly element: HTMLElement;
  readonly show: () => void;
  readonly hide: () => void;
  readonly isVisible: () => boolean;
}

export function createProjectChooser(
  projects: readonly ProjectDefinition[],
  onSelectProject: (project: ProjectDefinition) => void,
  onOpenAbout: () => void
): ChooserController {
  const overlay = document.createElement("div");
  overlay.className = "chooser-overlay";
  overlay.setAttribute("data-screen", "chooser");

  const header = document.createElement("header");
  header.className = "chooser-header";
  header.innerHTML = [
    '<div class="brand-mark">',
    '  <span class="brand-eyebrow">Interactive 3D Scripture Visualizations</span>',
    '  <h1 class="brand-title">Biblical World Studio</h1>',
    '</div>',
    '<button type="button" class="btn-ghost" data-action="open-about">About &amp; Credits</button>'
  ].join("\n");

  header.querySelector('[data-action="open-about"]')?.addEventListener("click", onOpenAbout);

  const main = document.createElement("main");
  main.className = "chooser-main";

  const lead = document.createElement("p");
  lead.className = "chooser-lead";
  lead.textContent =
    "Choose a biblical visualization project to enter its real-time 3D setting. Each scene is built for live classroom reading—faithful to the ESV text and rendered in physical daylight.";
  main.appendChild(lead);

  const grid = document.createElement("div");
  grid.className = "project-grid";

  for (const project of projects) {
    const card = document.createElement("article");
    card.className = `project-card ${project.status}`;

    const badge = document.createElement("span");
    badge.className = "project-badge";
    badge.textContent = project.status === "active" ? "Ready · Milestone 001" : "Planned";
    card.appendChild(badge);

    const h2 = document.createElement("h2");
    h2.textContent = project.title;
    card.appendChild(h2);

    const scope = document.createElement("div");
    scope.className = "project-scope";
    scope.textContent = project.scriptureScope;
    card.appendChild(scope);

    const desc = document.createElement("p");
    desc.className = "project-desc";
    desc.textContent = project.description;
    card.appendChild(desc);

    if (project.status === "active") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-primary";
      btn.setAttribute("data-action", "enter-project");
      btn.textContent = "Enter Sinai Scene →";
      btn.addEventListener("click", () => onSelectProject(project));
      card.appendChild(btn);
    }

    grid.appendChild(card);
  }

  main.appendChild(grid);

  const footer = document.createElement("footer");
  footer.className = "chooser-footer";
  footer.innerHTML = [
    '<span>ESV-first accuracy · Real-time Three.js WebGL2 · Desktop &amp; Mobile</span>',
    '<span>Inspired by <a href="https://bibleview.pages.dev/" target="_blank" rel="noopener noreferrer">bibleview.pages.dev</a></span>'
  ].join("\n");

  overlay.appendChild(header);
  overlay.appendChild(main);
  overlay.appendChild(footer);

  return {
    element: overlay,
    show: () => overlay.classList.remove("hidden"),
    hide: () => overlay.classList.add("hidden"),
    isVisible: () => !overlay.classList.contains("hidden")
  };
}
