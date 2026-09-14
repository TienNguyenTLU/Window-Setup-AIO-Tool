"use client";

import React, { useEffect } from "react";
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
import {
  Search,
  Sun,
  Moon,
  RefreshCw,
  Trash2,
  CheckSquare,
} from "lucide-react";

export default function Home() {
  const {
    catalog,
    fetchCatalog,
    activeCategory,
    searchQuery,
    setSearchQuery,
    selectAllInCategory,
    theme,
    toggleTheme,
    initTheme,
    setSystemStatus,
    addLog,
    updateInstallProgress,
  } = useAioStore();

  // Initialize catalog, theme, and event listeners
  useEffect(() => {
    initTheme();
    fetchCatalog();

    if (typeof window !== "undefined" && window.aio) {
      window.aio.getSystemStatus().then((status) => {
        setSystemStatus(status);
        addLog({
          id: `${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          level: "info",
          text: `[Hệ thống] Đã khởi tạo AIO-Tool trên ${status.osVersion}. Admin: ${
            status.isAdmin ? "Có" : "Không"
          } | Winget: ${status.wingetAvailable ? "Sẵn sàng" : "Chưa cài"} | Choco: ${
            status.chocoAvailable ? "Sẵn sàng" : "Chưa cài"
          }`,
        });
      });

      // Listen for incoming logs from Main Process
      const unsubLog = window.aio.onLog((entry) => {
        addLog(entry);
      });

      // Listen for progress updates
      const unsubProgress = window.aio.onInstallProgress(
        ({ packageId, status, progress, message }) => {
          updateInstallProgress(packageId, status, progress, message);
        }
      );

      // Listen for queue completion
      const unsubQueue = window.aio.onQueueComplete((summary) => {
        addLog({
          id: `${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          level: summary.failed === 0 ? "success" : "warn",
          text: `[Hoàn thành] Đã xử lý ${summary.total} phần mềm (${summary.success} thành công, ${summary.failed} thất bại).`,
        });
      });

      return () => {
        unsubLog();
        unsubProgress();
        unsubQueue();
      };
    } else {
      // Standalone browser preview info
      addLog({
        id: `${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        level: "info",
        text: "[Trình duyệt] Đang chạy giao diện ở chế độ xem trước (Web Preview). Khởi chạy qua Electron để tương tác với Windows OS.",
      });
    }
  }, [fetchCatalog, setSystemStatus, addLog, updateInstallProgress, initTheme]);

  // Clean cache handler
  const handleCleanCache = async () => {
    if (typeof window !== "undefined" && window.aio?.cleanTempCache) {
      const res = await window.aio.cleanTempCache();
      addLog({
        id: `${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        level: "info",
        text: `[Dọn dẹp] ${res.message}`,
      });
    }
  };

  // Sync catalog handler
  const handleSyncCatalog = async () => {
    if (typeof window !== "undefined" && window.aio?.syncCatalog) {
      addLog({
        id: `${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        level: "info",
        text: "[Đồng bộ] Đang kiểm tra cập nhật danh mục từ GitHub...",
      });
      const res = await window.aio.syncCatalog();
      addLog({
        id: `${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        level: res.updated ? "success" : "info",
        text: `[Đồng bộ] ${res.message || "Đã đồng bộ."}`,
      });
      if (res.updated) {
        useAioStore.getState().setCatalog(res.catalog);
      }
    }
  };

  // Filter packages by search and category
  const filteredPackages =
    catalog?.packages.filter((pkg) => {
      const matchesCategory =
        activeCategory === "All" || pkg.category === activeCategory;
      const matchesSearch =
        pkg.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        pkg.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (pkg.description &&
          pkg.description.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchesCategory && matchesSearch;
    }) || [];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 dark:bg-[#090D16] text-slate-800 dark:text-slate-100">
      {/* Left Sidebar */}
      <CategorySidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top App Header */}
        <header className="h-14 border-b border-slate-200 dark:border-[#1E293B] bg-white/80 dark:bg-[#0E1526]/80 backdrop-blur-md px-6 flex items-center justify-between gap-4 shrink-0">
          {/* Search bar */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm phần mềm, công cụ, runtimes..."
              className="w-full pl-9 pr-4 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-[#162036] border border-transparent focus:border-blue-500 focus:outline-none dark:text-slate-200 transition-colors"
            />
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleSyncCatalog}
              title="Đồng bộ danh mục từ GitHub"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleCleanCache}
              title="Dọn dẹp file rác cài đặt (%TEMP%)"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={toggleTheme}
              title="Chuyển đổi giao diện Sáng / Tối"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
            >
              {theme === "dark" ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-600" />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Main Body */}
        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeCategory === "Tweaks" ? (
            <TweaksView />
          ) : activeCategory === "Network" ? (
            <NetworkView />
          ) : activeCategory === "Uninstall" ? (
            <UninstallView />
          ) : activeCategory === "Cleaner" ? (
            <DesktopCleanerView />
          ) : (
            <>
              {/* Presets Row */}
              {activeCategory === "All" && !searchQuery && <PresetCards />}

              {/* Category Header & Batch Select */}
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>
                      {activeCategory === "All"
                        ? "Tất cả phần mềm"
                        : activeCategory}
                    </span>
                    <span className="text-xs font-normal text-slate-400">
                      ({filteredPackages.length} mục)
                    </span>
                  </h2>
                </div>

                <button
                  onClick={() => selectAllInCategory(activeCategory)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
                >
                  <CheckSquare className="w-3.5 h-3.5" /> Chọn / Bỏ chọn nhóm này
                </button>
              </div>

              {/* Package Grid */}
              {filteredPackages.length === 0 ? (
                <div className="py-16 text-center text-slate-400 text-xs">
                  Không tìm thấy phần mềm phù hợp với từ khóa &quot;{searchQuery}&quot;.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {filteredPackages.map((pkg) => (
                    <AppCard key={pkg.id} pkg={pkg} />
                  ))}
                </div>
              )}
            </>
          )}
        </main>

        {/* Real-time Terminal Log Console */}
        <TerminalLog />

        {/* Floating Bottom Progress Bar */}
        <ProgressBar />
      </div>
    </div>
  );
}
