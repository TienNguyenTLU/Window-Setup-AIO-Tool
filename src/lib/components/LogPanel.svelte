<script lang="ts">
  import { ChevronDown, ChevronUp, Trash2 } from "lucide-svelte";
  import type { Catalog_Serialize as Catalog } from "$lib/bindings";
  import type { InstallProgressEvent, LogEvent } from "$lib/types";

  let {
    logs,
    catalog,
    installProgress,
    installPackageIds,
    onClear,
  }: {
    logs: LogEvent[];
    catalog: Catalog | null;
    installProgress: Record<string, InstallProgressEvent>;
    installPackageIds: string[];
    onClear: () => void;
  } = $props();

  let expanded = $state(false);

  const isFinished = (status?: string) =>
    status === "success" || status === "failed" || status === "skipped";

  let completedCount = $derived(
    installPackageIds.filter((id) => isFinished(installProgress[id]?.status)).length,
  );
  let currentPackageId = $derived(
    installPackageIds.find((id) => installProgress[id]?.status === "installing"),
  );
  let currentPackageName = $derived(
    catalog?.packages.find((pkg) => pkg.id === currentPackageId)?.name ?? currentPackageId,
  );
</script>

<section
  aria-label="Terminal and installation progress"
  class={`flex min-h-36 shrink-0 flex-col border-t bg-card transition-[height] duration-200 ${expanded ? "h-[44vh]" : "h-36"}`}
>
  <div class="flex min-h-9 shrink-0 items-center justify-between border-b px-3">
    <span class="text-xs font-medium text-muted-foreground">Event Log</span>
    <div class="flex items-center gap-1">
      <button
        type="button"
        onclick={onClear}
        aria-label="Clear terminal log"
        title="Clear log"
        class="grid h-7 w-7 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Trash2 size={13} />
      </button>
      <button
        type="button"
        onclick={() => (expanded = !expanded)}
        aria-label={expanded ? "Make terminal compact" : "Expand terminal"}
        aria-expanded={expanded}
        title={expanded ? "Make terminal compact" : "Expand terminal"}
        class="grid h-7 w-7 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        {#if expanded}
          <ChevronDown size={15} />
        {:else}
          <ChevronUp size={15} />
        {/if}
      </button>
    </div>
  </div>

  {#if installPackageIds.length > 0}
    <div class="shrink-0 border-b bg-background/70 px-3 py-2">
      <div class="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
        <span class="min-w-0 truncate text-foreground">
          {#if currentPackageName}
            Installing <strong class="font-semibold">{currentPackageName}</strong>
          {:else}
            Preparing installation queue…
          {/if}
        </span>
        <span class="shrink-0 tabular-nums text-muted-foreground">
          {completedCount}/{installPackageIds.length} apps
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Application installation progress"
        aria-valuemin={0}
        aria-valuemax={installPackageIds.length}
        aria-valuenow={completedCount}
        aria-valuetext={`${completedCount} of ${installPackageIds.length} apps complete${currentPackageName ? `; installing ${currentPackageName}` : ""}`}
        class="flex gap-1"
      >
        {#each installPackageIds as id (id)}
          <span class="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
            {#if installProgress[id]?.status === "success"}
              <span class="absolute inset-0 rounded-full bg-emerald-500"></span>
            {:else if installProgress[id]?.status === "skipped"}
              <span class="absolute inset-0 rounded-full bg-sky-500"></span>
            {:else if installProgress[id]?.status === "failed"}
              <span class="absolute inset-0 rounded-full bg-red-500"></span>
            {:else if installProgress[id]?.status === "installing"}
              <span class="absolute inset-0 rounded-full bg-primary/70 motion-safe:animate-pulse"></span>
            {/if}
          </span>
        {/each}
      </div>
    </div>
  {/if}

  <div class="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 py-1 font-mono text-xs">
    {#each logs as log (log.id)}
      <div class="flex gap-2">
        <span class="shrink-0 text-muted-foreground">{log.timestamp}</span>
        <span
          class={log.level === "error"
            ? "text-red-600 dark:text-red-400"
            : log.level === "success"
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-foreground"}
        >
          {log.text}
        </span>
      </div>
    {/each}
  </div>
</section>
