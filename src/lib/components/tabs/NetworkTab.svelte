<script lang="ts">
  import { commands, type NetworkDiagnoseResult, type NetworkStatus_Serialize as NetworkStatus } from "$lib/bindings";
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

  const dnsPresets = [
    { label: "Cloudflare", primary: "1.1.1.1", secondary: "1.0.0.1", note: "Fast & private" },
    { label: "Cloudflare Family", primary: "1.1.1.3", secondary: "1.0.0.3", note: "Malware + adult block" },
    { label: "Google", primary: "8.8.8.8", secondary: "8.8.4.4", note: "Reliable global" },
    { label: "Quad9", primary: "9.9.9.9", secondary: "149.112.112.112", note: "Malware blocking" },
    { label: "OpenDNS", primary: "208.67.222.222", secondary: "208.67.220.220", note: "Cisco" },
    { label: "AdGuard", primary: "94.140.14.14", secondary: "94.140.15.15", note: "Blocks ads & trackers" },
    { label: "CleanBrowsing", primary: "185.228.168.168", secondary: "185.228.169.168", note: "Family filter" },
  ];

  let network = $state<NetworkStatus | null>(null);
  let diagnose = $state<NetworkDiagnoseResult | null>(null);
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

  async function applyDns(primary = dnsPrimary, secondary = dnsSecondary) {
    dnsPrimary = primary;
    dnsSecondary = secondary;
    if (!network?.activeAdapter) {
      network = await commands.getNetworkStatus();
    }
    const alias = network?.activeAdapter?.interfaceAlias;
    if (!alias) return addLog("error", "No active network adapter.");
    busy = "dns";
    try {
      const res = await commands.setDns(alias, primary, secondary || null);
      addLog(res.success ? "success" : "error", res.message);
      await refreshNetwork();
    } finally {
      busy = null;
    }
  }

  async function resetDns() {
    if (!network?.activeAdapter) {
      network = await commands.getNetworkStatus();
    }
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

  async function runDiagnose() {
    busy = "diagnose";
    try {
      diagnose = await commands.diagnoseNetwork();
      addLog(
        diagnose.overallOk ? "success" : "error",
        diagnose.overallOk
          ? "Network diagnosis passed all checks."
          : "Network diagnosis found issues.",
      );
    } catch (e) {
      addLog("error", `Diagnose error: ${e}`);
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
    <div class="flex gap-2">
      <Button variant="outline" size="sm" onclick={refreshNetwork} disabled={busy === "network"}>
        Refresh Adapters
      </Button>
      <Button size="sm" onclick={runDiagnose} disabled={busy === "diagnose"}>
        {busy === "diagnose" ? "Diagnosing…" : "Diagnose Network"}
      </Button>
    </div>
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

  {#if diagnose}
    <Card class="p-3 space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-sm font-medium">Diagnosis Result</span>
        <Badge variant={diagnose.overallOk ? "success" : "destructive"}>
          {diagnose.overallOk ? "All Checks Passed" : "Issues Detected"}
        </Badge>
      </div>
      <div class="divide-y">
        {#each diagnose.checks as check (check.id)}
          <div class="flex items-center justify-between gap-3 py-1.5 text-xs">
            <div class="min-w-0">
              <div class="font-medium">{check.label}</div>
              <div class="text-muted-foreground">{check.detail}</div>
            </div>
            <Badge variant={check.ok ? "success" : "destructive"}>
              {check.ok ? "OK" : "FAIL"}
            </Badge>
          </div>
        {/each}
      </div>
    </Card>
  {/if}

  <Card class="p-3 space-y-3">
    <div class="text-sm font-medium">DNS Presets</div>
    <div class="flex flex-wrap gap-1.5">
      {#each dnsPresets as preset (preset.label)}
        <button
          type="button"
          disabled={busy !== null}
          onclick={() => applyDns(preset.primary, preset.secondary)}
          title="{preset.primary} / {preset.secondary} — {preset.note}"
          class="cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50 {dnsPrimary === preset.primary
            ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'
            : 'bg-card text-foreground'}"
        >
          {preset.label}
        </button>
      {/each}
    </div>
    <div class="flex flex-wrap gap-2">
      <Input bind:value={dnsPrimary} placeholder="Primary DNS" class="w-40" />
      <Input bind:value={dnsSecondary} placeholder="Secondary DNS" class="w-40" />
      <Button size="sm" onclick={() => applyDns()} disabled={busy !== null}>Apply DNS</Button>
      <Button variant="outline" size="sm" onclick={resetDns} disabled={busy !== null}>
        Reset Auto (DHCP)
      </Button>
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
      <Button size="sm" onclick={runPing} disabled={busy === "ping"}>Ping</Button>
      {#if pingResult}
        <Badge variant="outline">{pingResult}</Badge>
      {/if}
    </div>
  </Card>
</div>
