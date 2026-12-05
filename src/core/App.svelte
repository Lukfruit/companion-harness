<script lang="ts">
  import { onMount } from "svelte";
  import { accessOf, contextFor, host, missingScopes, moduleFor, openTab, startHost } from "./host.svelte";
  import { brand } from "./packs.svelte";
  import Icon from "./Icon.svelte";
  import ModuleView from "./ModuleView.svelte";
  import Settings from "./Settings.svelte";
  import Ticker from "./Ticker.svelte";
  import { appearance, startAppearance } from "./appearance.svelte";

  let startError = $state<string | null>(null);
  onMount(() => {
    startHost().catch((err) => (startError = String(err)));
    void startAppearance();
  });

  const enabled = $derived(host.entries.filter((e) => e.enabled));
  const current = $derived(enabled.find((e) => e.module.manifest.id === host.tab) ?? null);
</script>

<div class="shell">
  <Ticker />
  <nav aria-label="Modules">
    <div class="brand">{brand}{#if appearance.badge} <span title={appearance.badge.title}>{appearance.badge.text}</span>{/if}</div>
    {#each enabled as entry (entry.module.manifest.id)}
      <button class:on={host.tab === entry.module.manifest.id} onclick={() => openTab(entry.module.manifest.id)}>
        <Icon name={entry.module.manifest.icon} />
        <span>{entry.module.manifest.name}</span>
      </button>
    {/each}
    <div class="spacer"></div>
    <button class:on={host.tab === "settings"} onclick={() => openTab("settings")}>
      <Icon name="settings" />
      <span>Settings</span>
    </button>
  </nav>

  <main>
    {#if startError}
      <p class="error">The app could not start: {startError}</p>
    {:else if !host.ready}
      <p class="muted">Loading…</p>
    {:else if host.tab === "settings" || !current}
      <Settings />
    {:else}
      {@const missing = missingScopes(current)}
      {@const acc = accessOf(current)}
      {@const ctx = contextFor(current)}
      {#if missing.length}
        <div class="notice">
          <h2>{current.module.manifest.name} needs more access</h2>
          {#if !acc?.status.hasKey}
            <p>{acc?.access.noKey}</p>
          {:else}
            <p>Your {acc.access.title} is missing: <strong>{missing.join(", ")}</strong>. Create a key with these permissions and paste it in Settings.</p>
          {/if}
          <button class="primary" onclick={() => openTab("settings")}>Open Settings</button>
        </div>
      {:else if current.error}
        <p class="error">{current.module.manifest.name} failed to start: {current.error}</p>
      {:else if ctx}
        <ModuleView mountFn={moduleFor(current).mount} {ctx} />
      {/if}
    {/if}
  </main>
</div>

<style>
  .shell { display: grid; grid-template-columns: 200px 1fr; grid-template-rows: auto 1fr; height: 100vh; }
  /* Without messages there is no bar: nav and main fill the first row. */
  .shell > nav, .shell > main { grid-row: -2; min-height: 0; }
  nav { display: flex; flex-direction: column; gap: 2px; padding: 12px 8px; background: var(--panel); border-right: 1px solid var(--line); }
  .brand { font-weight: 600; padding: 4px 10px 14px; color: var(--accent); letter-spacing: 0.02em; }
  nav button { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0; border-radius: 8px; background: none; color: var(--muted); text-align: left; cursor: pointer; font: inherit; }
  nav button:hover { background: var(--hover); color: var(--text); }
  nav button.on { background: var(--hover); color: var(--text); }
  .spacer { flex: 1; }
  main { overflow: auto; padding: 24px 28px; }
  .notice { max-width: 520px; }
</style>
