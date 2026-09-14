"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
  Trash2,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  PackageMinus,
} from "lucide-react";
import { InstalledAppItem } from "../types/aio";
import { AppIcon } from "./app-icon";

export function UninstallView() {
  const [apps, setApps] = useState<InstalledAppItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [uninstallingId, setUninstallingId] = useState<string | null>(null);
  const [confirmApp, setConfirmApp] = useState<InstalledAppItem | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  const fetchApps = async () => {
    if (!window.aio?.listInstalledApps) return;
    setLoading(true);
    setFeedback(null);
    try {
      const list = await window.aio.listInstalledApps();
      setApps(list);
    } catch (err) {
      console.error("Failed to load apps:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    if (typeof window !== "undefined" && window.aio?.listInstalledApps) {
      window.aio.listInstalledApps().then((list) => {
        if (isMounted) {
          setApps(list);
        }
      }).catch((err) => {
        console.error("Failed to load apps:", err);
      });
    }
    return () => {
      isMounted = false;
    };
  }, []);

  const filteredApps = useMemo(() => {
    if (!search.trim()) return apps;
    const q = search.toLowerCase();
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        (a.source && a.source.toLowerCase().includes(q))
    );
  }, [apps, search]);

  const handleUninstall = async (app: InstalledAppItem) => {
    if (!window.aio?.uninstallApp) return;
    setConfirmApp(null);
    setUninstallingId(app.id);
    setFeedback(null);

    try {
      const ok = await window.aio.uninstallApp(app.id);
      if (ok) {
        setApps((prev) => prev.filter((a) => a.id !== app.id));
        setFeedback({
          type: "success",
          msg: `Đã gỡ cài đặt thành công phần mềm: ${app.name}`,
        });
      } else {
        setFeedback({
          type: "error",
          msg: `Gỡ cài đặt '${app.name}' thất bại. Vui lòng kiểm tra Terminal để xem chi tiết.`,
        });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setFeedback({
        type: "error",
        msg: `Lỗi: ${errMsg || "Không thể gỡ cài đặt."}`,
      });
    } finally {
      setUninstallingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-rose-500/10 via-red-500/5 to-transparent dark:from-rose-950/40 dark:via-red-950/20 p-5 rounded-2xl border border-rose-200/60 dark:border-rose-900/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-rose-500/10 dark:bg-rose-500/20 border border-rose-300 dark:border-rose-800/60 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <PackageMinus className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Gỡ Cài Đặt Phần Mềm (Uninstall App)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Quét danh sách ứng dụng đã cài đặt và thực hiện gỡ cài đặt nhanh chóng qua WinGet.
            </p>
          </div>
        </div>

        <button
          onClick={fetchApps}
          disabled={loading}
          className="self-start md:self-auto px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Đang quét..." : "Quét lại"}
        </button>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Search & Counter Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Tìm kiếm phần mềm để gỡ..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
          />
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          Tìm thấy <span className="font-bold text-slate-900 dark:text-slate-100">{filteredApps.length}</span> / {apps.length} ứng dụng
        </div>
      </div>

      {/* Application List Table */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-rose-500" />
          <p className="text-xs">Đang quét toàn bộ danh sách phần mềm trên Windows...</p>
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="py-16 text-center text-slate-400 bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 p-8">
          <PackageMinus className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Không tìm thấy ứng dụng nào
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Hãy thử tìm kiếm với từ khóa khác hoặc nhấn &quot;Quét lại&quot;.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm divide-y divide-slate-100 dark:divide-slate-800/60">
          {filteredApps.map((app) => {
            const isUninstalling = uninstallingId === app.id;

            return (
              <div
                key={app.id}
                className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <AppIcon id={app.id} name={app.name} className="w-8 h-8" />
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {app.name}
                    </h4>
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono text-[10px] truncate max-w-[200px] text-slate-400">
                        {app.id}
                      </span>
                      <span>•</span>
                      <span>v{app.version}</span>
                      {app.source && (
                        <>
                          <span>•</span>
                          <span className="uppercase text-[9px] font-mono px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                            {app.source}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  <button
                    onClick={() => setConfirmApp(app)}
                    disabled={isUninstalling}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {isUninstalling ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Đang gỡ...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3 h-3" />
                        <span>Gỡ bỏ</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-amber-500">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Xác nhận gỡ cài đặt
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hành động này sẽ gỡ bỏ hoàn toàn ứng dụng khỏi Windows.
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                {confirmApp.name}
              </div>
              <div className="text-slate-500 font-mono text-[11px]">
                ID: {confirmApp.id} (Phiên bản: {confirmApp.version})
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                onClick={() => setConfirmApp(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                onClick={() => handleUninstall(confirmApp)}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Đồng ý gỡ cài đặt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
