"use client";

import React, { useState } from "react";
import { useAioStore } from "../stores/use-aio-store";
import {
  Layers,
  Cpu,
  Globe,
  Code2,
  Briefcase,
  Wrench,
  Gamepad2,
  Sliders,
  ShieldCheck,
  ShieldAlert,
  Terminal,
  MessageSquare,
  Wifi,
  ChevronDown,
  ChevronRight,
  PackagePlus,
  PackageMinus,
  Sparkles,
  Bot,
} from "lucide-react";

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  All: <Layers className="w-3.5 h-3.5" />,
  Runtimes: <Cpu className="w-3.5 h-3.5" />,
  Browsers: <Globe className="w-3.5 h-3.5" />,
  Development: <Code2 className="w-3.5 h-3.5" />,
  Gaming: <Gamepad2 className="w-3.5 h-3.5" />,
  Communication: <MessageSquare className="w-3.5 h-3.5" />,
  Utilities: <Wrench className="w-3.5 h-3.5" />,
  Office: <Briefcase className="w-3.5 h-3.5" />,
  "AI & Machine Learning": <Bot className="w-3.5 h-3.5" />,
};

export function CategorySidebar() {
  const {
    catalog,
    activeCategory,
    setActiveCategory,
    systemStatus,
    selectedPackageIds,
  } = useAioStore();

  const [isAppInstallOpen, setIsAppInstallOpen] = useState(true);

  const appCategories = ["All", ...(catalog?.categories || [])];
  const isAppInstallActive = appCategories.includes(activeCategory);

  const handleAppInstallClick = () => {
    if (!isAppInstallActive) {
      setActiveCategory("All");
      setIsAppInstallOpen(true);
    } else {
      setIsAppInstallOpen((prev) => !prev);
    }
  };

  return (
    <aside className="w-64 shrink-0 flex flex-col justify-between border-r border-[#E2E8F0] dark:border-[#1E293B] bg-white/60 dark:bg-[#0E1526]/80 backdrop-blur-md p-4">
      <div className="space-y-5">
        {/* Branding */}
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#0078D4] to-[#6366F1] flex items-center justify-center text-white shadow-md shadow-blue-500/20">
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-sm leading-tight text-slate-900 dark:text-white">
              Windows Setup
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              AIO-Tool v{catalog?.version || "1.0.0"}
            </p>
          </div>
        </div>

        {/* Main Navigation Menu */}
        <div className="space-y-1">
          <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Menu chính
          </p>

          {/* 1. App install (Dropdown) */}
          <div className="space-y-1">
            <button
              onClick={handleAppInstallClick}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                isAppInstallActive && !isAppInstallOpen
                  ? "bg-[#0078D4] text-white shadow-sm shadow-blue-500/25"
                  : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#162036]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <PackagePlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Cài đặt ứng dụng</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-mono">
                  {catalog?.packages.length || 0}
                </span>
                {isAppInstallOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </div>
            </button>

            {/* Collapsible Sub-menu */}
            {isAppInstallOpen && (
              <div className="ml-3 pl-2 border-l border-slate-200 dark:border-slate-800 space-y-0.5 pt-0.5">
                {appCategories.map((cat) => {
                  const isActive = activeCategory === cat;
                  const count =
                    cat === "All"
                      ? catalog?.packages.length || 0
                      : catalog?.packages.filter((p) => p.category === cat).length || 0;

                  return (
                    <button
                      key={cat}
                      onClick={() => setActiveCategory(cat)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        isActive
                          ? "bg-[#0078D4] text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#162036]"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {CATEGORY_ICONS[cat] || <Layers className="w-3.5 h-3.5" />}
                        <span className="text-[11.5px]">{cat === "All" ? "Tất cả ứng dụng" : cat}</span>
                      </div>
                      <span
                        className={`text-[9.5px] px-1.5 py-0.2 rounded font-mono ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Tweaks */}
          <button
            onClick={() => setActiveCategory("Tweaks")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              activeCategory === "Tweaks"
                ? "bg-[#0078D4] text-white shadow-sm shadow-blue-500/25"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162036]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Sliders className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span>Tinh chỉnh Windows</span>
            </div>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                activeCategory === "Tweaks"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
              }`}
            >
              {catalog?.tweaks.length || 0}
            </span>
          </button>

          {/* 3. Network */}
          <button
            onClick={() => setActiveCategory("Network")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              activeCategory === "Network"
                ? "bg-[#0078D4] text-white shadow-sm shadow-blue-500/25"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162036]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Cấu hình Mạng & DNS</span>
            </div>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                activeCategory === "Network"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
              }`}
            >
              DNS
            </span>
          </button>

          {/* 4. Uninstall app */}
          <button
            onClick={() => setActiveCategory("Uninstall")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              activeCategory === "Uninstall"
                ? "bg-[#0078D4] text-white shadow-sm shadow-blue-500/25"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162036]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <PackageMinus className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>Gỡ cài đặt phần mềm</span>
            </div>
          </button>

          {/* 5. System cleaner & Restore */}
          <button
            onClick={() => setActiveCategory("Cleaner")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              activeCategory === "Cleaner"
                ? "bg-[#0078D4] text-white shadow-sm shadow-blue-500/25"
                : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#162036]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Dọn dẹp & Khôi phục</span>
            </div>
          </button>
        </div>
      </div>

      {/* System Environment Status */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
        <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500 px-1 flex items-center justify-between">
          <span>Môi trường hệ thống</span>
          {selectedPackageIds.length > 0 && (
            <span className="text-blue-500 font-semibold">
              Đã chọn: {selectedPackageIds.length}
            </span>
          )}
        </div>

        <div className="bg-slate-50 dark:bg-[#131B2E] p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400 text-[11px]">
              Quyền Administrator:
            </span>
            {systemStatus?.isAdmin ? (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-[11px] font-medium">
                <ShieldCheck className="w-3.5 h-3.5" /> Có
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-500 text-[11px] font-medium">
                <ShieldAlert className="w-3.5 h-3.5" /> Người dùng
              </span>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400 text-[11px]">
              Winget CLI:
            </span>
            <span
              className={`text-[11px] font-medium ${
                systemStatus?.wingetAvailable
                  ? "text-emerald-500"
                  : "text-slate-400"
              }`}
            >
              {systemStatus?.wingetAvailable ? "Sẵn sàng" : "Chưa cài"}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400 text-[11px]">
              Chocolatey CLI:
            </span>
            <span
              className={`text-[11px] font-medium ${
                systemStatus?.chocoAvailable
                  ? "text-emerald-500"
                  : "text-slate-400"
              }`}
            >
              {systemStatus?.chocoAvailable ? "Sẵn sàng" : "Chưa cài"}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
