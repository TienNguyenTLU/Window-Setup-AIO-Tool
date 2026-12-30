<script lang="ts">
  import { onMount } from "svelte";
  import {
    commands,
    type AppIcon as AppIconData,
    type Catalog_Serialize as Catalog,
    type CategoryCount,
    type PackageItem_Serialize as PackageItem,
  } from "$lib/bindings";
  import type { AddLogFn, InstallProgressEvent } from "$lib/types";
  import AppIcon from "$lib/components/AppIcon.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import Badge from "$lib/components/ui/Badge.svelte";
  import Card from "$lib/components/ui/Card.svelte";
  import Input from "$lib/components/ui/Input.svelte";
  import VirtualList from "$lib/components/VirtualList.svelte";
  import { Check, Download } from "lucide-svelte";

  let {
    catalog,
    icons = {},
    busy = $bindable(null),
    installProgress,
    onReloadCatalog,
    addLog,
  }: {
    catalog: Catalog | null;
    icons?: Record<string, AppIconData>;
    busy: string | null;
    installProgress: Record<string, InstallProgressEvent>;
    onReloadCatalog: () => Promise<void>;
    addLog: AddLogFn;
  } = $props();

  let installedPkgIds = $state<Set<string>>(new Set());
  let selectedPkgIds = $state<Set<string>>(new Set());
  let pkgSearch = $state("");
  let pkgCategory = $state("All");
  let packageView = $state<"available" | "installed">("available");
  let page = $state(1);
  let pageSize = $state(25);
  let total = $state(0);
  let totalPages = $state(1);
  let items = $state<PackageItem[]>([]);
  let categoryCounts = $state<CategoryCount[]>([]);
  let presetName = $state("");
  let checkingInstalled = $state(false);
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
    if (nextPage < 1 || nextPage > visibleTotalPages) return;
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

  function isPresetFullySelected(packageIds: string[]): boolean {
    return packageIds.length > 0 && packageIds.every((id) => selectedPkgIds.has(id));
  }

  function presetSelectedCount(packageIds: string[]): number {
    let count = 0;
    for (const id of packageIds) {
      if (selectedPkgIds.has(id)) count++;
    }
    return count;
  }

  function togglePreset(packageIds: string[]) {
    const next = new Set(selectedPkgIds);
    if (isPresetFullySelected(packageIds)) {
      for (const id of packageIds) next.delete(id);
      addLog("info", `Unselected ${packageIds.length} package(s) from preset.`);
    } else {
      for (const id of packageIds) next.add(id);
      addLog("info", `Selected ${packageIds.length} package(s) from preset.`);
    }
    selectedPkgIds = next;
  }

  async function refreshInstalled(forceRefresh = false) {
    if (checkingInstalled) return;
    checkingInstalled = true;
    try {
      const ids = await commands.getInstalledPackageIds(forceRefresh);
      installedPkgIds = new Set(ids);
      if (forceRefresh) {
        addLog("info", `Detected ${ids.length} installed catalog packages.`);
      }
    } catch (e) {
      addLog("error", `Installed check error: ${e}`);
    } finally {
      checkingInstalled = false;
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

  async function uninstallPackage(id: string) {
    const pkg = catalog?.packages.find((item) => item.id === id);
    const wingetId = pkg?.wingetId;
    if (!wingetId) {
      addLog("error", `Cannot uninstall ${id}: no WinGet package ID is available.`, id);
      return;
    }

    busy = `uninstall:${id}`;
    try {
      const res = await commands.uninstallApp(wingetId);
      addLog(res.success ? "success" : "error", res.message, id);
      if (res.success) {
        const next = new Set(installedPkgIds);
        next.delete(id);
        installedPkgIds = next;
        selectedPkgIds.delete(id);
        selectedPkgIds = new Set(selectedPkgIds);
      }
    } catch (e) {
      addLog("error", `Uninstall ${id} error: ${e}`, id);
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
      await refreshInstalled(true);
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

  async function removePreset(id: string) {
    const res = await commands.deletePreset(id);
    addLog(res.success ? "success" : "error", res.message);
    if (res.success) await onReloadCatalog();
  }

  onMount(() => {
    void fetchPackages(1);
    void refreshInstalled(false);
    return () => clearTimeout(searchTimer);
  });

  const allCount = $derived(categoryCounts.reduce((acc, c) => acc + c.count, 0));
  const filteredPackages = $derived((catalog?.packages ?? []).filter((pkg) => {
    const installed = installedPkgIds.has(pkg.id);
    const query = pkgSearch.trim().toLowerCase();
    const matchesView = packageView === "installed" ? installed : !installed;
    const matchesCategory = pkgCategory === "All" || pkg.category === pkgCategory;
    const matchesSearch = !query || [pkg.name, pkg.id, pkg.category, pkg.wingetId ?? "", pkg.chocoId ?? ""]
      .some((value) => value.toLowerCase().includes(query));
    return matchesView && matchesCategory && matchesSearch;
  }));
  const visiblePackages = $derived(filteredPackages.slice((page - 1) * pageSize, page * pageSize));
  const visibleTotalPages = $derived(Math.max(1, Math.ceil(filteredPackages.length / pageSize)));
</script>

<div class="flex h-full min-w-0 gap-3">
  <!-- Main Packages List -->
  <div class="flex min-w-0 flex-1 flex-col gap-2.5">
    <!-- Search & actions -->
    <div class="flex flex-wrap items-center gap-2">
      <Input
        bind:value={pkgSearch}
        oninput={onSearchInput}
        placeholder="Search packages…"
        class="max-w-xs"
      />
      <div class="flex items-center rounded-lg border bg-card p-0.5">
        <Button
          size="sm"
          variant={packageView === "available" ? "default" : "ghost"}
          onclick={() => { packageView = "available"; page = 1; }}
        >Available</Button>
        <Button
          size="sm"
          variant={packageView === "installed" ? "default" : "ghost"}
          onclick={() => { packageView = "installed"; page = 1; }}
        >Installed <span class="ml-1 rounded-full bg-black/10 px-1.5">{installedPkgIds.size}</span></Button>
      </div>
      <Button
        variant="outline"
        size="sm"
        onclick={() => refreshInstalled(true)}
        disabled={checkingInstalled}
      >
        {checkingInstalled ? "Checking…" : "Recheck Installed"}
      </Button>
      {#if packageView === "available" && selectedPkgIds.size > 0}
        <Button variant="success" size="sm" onclick={installSelected} disabled={busy === "batch"}>
          <Download size={14} /> Install Selected ({selectedPkgIds.size})
        </Button>
        <Button variant="ghost" size="sm" onclick={() => (selectedPkgIds = new Set())}>
          Clear Selection
        </Button>
      {/if}
      {#if busy === "batch"}
        <Button variant="destructive" size="sm" onclick={cancelBatch}>Cancel</Button>
      {/if}
      <span class="ml-auto text-xs text-muted-foreground">{filteredPackages.length} matched</span>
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

    <!-- Virtualized page -->
    <Card class="min-h-0 flex-1 overflow-hidden">
      <VirtualList items={visiblePackages} estimateSize={60}>
        {#snippet row(pkg)}
          <div class="flex h-full items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-2.5">
              {#if packageView === "available"}
                <input
                  type="checkbox"
                  checked={selectedPkgIds.has(pkg.id)}
                  onchange={() => toggleSelection(pkg.id)}
                  class="h-4 w-4 cursor-pointer"
                />
              {:else}
                <Check size={17} class="shrink-0 text-emerald-600" />
              {/if}
              <div class={packageView === "installed" ? "grayscale opacity-60" : ""}>
                <AppIcon
                  name={pkg.name}
                  category={pkg.category}
                  icon={icons[pkg.id.toLowerCase()] ?? null}
                />
              </div>
              <div class="min-w-0 {packageView === 'installed' ? 'opacity-65' : ''}">
                <div class="flex items-center gap-2 truncate text-sm font-medium">
                  <span class="truncate">{pkg.name}</span>
                  <Badge variant="outline">{pkg.category}</Badge>
                  {#if packageView === "installed"}
                    <Badge variant="success"><Check size={12} /> Installed</Badge>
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
            {#if packageView === "available"}
              <Button
                variant="success"
                size="sm"
                disabled={busy !== null}
                onclick={() => installSingle(pkg.id)}
              >
                <Download size={14} /> Install
              </Button>
            {:else}
              <Button
                variant="destructive"
                size="sm"
                disabled={busy !== null}
                onclick={() => uninstallPackage(pkg.id)}
              >
                Uninstall
              </Button>
            {/if}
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
        <span>Page {page} of {visibleTotalPages}</span>
        <Button variant="outline" size="sm" disabled={page >= visibleTotalPages} onclick={() => changePage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  </div>

  <!-- Right Side Panel: Presets -->
  <aside class="flex w-64 shrink-0 flex-col gap-2.5 overflow-hidden rounded-lg border bg-card p-3">
    <div class="flex items-center justify-between">
      <h3 class="text-sm font-semibold">Presets</h3>
      <Badge variant="secondary">{catalog?.presets?.length ?? 0}</Badge>
    </div>

    <div class="flex gap-1.5">
      <Input bind:value={presetName} placeholder="Save selection…" class="h-8 text-xs" />
      <Button
        variant="outline"
        size="sm"
        onclick={saveSelectionAsPreset}
        disabled={!presetName.trim() || selectedPkgIds.size === 0}
      >
        Save
      </Button>
    </div>

    <div class="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
      {#each catalog?.presets ?? [] as preset (preset.id)}
        <div
          class="rounded-md border p-2 transition-colors {isPresetFullySelected(preset.packages ?? [])
            ? 'border-primary bg-primary/5'
            : 'bg-background hover:bg-muted/50'}"
        >
          <div class="flex items-start justify-between gap-2">
            <label class="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={isPresetFullySelected(preset.packages ?? [])}
                onchange={() => togglePreset(preset.packages ?? [])}
                class="mt-0.5 h-3.5 w-3.5 cursor-pointer"
              />
              <div class="min-w-0">
                <div class="truncate text-xs font-medium">{preset.name}</div>
                <div class="text-[11px] text-muted-foreground">
                  {presetSelectedCount(preset.packages ?? [])}/{preset.packages?.length ?? 0} selected
                </div>
              </div>
            </label>
            <button
              type="button"
              class="cursor-pointer rounded px-1 text-xs text-muted-foreground hover:bg-red-500/15 hover:text-red-600"
              title="Delete preset"
              onclick={() => removePreset(preset.id)}
            >
              ×
            </button>
          </div>
        </div>
      {:else}
        <p class="text-xs text-muted-foreground">No presets yet.</p>
      {/each}
    </div>
  </aside>
</div>
