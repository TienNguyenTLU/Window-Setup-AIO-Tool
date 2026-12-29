<script lang="ts" generics="T">
  import type { Snippet } from "svelte";
  import { untrack } from "svelte";
  import { get } from "svelte/store";
  import { createVirtualizer } from "@tanstack/svelte-virtual";

  let {
    items,
    estimateSize = 56,
    overscan = 6,
    row,
  }: {
    items: T[];
    estimateSize?: number;
    overscan?: number;
    row: Snippet<[T, number]>;
  } = $props();

  let scrollEl: HTMLDivElement | undefined = $state();

  const virtualizer = createVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: 0,
    getScrollElement: () => null,
    estimateSize: () => 56,
    overscan: 6,
    initialRect: { width: 800, height: 600 },
  });

  $effect(() => {
    const count = items.length;
    const el = scrollEl ?? null;
    const size = estimateSize;
    const scan = overscan;

    untrack(() => {
      const v = get(virtualizer);
      const prev = v.options;
      const needsMeasure = prev.count !== count || prev.getScrollElement() !== el;
      v.setOptions({
        ...prev,
        count,
        getScrollElement: () => el,
        estimateSize: () => size,
        overscan: scan,
      });
      if (needsMeasure) {
        v.measure();
      }
    });
  });
</script>

<div bind:this={scrollEl} class="h-full min-h-[240px] w-full overflow-y-auto">
  <div
    class="relative w-full"
    style="height: {$virtualizer.getTotalSize()}px;"
  >
    {#each $virtualizer.getVirtualItems() as vItem (vItem.key)}
      {#if items[vItem.index] !== undefined}
        <div
          class="absolute left-0 top-0 w-full border-b px-3"
          style="height: {vItem.size}px; transform: translateY({vItem.start}px);"
        >
          {@render row(items[vItem.index], vItem.index)}
        </div>
      {/if}
    {/each}
  </div>
</div>
