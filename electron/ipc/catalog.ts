import { ipcMain } from "electron";
import fs from "node:fs";
import { CatalogSchema } from "../../app/types/aio";
import {
  getCachedCatalogPath,
  loadActiveCatalog,
} from "../services/cache";

export function registerCatalogIPC(): void {
  ipcMain.handle("catalog:get", async (): Promise<CatalogSchema> => {
    return loadActiveCatalog();
  });

  ipcMain.handle("catalog:sync", async (): Promise<{
    updated: boolean;
    catalog: CatalogSchema;
    message?: string;
  }> => {
    const current = loadActiveCatalog();

    // Default remote repository URL (configurable in future)
    const remoteUrl =
      process.env.AIO_REMOTE_CATALOG_URL ||
      "https://raw.githubusercontent.com/Windows-Setup-AIO/catalog/main/catalog.json";

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(remoteUrl, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        return {
          updated: false,
          catalog: current,
          message: `Không thể kết nối đến máy chủ cập nhật (HTTP ${response.status}). Sử dụng catalog hiện tại.`,
        };
      }

      const remoteData = (await response.json()) as CatalogSchema;

      if (!remoteData.version || !Array.isArray(remoteData.packages)) {
        return {
          updated: false,
          catalog: current,
          message: "Dữ liệu catalog từ máy chủ không hợp lệ. Bỏ qua cập nhật.",
        };
      }

      if (remoteData.version !== current.version) {
        fs.writeFileSync(
          getCachedCatalogPath(),
          JSON.stringify(remoteData, null, 2),
          "utf-8"
        );
        return {
          updated: true,
          catalog: remoteData,
          message: `Đã cập nhật catalog thành công lên phiên bản v${remoteData.version}.`,
        };
      }

      return {
        updated: false,
        catalog: current,
        message: "Catalog hiện tại đã là phiên bản mới nhất.",
      };
    } catch {
      return {
        updated: false,
        catalog: current,
        message: "Không thể kiểm tra cập nhật (offline). Đang dùng catalog nội bộ.",
      };
    }
  });
}
