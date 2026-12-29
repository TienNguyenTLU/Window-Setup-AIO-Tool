<script lang="ts">
  import {
    commands,
    type AppIcon as AppIconData,
    type CategoryCount,
    type InstalledApp,
  } from "$lib/bindings";
  import type { AddLogFn } from "$lib/types";
  import AppIcon from "$lib/components/AppIcon.svelte";
  import Button from "$lib/components/ui/Button.svelte";
  import Badge from "$lib/components/ui/Badge.svelte";
  import Card from "$lib/components/ui/Card.svelte";
  import Input from "$lib/components/ui/Input.svelte";
  import VirtualList from "$lib/components/VirtualList.svelte";

  let {
    icons = {},
    busy = $bindable(null),
    addLog,
  }: {
    icons?: Record<string, AppIconData>;
    busy: string | null;
    addLog: AddLogFn;
  } = $props();

  function findIcon(app: InstalledApp): AppIconData | null {
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    return icons[norm(app.name)] ?? icons[app.id.toLowerCase()] ?? null;
  }

  let items = $state<InstalledApp[]>([]);
  let categories = $state<CategoryCount[]>([]);
  let activeCategory = $state("All");
  let appSearch = $state("");
  let page = $state(1);
  let pageSize = $state(25);
  let total = $state(0);
  let totalPages = $state(1);
  let loadedOnce = $state(false);
  let searchTimer: ReturnType<typeof setTimeout> | undefined;

  async function fetchApps(targetPage = page, forceRefresh = false) {
    if (forceRefresh || !loadedOnce) busy = "apps";
    try {
      const res = await commands.queryInstalledApps(
        {
          search: appSearch.trim() || null,
          category: activeCategory === "All" ? null : activeCategory,
          page: targetPage,
          pageSize,
        },
        forceRefresh,
      );
      items = res.items;
      total = res.total;
      page = res.page;
      totalPages = res.totalPages;
      categories = res.categories;
      loadedOnce = true;
      if (!res.cached) {
        addLog("info", `Scanned ${res.total} installed apps via WinGet.`);
      }
    } catch (e) {
      addLog("error", `List apps error: ${e}`);
    } finally {
      busy = null;
    }
  }

  function onSearchInput() {
    if (!loadedOnce) return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      page = 1;
      void fetchApps(1, false);
    }, 150);
  }

  function selectCategory(cat: string) {
    activeCategory = cat;
    page = 1;
    void fetchApps(1, false);
  }

  function changePage(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages) return;
    page = nextPage;
    void fetchApps(nextPage, false);
  }

  function changePageSize(e: Event) {
    pageSize = Number((e.currentTarget as HTMLSelectElement).value);
    page = 1;
    void fetchApps(1, false);
  }

  async function uninstall(appId: string) {
    busy = `uninstall:${appId}`;
    try {
      const res = await commands.uninstallApp(appId);
      addLog(res.success ? "success" : "error", res.message);
      if (res.success) await fetchApps(page, false);
    } finally {
      busy = null;
    }
  }

  const allCount = $derived(categories.reduce((acc, c) => acc + c.count, 0));
</script>

<div class="flex h-full flex-col gap-2.5">
  <div class="flex items-center gap-2">
    <Input
      bind:value={appSearch}
      oninput={onSearchInput}
      placeholder="Filter installed apps…"
      class="max-w-xs"
    />
    <Button variant="outline" size="sm" onclick={() => fetchApps(1, true)} disabled={busy === "apps"}>
      {loadedOnce ? "Refresh" : "Load Apps"}
    </Button>
    <span class="ml-auto text-xs text-muted-foreground">{total} apps</span>
  </div>

  {#if categories.length > 0}
    <div class="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onclick={() => selectCategory("All")}
        class="cursor-pointer rounded-md border px-2 py-0.5 text-xs font-medium {activeCategory === 'All'
          ? 'bg-primary text-primary-foreground'
          : 'bg-card text-muted-foreground hover:bg-muted'}"
      >
        All ({allCount})
      </button>
      {#each categories as cat (cat.name)}
        <button
          type="button"
          onclick={() => selectCategory(cat.name)}
          class="cursor-pointer rounded-md border px-2 py-0.5 text-xs font-medium {activeCategory === cat.name
            ? 'bg-primary text-primary-foreground'
            : 'bg-card text-muted-foreground hover:bg-muted'}"
        >
          {cat.name} ({cat.count})
        </button>
      {/each}
    </div>
  {/if}

  <Card class="min-h-0 flex-1 overflow-hidden">
    {#if items.length > 0}
      <VirtualList {items} estimateSize={54}>
        {#snippet row(app)}
          <div class="flex h-full items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-2.5">
              <AppIcon name={app.name} category={app.source} icon={findIcon(app)} size="sm" />
              <div class="min-w-0">
                <div class="flex items-center gap-2 truncate text-sm font-medium">
                  <span class="truncate">{app.name}</span>
                  <Badge variant="outline">{app.source}</Badge>
                </div>
                <div class="truncate text-xs text-muted-foreground">
                  {app.id} • {app.version}
                </div>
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
        {loadedOnce
          ? "No apps match your filter."
          : 'Click "Load Apps" to scan installed applications via WinGet (cached for fast paging).'}
      </div>
    {/if}
  </Card>

  {#if loadedOnce}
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
  {/if}
</div>
