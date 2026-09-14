"use client";

import React, { useEffect, useState } from "react";
import {
  Sparkles,
  FolderArchive,
  Trash2,
  HardDrive,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  FileCode,
  Image as ImageIcon,
  Folder,
  Archive,
  Link,
  Loader2,
} from "lucide-react";
import { DesktopItemInfo, DesktopScanResult, TempScanResult } from "../types/aio";

export function DesktopCleanerView() {
  const [desktopData, setDesktopData] = useState<DesktopScanResult | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [desktopAction, setDesktopAction] = useState<"archive" | "delete">("archive");
  const [isScanningDesktop, setIsScanningDesktop] = useState(false);
  const [isCleaningDesktop, setIsCleaningDesktop] = useState(false);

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

  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Scan desktop
  const handleScanDesktop = async () => {
    if (!window.aio?.scanDesktop) return;
    setIsScanningDesktop(true);
    setMessage(null);
    try {
      const res = await window.aio.scanDesktop();
      setDesktopData(res);
      // Select all by default
      setSelectedPaths(res.items.map((i) => i.fullPath));
    } catch (err) {
      console.error(err);
    } finally {
      setIsScanningDesktop(false);
    }
  };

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
    if (typeof window !== "undefined") {
      window.aio?.scanDesktop().then((res) => {
        if (isMounted && res) {
          setDesktopData(res);
          setSelectedPaths(res.items.map((i) => i.fullPath));
        }
      });
      window.aio?.scanTempCaches().then((res) => {
        if (isMounted && res) {
          setTempData(res);
        }
      });
    }
    return () => {
      isMounted = false;
    };
  }, []);

  // Toggle selection
  const togglePath = (fullPath: string) => {
    setSelectedPaths((prev) =>
      prev.includes(fullPath) ? prev.filter((p) => p !== fullPath) : [...prev, fullPath]
    );
  };

  const toggleSelectAll = () => {
    if (!desktopData) return;
    if (selectedPaths.length === desktopData.items.length) {
      setSelectedPaths([]);
    } else {
      setSelectedPaths(desktopData.items.map((i) => i.fullPath));
    }
  };

  // Clean desktop
  const handleCleanDesktop = async () => {
    if (!window.aio?.cleanDesktop || selectedPaths.length === 0) return;
    setIsCleaningDesktop(true);
    setMessage(null);
    try {
      const res = await window.aio.cleanDesktop(selectedPaths, desktopAction);
      if (res.success) {
        setMessage({
          type: "success",
          text: `Đã xử lý ${res.affectedCount} mục trên Desktop.${
            res.destinationFolder ? ` Các file đã được gom vào thư mục: ${res.destinationFolder}` : ""
          }`,
        });
        // Re-scan
        await handleScanDesktop();
      } else {
        setMessage({ type: "error", text: "Dọn dẹp Desktop thất bại." });
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setMessage({ type: "error", text: `Lỗi: ${errMsg || "Không thể dọn dẹp"}` });
    } finally {
      setIsCleaningDesktop(false);
    }
  };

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

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  const getItemIcon = (type: DesktopItemInfo["type"]) => {
    switch (type) {
      case "shortcut":
        return <Link className="w-4 h-4 text-blue-500" />;
      case "installer":
        return <FileCode className="w-4 h-4 text-amber-500" />;
      case "archive":
        return <Archive className="w-4 h-4 text-purple-500" />;
      case "screenshot":
        return <ImageIcon className="w-4 h-4 text-emerald-500" />;
      case "folder":
        return <Folder className="w-4 h-4 text-slate-400" />;
    }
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
              Dọn Dẹp Desktop & Hệ Thống (Desktop Cleaner)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Gọn gàng màn hình chính, gom phím tắt, file tải về và dọn sạch bộ nhớ đệm tạm thời.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              handleScanDesktop();
              handleScanTemp();
            }}
            disabled={isScanningDesktop || isScanningTemp}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanningDesktop || isScanningTemp ? "animate-spin" : ""}`} />
            <span>Quét lại toàn bộ</span>
          </button>
        </div>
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

      {/* Grid: Desktop Cleaner + System Temp Cleaner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Desktop Organizer */}
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderArchive className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Dọn dẹp Màn hình Desktop
                </h3>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-semibold">
                {desktopData?.items.length || 0} mục ({formatBytes(desktopData?.totalSizeBytes || 0)})
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Đường dẫn: <span className="font-mono text-slate-700 dark:text-slate-300 text-[11px]">{desktopData?.desktopPath}</span>
            </p>

            {/* Action Radio */}
            <div className="flex items-center gap-4 pt-1">
              <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="desktopAction"
                  checked={desktopAction === "archive"}
                  onChange={() => setDesktopAction("archive")}
                  className="text-blue-600"
                />
                <span className="font-medium">Lưu trữ vào thư mục AIO_Archive</span>
              </label>
              <label className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 cursor-pointer">
                <input
                  type="radio"
                  name="desktopAction"
                  checked={desktopAction === "delete"}
                  onChange={() => setDesktopAction("delete")}
                  className="text-rose-600"
                />
                <span className="font-medium">Xóa mục đã chọn</span>
              </label>
            </div>

            {/* Items List */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="bg-slate-50 dark:bg-slate-900 px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <button
                  onClick={toggleSelectAll}
                  className="hover:text-slate-900 dark:hover:text-white font-medium"
                >
                  {selectedPaths.length === (desktopData?.items.length || 0) ? "Bỏ chọn tất cả" : "Chọn tất cả"}
                </button>
                <span>Đã chọn: {selectedPaths.length}</span>
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 p-1">
                {isScanningDesktop ? (
                  <div className="py-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                    Đang quét Desktop...
                  </div>
                ) : (desktopData?.items.length || 0) === 0 ? (
                  <div className="py-8 text-center text-slate-400 text-xs">
                    Màn hình Desktop của bạn đang rất gọn gàng!
                  </div>
                ) : (
                  desktopData?.items.map((item) => {
                    const isChecked = selectedPaths.includes(item.fullPath);
                    return (
                      <div
                        key={item.fullPath}
                        onClick={() => togglePath(item.fullPath)}
                        className={`p-2 flex items-center justify-between gap-2 text-xs rounded-lg cursor-pointer transition-colors ${
                          isChecked
                            ? "bg-blue-50/60 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                            className="rounded text-blue-600"
                          />
                          {getItemIcon(item.type)}
                          <span className="truncate text-xs font-medium">{item.name}</span>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {formatBytes(item.sizeBytes)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <button
            onClick={handleCleanDesktop}
            disabled={isCleaningDesktop || selectedPaths.length === 0}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50"
          >
            {isCleaningDesktop ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : desktopAction === "archive" ? (
              <FolderArchive className="w-4 h-4" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            <span>
              {desktopAction === "archive" ? "Gom dọn dẹp Desktop ngay" : "Xóa các mục đã chọn"}
            </span>
          </button>
        </div>

        {/* Card 2: System Temp & Package Cache Cleaner */}
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Dọn Dẹp Rác & Bộ Nhớ Tạm
                </h3>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-semibold">
                Ước tính: {formatBytes(tempData?.totalBytes || 0)}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Xóa các file tạm thời trong quá trình sử dụng và các bản tải về của package manager.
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
                  <span className="text-slate-700 dark:text-slate-300 font-medium">Thư mục tạm hệ thống (C:\Windows\Temp)</span>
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
                  <span className="text-slate-700 dark:text-slate-300 font-medium">Bộ nhớ đệm cài đặt WinGet</span>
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
                  <span className="text-slate-700 dark:text-slate-300 font-medium">Bộ nhớ đệm cài đặt Chocolatey</span>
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
      </div>
    </div>
  );
}
