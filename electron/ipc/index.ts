import { registerSystemIPC } from "./system";
import { registerCatalogIPC } from "./catalog";
import { registerTweaksIPC } from "./tweaks";
import { registerInstallerIPC } from "./installer";
import { registerNetworkIPC } from "./network";
import { registerUninstallerIPC } from "./uninstaller";
import { registerCleanerIPC } from "./cleaner";

export function registerAllIPC(): void {
  registerSystemIPC();
  registerCatalogIPC();
  registerTweaksIPC();
  registerInstallerIPC();
  registerNetworkIPC();
  registerUninstallerIPC();
  registerCleanerIPC();
}
