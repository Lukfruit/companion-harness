<script lang="ts">
  // One pack's key in Settings (e.g. the GW2 API key): how to get it, which module needs which
  // scope, and the key itself. Texts come from the pack's `access`.
  import { openUrl } from "@tauri-apps/plugin-opener";
  import { host } from "./host.svelte";
  import { access, refreshAccess, type Started } from "./packs.svelte";

  let { started }: { started: Started } = $props();
  const a = $derived(started.parts.access!);
  const id = $derived(started.pack.id);
  const status = $derived(access[id] ?? { hasKey: false, scopes: [] });

  // Which scopes this pack's enabled modules ask for, and who asks.
  const needs = $derived.by(() => {
    const rows = host.entries
      .filter((e) => e.enabled && host.origins[e.module.manifest.id]?.pack === id)
      .map((e) => ({
        name: e.module.manifest.name,
        required: e.module.manifest.permissions ?? [],
        optional: e.module.manifest.optionalPermissions ?? [],
      }))
      .filter((r) => r.required.length || r.optional.length);
    const all = [...new Set(rows.flatMap((r) => [...r.required, ...r.optional]))].sort();
    return { rows, all };
  });
  const has = (s: string) => status.scopes.includes(s);

  let keyInput = $state("");
  let saving = $state(false);
  let keyError = $state<string | null>(null);

  async function saveKey() {
    saving = true;
    keyError = null;
    try {
      access[id] = await a.save(keyInput);
      keyInput = "";
    } catch (err) {
      keyError = err instanceof Error ? err.message : String(err);
    } finally {
      saving = false;
    }
  }

  async function removeKey() {
    await a.clear();
    await refreshAccess();
  }
</script>

<section>
  <h2>{a.title}</h2>
  <p class="muted">
    {a.intro} It is stored {import.meta.env.DEV
      ? "in a file in the app's data folder that only your user can read (development build)"
      : "in your system keychain"} and is never shown to modules or agents.
  </p>
  <p>
    <button class="linkbtn" onclick={() => openUrl(a.page.url)}>{a.page.text}</button>
  </p>
  {#if needs.all.length}
    <p class="small">
      Tick these permissions when you create the key:
      {#each needs.all as scope, i (scope)}
        <code class:ok={status.hasKey && has(scope)}>{scope}</code>{i < needs.all.length - 1 ? " " : ""}
      {/each}
    </p>
    <details class="small">
      <summary class="muted">Which module needs which permission</summary>
      <table class="perm">
        <tbody>
          {#each needs.rows as r (r.name)}
            <tr>
              <td>{r.name}</td>
              <td>
                {#each r.required as scope (scope)}<code class:ok={has(scope)} class:missing={status.hasKey && !has(scope)}>{scope}</code> {/each}
                {#if r.optional.length}
                  <span class="muted">optional:</span>
                  {#each r.optional as scope (scope)}<code class:ok={has(scope)}>{scope}</code> {/each}
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="muted">
        Required permissions are needed to open that module's tab. Optional ones turn on extra features.
        Green = your current key has it.
      </p>
    </details>
  {/if}
  {#if status.hasKey}
    <p>Key saved. Permissions: <strong>{status.scopes.join(", ") || "unknown"}</strong></p>
  {/if}
  <form class="row" onsubmit={(e) => { e.preventDefault(); saveKey(); }}>
    <input type="password" placeholder={status.hasKey ? "Paste a new key to replace it" : "Paste your key"}
      bind:value={keyInput} autocomplete="off" spellcheck="false" />
    <button class="primary" disabled={saving || !keyInput.trim()}>{saving ? "Checking…" : "Save"}</button>
    {#if status.hasKey}<button type="button" onclick={removeKey}>Remove</button>{/if}
  </form>
  {#if keyError}<p class="error">{keyError}</p>{/if}
</section>

<style>
  .linkbtn { background: none; border: 0; padding: 0; color: var(--accent); text-decoration: underline; }
  code { font-size: 12px; padding: 1px 6px; border-radius: 4px; background: var(--hover); border: 1px solid var(--line); }
  code.ok { border-color: var(--good); color: var(--good); }
  code.missing { border-color: var(--bad); color: var(--bad); }
  details { margin: 6px 0 12px; }
  summary { cursor: pointer; }
  .perm { border-collapse: collapse; margin-top: 8px; }
  .perm td { padding: 4px 10px 4px 0; vertical-align: top; }
  section { margin-bottom: 32px; max-width: 720px; }
  .row { display: flex; gap: 8px; }
  .row input { flex: 1; }
  .small { font-size: 12px; margin-top: 2px; }
</style>
