<script lang="ts">
  import type { Snippet } from "svelte";
  import { cn } from "$lib/utils";

  type Variant = "default" | "secondary" | "outline" | "success" | "destructive";

  let {
    variant = "secondary",
    class: className = "",
    children,
  }: {
    variant?: Variant;
    class?: string;
    children?: Snippet;
  } = $props();

  const variants: Record<Variant, string> = {
    default: "bg-primary text-primary-foreground",
    secondary: "bg-muted text-muted-foreground",
    outline: "border text-foreground",
    success: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    destructive: "bg-red-500/15 text-red-700 dark:text-red-400",
  };
</script>

<span
  class={cn(
    "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
    variants[variant],
    className,
  )}
>
  {@render children?.()}
</span>
