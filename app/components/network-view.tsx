"use client";

import React, { useEffect, useState } from "react";
import { useAioStore } from "../stores/use-aio-store";
import { NetworkStatus } from "../types/aio";
import {
  Wifi,
  Globe,
  RefreshCw,
  Zap,
  ShieldCheck,
  RotateCcw,
  Check,
  Loader2,
  Activity,
  HardDrive,
} from "lucide-react";

interface DnsPreset {
  id: string;
  name: string;
  provider: string;
  primary: string;
  secondary: string;
  description: string;
  badge?: string;
}

const DNS_PRESETS: DnsPreset[] = [
  {
    id: "cloudflare",
    name: "Cloudflare 1.1.1.1",
    provider: "Cloudflare",
    primary: "1.1.1.1",
    secondary: "1.0.0.1",
    description: "DNS nhanh nhất thế giới, bảo mật cao, không bán dữ liệu người dùng.",
    badge: "Khuyên dùng",
  },
  {
    id: "google",
    name: "Google Public DNS",
    provider: "Google",
    primary: "8.8.8.8",
    secondary: "8.8.4.4",
    description: "Hệ thống phân giải tên miền ổn định, độ tin cậy 99.99% của Google.",
    badge: "Phổ biến",
  },
  {
    id: "adguard",
    name: "AdGuard DNS",
    provider: "AdGuard",
    primary: "94.140.14.14",
    secondary: "94.140.15.15",
    description: "Tự động lọc và chặn quảng cáo, tên miền theo dõi và mã độc.",
    badge: "Chặn quảng cáo",
  },
  {
    id: "quad9",
    name: "Quad9 DNS",
    provider: "Quad9 Foundation",
    primary: "9.9.9.9",
    secondary: "149.112.112.112",
    description: "Bảo mật phi lợi nhuận của Thụy Sĩ, tự động chặn malware và phishing.",
    badge: "Bảo mật",
  },
  {
    id: "opendns",
    name: "OpenDNS Home",
    provider: "Cisco",
    primary: "208.67.222.222",
    secondary: "208.67.220.220",
    description: "DNS kỳ cựu của Cisco với bộ lọc nội dung xấu và bảo vệ gia đình.",
  },
];

function createLogId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function NetworkView() {
  const { addLog } = useAioStore();
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [applyingPresetId, setApplyingPresetId] = useState<string | null>(null);
  const [pings, setPings] = useState<Record<string, number | null>>({});
  const [isPinging, setIsPinging] = useState(false);

  // Custom DNS input
  const [customPrimary, setCustomPrimary] = useState("");
  const [customSecondary, setCustomSecondary] = useState("");
  const [isApplyingCustom, setIsApplyingCustom] = useState(false);

  // Utility loading states
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchNetwork = async () => {
    setIsLoading(true);
    try {
      if (typeof window !== "undefined" && window.aio?.getNetworkStatus) {
        const res = await window.aio.getNetworkStatus();
        setNetworkStatus(res);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    if (typeof window !== "undefined" && window.aio?.getNetworkStatus) {
      window.aio.getNetworkStatus().then((res) => {
        if (mounted) setNetworkStatus(res);
      });
    }
    return () => {
      mounted = false;
    };
  }, []);

  const activeAdapter = networkStatus?.activeAdapter;

  // Apply DNS preset
  const handleApplyPreset = async (preset: DnsPreset) => {
    if (!activeAdapter) {
      addLog({
        id: createLogId(),
        timestamp: new Date().toLocaleTimeString(),
        level: "error",
        text: "[DNS] Không tìm thấy kết nối mạng đang hoạt động.",
      });
      return;
    }

    setApplyingPresetId(preset.id);
    try {
      if (typeof window !== "undefined" && window.aio?.setDNS) {
        const res = await window.aio.setDNS({
          interfaceAlias: activeAdapter.interfaceAlias,
          primaryDns: preset.primary,
          secondaryDns: preset.secondary,
        });

        if (res.success) {
          fetchNetwork();
        }
      }
    } finally {
      setApplyingPresetId(null);
    }
  };

  // Reset DNS to DHCP
  const handleResetDns = async () => {
    if (!activeAdapter) return;
    setApplyingPresetId("dhcp");
    try {
      if (typeof window !== "undefined" && window.aio?.resetDNS) {
        const res = await window.aio.resetDNS(activeAdapter.interfaceAlias);
        if (res.success) {
          fetchNetwork();
        }
      }
    } finally {
      setApplyingPresetId(null);
    }
  };

  // Apply Custom DNS
  const handleApplyCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAdapter || !customPrimary.trim()) return;

    setIsApplyingCustom(true);
    try {
      if (typeof window !== "undefined" && window.aio?.setDNS) {
        const res = await window.aio.setDNS({
          interfaceAlias: activeAdapter.interfaceAlias,
          primaryDns: customPrimary.trim(),
          secondaryDns: customSecondary.trim() || undefined,
        });

        if (res.success) {
          fetchNetwork();
        }
      }
    } finally {
      setIsApplyingCustom(false);
    }
  };

  // Test Ping Latency
  const handleTestPings = async () => {
    setIsPinging(true);
    const newPings: Record<string, number | null> = {};

    for (const preset of DNS_PRESETS) {
      if (typeof window !== "undefined" && window.aio?.testPing) {
        const ms = await window.aio.testPing(preset.primary);
        newPings[preset.id] = ms;
      }
    }

    setPings(newPings);
    setIsPinging(false);
  };

  // Utility Actions
  const handleFlushDns = async () => {
    setActionLoading("flush");
    try {
      if (typeof window !== "undefined" && window.aio?.flushDNS) {
        await window.aio.flushDNS();
      }
    } finally {
      setActionLoading(null);
    }
  };

  const handleRenewIp = async () => {
    setActionLoading("renew");
    try {
      if (typeof window !== "undefined" && window.aio?.renewIP) {
        await window.aio.renewIP();
        fetchNetwork();
      }
    } finally {
      setActionLoading(null);
    }
  };

  const handleResetWinsock = async () => {
    setActionLoading("winsock");
    try {
      if (typeof window !== "undefined" && window.aio?.resetWinsock) {
        await window.aio.resetWinsock();
      }
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Globe className="w-5 h-5 text-blue-500" />
          Cấu hình Mạng & DNS (Network & DNS Setup)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Tối ưu hóa tốc độ phân giải tên miền, vượt chặn và dọn dẹp bộ đệm mạng chỉ với một nhấp chuột.
        </p>
      </div>

      {/* Current Active Network Status Card */}
      <div className="p-4 rounded-xl border bg-white dark:bg-[#131B2E] border-slate-200 dark:border-[#1E293B] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200 dark:border-blue-800/60">
            <Wifi className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-slate-900 dark:text-white">
                {activeAdapter ? activeAdapter.name : "Đang kiểm tra kết nối mạng..."}
              </span>
              {activeAdapter && (
                <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  Đang hoạt động ({activeAdapter.status})
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
              <span>DNS hiện tại:</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {activeAdapter?.dnsServers && activeAdapter.dnsServers.length > 0
                  ? activeAdapter.dnsServers.join(" , ")
                  : "Mặc định nhà mạng (DHCP)"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchNetwork}
            disabled={isLoading}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} /> Làm mới
          </button>
          <button
            onClick={handleTestPings}
            disabled={isPinging}
            className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60 text-xs font-medium hover:bg-blue-100 transition-colors flex items-center gap-1.5"
          >
            <Activity className={`w-3.5 h-3.5 ${isPinging ? "animate-spin" : ""}`} />
            {isPinging ? "Đang đo..." : "Đo tốc độ DNS (Ping)"}
          </button>
        </div>
      </div>

      {/* DNS Presets Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-500" /> Các cấu hình DNS phổ biến
          </h3>
          <button
            onClick={handleResetDns}
            disabled={applyingPresetId === "dhcp"}
            className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
          >
            {applyingPresetId === "dhcp" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            Về DNS Tự Động (DHCP)
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {DNS_PRESETS.map((preset) => {
            const isApplying = applyingPresetId === preset.id;
            const isCurrentlyActive =
              activeAdapter?.dnsServers &&
              activeAdapter.dnsServers.includes(preset.primary);
            const pingMs = pings[preset.id];

            return (
              <div
                key={preset.id}
                className={`p-4 rounded-xl border flex flex-col justify-between transition-all duration-200 ${
                  isCurrentlyActive
                    ? "bg-blue-50/70 dark:bg-[#152340] border-[#0078D4] shadow-sm"
                    : "bg-white dark:bg-[#131B2E] border-slate-200 dark:border-[#1E293B] hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {preset.name}
                      </h4>
                      <span className="text-[10px] text-slate-400">{preset.provider}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      {preset.badge && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                          {preset.badge}
                        </span>
                      )}
                      {pingMs !== undefined && pingMs !== null && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold ${
                            pingMs < 30
                              ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-600"
                              : pingMs < 80
                              ? "bg-amber-100 dark:bg-amber-950 text-amber-600"
                              : "bg-rose-100 dark:bg-rose-950 text-rose-600"
                          }`}
                        >
                          {pingMs}ms
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                    {preset.description}
                  </p>

                  <div className="bg-slate-50 dark:bg-[#0c1322] p-2 rounded-lg border border-slate-100 dark:border-slate-800 text-[11px] font-mono space-y-1 mb-4">
                    <div className="flex justify-between">
                      <span className="text-slate-400">DNS chính:</span>
                      <span className="text-blue-600 dark:text-blue-400 font-bold">
                        {preset.primary}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">DNS phụ:</span>
                      <span className="text-blue-600 dark:text-blue-400 font-bold">
                        {preset.secondary}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => handleApplyPreset(preset)}
                  disabled={isApplying}
                  className={`w-full py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                    isCurrentlyActive
                      ? "bg-emerald-600 text-white"
                      : "bg-[#0078D4] hover:bg-[#106EBE] text-white shadow-sm shadow-blue-500/20"
                  }`}
                >
                  {isApplying ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isCurrentlyActive ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[3]" /> Đang sử dụng
                    </>
                  ) : (
                    "Áp dụng DNS này"
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Custom DNS Form & Quick Network Utilities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Custom DNS Card */}
        <div className="p-4 rounded-xl border bg-white dark:bg-[#131B2E] border-slate-200 dark:border-[#1E293B]">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-blue-500" /> Nhập DNS thủ công (Custom DNS)
          </h3>
          <form onSubmit={handleApplyCustom} className="space-y-3">
            <div>
              <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                Địa chỉ DNS chính (Primary IPv4):
              </label>
              <input
                type="text"
                value={customPrimary}
                onChange={(e) => setCustomPrimary(e.target.value)}
                placeholder="Ví dụ: 1.1.1.1 hoặc 8.8.8.8"
                className="w-full px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-[#0c1322] border border-slate-200 dark:border-slate-700 focus:border-blue-500 focus:outline-none dark:text-slate-100"
              />
            </div>
            <div>
              <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                Địa chỉ DNS dự phòng (Secondary IPv4 - Tùy chọn):
              </label>
              <input
                type="text"
                value={customSecondary}
                onChange={(e) => setCustomSecondary(e.target.value)}
                placeholder="Ví dụ: 1.0.0.1 hoặc 8.8.4.4"
                className="w-full px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-[#0c1322] border border-slate-200 dark:border-slate-700 focus:border-blue-500 focus:outline-none dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={isApplyingCustom || !customPrimary.trim()}
              className="px-4 py-2 rounded-lg bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-semibold shadow-sm transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isApplyingCustom ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              Lưu & Áp dụng Custom DNS
            </button>
          </form>
        </div>

        {/* Network Diagnostics & Repair Card */}
        <div className="p-4 rounded-xl border bg-white dark:bg-[#131B2E] border-slate-200 dark:border-[#1E293B] flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Tiện ích sửa lỗi mạng Windows
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
              Khắc phục tình trạng không vào được web, xung đột IP hoặc DNS cũ chưa cập nhật.
            </p>

            <div className="space-y-2">
              <button
                onClick={handleFlushDns}
                disabled={actionLoading === "flush"}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Xóa bộ đệm DNS (Flush DNS Cache)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Làm sạch cache `ipconfig /flushdns` để cập nhật IP trang web tức thì.
                  </div>
                </div>
                {actionLoading === "flush" ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                ) : (
                  <Zap className="w-4 h-4 text-amber-500" />
                )}
              </button>

              <button
                onClick={handleRenewIp}
                disabled={actionLoading === "renew"}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Xin cấp lại địa chỉ IP (Renew IP)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Giải phóng và xin lại IP mới từ Router (`ipconfig /renew`).
                  </div>
                </div>
                {actionLoading === "renew" ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                ) : (
                  <RotateCcw className="w-4 h-4 text-blue-500" />
                )}
              </button>

              <button
                onClick={handleResetWinsock}
                disabled={actionLoading === "winsock"}
                className="w-full p-2.5 rounded-lg border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-left transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    Khôi phục Network Stack & Winsock
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Reset toàn bộ giao thức TCP/IP về mặc định nếu bị mất mạng nghiêm trọng.
                  </div>
                </div>
                {actionLoading === "winsock" ? (
                  <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-rose-500" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
