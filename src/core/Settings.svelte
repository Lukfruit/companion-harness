<script lang="ts">
  import { openUrl } from "@tauri-apps/plugin-opener";
  import { setup } from "./setup";
  import Icon from "./Icon.svelte";
  import { accessOf, contextFor, host, missingScopes, moduleFor, setEnabled, setNotifications } from "./host.svelte";
  import AccessSection from "./AccessSection.svelte";
  import { packName, seasons, withAccess } from "./packs.svelte";
  import ModuleView from "./ModuleView.svelte";
  import { resetShared, setShared, shared } from "./shared.svelte";
  import { agent, claudeCommand, rotateAgentToken, setAgentEnabled } from "./agent.svelte";
  import { appearance, setSeasonal } from "./appearance.svelte";
  import { onDestroy } from "svelte";
  import { debugLogPath, pendingCalls } from "./debug";
  // Debug: calls still waiting (refreshed every second) and where the log file is.
  let pending = $state(pendingCalls());
  let clockNow = $state(Date.now());
  const debugTick = setInterval(() => { pending = pendingCalls(); clockNow = Date.now(); }, 1000);
  onDestroy(() => clearInterval(debugTick));
  let logPath = $state<string | null>(null);
  debugLogPath().then((p) => (logPath = p)).catch(() => {});
  const seasonList = seasons();

  let agentError = $state<string | null>(null);
  let showToken = $state(false);
  let copied = $state(false);

  async function toggleAgent(on: boolean) {
    agentError = null;
    try {
      await setAgentEnabled(on);
    } catch (err) {
      const t = String(err);
      agentError = t.startsWith("port_in_use") ? `Port ${t.split(":")[1]} is already in use by another program.` : t;
    }
  }

  async function copyCommand() {
    await navigator.clipboard.writeText(claudeCommand(agent.status));
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  const sharedKeys = $derived(Object.keys(shared.defs).sort());
  const ownerName = (id: string) => host.entries.find((e) => e.module.manifest.id === id)?.module.manifest.name ?? id;
  const currentValue = (k: string) => shared.values[k] ?? shared.defs[k].default;

</script>

<h1>Settings</h1>

{#each withAccess as started (started.pack.id)}
  <AccessSection {started} />
{/each}

{#if seasonList.length}
<section>
  <h2>Appearance</h2>
  <label class="muted">
    <input type="checkbox" checked={appearance.seasonal} onchange={(e) => setSeasonal(e.currentTarget.checked)} />
    Seasonal themes:{#each seasonList as w, i (w.theme)}{i ? ";" : ""} a {w.name} look while {w.name} runs ({w.running ? "on now" : "next"}: {new Date(w.start).toLocaleDateString(undefined, { month: "short", day: "numeric" })} – {new Date(w.end).toLocaleDateString(undefined, { month: "short", day: "numeric" })}){/each}
  </label>
</section>
{/if}

<section>
  <h2>Agent access</h2>
  <p class="muted">
    Lets an AI agent such as Claude Code ask this app questions, like "{setup.agent.example}". Agents can only use the tools listed below. They read the app's saved data and never see your keys.
    Only programs on this computer can connect, and they need the token.
  </p>
  <label class="toggle">
    <input type="checkbox" checked={agent.status.enabled} onchange={(e) => toggleAgent(e.currentTarget.checked)} />
    Allow agents to connect
  </label>
  {#if agentError}<p class="error">{agentError}</p>{/if}
  {#if agent.status.enabled}
    <p class="small">Connect Claude Code by running this once in a terminal:</p>
    <pre class="cmd">{showToken ? claudeCommand(agent.status) : claudeCommand({ ...agent.status, token: "••••••••" })}</pre>
    <div class="row">
      <button onclick={copyCommand}>{copied ? "Copied" : "Copy command"}</button>
      <button onclick={() => (showToken = !showToken)}>{showToken ? "Hide token" : "Show token"}</button>
      <button onclick={rotateAgentToken} title="Agents using the old token stop working">New token</button>
    </div>
    <p class="muted small">Tools offered: {agent.names.join(", ") || "none"}</p>
  {/if}
</section>

<section>
  <h2>Modules</h2>
  {#each host.entries as entry (entry.module.manifest.id)}
    {@const m = entry.module.manifest}
    {@const missing = missingScopes(entry)}
    {@const ctx = contextFor(entry)}
    {@const settingsPanel = moduleFor(entry).mountSettings}
    {@const from = host.origins[m.id]}
    <article class="card">
      <header>
        <Icon name={m.icon} />
        <div class="title">
          <strong>{m.name}</strong> <span class="muted">v{m.version}</span>
          {#if from?.pack || from?.extends}
            <span class="muted small">{[from.pack ? `${packName(from.pack)} pack` : "", from.extends ? `extends ${from.extends}` : ""].filter(Boolean).join(" · ")}</span>
          {/if}
          {#if m.description}<div class="muted small">{m.description}</div>{/if}
          {#if m.permissions?.length}
            <div class="small" class:warn={missing.length}>
              Needs permissions: {m.permissions.join(", ")}{missing.length ? ` (missing ${missing.join(", ")})` : ""}
            </div>
          {/if}
          {#if m.optionalPermissions?.length}
            {@const optMissing = m.optionalPermissions.filter((s) => !(accessOf(entry)?.status.scopes.includes(s) ?? true))}
            <div class="small muted">
              Optional permissions: {m.optionalPermissions.join(", ")}{optMissing.length ? ` (missing ${optMissing.join(", ")})` : ""}
            </div>
          {/if}
        </div>
        <label class="toggle">
          <input type="checkbox" checked={entry.enabled} onchange={(e) => setEnabled(entry, e.currentTarget.checked)} />
          Enabled
        </label>
        <label class="toggle">
          <input type="checkbox" checked={entry.notifications} disabled={!entry.enabled}
            onchange={(e) => setNotifications(entry, e.currentTarget.checked)} />
          Notifications
        </label>
      </header>
      {#if entry.enabled && entry.active && settingsPanel && ctx}
        <div class="panel"><ModuleView mountFn={settingsPanel} {ctx} /></div>
      {/if}
    </article>
  {/each}
  {#each host.rejected as r}
    <p class="error small">Skipped {r.path}: {r.reason}</p>
  {/each}
</section>

{#if sharedKeys.length}
  <section>
    <h2>Shared values</h2>
    <p class="muted small">Values one module owns that other modules can also read and change.</p>
    <table class="shared">
      <tbody>
        {#each sharedKeys as k (k)}
          {@const def = shared.defs[k]}
          {@const v = currentValue(k)}
          <tr>
            <td>
              <div>{def.label}</div>
              <div class="muted small">{ownerName(def.owner)}{def.description ? ` · ${def.description}` : ""}</div>
            </td>
            <td class="input">
              {#if typeof def.default === "boolean"}
                <input type="checkbox" checked={v as boolean} onchange={(e) => setShared(k, e.currentTarget.checked)} />
              {:else if typeof def.default === "number"}
                <input type="number" value={v} min={def.min} max={def.max} step={def.step ?? "any"}
                  onchange={(e) => { const n = Number(e.currentTarget.value); if (Number.isFinite(n)) setShared(k, n); }} />
              {:else}
                <input value={v} onchange={(e) => setShared(k, e.currentTarget.value)} />
              {/if}
              {#if def.unit}<span class="muted small">{def.unit}</span>{/if}
            </td>
            <td>
              {#if v !== def.default}<button class="link" onclick={() => resetShared(k)}>Reset to {def.default}</button>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>
{/if}

<section>
  <h2>Debug</h2>
  <p class="muted small">Slow or failed calls and errors are written to a log file{#if logPath}: <code>{logPath}</code>{/if}. Calls with no answer after 150 s are given up on.</p>
  {#if pending.length}
    <table>
      <thead><tr><th>Waiting for</th><th class="num">Seconds</th></tr></thead>
      <tbody>
        {#each pending as p (p.since + p.label)}
          <tr><td class="small">{p.label}</td><td class="num">{Math.round((clockNow - p.since) / 1000)}</td></tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="muted small">No calls waiting.</p>
  {/if}
</section>

<style>
  code { font-size: 12px; padding: 1px 6px; border-radius: 4px; background: var(--hover); border: 1px solid var(--line); }
  .cmd { background: var(--bg); border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; font-size: 12px; white-space: pre-wrap; word-break: break-all; }
  .shared { border-collapse: collapse; width: 100%; }
  .shared td { padding: 8px 6px; border-bottom: 1px solid var(--line); vertical-align: middle; }
  .shared .input { white-space: nowrap; }
  .shared input[type="number"] { width: 90px; }
  .link { background: none; border: 0; color: var(--accent); padding: 0; }
  section { margin-bottom: 32px; max-width: 720px; }
  .row { display: flex; gap: 8px; }
  .card { border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; margin-bottom: 10px; background: var(--panel); }
  .card header { display: flex; align-items: flex-start; gap: 12px; }
  .title { flex: 1; }
  .toggle { display: flex; align-items: center; gap: 6px; white-space: nowrap; color: var(--muted); }
  .panel { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
  .small { font-size: 12px; margin-top: 2px; }
  .warn { color: var(--warn); }
</style>
