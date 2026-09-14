"use client";

import React from "react";
import { useAioStore } from "../stores/use-aio-store";
import { Play, XCircle, Trash2 } from "lucide-react";

export function ProgressBar() {
  const {
    selectedPackageIds,
    queue,
    isInstalling,
    startBatchInstall,
    cancelInstall,
    clearSelection,
  } = useAioStore();

  if (selectedPackageIds.length === 0 && queue.length === 0) return null;

  const total = queue.length > 0 ? queue.length : selectedPackageIds.length;
  const processed = queue.filter(
    (item) => item.status === "success" || item.status === "failed"
  ).length;

  const percentage = total > 0 ? Math.round((processed / total) * 100) : 0;

  return (
    <div className="shrink-0 bg-white/95 dark:bg-[#0E1526]/95 border-t border-slate-200 dark:border-[#1E293B] backdrop-blur-md px-6 py-2.5 shadow-md flex items-center justify-between gap-6 z-10">
      {/* Progress Info */}
      <div className="flex-1 max-w-md space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {isInstalling
              ? `Đang xử lý: ${processed} / ${total} phần mềm`
              : `Đã chọn: ${selectedPackageIds.length} phần mềm`}
          </span>
          <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400 font-bold">
            {isInstalling ? `${percentage}%` : ""}
          </span>
        </div>

        {/* Bar */}
        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#0078D4] to-[#6366F1] transition-all duration-300 rounded-full"
            style={{ width: `${isInstalling ? percentage : 100}%` }}
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        {!isInstalling ? (
          <>
            <button
              onClick={clearSelection}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Bỏ chọn
            </button>
            <button
              onClick={startBatchInstall}
              disabled={selectedPackageIds.length === 0}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0078D4] hover:bg-[#106EBE] text-white shadow-md shadow-blue-500/25 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Bắt đầu cài đặt (
              {selectedPackageIds.length})
            </button>
          </>
        ) : (
          <button
            onClick={cancelInstall}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-all flex items-center gap-2 shadow-md shadow-rose-600/20"
          >
            <XCircle className="w-3.5 h-3.5" /> Hủy bỏ tiến trình
          </button>
        )}
      </div>
    </div>
  );
}
