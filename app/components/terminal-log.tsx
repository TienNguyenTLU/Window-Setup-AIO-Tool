"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAioStore } from "../stores/use-aio-store";
import {
  Terminal,
  ChevronDown,
  ChevronUp,
  Trash2,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  ArrowDownCircle,
} from "lucide-react";

export function TerminalLog() {
  const { logs, isTerminalOpen, toggleTerminal, clearLogs } = useAioStore();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const [sizeMode, setSizeMode] = useState<"compact" | "medium" | "expanded">("compact");

  // Handle user scrolling
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    // Check if scrolled near the bottom (within 40px)
    const isNearBottom = scrollHeight - (scrollTop + clientHeight) < 40;
    setAutoScroll(isNearBottom);
  };

  // Scroll to bottom when new logs arrive, only if autoScroll is enabled
  useEffect(() => {
    if (isTerminalOpen && autoScroll && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [logs, isTerminalOpen, autoScroll]);

  // Scroll manually to bottom and re-enable auto-scroll
  const scrollToBottom = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
      setAutoScroll(true);
    }
  };

  // Copy logs to clipboard
  const handleCopy = () => {
    if (logs.length === 0) return;
    const text = logs
      .map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.text}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Cycle height modes
  const cycleHeight = () => {
    if (sizeMode === "compact") setSizeMode("medium");
    else if (sizeMode === "medium") setSizeMode("expanded");
    else setSizeMode("compact");
  };

  const heightClass =
    sizeMode === "compact"
      ? "h-44"
      : sizeMode === "medium"
      ? "h-64"
      : "h-96";

  return (
    <div className="shrink-0 border-t border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B1120] text-slate-800 dark:text-slate-200 text-xs font-mono select-none z-10 transition-colors">
      {/* Header / Collapse Bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-100 dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800">
        <div
          onClick={toggleTerminal}
          className="flex items-center gap-2 cursor-pointer text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors"
        >
          <Terminal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span className="font-semibold text-[11px] tracking-wide uppercase font-sans">
            Nhật ký cài đặt (Terminal Console)
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">
            {logs.length} dòng
          </span>
          {!autoScroll && isTerminalOpen && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 font-sans flex items-center gap-1">
              Đã tạm dừng cuộn
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Scroll to bottom button when paused */}
          {!autoScroll && isTerminalOpen && (
            <button
              onClick={scrollToBottom}
              title="Cuộn xuống dòng mới nhất"
              className="px-2 py-1 rounded bg-[#0078D4] hover:bg-blue-600 text-white text-[10px] font-sans flex items-center gap-1 transition-colors shadow-sm"
            >
              <ArrowDownCircle className="w-3 h-3" /> Xuống cuối
            </button>
          )}

          {/* Copy all logs */}
          <button
            onClick={handleCopy}
            title="Sao chép toàn bộ nhật ký"
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Clear logs */}
          <button
            onClick={clearLogs}
            title="Xóa nhật ký"
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {/* Resize height */}
          {isTerminalOpen && (
            <button
              onClick={cycleHeight}
              title={`Đổi kích thước (${sizeMode})`}
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
            >
              {sizeMode === "expanded" ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {/* Collapse / Expand Toggle */}
          <button
            onClick={toggleTerminal}
            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
          >
            {isTerminalOpen ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Terminal Content Body */}
      {isTerminalOpen && (
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className={`${heightClass} overflow-y-auto p-3 space-y-1 bg-white dark:bg-[#080D1A] select-text transition-[height] duration-200`}
        >
          {logs.length === 0 ? (
            <div className="text-slate-400 dark:text-slate-500 italic text-[11px] py-2">
              Chưa có tác vụ nào được ghi nhận. Chọn phần mềm hoặc công cụ và bấm thực thi để bắt đầu.
            </div>
          ) : (
            logs.map((log) => {
              const isError = log.level === "error";
              const isWarn = log.level === "warn";
              const isSuccess = log.level === "success";

              return (
                <div
                  key={log.id}
                  className={`leading-relaxed break-words whitespace-pre-wrap flex items-start gap-2 px-1 rounded transition-colors ${
                    isError
                      ? "text-rose-700 dark:text-rose-400 bg-rose-500/10"
                      : isWarn
                      ? "text-amber-700 dark:text-amber-400 bg-amber-500/10"
                      : isSuccess
                      ? "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900/40"
                  }`}
                >
                  <span className="text-slate-400 dark:text-slate-500 select-none shrink-0 text-[10px]">
                    [{log.timestamp}]
                  </span>
                  {log.packageId && (
                    <span className="text-[10px] px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono shrink-0">
                      {log.packageId}
                    </span>
                  )}
                  <span className="flex-1 select-text">{log.text}</span>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
