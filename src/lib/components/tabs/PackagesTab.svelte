<script lang="ts">
  import { onMount } from "svelte";
  import {
    commands,
    type Catalog_Serialize as Catalog,
    type CategoryCount,
    type PackageItem_Serialize as PackageItem,
  } from "$lib/bindings";
  import type { AddLogFn, InstallProgressEvent } from "$lib/types";
  import Button from "$lib/components/ui/Button.svelte";
  import Badge from "$lib/components/ui/Badge.svelte";
  import Card from "$lib/components/ui/Card.svelte";
  import Input from "$lib/components/ui/Input.svelte";
  import VirtualList from "$lib/components/VirtualList.svelte";

  let {
    catalog,
    busy = $bindable(null),
    installProgress,
    onReloadCatalog,
    addLog,
  }: {
    catalog: Catalog | null;
    busy: string | null;
    installProgress: Record<string, InstallProgressEvent>;
    onReloadCatalog: () => Promise<void>;
    addLog: AddLogFn;
  } = $props();

  let installedPkgIds = $state<Set<string>>(new Set());
  let selectedPkgIds = $state<Set<string>>(new Set());
  let pkgSearch = $state("");
  let pkgCategory = $state("All");
  let page = $state(1);
  let pageSize = $state(25);
  let total = $state(0);
  let totalPages = $state(1);
  let items = $state<PackageItem[]>([]);
  let categoryCounts = $state<CategoryCount[]>([]);
  let presetName = $state("");
  let searchTimer: ReturnType<typeof setTimeout> | undefined;

  async function fetchPackages(targetPage = page) {
    try {
      const res = await commands.queryPackages({
        search: pkgSearch.trim() || null,
        category: pkgCategory === "All" ? null : pkgCategory,
        page: targetPage,
        pageSize,
      });
      items = res.items;
      total = res.total;
      page = res.page;
      totalPages = res.totalPages;
      categoryCounts = res.categories;
    } catch (e) {
      addLog("error", `Package query error: ${e}`);
    }
  }

  function onSearchInput() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      page = 1;
      void fetchPackages(1);
    }, 150);
  }

  function selectCategory(cat: string) {
    pkgCategory = cat;
    page = 1;
    void fetchPackages(1);
  }

  function changePage(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages) return;
    page = nextPage;
    void fetchPackages(nextPage);
  }

  function changePageSize(e: Event) {
    pageSize = Number((e.currentTarget as HTMLSelectElement).value);
    page = 1;
    void fetchPackages(1);
  }

  function toggleSelection(id: string) {
    const next = new Set(selectedPkgIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selectedPkgIds = next;
  }

  async function refreshInstalled() {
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
      if (res.success) installedPkgIds = new Set([...installedPkgIds, id]);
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

  async function saveSelectionAsPreset() {
    const name = presetName.trim();
    const ids = [...selectedPkgIds];
    if (!name || ids.length === 0) return;
    const id = `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || Date.now()}`;
    const res = await commands.upsertPreset({
      id,
      name,
      description: `Custom preset (${ids.length} packages)`,
      packages: ids,
      tweaks: [],
    });
    addLog(res.success ? "success" : "error", res.message);
    if (res.success) {
      presetName = "";
      await onReloadCatalog();
    }
  }

  function applyPreset(packageIds: string[]) {
    selectedPkgIds = new Set(packageIds);
    addLog("info", `Selected ${packageIds.length} package(s) from preset.`);
  }

  async function removePreset(id: string) {
    const res = await commands.deletePreset(id);
    addLog(res.success ? "success" : "error", res.message);
    if (res.success) await onReloadCatalog();
  }

  onMount(() => {
    void fetchPackages(1);
    return () => clearTimeout(searchTimer);
  });

  const allCount = $derived(categoryCounts.reduce((acc, c) => acc + c.count, 0));
</script>

<div class="flex h-full flex-col gap-2.5">
  <!-- Search & actions -->
  <div class="flex flex-wrap items-center gap-2">
    <Input
      bind:value={pkgSearch}
      oninput={onSearchInput}
      placeholder="Search packages…"
      class="max-w-xs"
    />
    <Button variant="outline" size="sm" onclick={refreshInstalled} disabled={busy === "installed-pkgs"}>
      Check Installed
    </Button>
    {#if selectedPkgIds.size > 0}
      <Button size="sm" onclick={installSelected} disabled={busy === "batch"}>
        Install Selected ({selectedPkgIds.size})
      </Button>
      <Input bind:value={presetName} placeholder="Preset name…" class="h-8 w-36 text-xs" />
      <Button variant="outline" size="sm" onclick={saveSelectionAsPreset} disabled={!presetName.trim()}>
        Save Preset
      </Button>
    {/if}
    {#if busy === "batch"}
      <Button variant="destructive" size="sm" onclick={cancelBatch}>Cancel</Button>
    {/if}
    <span class="ml-auto text-xs text-muted-foreground">{total} matched</span>
  </div>

  <!-- Category chips -->
  <div class="flex flex-wrap items-center gap-1.5">
    <button
      type="button"
      onclick={() => selectCategory("All")}
      class="cursor-pointer rounded-md border px-2 py-0.5 text-xs font-medium {pkgCategory === 'All'
        ? 'bg-primary text-primary-foreground'
        : 'bg-card text-muted-foreground hover:bg-muted'}"
    >
      All ({allCount})
    </button>
    {#each categoryCounts as cat (cat.name)}
      <button
        type="button"
        onclick={() => selectCategory(cat.name)}
        class="cursor-pointer rounded-md border px-2 py-0.5 text-xs font-medium {pkgCategory === cat.name
          ? 'bg-primary text-primary-foreground'
          : 'bg-card text-muted-foreground hover:bg-muted'}"
      >
        {cat.name} ({cat.count})
      </button>
    {/each}
  </div>

  <!-- Presets -->
  {#if (catalog?.presets?.length ?? 0) > 0}
    <div class="flex flex-wrap items-center gap-1.5">
      <span class="text-xs font-medium text-muted-foreground">Presets:</span>
      {#each catalog?.presets ?? [] as preset (preset.id)}
        <div class="inline-flex items-center overflow-hidden rounded-md border bg-card text-xs">
          <button
            type="button"
            class="cursor-pointer px-2 py-0.5 hover:bg-muted"
            title={preset.description}
            onclick={() => applyPreset(preset.packages ?? [])}
          >
            {preset.name} ({preset.packages?.length ?? 0})
          </button>
          <button
            type="button"
            class="cursor-pointer border-l px-1.5 py-0.5 text-muted-foreground hover:bg-red-500/15 hover:text-red-600"
            title="Delete preset"
            onclick={() => removePreset(preset.id)}
          >
            ×
          </button>
        </div>
      {/each}
    </div>
  {/if}

  <!-- Virtualized page -->
  <Card class="min-h-0 flex-1 overflow-hidden">
    <VirtualList {items} estimateSize={60}>
      {#snippet row(pkg)}
        <div class="flex h-full items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-2.5">
            <input
              type="checkbox"
              checked={selectedPkgIds.has(pkg.id)}
              onchange={() => toggleSelection(pkg.id)}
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

  <!-- Pagination -->
  <div class="flex items-center justify-between text-xs text-muted-foreground">
    <div class="flex items-center gap-2">
      <span>Rows per page:</span>
      <select value={pageSize} onchange={changePageSize} class="h-7 rounded-md border bg-card px-2">
        <option value={25}>25</option>
        <option value={50}>50</option>
        <option value={100}>100</option>
      </select>
    </div>
    <div class="flex items-center gap-2">
      <Button variant="outline" size="sm" disabled={page <= 1} onclick={() => changePage(page - 1)}>
        Prev
      </Button>
      <span>Page {page} of {totalPages}</span>
      <Button variant="outline" size="sm" disabled={page >= totalPages} onclick={() => changePage(page + 1)}>
        Next
      </Button>
    </div>
  </div>
</div>
