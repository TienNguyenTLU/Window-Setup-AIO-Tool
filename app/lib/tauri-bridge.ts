import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { AioAPI, InstallStatus, LogEntry } from "../types/aio";

function subscribe<T>(event: string, callback: (payload: T) => void): () => void {
  let active = true;
  let unlisten: (() => void) | undefined;
  void listen<T>(event, ({ payload }) => callback(payload)).then((stop) => {
    if (active) unlisten = stop;
    else stop();
  });
  return () => {
    active = false;
    unlisten?.();
  };
}

export const tauriAio: AioAPI = {
  getCatalog: () => invoke("get_catalog"),
  syncCatalog: () => invoke("sync_catalog"),
  installPackage: (packageId, preferredSource) =>
    invoke("install_package", { packageId, preferredSource }),
  installBatch: (request) => invoke("install_batch", { request }),
  cancelInstallation: () => invoke("cancel_installation"),
  getInstalledPackageIds: () => invoke("get_installed_package_ids"),
  checkPackageInstalled: (wingetId) => invoke("check_package_installed", { wingetId }),
  applyTweak: (tweakId) => invoke("apply_tweak", { tweakId }),
  revertTweak: (tweakId) => invoke("revert_tweak", { tweakId }),
  checkTweak: (tweakId) => invoke("check_tweak", { tweakId }),
  getNetworkStatus: () => invoke("get_network_status"),
  setDNS: (data) => invoke("set_dns", data),
  resetDNS: (interfaceAlias) => invoke("reset_dns", { interfaceAlias }),
  flushDNS: () => invoke("flush_dns"),
  renewIP: () => invoke("renew_ip"),
  resetWinsock: () => invoke("reset_winsock"),
  testPing: (host) => invoke("test_ping", { host }),
  listInstalledApps: () => invoke("list_installed_apps"),
  uninstallApp: (appIdOrName) => invoke("uninstall_app", { appIdOrName }),
  scanTempCaches: () => invoke("scan_temp_caches"),
  cleanTempCaches: (options) => invoke("clean_temp_caches", { options }),
  runDiskCleanup: () => invoke("run_disk_cleanup"),
  createRestorePoint: (description) => invoke("create_restore_point", { description }),
  openRestoreGui: () => invoke("open_restore_gui"),
  getSystemStatus: () => invoke("get_system_status"),
  cleanTempCache: () => invoke("clean_temp_cache"),
  openExternal: (url) => invoke("open_external", { url }),
  onLog: (callback: (entry: LogEntry) => void) =>
    subscribe<LogEntry>("aio:log", (entry) => callback({ ...entry, timestamp: entry.timestamp || new Date().toLocaleTimeString() })),
  onInstallProgress: (callback: (data: { packageId: string; status: InstallStatus; progress?: number; message?: string }) => void) =>
    subscribe("aio:install-progress", callback),
  onQueueComplete: (callback) => subscribe("aio:queue-complete", callback),
};

declare global {
  interface Window {
    aio?: AioAPI;
  }
}

if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
  window.aio = tauriAio;
}
