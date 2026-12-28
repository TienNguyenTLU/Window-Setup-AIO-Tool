<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";
  import { cn } from "$lib/utils";

  let {
    value = $bindable(""),
    class: className = "",
    ...rest
  }: HTMLInputAttributes & { value?: string } = $props();
</script>

<input
  bind:value
  class={cn(
    "flex h-9 w-full rounded-md border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50",
    className,
  )}
  {...rest}
/>
