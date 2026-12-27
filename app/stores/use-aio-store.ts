import { create } from "zustand";
import {
  CatalogSchema,
  InstallationItem,
  InstallStatus,
  LogEntry,
  PresetProfile,
  SystemStatus,
} from "../types/aio";

interface AioState {
  catalog: CatalogSchema | null;
  isLoadingCatalog: boolean;
  activeCategory: string;
  searchQuery: string;
  selectedPackageIds: string[];
  queue: InstallationItem[];
  isInstalling: boolean;
  logs: LogEntry[];
  systemStatus: SystemStatus | null;
  theme: "dark" | "light";
  isTerminalOpen: boolean;
  installedPackageIds: string[];

  // Actions
  setCatalog: (catalog: CatalogSchema) => void;
  fetchCatalog: () => Promise<void>;
  fetchInstalledPackages: () => Promise<void>;
  setActiveCategory: (category: string) => void;
  setSearchQuery: (query: string) => void;
  togglePackage: (packageId: string) => void;
  selectAllInCategory: (category: string) => void;
  clearSelection: () => void;
  applyPreset: (preset: PresetProfile) => void;
  addLog: (entry: LogEntry) => void;
  clearLogs: () => void;
  updateInstallProgress: (
    packageId: string,
    status: InstallStatus,
    progress?: number,
    message?: string
  ) => void;
  setSystemStatus: (status: SystemStatus) => void;
  toggleTheme: () => void;
  setTheme: (theme: "dark" | "light") => void;
  initTheme: () => void;
  toggleTerminal: () => void;
  startBatchInstall: () => Promise<void>;
  cancelInstall: () => Promise<void>;
}

export const useAioStore = create<AioState>((set, get) => ({
  catalog: null,
  isLoadingCatalog: false,
  activeCategory: "All",
  searchQuery: "",
  selectedPackageIds: [],
  queue: [],
  isInstalling: false,
  logs: [],
  systemStatus: null,
  theme: "light",
  isTerminalOpen: true,
  installedPackageIds: [],

  setCatalog: (catalog) => set({ catalog }),

  fetchCatalog: async () => {
    set({ isLoadingCatalog: true });
    try {
      if (typeof window !== "undefined" && window.aio?.getCatalog) {
        const catalog = await window.aio.getCatalog();
        set({ catalog, isLoadingCatalog: false });
        get().fetchInstalledPackages();
      } else {
        // Fallback fetch in browser environment when running Next.js standalone dev
        const res = await fetch("/catalog.local.json").catch(() => null);
        if (res && res.ok) {
          const data = await res.json();
          set({ catalog: data, isLoadingCatalog: false });
        } else {
          set({ isLoadingCatalog: false });
        }
      }
    } catch {
      set({ isLoadingCatalog: false });
    }
  },

  fetchInstalledPackages: async () => {
    if (typeof window !== "undefined" && window.aio?.getInstalledPackageIds) {
      try {
        const ids = await window.aio.getInstalledPackageIds();
        set({ installedPackageIds: ids });
      } catch (err) {
        console.warn("[fetchInstalledPackages error]", err);
      }
    }
  },

  setActiveCategory: (activeCategory) => set({ activeCategory }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),

  togglePackage: (packageId) =>
    set((state) => {
      const exists = state.selectedPackageIds.includes(packageId);
      return {
        selectedPackageIds: exists
          ? state.selectedPackageIds.filter((id) => id !== packageId)
          : [...state.selectedPackageIds, packageId],
      };
    }),

  selectAllInCategory: (category) =>
    set((state) => {
      if (!state.catalog) return state;
      const catPackages =
        category === "All"
          ? state.catalog.packages
          : state.catalog.packages.filter((p) => p.category === category);
      const pkgIds = catPackages.map((p) => p.id);
      const allSelected = pkgIds.every((id) =>
        state.selectedPackageIds.includes(id)
      );

      return {
        selectedPackageIds: allSelected
          ? state.selectedPackageIds.filter((id) => !pkgIds.includes(id))
          : Array.from(new Set([...state.selectedPackageIds, ...pkgIds])),
      };
    }),

  clearSelection: () => set({ selectedPackageIds: [] }),

  applyPreset: (preset) =>
    set((state) => {
      return {
        selectedPackageIds: Array.from(
          new Set([...state.selectedPackageIds, ...preset.packages])
        ),
      };
    }),

  addLog: (entry) =>
    set((state) => ({
      logs: [...state.logs.slice(-500), entry],
    })),

  clearLogs: () => set({ logs: [] }),

  updateInstallProgress: (packageId, status, progress, message) =>
    set((state) => {
      const newQueue = state.queue.map((item) => {
        if (item.packageId === packageId) {
          return {
            ...item,
            status,
            progress: progress ?? item.progress,
            message: message ?? item.message,
          };
        }
        return item;
      });
      return { queue: newQueue };
    }),

  setSystemStatus: (systemStatus) => set({ systemStatus }),

  toggleTheme: () =>
    set((state) => {
      const nextTheme = state.theme === "dark" ? "light" : "dark";
      if (typeof document !== "undefined") {
        if (nextTheme === "dark") {
          document.documentElement.classList.add("dark");
        } else {
          document.documentElement.classList.remove("dark");
        }
        try {
          localStorage.setItem("aio-theme", nextTheme);
        } catch {
          // ignore
        }
      }
      return { theme: nextTheme };
    }),

  setTheme: (theme) => {
    if (typeof document !== "undefined") {
      if (theme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      try {
        localStorage.setItem("aio-theme", theme);
      } catch {
        // ignore
      }
    }
    set({ theme });
  },

  initTheme: () => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("aio-theme") as "dark" | "light" | null;
      if (saved) {
        if (saved === "dark") {
          document.documentElement.classList.add("dark");
        } else {
          document.documentElement.classList.remove("dark");
        }
        set({ theme: saved });
      } else {
        document.documentElement.classList.remove("dark");
        set({ theme: "light" });
      }
    }
  },

  toggleTerminal: () =>
    set((state) => ({ isTerminalOpen: !state.isTerminalOpen })),

  startBatchInstall: async () => {
    const { selectedPackageIds, catalog } = get();
    if (selectedPackageIds.length === 0 || !catalog) return;

    // Build initial queue
    const initialQueue: InstallationItem[] = selectedPackageIds.map((id) => {
      const pkg = catalog.packages.find((p) => p.id === id);
      return {
        packageId: id,
        packageName: pkg?.name || id,
        category: pkg?.category || "Unknown",
        source: pkg?.preferredSource || "winget",
        status: "pending",
        progress: 0,
        message: "Chờ đến lượt...",
      };
    });

    set({ queue: initialQueue, isInstalling: true, isTerminalOpen: true });

    if (typeof window !== "undefined" && window.aio?.installBatch) {
      await window.aio.installBatch({ packageIds: selectedPackageIds });
      set({ isInstalling: false });
    }
  },

  cancelInstall: async () => {
    if (typeof window !== "undefined" && window.aio?.cancelInstallation) {
      await window.aio.cancelInstallation();
    }
    set({ isInstalling: false });
  },
}));
