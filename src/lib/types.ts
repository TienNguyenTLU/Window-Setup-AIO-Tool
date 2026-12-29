export type TabId = "overview" | "packages" | "tweaks" | "debloat" | "network" | "cleanup" | "apps";

export type LogEvent = {
  id: string;
  timestamp: string;
  level: string;
  text: string;
  packageId?: string;
};

export type InstallProgressEvent = {
  packageId: string;
  status: string;
  progress: number;
  message: string;
};

export type InstallStartEvent = {
  packageIds: string[];
};

export type QueueCompleteEvent = {
  total: number;
  success: number;
  failed: number;
};

export type AddLogFn = (level: string, text: string, packageId?: string) => void;
