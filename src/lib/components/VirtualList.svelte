<script lang="ts" generics="T">
  import type { Snippet } from "svelte";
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
    get count() {
      return items.length;
    },
    getScrollElement: () => scrollEl ?? null,
    estimateSize: () => estimateSize,
    get overscan() {
      return overscan;
    },
  });

  $effect(() => {
    const count = items.length;
    const el = scrollEl;
    $virtualizer.setOptions({
      count,
      getScrollElement: () => el ?? null,
      estimateSize: () => estimateSize,
      overscan,
    });
  });
</script>

<div bind:this={scrollEl} class="h-full overflow-y-auto contain-strict">
  <div
    class="relative w-full"
    style="height: {$virtualizer.getTotalSize()}px;"
  >
    {#each $virtualizer.getVirtualItems() as vItem (vItem.key)}
      <div
        class="absolute left-0 top-0 w-full border-b px-3"
        style="height: {vItem.size}px; transform: translateY({vItem.start}px);"
      >
        {@render row(items[vItem.index], vItem.index)}
      </div>
    {/each}
  </div>
</div>
