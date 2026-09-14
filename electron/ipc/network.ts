import { ipcMain } from "electron";
import {
  getNetworkStatus,
  setDnsServers,
  resetDnsToAutomatic,
  flushDnsCache,
  renewIpAddress,
  resetNetworkStack,
  testPingLatency,
  NetworkStatus,
} from "../services/network";
import { LogEntry } from "../../app/types/aio";

export function registerNetworkIPC(): void {
  ipcMain.handle("network:get-status", async (): Promise<NetworkStatus> => {
    return getNetworkStatus();
  });

  ipcMain.handle(
    "network:set-dns",
    async (
      event,
      {
        interfaceAlias,
        primaryDns,
        secondaryDns,
      }: {
        interfaceAlias: string;
        primaryDns: string;
        secondaryDns?: string;
      }
    ) => {
      const res = await setDnsServers(interfaceAlias, primaryDns, secondaryDns);
      const entry: LogEntry = {
        id: `${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        level: res.success ? "success" : "error",
        text: `[DNS] ${res.message}`,
      };
      event.sender.send("aio:log", entry);
      return res;
    }
  );

  ipcMain.handle(
    "network:reset-dns",
    async (event, interfaceAlias: string) => {
      const res = await resetDnsToAutomatic(interfaceAlias);
      const entry: LogEntry = {
        id: `${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        level: res.success ? "success" : "error",
        text: `[DNS] ${res.message}`,
      };
      event.sender.send("aio:log", entry);
      return res;
    }
  );

  ipcMain.handle("network:flush-dns", async (event) => {
    const res = await flushDnsCache();
    const entry: LogEntry = {
      id: `${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      level: res.success ? "success" : "error",
      text: `[Mạng] ${res.message}`,
    };
    event.sender.send("aio:log", entry);
    return res;
  });

  ipcMain.handle("network:renew-ip", async (event) => {
    const res = await renewIpAddress();
    const entry: LogEntry = {
      id: `${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      level: res.success ? "success" : "error",
      text: `[Mạng] ${res.message}`,
    };
    event.sender.send("aio:log", entry);
    return res;
  });

  ipcMain.handle("network:reset-winsock", async (event) => {
    const res = await resetNetworkStack();
    const entry: LogEntry = {
      id: `${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      level: res.success ? "success" : "error",
      text: `[Mạng] ${res.message}`,
    };
    event.sender.send("aio:log", entry);
    return res;
  });

  ipcMain.handle("network:test-ping", async (_event, host: string) => {
    return testPingLatency(host);
  });
}
