"use client";

import React, { useEffect, useState } from "react";
import {
  Sparkles,
  HardDrive,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  RotateCcw,
  ExternalLink,
} from "lucide-react";
import { TempScanResult } from "../types/aio";

export function DesktopCleanerView() {
  // System Temp State
  const [tempData, setTempData] = useState<TempScanResult | null>(null);
  const [isScanningTemp, setIsScanningTemp] = useState(false);
  const [isCleaningTemp, setIsCleaningTemp] = useState(false);
  const [tempOptions, setTempOptions] = useState({
    cleanUserTemp: true,
    cleanSysTemp: true,
    cleanWinGet: true,
    cleanChoco: true,
    emptyRecycleBin: true,
  });

  // Disk Cleanup & Restore Point State
  const [isRunningCleanmgr, setIsRunningCleanmgr] = useState(false);
  const [restorePointDesc, setRestorePointDesc] = useState("AIO-Tool Setup Checkpoint");
  const [isCreatingRestorePoint, setIsCreatingRestorePoint] = useState(false);

  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Scan system temp
  const handleScanTemp = async () => {
    if (!window.aio?.scanTempCaches) return;
    setIsScanningTemp(true);
    try {
      const res = await window.aio.scanTempCaches();
      setTempData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setIsScanningTemp(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    if (typeof window !== "undefined" && window.aio?.scanTempCaches) {
      window.aio.scanTempCaches().then((res) => {
        if (isMounted && res) {
          setTempData(res);
        }
      });
    }
    return () => {
      isMounted = false;
    };
  }, []);

  // Clean temp
  const handleCleanTemp = async () => {
    if (!window.aio?.cleanTempCaches) return;
    setIsCleaningTemp(true);
    setMessage(null);
    try {
      const ok = await window.aio.cleanTempCaches(tempOptions);
      if (ok) {
        setMessage({
          type: "success",
          text: "Đã dọn dẹp sạch sẽ bộ nhớ tạm và các file rác của hệ thống!",
        });
        await handleScanTemp();
      } else {
        setMessage({ type: "error", text: "Có lỗi xảy ra trong quá trình dọn dẹp rác." });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setMessage({ type: "error", text: `Lỗi: ${errMsg || "Lỗi hệ thống"}` });
    } finally {
      setIsCleaningTemp(false);
    }
  };

  // Run cleanmgr.exe
  const handleRunDiskCleanup = async () => {
    if (!window.aio?.runDiskCleanup) return;
    setIsRunningCleanmgr(true);
    setMessage(null);
    try {
      const ok = await window.aio.runDiskCleanup();
      if (ok) {
        setMessage({
          type: "success",
          text: "Đã khởi chạy công cụ Windows Disk Cleanup (cleanmgr.exe) trên màn hình.",
        });
      } else {
        setMessage({
          type: "error",
          text: "Không thể khởi chạy Disk Cleanup. Hãy kiểm tra quyền hệ thống.",
        });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setMessage({ type: "error", text: `Lỗi: ${errMsg}` });
    } finally {
      setIsRunningCleanmgr(false);
    }
  };

  // Create Restore Point
  const handleCreateRestorePoint = async () => {
    if (!window.aio?.createRestorePoint) return;
    setIsCreatingRestorePoint(true);
    setMessage(null);
    try {
      const ok = await window.aio.createRestorePoint(restorePointDesc);
      if (ok) {
        setMessage({
          type: "success",
          text: `Đã tạo thành công điểm khôi phục hệ thống: "${restorePointDesc}"!`,
        });
      } else {
        setMessage({
          type: "error",
          text: "Tạo Restore Point thất bại. Hãy đảm bảo app đang chạy với quyền Administrator và System Protection đã được bật.",
        });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setMessage({ type: "error", text: `Lỗi: ${errMsg}` });
    } finally {
      setIsCreatingRestorePoint(false);
    }
  };

  // Open rstrui.exe
  const handleOpenRestoreGui = async () => {
    if (!window.aio?.openRestoreGui) return;
    await window.aio.openRestoreGui();
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent dark:from-emerald-950/40 dark:via-teal-950/20 p-5 rounded-2xl border border-emerald-200/60 dark:border-emerald-900/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Dọn Dẹp Hệ Thống & Điểm Khôi Phục (System Cleaner & Restore)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Quét sạch bộ nhớ tạm, giải phóng ổ đĩa với Windows Disk Cleanup và tạo Restore Point an toàn.
            </p>
          </div>
        </div>

        <button
          onClick={handleScanTemp}
          disabled={isScanningTemp}
          className="self-start md:self-auto px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanningTemp ? "animate-spin" : ""}`} />
          <span>Quét lại rác</span>
        </button>
      </div>

      {/* Message Notification */}
      {message && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs ${
            message.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Cards Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Dọn Dẹp Rác & Bộ Nhớ Tạm */}
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Dọn Dẹp Bộ Nhớ Tạm (%TEMP%)
                </h3>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-semibold">
                Ước tính: {formatBytes(tempData?.totalBytes || 0)}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Xóa các file tạm thời sinh ra trong quá trình sử dụng và các bản tải về của WinGet / Chocolatey.
            </p>

            {/* Checkbox Options */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tempOptions.cleanUserTemp}
                    onChange={(e) =>
                      setTempOptions((prev) => ({ ...prev, cleanUserTemp: e.target.checked }))
                    }
                    className="rounded text-emerald-600"
                  />
                  <span className="text-slate-700 dark:text-slate-300 font-medium">Thư mục tạm người dùng (%TEMP%)</span>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{formatBytes(tempData?.userTempBytes || 0)}</span>
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tempOptions.cleanSysTemp}
                    onChange={(e) =>
                      setTempOptions((prev) => ({ ...prev, cleanSysTemp: e.target.checked }))
                    }
                    className="rounded text-emerald-600"
                  />
                  <span className="text-slate-700 dark:text-slate-300 font-medium">Thư mục tạm Windows (C:\Windows\Temp)</span>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{formatBytes(tempData?.systemTempBytes || 0)}</span>
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tempOptions.cleanWinGet}
                    onChange={(e) =>
                      setTempOptions((prev) => ({ ...prev, cleanWinGet: e.target.checked }))
                    }
                    className="rounded text-emerald-600"
                  />
                  <span className="text-slate-700 dark:text-slate-300 font-medium">Cache cài đặt WinGet</span>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{formatBytes(tempData?.wingetCacheBytes || 0)}</span>
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tempOptions.cleanChoco}
                    onChange={(e) =>
                      setTempOptions((prev) => ({ ...prev, cleanChoco: e.target.checked }))
                    }
                    className="rounded text-emerald-600"
                  />
                  <span className="text-slate-700 dark:text-slate-300 font-medium">Cache cài đặt Chocolatey</span>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{formatBytes(tempData?.chocoCacheBytes || 0)}</span>
              </label>

              <label className="flex items-center justify-between cursor-pointer pt-1 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tempOptions.emptyRecycleBin}
                    onChange={(e) =>
                      setTempOptions((prev) => ({ ...prev, emptyRecycleBin: e.target.checked }))
                    }
                    className="rounded text-emerald-600"
                  />
                  <span className="text-slate-700 dark:text-slate-300 font-medium">Làm rỗng Thùng rác (Recycle Bin)</span>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">Tự động</span>
              </label>
            </div>
          </div>

          <button
            onClick={handleCleanTemp}
            disabled={isCleaningTemp}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50"
          >
            {isCleaningTemp ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>Dọn dẹp rác hệ thống ngay</span>
          </button>
        </div>

        {/* Card 2: Công Cụ Windows Disk Cleanup */}
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Windows Disk Cleanup (cleanmgr.exe)
                </h3>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-semibold">
                Tiện ích gốc Windows
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Khởi chạy công cụ dọn dẹp ổ đĩa chuyên sâu của Microsoft để quét và xóa các bản cập nhật Windows Update cũ, file dump lỗi hệ thống, DirectX Shader Cache và Delivery Optimization Files.
            </p>

            <div className="p-3.5 bg-blue-50/50 dark:bg-blue-950/20 rounded-xl border border-blue-100 dark:border-blue-900/40 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
              <div className="font-semibold text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-blue-500" />
                Khả năng giải phóng vượt trội:
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Disk Cleanup có thể giải phóng từ 2GB đến 20GB dung lượng từ thư mục `Windows.old` và các file cập nhật Windows Update tích lũy.
              </p>
            </div>
          </div>

          <button
            onClick={handleRunDiskCleanup}
            disabled={isRunningCleanmgr}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50"
          >
            {isRunningCleanmgr ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <HardDrive className="w-4 h-4" />
            )}
            <span>Mở Windows Disk Cleanup (Ổ C:)</span>
          </button>
        </div>
      </div>

      {/* Card 3: System Restore Point */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800/60 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tạo Điểm Khôi Phục Hệ Thống (System Restore Point)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lưu lại trạng thái an toàn của Windows để có thể phục hồi nếu xảy ra lỗi phần mềm hoặc xung đột driver.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tên mô tả điểm khôi phục:
            </label>
            <input
              type="text"
              value={restorePointDesc}
              onChange={(e) => setRestorePointDesc(e.target.value)}
              placeholder="Nhập tên điểm khôi phục..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
            />
          </div>

          <div className="flex items-end gap-2">
            <button
              onClick={handleCreateRestorePoint}
              disabled={isCreatingRestorePoint}
              className="flex-1 py-2 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50 h-[38px]"
            >
              {isCreatingRestorePoint ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>{isCreatingRestorePoint ? "Đang tạo..." : "Tạo Restore Point"}</span>
            </button>

            <button
              onClick={handleOpenRestoreGui}
              title="Mở giao diện Windows System Restore (rstrui.exe)"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors h-[38px]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Phục hồi (rstrui)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
