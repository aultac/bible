export interface HotkeyHandlers {
  readonly isActive: () => boolean;
  readonly onNextItem: () => void;
  readonly onPrevItem: () => void;
  readonly onToggleHighlight: () => void;
  readonly onToggleCameraMode: () => void;
  readonly onEscape: () => void;
}

export function bindTeachingHotkeys(handlers: HotkeyHandlers): () => void {
  function onKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === "Escape") {
      handlers.onEscape();
      return;
    }

    if (!handlers.isActive()) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      handlers.onNextItem();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      handlers.onPrevItem();
    } else if (e.key === "h" || e.key === "H") {
      e.preventDefault();
      handlers.onToggleHighlight();
    } else if (e.key === "m" || e.key === "M") {
      e.preventDefault();
      handlers.onToggleCameraMode();
    }
  }

  window.addEventListener("keydown", onKeyDown);
  return () => {
    window.removeEventListener("keydown", onKeyDown);
  };
}
