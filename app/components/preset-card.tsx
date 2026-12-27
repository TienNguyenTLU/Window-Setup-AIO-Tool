"use client";

import { PresetProfile } from "../types/aio";
import { useAioStore } from "../stores/use-aio-store";
import { Check, Sparkles } from "lucide-react";

export function PresetCards() {
  const { catalog, applyPreset, selectedPackageIds } = useAioStore();
  if (!catalog?.presets.length) return null;
  return <section className="mb-8">
    <div className="mb-3 flex items-center justify-between"><div><h2 className="text-[14px] font-semibold text-slate-900 dark:text-white">Bắt đầu nhanh</h2><p className="mt-1 text-[11px] text-slate-400">Chọn cấu hình phù hợp, danh sách phần mềm sẽ được thêm vào hàng đợi.</p></div><Sparkles aria-hidden="true" className="h-4 w-4 text-sky-700 dark:text-sky-300" /></div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{catalog.presets.map((preset: PresetProfile) => {
      const applied = preset.packages.every((id) => selectedPackageIds.includes(id));
      return <button key={preset.id} type="button" aria-pressed={applied} onClick={() => applyPreset(preset)} className={`min-h-[118px] rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${applied ? "border-sky-500 bg-sky-50 dark:bg-sky-950/40" : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700"}`}>
        <span className="flex items-start justify-between gap-3"><span className="text-[12px] font-semibold leading-5 text-slate-900 dark:text-white">{preset.name}</span>{applied && <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300" />}</span>
        <span className="mt-2 block line-clamp-2 text-[10px] leading-[1.6] text-slate-500 dark:text-slate-400">{preset.description}</span>
        <span className="mt-3 block text-[10px] font-medium text-sky-800 dark:text-sky-300">{preset.packages.length} phần mềm</span>
      </button>;
    })}</div>
  </section>;
}
