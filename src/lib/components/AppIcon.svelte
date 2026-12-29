<script lang="ts">
  import type { AppIcon as AppIconData } from "$lib/bindings";

  let {
    name,
    category = "",
    icon = null,
    size = "md",
  }: {
    name: string;
    category?: string;
    icon?: AppIconData | null;
    size?: "sm" | "md";
  } = $props();

  const palette = [
    "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/20",
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/20",
    "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20",
    "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/20",
    "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/20",
    "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
    "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/20",
  ];

  const hash = $derived.by(() => {
    const key = `${category}:${name}`;
    let h = 0;
    for (let i = 0; i < key.length; i++) {
      h = (h * 31 + key.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  });

  const colorClass = $derived(palette[hash % palette.length]);

  const initials = $derived.by(() => {
    const words = name
      .replace(/[^a-zA-Z0-9\s]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return "?";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  });

  const sizeClass = $derived(
    size === "sm" ? "h-7 w-7 text-[10px]" : "h-8 w-8 text-[11px]",
  );
  const svgWrapClass = $derived(size === "sm" ? "h-4 w-4" : "h-4.5 w-4.5");
</script>

{#if icon}
  <div
    class="flex shrink-0 items-center justify-center rounded-md border bg-muted/60 {sizeClass}"
    style="color: #{icon.hex};"
    aria-hidden="true"
  >
    <span class="{svgWrapClass} block [&>svg]:h-full [&>svg]:w-full [&>svg]:fill-current">
      {@html icon.svg}
    </span>
  </div>
{:else}
  <div
    class="flex shrink-0 select-none items-center justify-center rounded-md border font-semibold tracking-tight {sizeClass} {colorClass}"
    aria-hidden="true"
  >
    {initials}
  </div>
{/if}
