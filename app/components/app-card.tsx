"use client";

import React from "react";
import { PackageModel } from "../types/aio";
import { useAioStore } from "../stores/use-aio-store";
import { Check, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { AppIcon } from "./app-icon";

interface AppCardProps {
  pkg: PackageModel;
}

export function AppCard({ pkg }: AppCardProps) {
  const {
    selectedPackageIds,
    togglePackage,
    queue,
    isInstalling,
    installedPackageIds,
    addLog,
  } = useAioStore();

  const isSelected = selectedPackageIds.includes(pkg.id);
  const queueItem = queue.find((q) => q.packageId === pkg.id);
  const isInstalled = installedPackageIds.includes(pkg.id);

  const handleClick = () => {
    if (isInstalling) return;

    if (!isSelected && isInstalled) {
      addLog({
        id: `${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        level: "warn",
        text: `[Kiểm tra] ℹ️ Phần mềm '${pkg.name}' đã tồn tại trên máy tính của bạn.`,
      });
    }

    togglePackage(pkg.id);
  };

  return (
    <div
      onClick={handleClick}
      className={`relative group p-3.5 rounded-xl border transition-all duration-200 cursor-pointer flex flex-col justify-between select-none ${
        isSelected
          ? "bg-blue-50/70 dark:bg-[#152340] border-[#0078D4] shadow-sm ring-1 ring-[#0078D4]/20"
          : isInstalled
          ? "bg-emerald-50/20 dark:bg-[#0f1d2b]/60 border-emerald-200/60 dark:border-emerald-900/40 hover:border-emerald-300"
          : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-[#1E293B] hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm"
      }`}
    >
      <div>
        {/* Header: Icon, Title, Checkbox (NO badges underneath title) */}
        <div className="flex items-center justify-between gap-3 mb-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <AppIcon id={pkg.id} name={pkg.name} category={pkg.category} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate leading-snug">
                  {pkg.name}
                </h3>
                {isInstalled && (
                  <span
                    title="Đã có sẵn trên máy"
                    className="inline-flex items-center text-emerald-600 dark:text-emerald-400 shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Selection Checkbox */}
          <div
            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
              isSelected
                ? "bg-[#0078D4] border-[#0078D4] text-white shadow-sm"
                : "border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1A2338]"
            }`}
          >
            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </div>
        </div>

        {/* Description */}
        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed mb-3">
          {pkg.description || "Gói phần mềm tối ưu cho Windows."}
        </p>
      </div>

      {/* Footer: ID & Status */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px]">
        <span className="font-mono text-slate-400 dark:text-slate-500 text-[10px] truncate max-w-[130px]">
          {pkg.wingetId || pkg.chocoId || pkg.id}
        </span>

        {queueItem ? (
          <div className="flex items-center gap-1 font-medium">
            {queueItem.status === "installing" && (
              <span className="flex items-center gap-1 text-blue-500">
                <Loader2 className="w-3 h-3 animate-spin" /> Đang cài...
              </span>
            )}
            {queueItem.status === "pending" && (
              <span className="text-amber-500">Chờ cài</span>
            )}
            {queueItem.status === "skipped" && (
              <span className="flex items-center gap-1 text-emerald-500">
                <CheckCircle2 className="w-3 h-3" /> Đã có sẵn
              </span>
            )}
            {queueItem.status === "success" && (
              <span className="flex items-center gap-1 text-emerald-500">
                <CheckCircle2 className="w-3 h-3" /> Hoàn tất
              </span>
            )}
            {queueItem.status === "failed" && (
              <span className="flex items-center gap-1 text-rose-500">
                <AlertCircle className="w-3 h-3" /> Thất bại
              </span>
            )}
          </div>
        ) : isInstalled ? (
          <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
            Đã cài đặt
          </span>
        ) : null}
      </div>
    </div>
  );
}
