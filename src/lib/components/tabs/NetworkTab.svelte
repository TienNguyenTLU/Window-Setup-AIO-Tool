<script lang="ts">
  import { commands, type NetworkStatus_Serialize as NetworkStatus } from "$lib/bindings";
  import type { AddLogFn } from "$lib/types";
  import Button from "$lib/components/ui/Button.svelte";
  import Badge from "$lib/components/ui/Badge.svelte";
  import Card from "$lib/components/ui/Card.svelte";
  import Input from "$lib/components/ui/Input.svelte";

  let {
    busy = $bindable(null),
    addLog,
  }: {
    busy: string | null;
    addLog: AddLogFn;
  } = $props();

  let network = $state<NetworkStatus | null>(null);
  let dnsPrimary = $state("1.1.1.1");
  let dnsSecondary = $state("1.0.0.1");
  let pingHost = $state("1.1.1.1");
  let pingResult = $state<string | null>(null);

  async function refreshNetwork() {
    busy = "network";
    try {
      network = await commands.getNetworkStatus();
      addLog("info", `Loaded ${network.allAdapters.length} active adapter(s).`);
    } catch (e) {
      addLog("error", `Network error: ${e}`);
    } finally {
      busy = null;
    }
  }

  async function applyDns() {
    const alias = network?.activeAdapter?.interfaceAlias;
    if (!alias) return addLog("error", "No active network adapter.");
    busy = "dns";
    try {
      const res = await commands.setDns(alias, dnsPrimary, dnsSecondary || null);
      addLog(res.success ? "success" : "error", res.message);
      await refreshNetwork();
    } finally {
      busy = null;
    }
  }

  async function resetDns() {
    const alias = network?.activeAdapter?.interfaceAlias;
    if (!alias) return addLog("error", "No active network adapter.");
    busy = "dns";
    try {
      const res = await commands.resetDns(alias);
      addLog(res.success ? "success" : "error", res.message);
      await refreshNetwork();
    } finally {
      busy = null;
    }
  }

  async function runPing() {
    busy = "ping";
    pingResult = null;
    try {
      const ms = await commands.testPing(pingHost);
      pingResult = ms === null ? "Timeout / invalid host" : `${ms} ms`;
      addLog(ms === null ? "error" : "info", `Ping ${pingHost}: ${pingResult}`);
    } finally {
      busy = null;
    }
  }
</script>

<div class="space-y-4">
  <div class="flex items-center justify-between">
    <h2 class="text-base font-semibold">Network & DNS</h2>
    <Button variant="outline" size="sm" onclick={refreshNetwork} disabled={busy === "network"}>
      Refresh Adapters
    </Button>
  </div>

  <Card class="p-3 space-y-2">
    {#if network?.activeAdapter}
      <div class="text-sm font-medium">
        {network.activeAdapter.name}
        <Badge variant="success" class="ml-2">{network.activeAdapter.status}</Badge>
      </div>
      <div class="text-xs text-muted-foreground">
        DNS: {network.activeAdapter.dnsServers.length > 0 ? network.activeAdapter.dnsServers.join(", ") : "Automatic (DHCP)"}
      </div>
    {:else}
      <div class="text-xs text-muted-foreground">Click "Refresh Adapters" to inspect network status.</div>
    {/if}
  </Card>

  <Card class="p-3 space-y-2">
    <div class="text-sm font-medium">Set DNS</div>
    <div class="flex flex-wrap gap-2">
      <Input bind:value={dnsPrimary} placeholder="Primary DNS" class="w-40" />
      <Input bind:value={dnsSecondary} placeholder="Secondary DNS" class="w-40" />
      <Button size="sm" onclick={applyDns}>Apply DNS</Button>
      <Button variant="outline" size="sm" onclick={resetDns}>Reset Auto</Button>
    </div>
  </Card>

  <Card class="p-3 space-y-2">
    <div class="text-sm font-medium">Quick Actions</div>
    <div class="flex flex-wrap gap-2">
      <Button
        variant="outline"
        size="sm"
        onclick={async () => {
          const res = await commands.flushDns();
          addLog(res.success ? "success" : "error", res.message);
        }}
      >
        Flush DNS
      </Button>
      <Button
        variant="outline"
        size="sm"
        onclick={async () => {
          const res = await commands.renewIp();
          addLog(res.success ? "success" : "error", res.message);
        }}
      >
        Renew IP
      </Button>
      <Button
        variant="outline"
        size="sm"
        onclick={async () => {
          const res = await commands.resetWinsock();
          addLog(res.success ? "success" : "error", res.message);
        }}
      >
        Reset Winsock
      </Button>
    </div>
  </Card>

  <Card class="p-3 space-y-2">
    <div class="text-sm font-medium">Ping Test</div>
    <div class="flex items-center gap-2">
      <Input bind:value={pingHost} placeholder="Host or IP" class="w-48" />
      <Button size="sm" onclick={runPing}>Ping</Button>
      {#if pingResult}
        <Badge variant="outline">{pingResult}</Badge>
      {/if}
    </div>
  </Card>
</div>
