import type { ProjectItem } from "./types.ts";

export interface ItemRegistryState {
  readonly items: readonly ProjectItem[];
  readonly activeIndex: number;
  readonly visibleItemIds: ReadonlySet<string>;
  readonly selectedItemId: string | null;
  readonly hoveredItemId: string | null;
  readonly highlightAllTagged: boolean;
}

export type ItemRegistryListener = (state: ItemRegistryState) => void;

export interface ItemRegistry {
  readonly getState: () => ItemRegistryState;
  readonly stepNext: () => ProjectItem | null;
  readonly stepPrev: () => ProjectItem | null;
  readonly selectItem: (itemId: string | null) => ProjectItem | null;
  readonly setHoveredItem: (itemId: string | null) => void;
  readonly toggleHighlightAll: () => boolean;
  readonly setHighlightAll: (enabled: boolean) => void;
  readonly resetToEmptyPlain: () => void;
  readonly resolveMeshTagToItem: (meshTag: string) => ProjectItem | null;
  readonly subscribe: (listener: ItemRegistryListener) => () => void;
}

export function createItemRegistry(items: readonly ProjectItem[]): ItemRegistry {
  const ordered = [...items].sort((a, b) => a.order - b.order);
  const tagLookup = new Map<string, ProjectItem>();
  for (const item of ordered) {
    for (const tag of item.componentMeshTags) {
      tagLookup.set(tag, item);
    }
  }

  let activeIndex = -1;
  let selectedItemId: string | null = null;
  let hoveredItemId: string | null = null;
  let highlightAllTagged = false;

  const listeners = new Set<ItemRegistryListener>();

  function buildState(): ItemRegistryState {
    const visible = new Set<string>();
    for (let i = 0; i <= activeIndex && i < ordered.length; i++) {
      visible.add(ordered[i]!.id);
    }
    return {
      items: ordered,
      activeIndex,
      visibleItemIds: visible,
      selectedItemId,
      hoveredItemId,
      highlightAllTagged
    };
  }

  function emit(): void {
    const snapshot = buildState();
    for (const fn of listeners) {
      fn(snapshot);
    }
  }

  return {
    getState: buildState,

    stepNext(): ProjectItem | null {
      if (activeIndex >= ordered.length - 1) return ordered[activeIndex] ?? null;
      activeIndex += 1;
      const item = ordered[activeIndex] ?? null;
      selectedItemId = item?.id ?? null;
      emit();
      return item;
    },

    stepPrev(): ProjectItem | null {
      if (activeIndex < 0) return null;
      activeIndex -= 1;
      const item = activeIndex >= 0 ? (ordered[activeIndex] ?? null) : null;
      selectedItemId = item?.id ?? null;
      emit();
      return item;
    },

    selectItem(itemId: string | null): ProjectItem | null {
      if (itemId === null) {
        selectedItemId = null;
        emit();
        return null;
      }
      const idx = ordered.findIndex((it) => it.id === itemId);
      if (idx === -1) return null;
      if (idx > activeIndex) {
        activeIndex = idx;
      }
      selectedItemId = ordered[idx]!.id;
      emit();
      return ordered[idx]!;
    },

    setHoveredItem(itemId: string | null): void {
      if (hoveredItemId === itemId) return;
      hoveredItemId = itemId;
      emit();
    },

    toggleHighlightAll(): boolean {
      highlightAllTagged = !highlightAllTagged;
      emit();
      return highlightAllTagged;
    },

    setHighlightAll(enabled: boolean): void {
      if (highlightAllTagged === enabled) return;
      highlightAllTagged = enabled;
      emit();
    },

    resetToEmptyPlain(): void {
      activeIndex = -1;
      selectedItemId = null;
      emit();
    },

    resolveMeshTagToItem(meshTag: string): ProjectItem | null {
      return tagLookup.get(meshTag) ?? null;
    },

    subscribe(listener: ItemRegistryListener): () => void {
      listeners.add(listener);
      listener(buildState());
      return () => {
        listeners.delete(listener);
      };
    }
  };
}
