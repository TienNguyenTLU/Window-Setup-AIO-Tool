<script lang="ts">
  import type { LogEvent } from "$lib/types";

  let {
    logs,
    onClear,
  }: {
    logs: LogEvent[];
    onClear: () => void;
  } = $props();
</script>

<div class="flex h-36 shrink-0 flex-col border-t bg-card">
  <div class="flex items-center justify-between border-b px-3 py-1">
    <span class="text-xs font-medium text-muted-foreground">Event Log</span>
    <button
      type="button"
      onclick={onClear}
      class="cursor-pointer text-xs text-muted-foreground hover:text-foreground"
    >
      Clear
    </button>
  </div>
  <div class="flex-1 overflow-y-auto px-3 py-1 font-mono text-xs space-y-0.5">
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
</div>
