import type { ItemDefinition } from "./types.ts";

export interface ItemRegistryState {
  readonly items: readonly ItemDefinition[];
  /** Number of items currently revealed from the start of the ordered list (0..items.length) */
  readonly revealedCount: number;
  readonly revealedIds: ReadonlySet<string>;
  readonly activeItemId: string | null;
  readonly expandedItemId: string | null;
  readonly hoveredItemId: string | null;
  readonly highlightAll: boolean;
}

export type ItemRegistryListener = (state: ItemRegistryState) => void;

export interface ItemRegistry {
  readonly getState: () => ItemRegistryState;
  readonly setItems: (items: readonly ItemDefinition[]) => void;
  /** Reveal the next unrevealed item (Down arrow). Returns the newly revealed item or null if at end. */
  readonly stepNext: () => ItemDefinition | null;
  /** Hide the most recently revealed item (Up arrow). Returns the hidden item or null if at 0. */
  readonly stepPrev: () => ItemDefinition | null;
  /** Select & optionally reveal up to a specific item (e.g., clicking a row or 3D mesh). */
  readonly selectItem: (itemId: string | null, options?: { expand?: boolean; ensureRevealed?: boolean }) => ItemDefinition | null;
  /** Toggle expanded scripture/meter drawer on an item without changing reveal stack. */
  readonly toggleExpand: (itemId: string) => void;
  /** Reveal all items up through a target item ID (useful for jumping directly to the Ark). */
  readonly revealThrough: (itemId: string) => readonly ItemDefinition[];
  readonly setHoveredItem: (itemId: string | null) => void;
  readonly setHighlightAll: (enabled: boolean) => void;
  readonly toggleHighlightAll: () => boolean;
  readonly registerMeshTag: (itemId: string, meshTag: string) => void;
  readonly resolveItemByMeshTag: (meshTag: string) => string | null;
  readonly subscribe: (listener: ItemRegistryListener) => () => void;
}

export function createItemRegistry(initialItems: readonly ItemDefinition[] = []): ItemRegistry {
  let items: ItemDefinition[] = [...initialItems].sort((a, b) => a.order - b.order);
  let revealedCount = 0;
  let activeItemId: string | null = null;
  let expandedItemId: string | null = null;
  let hoveredItemId: string | null = null;
  let highlightAll = false;
  const tagLookup = new Map<string, string>();
  const listeners = new Set<ItemRegistryListener>();

  function rebuildTagLookup(): void {
    tagLookup.clear();
    for (const item of items) {
      if (item.meshTags) {
        for (const tag of item.meshTags) {
          tagLookup.set(tag, item.id);
        }
      }
      tagLookup.set(item.id, item.id);
    }
  }

  rebuildTagLookup();

  function buildState(): ItemRegistryState {
    const revealedIds = new Set<string>();
    for (let i = 0; i < revealedCount; i++) {
      const it = items[i];
      if (it) revealedIds.add(it.id);
    }
    return {
      items,
      revealedCount,
      revealedIds,
      activeItemId,
      expandedItemId,
      hoveredItemId,
      highlightAll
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

    setItems(nextItems: readonly ItemDefinition[]): void {
      items = [...nextItems].sort((a, b) => a.order - b.order);
      revealedCount = 0;
      activeItemId = null;
      expandedItemId = null;
      hoveredItemId = null;
      rebuildTagLookup();
      emit();
    },

    stepNext(): ItemDefinition | null {
      if (revealedCount >= items.length) return null;
      const next = items[revealedCount]!;
      revealedCount += 1;
      activeItemId = next.id;
      emit();
      return next;
    },

    stepPrev(): ItemDefinition | null {
      if (revealedCount <= 0) return null;
      const hidden = items[revealedCount - 1]!;
      revealedCount -= 1;
      activeItemId = revealedCount > 0 ? items[revealedCount - 1]!.id : null;
      if (expandedItemId === hidden.id) {
        expandedItemId = activeItemId;
      }
      emit();
      return hidden;
    },

    selectItem(
      itemId: string | null,
      options?: { expand?: boolean; ensureRevealed?: boolean }
    ): ItemDefinition | null {
      if (itemId === null) {
        activeItemId = null;
        emit();
        return null;
      }
      const idx = items.findIndex((i) => i.id === itemId);
      if (idx < 0) return null;
      const found = items[idx]!;
      if (options?.ensureRevealed && idx + 1 > revealedCount) {
        revealedCount = idx + 1;
      }
      activeItemId = found.id;
      if (options?.expand) {
        expandedItemId = found.id;
      }
      emit();
      return found;
    },

    toggleExpand(itemId: string): void {
      expandedItemId = expandedItemId === itemId ? null : itemId;
      activeItemId = itemId;
      emit();
    },

    revealThrough(itemId: string): readonly ItemDefinition[] {
      const idx = items.findIndex((i) => i.id === itemId);
      if (idx < 0) return [];
      const prev = revealedCount;
      const newlyRevealed: ItemDefinition[] = [];
      if (idx + 1 > revealedCount) {
        for (let i = prev; i <= idx; i++) {
          newlyRevealed.push(items[i]!);
        }
        revealedCount = idx + 1;
      }
      activeItemId = items[idx]!.id;
      emit();
      return newlyRevealed;
    },

    setHoveredItem(itemId: string | null): void {
      if (hoveredItemId === itemId) return;
      hoveredItemId = itemId;
      emit();
    },

    setHighlightAll(enabled: boolean): void {
      if (highlightAll === enabled) return;
      highlightAll = enabled;
      emit();
    },

    toggleHighlightAll(): boolean {
      highlightAll = !highlightAll;
      emit();
      return highlightAll;
    },

    registerMeshTag(itemId: string, meshTag: string): void {
      tagLookup.set(meshTag, itemId);
    },

    resolveItemByMeshTag(meshTag: string): string | null {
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
