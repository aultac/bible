import type { RevealStyle } from "./types.ts";

export interface ActiveReveal {
  readonly itemId: string;
  readonly style: RevealStyle;
  readonly startedAtSec: number;
  readonly durationSec: number;
}

export interface RevealSystem {
  readonly triggerReveal: (itemId: string, style?: RevealStyle, durationSec?: number) => void;
  readonly cancelReveal: (itemId: string) => void;
  readonly update: (nowSec: number) => void;
  readonly getRevealIntensity: (itemId: string) => number;
  readonly getActiveReveals: () => readonly ActiveReveal[];
}

export function createRevealSystem(): RevealSystem {
  const active = new Map<string, ActiveReveal>();
  let currentSec = 0;

  return {
    triggerReveal(itemId: string, style: RevealStyle = "sacred-fire", durationSec = 1.6): void {
      if (style === "instant" || durationSec <= 0) {
        active.delete(itemId);
        return;
      }
      active.set(itemId, {
        itemId,
        style,
        startedAtSec: currentSec,
        durationSec
      });
    },

    cancelReveal(itemId: string): void {
      active.delete(itemId);
    },

    update(nowSec: number): void {
      currentSec = nowSec;
      for (const [id, rev] of active.entries()) {
        if (nowSec - rev.startedAtSec >= rev.durationSec) {
          active.delete(id);
        }
      }
    },

    getRevealIntensity(itemId: string): number {
      const rev = active.get(itemId);
      if (!rev) return 0;
      const t = Math.min(1, Math.max(0, (currentSec - rev.startedAtSec) / rev.durationSec));
      return Math.sin(Math.PI * Math.pow(t, 0.72));
    },

    getActiveReveals(): readonly ActiveReveal[] {
      return Array.from(active.values());
    }
  };
}
