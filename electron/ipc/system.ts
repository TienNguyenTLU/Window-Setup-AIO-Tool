import { ipcMain, shell } from "electron";
import os from "node:os";
import { SystemStatus } from "../../app/types/aio";
import { isWingetAvailable } from "../services/winget";
import { isChocolateyAvailable } from "../services/chocolatey";
import { checkIsAdmin, cleanTempDirectories } from "../services/cache";

export function registerSystemIPC(): void {
  ipcMain.handle("system:get-status", async (): Promise<SystemStatus> => {
    const [isAdmin, wingetAvailable, chocoAvailable] = await Promise.all([
      checkIsAdmin(),
      isWingetAvailable(),
      isChocolateyAvailable(),
    ]);

    return {
      isAdmin,
      wingetAvailable,
      chocoAvailable,
      osVersion: `${os.type()} ${os.release()} (${os.arch()})`,
    };
  });

  ipcMain.handle("system:clean-cache", async () => {
    return cleanTempDirectories();
  });

  ipcMain.handle("system:open-external", async (_event, url: string) => {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      await shell.openExternal(url);
    }
  });
}
