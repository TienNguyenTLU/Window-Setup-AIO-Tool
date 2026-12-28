<script lang="ts">
  import { onMount } from "svelte";
  import { listen } from "@tauri-apps/api/event";
  import {
    commands,
    type Catalog_Serialize as Catalog,
    type InstalledApp,
    type NetworkStatus_Serialize as NetworkStatus,
    type SystemStatus_Serialize as SystemStatus,
    type TempScanResult,
  } from "$lib/bindings";

  type LogEvent = {
    id: string;
    timestamp: string;
    level: string;
    text: string;
    packageId?: string;
  };
  type InstallProgressEvent = {
    packageId: string;
    status: string;
    progress: number;
    message: string;
  };
  type QueueCompleteEvent = {
    total: number;
    success: number;
    failed: number;
  };
  import { formatBytes } from "$lib/utils";
  import Button from "$lib/components/ui/Button.svelte";
  import Badge from "$lib/components/ui/Badge.svelte";
  import Card from "$lib/components/ui/Card.svelte";
  import Input from "$lib/components/ui/Input.svelte";
  import VirtualList from "$lib/components/VirtualList.svelte";

  type Tab = "overview" | "packages" | "tweaks" | "network" | "cleanup" | "apps";

  let activeTab = $state<Tab>("overview");
  let darkMode = $state(false);
  let busy = $state<string | null>(null);

  let status = $state<SystemStatus | null>(null);
  let catalog = $state<Catalog | null>(null);
  let installedPkgIds = $state<Set<string>>(new Set());
  let selectedPkgIds = $state<Set<string>>(new Set());
  let pkgSearch = $state("");
  let pkgCategory = $state("All");
  let installProgress = $state<Record<string, InstallProgressEvent>>({});

  let network = $state<NetworkStatus | null>(null);
  let dnsPrimary = $state("1.1.1.1");
  let dnsSecondary = $state("1.0.0.1");
  let pingHost = $state("1.1.1.1");
  let pingResult = $state<string | null>(null);

  let tempScan = $state<TempScanResult | null>(null);
  let installedApps = $state<InstalledApp[]>([]);
  let appSearch = $state("");

  let logs = $state<LogEvent[]>([]);
  let showLogs = $state(true);

  function addLog(level: string, text: string, packageId?: string) {
    logs = [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString().slice(11, 19) + "Z",
        level,
        text,
        packageId,
      },
      ...logs.slice(0, 199),
    ];
  }

  function toggleTheme() {
    darkMode = !darkMode;
    document.documentElement.classList.toggle("dark", darkMode);
  }

  const categories = $derived(["All", ...(catalog?.categories ?? [])]);

  const filteredPackages = $derived.by(() => {
    const q = pkgSearch.trim().toLowerCase();
    return (catalog?.packages ?? []).filter((p) => {
      if (pkgCategory !== "All" && p.category !== pkgCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  });

  const filteredApps = $derived.by(() => {
    const q = appSearch.trim().toLowerCase();
    if (!q) return installedApps;
    return installedApps.filter(
      (a) => a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q),
    );
  });

  async function refreshStatus() {
    busy = "status";
    try {
      status = await commands.getSystemStatus();
      addLog("info", "System status refreshed.");
    } catch (e) {
      addLog("error", `Status error: ${e}`);
    } finally {
      busy = null;
    }
  }

  async function loadCatalog() {
    busy = "catalog";
    try {
      catalog = await commands.getCatalog();
      addLog("info", `Loaded catalog v${catalog.version} (${catalog.packages?.length ?? 0} packages).`);
    } catch (e) {
      addLog("error", `Catalog error: ${e}`);
    } finally {
      busy = null;
    }
  }

  async function refreshInstalledPkgIds() {
    busy = "installed-pkgs";
    try {
      const ids = await commands.getInstalledPackageIds();
      installedPkgIds = new Set(ids);
      addLog("info", `Detected ${ids.length} installed catalog packages.`);
    } catch (e) {
      addLog("error", `Installed check error: ${e}`);
    } finally {
      busy = null;
    }
  }

  async function installSingle(id: string) {
    busy = `install:${id}`;
    try {
      const res = await commands.installPackage(id, null);
      addLog(res.success ? "success" : "error", `${id}: ${res.message}`, id);
      if (res.success) {
        installedPkgIds = new Set([...installedPkgIds, id]);
      }
    } catch (e) {
      addLog("error", `Install ${id} error: ${e}`, id);
    } finally {
      busy = null;
    }
  }

  async function installSelected() {
    const ids = [...selectedPkgIds];
    if (ids.length === 0) return;
    busy = "batch";
    try {
      await commands.installBatch({ packageIds: ids, preferredSource: null });
    } catch (e) {
      addLog("error", `Batch install error: ${e}`);
    } finally {
      busy = null;
    }
  }

  async function cancelBatch() {
    await commands.cancelInstallation();
    addLog("info", "Cancel signal sent.");
  }

  function togglePackageSelection(id: string) {
    const next = new Set(selectedPkgIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selectedPkgIds = next;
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

  async function refreshNetwork() {
    busy = "network";
    try {
      network = await commands.getNetworkStatus();
      addLog("info", `Loaded ${network.allAdapters.length} active adapter(s).`);
    } catch (e) {
      addLog("error", `Network error: ${e}`);
    } finally {
      busy = null;
    }
  }

  async function applyDns() {
    const alias = network?.activeAdapter?.interfaceAlias;
    if (!alias) return addLog("error", "No active network adapter.");
    busy = "dns";
    try {
      const res = await commands.setDns(alias, dnsPrimary, dnsSecondary || null);
      addLog(res.success ? "success" : "error", res.message);
      await refreshNetwork();
    } finally {
      busy = null;
    }
  }

  async function resetDns() {
    const alias = network?.activeAdapter?.interfaceAlias;
    if (!alias) return addLog("error", "No active network adapter.");
    busy = "dns";
    try {
      const res = await commands.resetDns(alias);
      addLog(res.success ? "success" : "error", res.message);
      await refreshNetwork();
    } finally {
      busy = null;
    }
  }

  async function runPing() {
    busy = "ping";
    pingResult = null;
    try {
      const ms = await commands.testPing(pingHost);
      pingResult = ms === null ? "Timeout / invalid host" : `${ms} ms`;
      addLog(ms === null ? "error" : "info", `Ping ${pingHost}: ${pingResult}`);
    } finally {
      busy = null;
    }
  }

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
      addLog(res.success ? "success" : "error", `${res.message} Freed ${formatBytes(res.freedBytes)}.`);
      await scanCaches();
    } finally {
      busy = null;
    }
  }

  async function loadApps() {
    busy = "apps";
    try {
      installedApps = await commands.listInstalledApps();
      addLog("info", `Listed ${installedApps.length} installed apps.`);
    } catch (e) {
      addLog("error", `List apps error: ${e}`);
    } finally {
      busy = null;
    }
  }

  async function uninstall(appId: string) {
    busy = `uninstall:${appId}`;
    try {
      const res = await commands.uninstallApp(appId);
      addLog(res.success ? "success" : "error", res.message);
      if (res.success) {
        installedApps = installedApps.filter((a) => a.id !== appId);
      }
    } finally {
      busy = null;
    }
  }

  onMount(() => {
    const cleanups: Array<() => void> = [];

    void loadCatalog();
    void refreshStatus();

    listen<LogEvent>("aio:log", (ev) => {
      logs = [ev.payload, ...logs.slice(0, 199)];
    }).then((un) => cleanups.push(un));

    listen<InstallProgressEvent>("aio:install-progress", (ev) => {
      installProgress = { ...installProgress, [ev.payload.packageId]: ev.payload };
    }).then((un) => cleanups.push(un));

    listen<QueueCompleteEvent>("aio:queue-complete", (ev) => {
      const { total, success, failed } = ev.payload;
      addLog(failed === 0 ? "success" : "error", `Batch done: ${success}/${total} ok, ${failed} failed.`);
    }).then((un) => cleanups.push(un));

    return () => cleanups.forEach((fn) => fn());
  });

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "packages", label: "Packages" },
    { id: "tweaks", label: "Tweaks" },
    { id: "network", label: "Network" },
    { id: "cleanup", label: "Cleanup" },
    { id: "apps", label: "Apps" },
  ];
</script>

<div class="flex h-full flex-col bg-background text-foreground">
  <!-- Header -->
  <header class="flex h-12 shrink-0 items-center justify-between border-b bg-card px-4">
    <div class="flex items-center gap-3">
      <h1 class="text-sm font-semibold tracking-tight">Windows Utility</h1>
      <Badge variant="outline">Tauri 2 + Svelte 5</Badge>
      {#if busy}
        <Badge variant="secondary">Working…</Badge>
      {/if}
    </div>
    <div class="flex items-center gap-2">
      <Button variant="ghost" size="sm" onclick={() => (showLogs = !showLogs)}>
        {showLogs ? "Hide Logs" : "Show Logs"} ({logs.length})
      </Button>
      <Button variant="outline" size="sm" onclick={toggleTheme}>
        {darkMode ? "Light" : "Dark"}
      </Button>
    </div>
  </header>

  <div class="flex min-h-0 flex-1">
    <!-- Sidebar -->
    <nav class="flex w-44 shrink-0 flex-col gap-1 border-r bg-card p-2">
      {#each tabs as tab (tab.id)}
        <button
          type="button"
          onclick={() => (activeTab = tab.id)}
          class="cursor-pointer rounded-md px-3 py-1.5 text-left text-sm font-medium transition-colors {activeTab === tab.id
            ? 'bg-primary text-primary-foreground'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
        >
          {tab.label}
        </button>
      {/each}
    </nav>

    <!-- Main Content -->
    <main class="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div class="min-h-0 flex-1 overflow-y-auto p-4">
        {#if activeTab === "overview"}
          <div class="space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-base font-semibold">System Status</h2>
              <div class="flex gap-2">
                <Button variant="outline" size="sm" onclick={refreshStatus} disabled={busy === "status"}>
                  Refresh Status
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onclick={async () => {
                    const res = await commands.syncCatalog();
                    catalog = res.catalog;
                    addLog(res.updated ? "success" : "info", res.message);
                  }}
                >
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
              <Button
                variant="outline"
                size="sm"
                onclick={async () => {
                  busy = "restore";
                  try {
                    const res = await commands.createRestorePoint(null);
                    addLog(res.success ? "success" : "error", res.message);
                  } finally {
                    busy = null;
                  }
                }}
              >
                Create Restore Point
              </Button>
            </div>
          </div>
        {:else if activeTab === "packages"}
          <div class="flex h-full flex-col gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <Input bind:value={pkgSearch} placeholder="Search packages…" class="max-w-xs" />
              <select
                bind:value={pkgCategory}
                class="h-9 rounded-md border bg-card px-2.5 text-sm"
              >
                {#each categories as cat}
                  <option value={cat}>{cat}</option>
                {/each}
              </select>
              <Button variant="outline" size="sm" onclick={refreshInstalledPkgIds} disabled={busy === "installed-pkgs"}>
                Check Installed
              </Button>
              {#if selectedPkgIds.size > 0}
                <Button size="sm" onclick={installSelected} disabled={busy === "batch"}>
                  Install Selected ({selectedPkgIds.size})
                </Button>
              {/if}
              {#if busy === "batch"}
                <Button variant="destructive" size="sm" onclick={cancelBatch}>Cancel</Button>
              {/if}
              <span class="ml-auto text-xs text-muted-foreground">
                {filteredPackages.length} items (virtualized)
              </span>
            </div>

            <Card class="min-h-0 flex-1 overflow-hidden">
              <VirtualList items={filteredPackages} estimateSize={60}>
                {#snippet row(pkg)}
                  <div class="flex h-full items-center justify-between gap-3">
                    <div class="flex min-w-0 items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedPkgIds.has(pkg.id)}
                        onchange={() => togglePackageSelection(pkg.id)}
                        class="h-4 w-4 cursor-pointer"
                      />
                      <div class="min-w-0">
                        <div class="flex items-center gap-2 truncate text-sm font-medium">
                          <span class="truncate">{pkg.name}</span>
                          <Badge variant="outline">{pkg.category}</Badge>
                          {#if installedPkgIds.has(pkg.id)}
                            <Badge variant="success">Installed</Badge>
                          {/if}
                          {#if installProgress[pkg.id]}
                            <Badge variant="secondary">
                              {installProgress[pkg.id].status} {installProgress[pkg.id].progress}%
                            </Badge>
                          {/if}
                        </div>
                        <div class="truncate text-xs text-muted-foreground">
                          {pkg.wingetId ?? pkg.chocoId ?? pkg.id}
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy !== null}
                      onclick={() => installSingle(pkg.id)}
                    >
                      Install
                    </Button>
                  </div>
                {/snippet}
              </VirtualList>
            </Card>
          </div>
        {:else if activeTab === "tweaks"}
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
        {:else if activeTab === "network"}
          <div class="space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-base font-semibold">Network & DNS</h2>
              <Button variant="outline" size="sm" onclick={refreshNetwork} disabled={busy === "network"}>
                Refresh Adapters
              </Button>
            </div>

            <Card class="p-3 space-y-2">
              {#if network?.activeAdapter}
                <div class="text-sm font-medium">
                  {network.activeAdapter.name}
                  <Badge variant="success" class="ml-2">{network.activeAdapter.status}</Badge>
                </div>
                <div class="text-xs text-muted-foreground">
                  DNS: {network.activeAdapter.dnsServers.length > 0 ? network.activeAdapter.dnsServers.join(", ") : "Automatic (DHCP)"}
                </div>
              {:else}
                <div class="text-xs text-muted-foreground">Click "Refresh Adapters" to inspect network status.</div>
              {/if}
            </Card>

            <Card class="p-3 space-y-2">
              <div class="text-sm font-medium">Set DNS</div>
              <div class="flex flex-wrap gap-2">
                <Input bind:value={dnsPrimary} placeholder="Primary DNS" class="w-40" />
                <Input bind:value={dnsSecondary} placeholder="Secondary DNS" class="w-40" />
                <Button size="sm" onclick={applyDns}>Apply DNS</Button>
                <Button variant="outline" size="sm" onclick={resetDns}>Reset Auto</Button>
              </div>
            </Card>

            <Card class="p-3 space-y-2">
              <div class="text-sm font-medium">Quick Actions</div>
              <div class="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onclick={async () => {
                    const res = await commands.flushDns();
                    addLog(res.success ? "success" : "error", res.message);
                  }}
                >
                  Flush DNS
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onclick={async () => {
                    const res = await commands.renewIp();
                    addLog(res.success ? "success" : "error", res.message);
                  }}
                >
                  Renew IP
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onclick={async () => {
                    const res = await commands.resetWinsock();
                    addLog(res.success ? "success" : "error", res.message);
                  }}
                >
                  Reset Winsock
                </Button>
              </div>
            </Card>

            <Card class="p-3 space-y-2">
              <div class="text-sm font-medium">Ping Test</div>
              <div class="flex items-center gap-2">
                <Input bind:value={pingHost} placeholder="Host or IP" class="w-48" />
                <Button size="sm" onclick={runPing}>Ping</Button>
                {#if pingResult}
                  <Badge variant="outline">{pingResult}</Badge>
                {/if}
              </div>
            </Card>
          </div>
        {:else if activeTab === "cleanup"}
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
        {:else if activeTab === "apps"}
          <div class="flex h-full flex-col gap-3">
            <div class="flex items-center gap-2">
              <Input bind:value={appSearch} placeholder="Filter installed apps…" class="max-w-xs" />
              <Button variant="outline" size="sm" onclick={loadApps} disabled={busy === "apps"}>
                Load Apps
              </Button>
              <span class="ml-auto text-xs text-muted-foreground">
                {filteredApps.length} apps (virtualized)
              </span>
            </div>

            <Card class="min-h-0 flex-1 overflow-hidden">
              {#if filteredApps.length > 0}
                <VirtualList items={filteredApps} estimateSize={54}>
                  {#snippet row(app)}
                    <div class="flex h-full items-center justify-between gap-3">
                      <div class="min-w-0">
                        <div class="truncate text-sm font-medium">{app.name}</div>
                        <div class="truncate text-xs text-muted-foreground">
                          {app.id} • {app.version} • {app.source}
                        </div>
                      </div>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busy !== null}
                        onclick={() => uninstall(app.id)}
                      >
                        Uninstall
                      </Button>
                    </div>
                  {/snippet}
                </VirtualList>
              {:else}
                <div class="p-4 text-xs text-muted-foreground">
                  Click "Load Apps" to list installed applications via WinGet.
                </div>
              {/if}
            </Card>
          </div>
        {/if}
      </div>

      <!-- Live Logs Panel -->
      {#if showLogs}
        <div class="flex h-36 shrink-0 flex-col border-t bg-card">
          <div class="flex items-center justify-between border-b px-3 py-1">
            <span class="text-xs font-medium text-muted-foreground">Event Log</span>
            <button
              type="button"
              onclick={() => (logs = [])}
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
      {/if}
    </main>
  </div>
</div>
