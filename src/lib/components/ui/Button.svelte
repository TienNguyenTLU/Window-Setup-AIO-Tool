<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { cn } from "$lib/utils";

  type Variant = "default" | "secondary" | "outline" | "ghost" | "destructive" | "success";
  type Size = "default" | "sm" | "icon";

  let {
    variant = "default",
    size = "default",
    class: className = "",
    type = "button",
    children,
    ...rest
  }: HTMLButtonAttributes & {
    variant?: Variant;
    size?: Size;
    children?: Snippet;
  } = $props();

  const variants: Record<Variant, string> = {
    default: "bg-primary text-primary-foreground hover:opacity-90",
    secondary: "bg-muted text-foreground hover:bg-muted/80",
    outline: "border bg-card text-foreground hover:bg-muted",
    ghost: "text-foreground hover:bg-muted",
    destructive: "bg-destructive text-destructive-foreground hover:opacity-90",
    success: "bg-emerald-600 text-white hover:bg-emerald-700",
  };

  const sizes: Record<Size, string> = {
    default: "h-9 px-3.5 text-sm",
    sm: "h-7.5 px-2.5 text-xs",
    icon: "h-8 w-8",
  };
</script>

<button
  {type}
  class={cn(
    "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md font-medium transition-opacity disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
    className,
  )}
  {...rest}
>
  {@render children?.()}
</button>
