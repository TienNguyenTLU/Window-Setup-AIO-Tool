/**
 * Windows Quick Setup Tool (AIO-Tool)
 * Shared TypeScript Contracts and Interface Definitions
 */

export type PackageSource = "winget" | "chocolatey" | "direct";

export interface PackageModel {
  id: string;
  name: string;
  category: string;
  icon?: string;
  description?: string;
  wingetId?: string;
  chocoId?: string;
  preferredSource: PackageSource;
  silentArgs?: string;
  version?: string;
  website?: string;
}

export type TweakRisk = "low" | "medium" | "high";

export interface TweakModel {
  id: string;
  title: string;
  description: string;
  category?: string;
  command: string;
  revertCommand?: string;
  checkCommand?: string;
  requiresAdmin: boolean;
  rebootRequired: boolean;
  risk: TweakRisk;
}

export interface PresetProfile {
  id: string;
  name: string;
  description: string;
  icon?: string;
  packages: string[]; // List of package IDs
  tweaks?: string[];   // List of tweak IDs
}

export interface CatalogSchema {
  version: string;
  updatedAt: string;
  categories: string[];
  packages: PackageModel[];
  tweaks: TweakModel[];
  presets: PresetProfile[];
}

export type InstallStatus =
  | "idle"
  | "pending"
  | "installing"
  | "success"
  | "failed"
  | "skipped";

export interface InstallationItem {
  packageId: string;
  packageName: string;
  category: string;
  icon?: string;
  source: PackageSource;
  status: InstallStatus;
  progress?: number;
  message?: string;
}

export type LogLevel = "info" | "warn" | "error" | "success";

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  text: string;
  packageId?: string;
}

export interface SystemStatus {
  isAdmin: boolean;
  wingetAvailable: boolean;
  chocoAvailable: boolean;
  osVersion: string;
  powershellVersion?: string;
}

export interface InstallBatchRequest {
  packageIds: string[];
  forceFallback?: boolean;
}

export interface CleanCacheResult {
  freedBytes: number;
  cleanedPaths: string[];
  success: boolean;
  message?: string;
}

export interface NetworkAdapterInfo {
  name: string;
  interfaceAlias: string;
  status: string;
  dnsServers: string[];
}

export interface NetworkStatus {
  activeAdapter: NetworkAdapterInfo | null;
  allAdapters: NetworkAdapterInfo[];
}

export interface InstallResult {
  success: boolean;
  alreadyInstalled?: boolean;
  message?: string;
}

/**
 * Public API exposed via Electron contextBridge: window.aio
 */
export interface AioAPI {
  // Catalog APIs
  getCatalog: () => Promise<CatalogSchema>;
  syncCatalog: () => Promise<{ updated: boolean; catalog: CatalogSchema; message?: string }>;
  
  // Package Management APIs
  installPackage: (packageId: string, preferredSource?: PackageSource) => Promise<InstallResult>;
  installBatch: (request: InstallBatchRequest) => Promise<boolean>;
  cancelInstallation: () => Promise<boolean>;
  getInstalledPackageIds: () => Promise<string[]>;
  checkPackageInstalled: (wingetId: string) => Promise<boolean>;
  
  // Windows Tweaks APIs
  applyTweak: (tweakId: string) => Promise<{ success: boolean; message?: string }>;
  revertTweak: (tweakId: string) => Promise<{ success: boolean; message?: string }>;
  checkTweak: (tweakId: string) => Promise<boolean>;
  
  // Network & DNS APIs
  getNetworkStatus: () => Promise<NetworkStatus>;
  setDNS: (data: { interfaceAlias: string; primaryDns: string; secondaryDns?: string }) => Promise<{ success: boolean; message: string }>;
  resetDNS: (interfaceAlias: string) => Promise<{ success: boolean; message: string }>;
  flushDNS: () => Promise<{ success: boolean; message: string }>;
  renewIP: () => Promise<{ success: boolean; message: string }>;
  resetWinsock: () => Promise<{ success: boolean; message: string }>;
  testPing: (host: string) => Promise<number | null>;

  // Uninstaller APIs
  listInstalledApps: () => Promise<InstalledAppItem[]>;
  uninstallApp: (appIdOrName: string) => Promise<boolean>;

  // Cleaner APIs
  scanDesktop: () => Promise<DesktopScanResult>;
  cleanDesktop: (filePaths: string[], action: "archive" | "delete") => Promise<{ success: boolean; affectedCount: number; destinationFolder?: string }>;
  scanTempCaches: () => Promise<TempScanResult>;
  cleanTempCaches: (options: { cleanUserTemp?: boolean; cleanSysTemp?: boolean; cleanWinGet?: boolean; cleanChoco?: boolean; emptyRecycleBin?: boolean }) => Promise<boolean>;

  // System APIs
  getSystemStatus: () => Promise<SystemStatus>;
  cleanTempCache: () => Promise<CleanCacheResult>;
  openExternal: (url: string) => Promise<void>;
  
  // Real-time Event Listeners
  onLog: (callback: (entry: LogEntry) => void) => () => void;
  onInstallProgress: (callback: (data: { packageId: string; status: InstallStatus; progress?: number; message?: string }) => void) => () => void;
  onQueueComplete: (callback: (summary: { total: number; success: number; failed: number }) => void) => () => void;
}

export interface InstalledAppItem {
  id: string;
  name: string;
  version: string;
  source?: string;
}

export interface DesktopItemInfo {
  name: string;
  fullPath: string;
  sizeBytes: number;
  type: "shortcut" | "installer" | "screenshot" | "archive" | "folder";
}

export interface DesktopScanResult {
  desktopPath: string;
  items: DesktopItemInfo[];
  totalSizeBytes: number;
}

export interface TempScanResult {
  userTempBytes: number;
  systemTempBytes: number;
  wingetCacheBytes: number;
  chocoCacheBytes: number;
  recycleBinBytes: number;
  totalBytes: number;
}

declare global {
  interface Window {
    aio?: AioAPI;
  }
}
