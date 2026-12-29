<script lang="ts">
  import { commands, type TempScanResult } from "$lib/bindings";
  import type { AddLogFn } from "$lib/types";
  import { formatBytes } from "$lib/utils";
  import Button from "$lib/components/ui/Button.svelte";
  import Card from "$lib/components/ui/Card.svelte";

  let {
    busy = $bindable(null),
    addLog,
  }: {
    busy: string | null;
    addLog: AddLogFn;
  } = $props();

  let tempScan = $state<TempScanResult | null>(null);

  async function scanCaches() {
    busy = "scan";
    try {
      tempScan = await commands.scanTempCaches();
      addLog("info", `Cache scan total: ${formatBytes(tempScan.totalBytes)}`);
    } catch (e) {
      addLog("error", `Scan error: ${e}`);
    } finally {
      busy = null;
    }
  }

  async function cleanCaches() {
    busy = "clean";
    try {
      const res = await commands.cleanTempCaches({
        cleanUserTemp: true,
        cleanSysTemp: false,
        cleanWinget: true,
        cleanChoco: true,
        emptyRecycleBin: false,
      });
      addLog(
        res.success ? "success" : "error",
        `${res.message} Freed ${formatBytes(res.freedBytes)}.`,
      );
      await scanCaches();
    } finally {
      busy = null;
    }
  }
</script>

<div class="space-y-4">
  <div class="flex items-center justify-between">
    <h2 class="text-base font-semibold">Temp & Cache Cleanup</h2>
    <div class="flex gap-2">
      <Button variant="outline" size="sm" onclick={scanCaches} disabled={busy === "scan"}>
        Scan
      </Button>
      <Button variant="destructive" size="sm" onclick={cleanCaches} disabled={busy === "clean"}>
        Clean Safe Caches
      </Button>
    </div>
  </div>

  {#if tempScan}
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Card class="p-3">
        <div class="text-xs text-muted-foreground">User Temp</div>
        <div class="mt-1 text-base font-semibold">{formatBytes(tempScan.userTempBytes)}</div>
      </Card>
      <Card class="p-3">
        <div class="text-xs text-muted-foreground">System Temp</div>
        <div class="mt-1 text-base font-semibold">{formatBytes(tempScan.systemTempBytes)}</div>
      </Card>
      <Card class="p-3">
        <div class="text-xs text-muted-foreground">WinGet Cache</div>
        <div class="mt-1 text-base font-semibold">{formatBytes(tempScan.wingetCacheBytes)}</div>
      </Card>
      <Card class="p-3">
        <div class="text-xs text-muted-foreground">Total</div>
        <div class="mt-1 text-base font-semibold">{formatBytes(tempScan.totalBytes)}</div>
      </Card>
    </div>
  {:else}
    <Card class="p-4 text-xs text-muted-foreground">Click "Scan" to measure temp folders.</Card>
  {/if}
</div>
