<script lang="ts">
  import { onMount } from "svelte";
  import { commands, type Catalog_Serialize as Catalog, type QuickTweakState } from "$lib/bindings";
  import type { AddLogFn } from "$lib/types";
  import Button from "$lib/components/ui/Button.svelte";
  import Badge from "$lib/components/ui/Badge.svelte";
  import Card from "$lib/components/ui/Card.svelte";

  let {
    catalog,
    busy = $bindable(null),
    addLog,
  }: {
    catalog: Catalog | null;
    busy: string | null;
    addLog: AddLogFn;
  } = $props();

  let quick = $state<QuickTweakState>({
    legacyContextMenu: false,
    taskbarEndTask: false,
  });

  async function refreshQuick() {
    try {
      quick = await commands.getQuickTweakState();
    } catch (e) {
      addLog("error", `Failed to read quick tweaks: ${e}`);
    }
  }

  async function toggleLegacyMenu() {
    const next = !quick.legacyContextMenu;
    busy = "quick:legacy-menu";
    try {
      const res = await commands.setLegacyContextMenu(next);
      addLog(res.success ? "success" : "error", res.message);
      if (res.success) quick = { ...quick, legacyContextMenu: next };
    } finally {
      busy = null;
    }
  }

  async function toggleEndTask() {
    const next = !quick.taskbarEndTask;
    busy = "quick:end-task";
    try {
      const res = await commands.setTaskbarEndTask(next);
      addLog(res.success ? "success" : "error", res.message);
      if (res.success) quick = { ...quick, taskbarEndTask: next };
    } finally {
      busy = null;
    }
  }

  async function runTweak(id: string, mode: "apply" | "revert" | "check") {
    busy = `tweak:${id}`;
    try {
      if (mode === "check") {
        const applied = await commands.checkTweak(id);
        addLog("info", `Tweak ${id}: ${applied ? "applied" : "not applied"}`);
      } else {
        const res =
          mode === "apply"
            ? await commands.applyTweak(id)
            : await commands.revertTweak(id);
        addLog(res.success ? "success" : "error", `Tweak ${id}: ${res.message}`);
      }
    } catch (e) {
      addLog("error", `Tweak ${id} error: ${e}`);
    } finally {
      busy = null;
    }
  }

  onMount(() => {
    void refreshQuick();
  });
</script>

<div class="space-y-4">
  <div class="space-y-2">
    <div class="flex items-center justify-between">
      <h2 class="text-base font-semibold">Quick Toggles</h2>
      <Button variant="ghost" size="sm" onclick={refreshQuick}>Refresh</Button>
    </div>

    <Card class="flex items-center justify-between gap-4 p-3">
      <div class="min-w-0">
        <div class="flex items-center gap-2 text-sm font-medium">
          <span>Legacy Right-Click Menu (Windows 10 style)</span>
          <Badge variant={quick.legacyContextMenu ? "success" : "secondary"}>
            {quick.legacyContextMenu ? "ON" : "OFF"}
          </Badge>
        </div>
        <p class="mt-0.5 text-xs text-muted-foreground">
          Restores full classic context menu on Windows 11. Restarts File Explorer to apply.
        </p>
      </div>
      <Button
        variant={quick.legacyContextMenu ? "secondary" : "default"}
        size="sm"
        disabled={busy !== null}
        onclick={toggleLegacyMenu}
      >
        {quick.legacyContextMenu ? "Turn Off" : "Turn On"}
      </Button>
    </Card>

    <Card class="flex items-center justify-between gap-4 p-3">
      <div class="min-w-0">
        <div class="flex items-center gap-2 text-sm font-medium">
          <span>End Task on Taskbar Right-Click</span>
          <Badge variant={quick.taskbarEndTask ? "success" : "secondary"}>
            {quick.taskbarEndTask ? "ON" : "OFF"}
          </Badge>
        </div>
        <p class="mt-0.5 text-xs text-muted-foreground">
          Adds an "End task" option directly when right-clicking apps on the Windows 11 taskbar.
        </p>
      </div>
      <Button
        variant={quick.taskbarEndTask ? "secondary" : "default"}
        size="sm"
        disabled={busy !== null}
        onclick={toggleEndTask}
      >
        {quick.taskbarEndTask ? "Turn Off" : "Turn On"}
      </Button>
    </Card>
  </div>

  <div class="space-y-2">
    <h2 class="text-base font-semibold">System Tweaks ({catalog?.tweaks?.length ?? 0})</h2>
    {#each catalog?.tweaks ?? [] as tweak (tweak.id)}
      <Card class="flex items-center justify-between gap-4 p-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2 text-sm font-medium">
            <span>{tweak.title}</span>
            <Badge variant="outline">{tweak.category}</Badge>
            {#if tweak.risk === "high"}
              <Badge variant="destructive">High risk</Badge>
            {/if}
            {#if tweak.requiresAdmin}
              <Badge variant="destructive">Admin</Badge>
            {/if}
          </div>
          <p class="mt-0.5 text-xs text-muted-foreground">{tweak.description}</p>
        </div>
        <div class="flex shrink-0 gap-1.5">
          <Button variant="ghost" size="sm" onclick={() => runTweak(tweak.id, "check")}>
            Check
          </Button>
          <Button variant="outline" size="sm" onclick={() => runTweak(tweak.id, "apply")}>
            Apply
          </Button>
          {#if tweak.revertCommand}
            <Button variant="secondary" size="sm" onclick={() => runTweak(tweak.id, "revert")}>
              Revert
            </Button>
          {/if}
        </div>
      </Card>
    {/each}
  </div>
</div>
