<script lang="ts">
  import { onMount } from "svelte";
  import { listen } from "@tauri-apps/api/event";
  import {
    commands,
    type AppIcon as AppIconData,
    type Catalog_Serialize as Catalog,
    type SystemStatus_Serialize as SystemStatus,
  } from "$lib/bindings";
  import type {
    InstallProgressEvent,
    InstallStartEvent,
    LogEvent,
    QueueCompleteEvent,
    TabId,
  } from "$lib/types";
  import Button from "$lib/components/ui/Button.svelte";
  import Badge from "$lib/components/ui/Badge.svelte";
  import LogPanel from "$lib/components/LogPanel.svelte";
  import OverviewTab from "$lib/components/tabs/OverviewTab.svelte";
  import PackagesTab from "$lib/components/tabs/PackagesTab.svelte";
  import TweaksTab from "$lib/components/tabs/TweaksTab.svelte";
  import DebloatTab from "$lib/components/tabs/DebloatTab.svelte";
  import NetworkTab from "$lib/components/tabs/NetworkTab.svelte";
  import CleanupTab from "$lib/components/tabs/CleanupTab.svelte";
  import AppsTab from "$lib/components/tabs/AppsTab.svelte";

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "packages", label: "Packages" },
    { id: "tweaks", label: "Tweaks" },
    { id: "debloat", label: "Debloat" },
    { id: "network", label: "Network" },
    { id: "cleanup", label: "Cleanup" },
    { id: "apps", label: "Apps" },
  ];

  let activeTab = $state<TabId>("overview");
  let darkMode = $state(false);
  let busy = $state<string | null>(null);
  let status = $state<SystemStatus | null>(null);
  let catalog = $state<Catalog | null>(null);
  let icons = $state<Record<string, AppIconData>>({});
  let installProgress = $state<Record<string, InstallProgressEvent>>({});
  let installPackageIds = $state<string[]>([]);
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

  async function toggleTheme() {
    darkMode = !darkMode;
    document.documentElement.classList.toggle("dark", darkMode);
    await commands.setSetting("theme", darkMode ? "dark" : "light");
  }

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
      addLog(
        "info",
        `Loaded catalog v${catalog.version} (${catalog.packages?.length ?? 0} packages).`,
      );
    } catch (e) {
      addLog("error", `Catalog error: ${e}`);
    } finally {
      busy = null;
    }
  }

  async function grantAdmin() {
    busy = "admin";
    try {
      const res = await commands.relaunchAsAdmin();
      addLog(res.success ? "success" : "error", res.message);
    } finally {
      busy = null;
    }
  }

  onMount(() => {
    const cleanups: Array<() => void> = [];

    void loadCatalog();
    void refreshStatus();

    commands.getAppIcons().then((list) => {
      const map: Record<string, AppIconData> = {};
      for (const ic of list) {
        map[ic.key.toLowerCase()] = ic;
        if (!map[ic.slug.toLowerCase()]) map[ic.slug.toLowerCase()] = ic;
      }
      icons = map;
    });

    commands.getSetting("theme").then((saved) => {
      if (saved === "dark" || saved === "light") {
        darkMode = saved === "dark";
        document.documentElement.classList.toggle("dark", darkMode);
      }
    });

    commands.getRecentLogs(50).then((recent) => {
      if (recent.length > 0 && logs.length === 0) logs = recent;
    });

    listen<LogEvent>("aio:log", (ev) => {
      logs = [ev.payload, ...logs.slice(0, 199)];
    }).then((un) => cleanups.push(un));

    listen<InstallProgressEvent>("aio:install-progress", (ev) => {
      const nextProgress = { ...installProgress, [ev.payload.packageId]: ev.payload };
      installProgress = nextProgress;
      if (
        installPackageIds.length > 0 &&
        installPackageIds.every((id) =>
          ["success", "failed", "skipped"].includes(nextProgress[id]?.status ?? ""),
        )
      ) {
        installPackageIds = [];
      }
    }).then((un) => cleanups.push(un));

    listen<InstallStartEvent>("aio:install-start", (ev) => {
      installPackageIds = ev.payload.packageIds;
      installProgress = Object.fromEntries(
        Object.entries(installProgress).filter(([id]) => !ev.payload.packageIds.includes(id)),
      );
    }).then((un) => cleanups.push(un));

    listen<QueueCompleteEvent>("aio:queue-complete", (ev) => {
      const { total, success, failed } = ev.payload;
      installPackageIds = [];
      addLog(
        failed === 0 ? "success" : "error",
        `Batch done: ${success}/${total} ok, ${failed} failed.`,
      );
    }).then((un) => cleanups.push(un));

    return () => cleanups.forEach((fn) => fn());
  });
</script>

<div class="flex h-full flex-col bg-background text-foreground">
  <header class="flex h-12 shrink-0 items-center justify-between border-b bg-card px-4">
    <div class="flex items-center gap-3">
      <h1 class="text-sm font-semibold tracking-tight">Windows Utility</h1>
      {#if status?.isAdmin}
        <Badge variant="success">Admin</Badge>
      {/if}
      {#if busy}
        <Badge variant="secondary">Working…</Badge>
      {/if}
    </div>
    <div class="flex items-center gap-2">
      {#if status && !status.isAdmin}
        <Button variant="default" size="sm" onclick={grantAdmin} disabled={busy === "admin"}>
          Grant Admin
        </Button>
      {/if}
      <Button variant="ghost" size="sm" onclick={() => (showLogs = !showLogs)}>
        {showLogs ? "Hide Logs" : "Show Logs"} ({logs.length})
      </Button>
      <Button variant="outline" size="sm" onclick={toggleTheme}>
        {darkMode ? "Light" : "Dark"}
      </Button>
    </div>
  </header>

  <div class="flex min-h-0 flex-1">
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

    <main class="flex min-w-0 flex-1 flex-col overflow-hidden">
      <div
        class="min-h-0 flex-1 p-4 {activeTab === 'packages' || activeTab === 'apps'
          ? 'flex flex-col overflow-hidden'
          : 'overflow-y-auto'}"
      >
        {#if activeTab === "overview"}
          <OverviewTab {status} bind:catalog bind:busy onRefreshStatus={refreshStatus} {addLog} />
        {:else if activeTab === "packages"}
          <PackagesTab
            {catalog}
            {icons}
            bind:busy
            {installProgress}
            onReloadCatalog={loadCatalog}
            {addLog}
          />
        {:else if activeTab === "tweaks"}
          <TweaksTab {catalog} bind:busy {addLog} />
        {:else if activeTab === "debloat"}
          <DebloatTab bind:busy {addLog} />
        {:else if activeTab === "network"}
          <NetworkTab bind:busy {addLog} />
        {:else if activeTab === "cleanup"}
          <CleanupTab bind:busy {addLog} />
        {:else if activeTab === "apps"}
          <AppsTab {icons} bind:busy {addLog} />
        {/if}
      </div>

      {#if showLogs}
        <LogPanel
          {logs}
          {catalog}
          {installProgress}
          {installPackageIds}
          onClear={() => (logs = [])}
        />
      {/if}
    </main>
  </div>
</div>
