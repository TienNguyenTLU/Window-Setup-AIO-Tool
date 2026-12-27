"use client";

import { PackageModel } from "../types/aio";
import { useAioStore } from "../stores/use-aio-store";
import { AlertCircle, Check, CheckCircle2, Loader2 } from "lucide-react";
import { AppIcon } from "./app-icon";

export function AppCard({ pkg }: { pkg: PackageModel }) {
  const { selectedPackageIds, togglePackage, queue, isInstalling, installedPackageIds, addLog } = useAioStore();
  const isSelected = selectedPackageIds.includes(pkg.id);
  const queueItem = queue.find((item) => item.packageId === pkg.id);
  const isInstalled = installedPackageIds.includes(pkg.id);
  const statusText = queueItem?.status === "installing" ? "Đang cài" : queueItem?.status === "pending" ? "Đang chờ" : queueItem?.status === "success" ? "Hoàn tất" : queueItem?.status === "failed" ? "Thất bại" : queueItem?.status === "skipped" || isInstalled ? "Đã cài đặt" : "";

  const toggle = () => {
    if (isInstalling) return;
    if (!isSelected && isInstalled) addLog({ id: `${Date.now()}`, timestamp: new Date().toLocaleTimeString(), level: "warn", text: `${pkg.name} đã có sẵn trên máy.` });
    togglePackage(pkg.id);
  };

  return <button type="button" aria-pressed={isSelected} disabled={isInstalling} onClick={toggle}
    className={`group flex min-h-[142px] w-full flex-col justify-between rounded-2xl border p-4 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:cursor-not-allowed disabled:opacity-60 ${isSelected ? "border-sky-600 bg-sky-50 ring-1 ring-sky-600/15 dark:bg-sky-950/40" : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700"}`}>
    <div className="w-full">
      <div className="mb-3 flex items-center gap-3">
        <AppIcon id={pkg.id} name={pkg.name} category={pkg.category} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100">{pkg.name}</h3>
          <p className="mt-0.5 truncate text-[10px] text-slate-400">{pkg.category}</p>
        </div>
        <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${isSelected ? "border-sky-700 bg-sky-700 text-white" : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800"}`}>
          {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
        </span>
      </div>
      <p className="line-clamp-2 text-[11px] leading-[1.65] text-slate-500 dark:text-slate-400">{pkg.description || "Phần mềm được chọn để cài đặt trên Windows."}</p>
    </div>
    <div className="mt-4 flex w-full items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
      <span className="max-w-[58%] truncate font-mono text-[9px] text-slate-400">{pkg.wingetId || pkg.chocoId || pkg.id}</span>
      {statusText && <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${queueItem?.status === "failed" ? "text-rose-600" : isInstalled || queueItem?.status === "success" || queueItem?.status === "skipped" ? "text-emerald-700 dark:text-emerald-400" : "text-slate-500"}`}>
        {queueItem?.status === "installing" ? <Loader2 className="h-3 w-3 animate-spin" /> : queueItem?.status === "failed" ? <AlertCircle className="h-3 w-3" /> : isInstalled || queueItem?.status === "success" || queueItem?.status === "skipped" ? <CheckCircle2 className="h-3 w-3" /> : null}{statusText}
      </span>}
    </div>
  </button>;
}
