"use client";

import React, { useEffect, useMemo, useState } from "react";
import "./lib/tauri-bridge";
import { useAioStore } from "./stores/use-aio-store";
import { CategorySidebar } from "./components/category-sidebar";
import { PresetCards } from "./components/preset-card";
import { AppCard } from "./components/app-card";
import { TweaksView } from "./components/tweaks-view";
import { NetworkView } from "./components/network-view";
import { UninstallView } from "./components/uninstall-view";
import { DesktopCleanerView } from "./components/desktop-cleaner-view";
import { ProgressBar } from "./components/progress-bar";
import { TerminalLog } from "./components/terminal-log";
import { Check, ChevronDown, CircleHelp, Command, Moon, RefreshCw, Search, Sun } from "lucide-react";

const viewTitles: Record<string, { title: string; description: string }> = {
  Tweaks: { title: "Tinh chỉnh Windows", description: "Điều chỉnh trải nghiệm hệ thống theo cách bạn muốn." },
  Network: { title: "Mạng & DNS", description: "Quản lý DNS, kết nối và các công cụ khắc phục mạng." },
  Uninstall: { title: "Ứng dụng đã cài", description: "Tìm và gỡ những ứng dụng không còn cần thiết." },
  Cleaner: { title: "Dọn dẹp hệ thống", description: "Giải phóng dung lượng từ tệp tạm và bộ nhớ đệm." },
};

export default function Home() {
  const {
    catalog, fetchCatalog, activeCategory, searchQuery, setSearchQuery,
    selectAllInCategory, theme, toggleTheme, initTheme, setSystemStatus,
    addLog, updateInstallProgress, selectedPackageIds, installedPackageIds,
  } = useAioStore();
  const [syncing, setSyncing] = useState(false);
  const isToolView = Boolean(viewTitles[activeCategory]);

  useEffect(() => {
    initTheme();
    void fetchCatalog();
    if (!window.aio) return;
    void window.aio.getSystemStatus().then(setSystemStatus).catch(() => undefined);
    const unlistenLog = window.aio.onLog(addLog);
    const unlistenProgress = window.aio.onInstallProgress(({ packageId, status, progress, message }) => {
      updateInstallProgress(packageId, status, progress, message);
    });
    const unlistenQueue = window.aio.onQueueComplete(({ total, success, failed }) => {
      addLog({ id: `${Date.now()}`, timestamp: new Date().toLocaleTimeString(), level: failed === 0 ? "success" : "warn", text: `Hàng đợi hoàn tất · ${success}/${total} thành công · ${failed} lỗi.` });
    });
    return () => { unlistenLog(); unlistenProgress(); unlistenQueue(); };
  }, [fetchCatalog, initTheme, setSystemStatus, addLog, updateInstallProgress]);

  const filteredPackages = useMemo(() => catalog?.packages.filter((pkg) => {
    const categoryMatch = activeCategory === "All" || pkg.category === activeCategory;
    const query = searchQuery.trim().toLocaleLowerCase();
    const searchMatch = !query || [pkg.name, pkg.category, pkg.description ?? ""].some((value) => value.toLocaleLowerCase().includes(query));
    return categoryMatch && searchMatch;
  }) ?? [], [catalog, activeCategory, searchQuery]);

  const syncCatalog = async () => {
    if (!window.aio || syncing) return;
    setSyncing(true);
    try {
      const result = await window.aio.syncCatalog();
      addLog({ id: `${Date.now()}`, timestamp: new Date().toLocaleTimeString(), level: result.updated ? "success" : "info", text: result.message ?? "Đã kiểm tra catalog." });
      if (result.updated) useAioStore.getState().setCatalog(result.catalog);
    } finally { setSyncing(false); }
  };

  const cleanCache = async () => {
    if (!window.aio) return;
    const result = await window.aio.cleanTempCache();
    addLog({ id: `${Date.now()}`, timestamp: new Date().toLocaleTimeString(), level: result.success ? "success" : "warn", text: result.message ?? "Đã hoàn tất dọn dẹp." });
  };

  const view = viewTitles[activeCategory];
  return (
    <div className="flex h-screen min-h-[620px] w-screen overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      <CategorySidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[68px] shrink-0 items-center justify-between gap-5 border-b border-[var(--border)] bg-[var(--card)] px-7">
          <div className="flex min-w-0 items-center gap-2 text-xs text-slate-400">
            <span className="hidden sm:inline">Không gian làm việc</span><span className="hidden sm:inline">/</span>
            <span className="truncate font-semibold text-slate-700 dark:text-slate-200">{view?.title ?? (activeCategory === "All" ? "Tất cả phần mềm" : activeCategory)}</span>
          </div>
          <div className="flex flex-1 items-center justify-end gap-2.5">
            {!isToolView && <label className="relative hidden w-full max-w-[360px] sm:block">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input aria-label="Tìm phần mềm" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Tìm phần mềm…"
                className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--background)] pl-9 pr-12 text-xs text-[var(--foreground)] outline-none transition focus:border-sky-600 focus:ring-2 focus:ring-sky-600/15" />
              <kbd className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded-md border border-[var(--border)] px-1.5 py-1 text-[9px] text-slate-400"><Command className="h-2.5 w-2.5" /> K</kbd>
            </label>}
            <button onClick={syncCatalog} disabled={syncing} title="Đồng bộ danh mục" aria-label="Đồng bộ danh mục" className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--border)] text-slate-500 transition hover:bg-[var(--muted)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-50 dark:text-slate-300 dark:hover:text-white">
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            </button>
            <button onClick={cleanCache} title="Dọn cache cài đặt" aria-label="Dọn cache cài đặt" className="hidden h-10 items-center gap-2 rounded-xl border border-[var(--border)] px-3 text-[11px] font-medium text-slate-600 transition hover:bg-[var(--muted)] dark:text-slate-300 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Dọn cache
            </button>
            <button onClick={toggleTheme} title={theme === "dark" ? "Dùng giao diện sáng" : "Dùng giao diện tối"} aria-label="Đổi giao diện" className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--border)] text-slate-500 transition hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:text-slate-300">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button title="Trợ giúp" aria-label="Trợ giúp" className="grid h-10 w-10 place-items-center rounded-xl text-slate-400 transition hover:bg-[var(--muted)] hover:text-slate-700 dark:hover:text-white"><CircleHelp className="h-[17px] w-[17px]" /></button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto px-7 pb-7 pt-7 xl:px-9">
          <div className="mx-auto max-w-[1440px]">
            <section className="mb-7 flex flex-wrap items-end justify-between gap-5">
              <div className="max-w-2xl">
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[.11em] text-sky-800 dark:border-sky-900/70 dark:bg-sky-950/50 dark:text-sky-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Windows Setup Workspace
                </div>
                <h1 className="text-[27px] font-semibold tracking-[-.035em] text-slate-950 dark:text-white sm:text-[32px]">{view?.title ?? "Sẵn sàng cho bước tiếp theo."}</h1>
                <p className="mt-2 max-w-xl text-[13px] leading-6 text-slate-500 dark:text-slate-400">{view?.description ?? "Chọn phần mềm, áp dụng cấu hình nhanh và chuẩn bị máy tính Windows trong một nơi."}</p>
              </div>
              {!isToolView && <button onClick={() => selectAllInCategory(activeCategory)} className="flex h-10 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 text-[11px] font-semibold text-slate-600 transition hover:border-sky-300 hover:text-sky-800 dark:text-slate-300 dark:hover:text-sky-200">
                <Check className="h-3.5 w-3.5" />Chọn nhóm<span className="text-slate-400">{filteredPackages.length}</span><ChevronDown className="h-3 w-3 text-slate-400" />
              </button>}
            </section>

            {!isToolView && <section aria-label="Tổng quan" className="mb-8 grid grid-cols-2 gap-3 xl:grid-cols-4">
              {[
                { label: "Gói phần mềm", value: catalog?.packages.length ?? "—", note: "Trong danh mục", mark: "01" },
                { label: "Đã cài đặt", value: installedPackageIds.length, note: "Được nhận diện", mark: "02" },
                { label: "Đang chọn", value: selectedPackageIds.length, note: "Sẵn sàng cài đặt", mark: "03" },
                { label: "Cấu hình nhanh", value: catalog?.presets.length ?? "—", note: "Preset có sẵn", mark: "04" },
              ].map((stat) => <div key={stat.label} className="group rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 py-3.5 transition hover:border-slate-300 dark:hover:border-slate-700">
                <div className="flex items-center justify-between"><span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{stat.label}</span><span className="font-mono text-[9px] text-slate-300 dark:text-slate-600">{stat.mark}</span></div>
                <div className="mt-2 flex items-end justify-between"><span className="text-[23px] font-semibold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{stat.value}</span><span className="text-[10px] text-slate-400">{stat.note}</span></div>
              </div>)}
            </section>}

            {activeCategory === "Tweaks" ? <TweaksView /> : activeCategory === "Network" ? <NetworkView /> : activeCategory === "Uninstall" ? <UninstallView /> : activeCategory === "Cleaner" ? <DesktopCleanerView /> : <>
              {activeCategory === "All" && !searchQuery && <PresetCards />}
              <section className="mt-5">
                <div className="mb-4 flex items-center justify-between gap-4">
                  <div><h2 className="text-[14px] font-semibold text-slate-900 dark:text-white">{activeCategory === "All" ? "Khám phá phần mềm" : activeCategory}</h2><p className="mt-1 text-[11px] text-slate-400">{filteredPackages.length} kết quả phù hợp</p></div>
                  {searchQuery && <button onClick={() => setSearchQuery("")} className="text-[11px] font-medium text-sky-700 hover:text-sky-900 dark:text-sky-300">Xóa tìm kiếm</button>}
                </div>
                {filteredPackages.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-16 text-center dark:border-slate-700"><Search className="mx-auto h-5 w-5 text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">Không tìm thấy phần mềm phù hợp</p><p className="mt-1 text-xs text-slate-400">Thử từ khóa khác hoặc chọn danh mục khác.</p></div> : <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">{filteredPackages.map((pkg) => <AppCard key={pkg.id} pkg={pkg} />)}</div>}
              </section>
            </>}
          </div>
        </main>
        <TerminalLog />
        <ProgressBar />
      </div>
    </div>
  );
}
