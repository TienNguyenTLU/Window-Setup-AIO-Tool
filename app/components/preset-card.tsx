"use client";

import React from "react";
import { PresetProfile } from "../types/aio";
import { useAioStore } from "../stores/use-aio-store";
import { Sparkles, Check } from "lucide-react";

export function PresetCards() {
  const { catalog, applyPreset, selectedPackageIds } = useAioStore();

  if (!catalog?.presets || catalog.presets.length === 0) return null;

  return (
    <div className="space-y-2 mb-6">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-amber-500" />
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Cấu hình nhanh (Presets)
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {catalog.presets.map((preset: PresetProfile) => {
          const isFullyApplied = preset.packages.every((pkgId) =>
            selectedPackageIds.includes(pkgId)
          );

          return (
            <button
              key={preset.id}
              onClick={() => applyPreset(preset)}
              className={`p-3 text-left rounded-xl border transition-all duration-200 ${
                isFullyApplied
                  ? "bg-blue-50/80 dark:bg-blue-950/30 border-blue-400 dark:border-blue-600 shadow-sm"
                  : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-[#1E293B] hover:border-blue-300 dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                  {preset.name}
                </span>
                {isFullyApplied && (
                  <span className="p-0.5 rounded-full bg-blue-500 text-white">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                {preset.description}
              </p>
              <div className="mt-2 text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                {preset.packages.length} gói phần mềm
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
