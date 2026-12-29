<script lang="ts">
  import { commands, type Catalog_Serialize as Catalog } from "$lib/bindings";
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
</script>

<div class="space-y-3">
  <h2 class="text-base font-semibold">System Tweaks ({catalog?.tweaks?.length ?? 0})</h2>
  <div class="space-y-2">
    {#each catalog?.tweaks ?? [] as tweak (tweak.id)}
      <Card class="flex items-center justify-between gap-4 p-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2 text-sm font-medium">
            <span>{tweak.title}</span>
            <Badge variant="outline">{tweak.category}</Badge>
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
