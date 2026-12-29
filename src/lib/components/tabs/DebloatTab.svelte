<script lang="ts">
  import { onMount } from "svelte";
  import { commands, type DebloatItem } from "$lib/bindings";
  import type { AddLogFn } from "$lib/types";
  import Button from "$lib/components/ui/Button.svelte";
  import Badge from "$lib/components/ui/Badge.svelte";
  import Card from "$lib/components/ui/Card.svelte";

  let {
    busy = $bindable(null),
    addLog,
  }: {
    busy: string | null;
    addLog: AddLogFn;
  } = $props();

  let items = $state<DebloatItem[]>([]);
  let confirmingId = $state<string | null>(null);

  async function loadItems() {
    try {
      items = await commands.getDebloatItems();
    } catch (e) {
      addLog("error", `Debloat load error: ${e}`);
    }
  }

  async function removeItem(item: DebloatItem) {
    if (item.risk !== "low" && confirmingId !== item.id) {
      confirmingId = item.id;
      return;
    }
    confirmingId = null;
    busy = `debloat:${item.id}`;
    try {
      const res = await commands.runDebloatItem(item.id);
      addLog(res.success ? "success" : "error", res.message);
    } catch (e) {
      addLog("error", `Debloat ${item.id} error: ${e}`);
    } finally {
      busy = null;
    }
  }

  onMount(() => {
    void loadItems();
  });
</script>

<div class="space-y-3">
  <div class="flex items-center justify-between">
    <div>
      <h2 class="text-base font-semibold">Debloat & Remove Built-in Apps</h2>
      <p class="text-xs text-muted-foreground">
        Remove preinstalled Windows apps, Edge, OneDrive, and consumer bloatware.
      </p>
    </div>
  </div>

  <div class="space-y-2">
    {#each items as item (item.id)}
      <Card class="flex items-center justify-between gap-4 p-3">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2 text-sm font-medium">
            <span>{item.name}</span>
            <Badge variant="outline">{item.category}</Badge>
            <Badge
              variant={item.risk === "high"
                ? "destructive"
                : item.risk === "medium"
                  ? "default"
                  : "secondary"}
            >
              {item.risk} risk
            </Badge>
            {#if item.requiresAdmin}
              <Badge variant="destructive">Admin</Badge>
            {/if}
          </div>
          <p class="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
          {#if confirmingId === item.id}
            <Button variant="ghost" size="sm" onclick={() => (confirmingId = null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={busy !== null}
              onclick={() => removeItem(item)}
            >
              Confirm Remove
            </Button>
          {:else}
            <Button
              variant={item.risk === "high" ? "destructive" : "outline"}
              size="sm"
              disabled={busy !== null}
              onclick={() => removeItem(item)}
            >
              {busy === `debloat:${item.id}` ? "Removing…" : "Remove"}
            </Button>
          {/if}
        </div>
      </Card>
    {/each}
  </div>
</div>
