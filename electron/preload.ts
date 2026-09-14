import { contextBridge, ipcRenderer } from "electron";
import {
  AioAPI,
  CleanCacheResult,
  InstallBatchRequest,
  InstallResult,
  InstallStatus,
  LogEntry,
  NetworkStatus,
  PackageSource,
  SystemStatus,
} from "../app/types/aio";

const aioAPI: AioAPI = {
  getCatalog: () => ipcRenderer.invoke("catalog:get"),
  syncCatalog: () => ipcRenderer.invoke("catalog:sync"),

  installPackage: (packageId: string, preferredSource?: PackageSource): Promise<InstallResult> =>
    ipcRenderer.invoke("installer:install-package", packageId, preferredSource),
  installBatch: (request: InstallBatchRequest) =>
    ipcRenderer.invoke("installer:install-batch", request),
  cancelInstallation: () => ipcRenderer.invoke("installer:cancel"),
  getInstalledPackageIds: () => ipcRenderer.invoke("installer:get-installed"),
  checkPackageInstalled: (wingetId: string) =>
    ipcRenderer.invoke("installer:check-installed", wingetId),

  applyTweak: (tweakId: string) => ipcRenderer.invoke("tweaks:apply", tweakId),
  revertTweak: (tweakId: string) => ipcRenderer.invoke("tweaks:revert", tweakId),
  checkTweak: (tweakId: string) => ipcRenderer.invoke("tweaks:check", tweakId),

  getNetworkStatus: (): Promise<NetworkStatus> =>
    ipcRenderer.invoke("network:get-status"),
  setDNS: (data: { interfaceAlias: string; primaryDns: string; secondaryDns?: string }) =>
    ipcRenderer.invoke("network:set-dns", data),
  resetDNS: (interfaceAlias: string) =>
    ipcRenderer.invoke("network:reset-dns", interfaceAlias),
  flushDNS: () => ipcRenderer.invoke("network:flush-dns"),
  renewIP: () => ipcRenderer.invoke("network:renew-ip"),
  resetWinsock: () => ipcRenderer.invoke("network:reset-winsock"),
  testPing: (host: string) => ipcRenderer.invoke("network:test-ping", host),

  listInstalledApps: () => ipcRenderer.invoke("uninstaller:list"),
  uninstallApp: (appIdOrName: string) =>
    ipcRenderer.invoke("uninstaller:uninstall", appIdOrName),

  scanTempCaches: () => ipcRenderer.invoke("cleaner:scan-temp"),
  cleanTempCaches: (options: { cleanUserTemp?: boolean; cleanSysTemp?: boolean; cleanWinGet?: boolean; cleanChoco?: boolean; emptyRecycleBin?: boolean }) =>
    ipcRenderer.invoke("cleaner:clean-temp", options),
  runDiskCleanup: () => ipcRenderer.invoke("cleaner:run-disk-cleanup"),
  createRestorePoint: (description?: string) =>
    ipcRenderer.invoke("cleaner:create-restore-point", description),
  openRestoreGui: () => ipcRenderer.invoke("cleaner:open-restore-gui"),

  getSystemStatus: (): Promise<SystemStatus> =>
    ipcRenderer.invoke("system:get-status"),
  cleanTempCache: (): Promise<CleanCacheResult> =>
    ipcRenderer.invoke("system:clean-cache"),
  openExternal: (url: string) =>
    ipcRenderer.invoke("system:open-external", url),

  onLog: (callback: (entry: LogEntry) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, entry: LogEntry) =>
      callback(entry);
    ipcRenderer.on("aio:log", handler);
    return () => {
      ipcRenderer.removeListener("aio:log", handler);
    };
  },

  onInstallProgress: (
    callback: (data: {
      packageId: string;
      status: InstallStatus;
      progress?: number;
      message?: string;
    }) => void
  ) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      data: {
        packageId: string;
        status: InstallStatus;
        progress?: number;
        message?: string;
      }
    ) => callback(data);
    ipcRenderer.on("aio:install-progress", handler);
    return () => {
      ipcRenderer.removeListener("aio:install-progress", handler);
    };
  },

  onQueueComplete: (
    callback: (summary: { total: number; success: number; failed: number }) => void
  ) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      summary: { total: number; success: number; failed: number }
    ) => callback(summary);
    ipcRenderer.on("aio:queue-complete", handler);
    return () => {
      ipcRenderer.removeListener("aio:queue-complete", handler);
    };
  },
};

contextBridge.exposeInMainWorld("aio", aioAPI);
