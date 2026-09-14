"use client";

import React, { useState } from "react";
import { TweakModel } from "../types/aio";
import { useAioStore } from "../stores/use-aio-store";
import { Sliders, AlertTriangle, Check, Loader2, RotateCcw } from "lucide-react";

export function TweaksView() {
  const { catalog, addLog } = useAioStore();
  const [applyingTweakId, setApplyingTweakId] = useState<string | null>(null);
  const [appliedTweaks, setAppliedTweaks] = useState<string[]>([]);

  if (!catalog?.tweaks) return null;

  const handleApply = async (tweak: TweakModel) => {
    setApplyingTweakId(tweak.id);
    try {
      if (typeof window !== "undefined" && window.aio?.applyTweak) {
        const res = await window.aio.applyTweak(tweak.id);
        if (res.success) {
          setAppliedTweaks((prev) => [...prev, tweak.id]);
        }
      } else {
        // Mock execution in standalone browser preview
        addLog({
          id: `${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          level: "info",
          text: `[Preview] Đã giả lập thực thi tinh chỉnh: ${tweak.title}`,
        });
        setAppliedTweaks((prev) => [...prev, tweak.id]);
      }
    } finally {
      setApplyingTweakId(null);
    }
  };

  const handleRevert = async (tweak: TweakModel) => {
    setApplyingTweakId(tweak.id);
    try {
      if (typeof window !== "undefined" && window.aio?.revertTweak) {
        const res = await window.aio.revertTweak(tweak.id);
        if (res.success) {
          setAppliedTweaks((prev) => prev.filter((id) => id !== tweak.id));
        }
      } else {
        addLog({
          id: `${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          level: "info",
          text: `[Preview] Đã hoàn tác tinh chỉnh: ${tweak.title}`,
        });
        setAppliedTweaks((prev) => prev.filter((id) => id !== tweak.id));
      }
    } finally {
      setApplyingTweakId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Sliders className="w-5 h-5 text-blue-500" />
          Tinh chỉnh Windows (Windows Tweaks)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Tối ưu hóa cài đặt giao diện, hiệu năng và hệ thống với một cú nhấp chuột.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {catalog.tweaks.map((tweak) => {
          const isApplying = applyingTweakId === tweak.id;
          const isApplied = appliedTweaks.includes(tweak.id);

          return (
            <div
              key={tweak.id}
              className="p-4 rounded-xl border bg-white dark:bg-[#131B2E] border-slate-200 dark:border-[#1E293B] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <h3 className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                    {tweak.title}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {tweak.requiresAdmin && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
                        Admin
                      </span>
                    )}
                    {tweak.rebootRequired && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Cần Reboot
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {tweak.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                <span className="text-[11px] font-mono text-slate-400">
                  {tweak.category || "Hệ thống"}
                </span>

                <div className="flex items-center gap-2">
                  {isApplied && tweak.revertCommand && (
                    <button
                      onClick={() => handleRevert(tweak)}
                      disabled={isApplying}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Hoàn tác
                    </button>
                  )}

                  <button
                    onClick={() => handleApply(tweak)}
                    disabled={isApplying}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                      isApplied
                        ? "bg-emerald-600 text-white"
                        : "bg-[#0078D4] hover:bg-[#106EBE] text-white"
                    }`}
                  >
                    {isApplying ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isApplied ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Đã áp dụng
                      </>
                    ) : (
                      "Áp dụng"
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
