<script lang="ts">
  import {
    commands,
    type Catalog_Serialize as Catalog,
    type SystemStatus_Serialize as SystemStatus,
  } from "$lib/bindings";
  import type { AddLogFn } from "$lib/types";
  import Button from "$lib/components/ui/Button.svelte";
  import Badge from "$lib/components/ui/Badge.svelte";
  import Card from "$lib/components/ui/Card.svelte";

  let {
    status,
    catalog = $bindable(null),
    busy = $bindable(null),
    onRefreshStatus,
    addLog,
  }: {
    status: SystemStatus | null;
    catalog: Catalog | null;
    busy: string | null;
    onRefreshStatus: () => Promise<void>;
    addLog: AddLogFn;
  } = $props();

  async function syncCatalog() {
    busy = "sync";
    try {
      const res = await commands.syncCatalog();
      catalog = res.catalog;
      addLog(res.updated ? "success" : "info", res.message);
    } finally {
      busy = null;
    }
  }

  async function createRestore() {
    busy = "restore";
    try {
      const res = await commands.createRestorePoint(null);
      addLog(res.success ? "success" : "error", res.message);
    } finally {
      busy = null;
    }
  }
</script>

<div class="space-y-4">
  <div class="flex items-center justify-between">
    <h2 class="text-base font-semibold">System Status</h2>
    <div class="flex gap-2">
      <Button variant="outline" size="sm" onclick={onRefreshStatus} disabled={busy === "status"}>
        Refresh Status
      </Button>
      <Button variant="outline" size="sm" onclick={syncCatalog} disabled={busy === "sync"}>
        Sync Catalog
      </Button>
    </div>
  </div>

  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <Card class="p-3">
      <div class="text-xs text-muted-foreground">Privileges</div>
      <div class="mt-1">
        <Badge variant={status?.isAdmin ? "success" : "secondary"}>
          {status ? (status.isAdmin ? "Administrator" : "Standard User") : "—"}
        </Badge>
      </div>
    </Card>
    <Card class="p-3">
      <div class="text-xs text-muted-foreground">WinGet</div>
      <div class="mt-1">
        <Badge variant={status?.wingetAvailable ? "success" : "destructive"}>
          {status ? (status.wingetAvailable ? "Available" : "Missing") : "—"}
        </Badge>
      </div>
    </Card>
    <Card class="p-3">
      <div class="text-xs text-muted-foreground">Chocolatey</div>
      <div class="mt-1">
        <Badge variant={status?.chocoAvailable ? "success" : "secondary"}>
          {status ? (status.chocoAvailable ? "Available" : "Missing") : "—"}
        </Badge>
      </div>
    </Card>
    <Card class="p-3">
      <div class="text-xs text-muted-foreground">Catalog</div>
      <div class="mt-1 text-sm font-medium">
        v{catalog?.version ?? "—"} ({catalog?.packages?.length ?? 0} pkgs)
      </div>
    </Card>
  </div>

  <Card class="p-3 text-xs text-muted-foreground space-y-1">
    <div><strong class="text-foreground">OS:</strong> {status?.osVersion ?? "—"}</div>
    <div><strong class="text-foreground">PowerShell:</strong> {status?.powershellVersion ?? "—"}</div>
  </Card>

  <div class="flex flex-wrap gap-2">
    <Button variant="outline" size="sm" onclick={() => commands.runDiskCleanup()}>
      Open Disk Cleanup
    </Button>
    <Button variant="outline" size="sm" onclick={() => commands.openRestoreGui()}>
      Open System Restore
    </Button>
    <Button variant="outline" size="sm" onclick={createRestore} disabled={busy === "restore"}>
      Create Restore Point
    </Button>
  </div>
</div>
