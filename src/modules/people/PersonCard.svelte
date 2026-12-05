<script lang="ts">
  // One person's ledger: what you owe them (or they owe you), a line to add what someone paid, and the entries.
  import { addEntry, deleteEntry, deletePerson, money, owed, type Person } from "./store.svelte";

  let { p }: { p: Person } = $props();

  let amount = $state<number | null>(null);
  let note = $state("");
  let at = $state(new Date().toISOString().slice(0, 10));

  const n = $derived(owed(p));
  const add = (theyPaid: boolean) => {
    if (!amount || !(amount > 0)) return;
    addEntry(p, amount, theyPaid, note, at);
    amount = null; note = "";
  };
</script>

<div class="card person">
  <div class="toolbar">
    <strong class="grow" class:bad={n > 0} class:good={n < 0}>
      {n > 0 ? `You owe ${p.name} ${money(n)}` : n < 0 ? `${p.name} owes you ${money(n)}` : `You're even with ${p.name}`}
    </strong>
    <button class="link" onclick={() => deletePerson(p.id)} aria-label="Delete">✕</button>
  </div>
  <div class="toolbar entry">
    <input class="count" type="number" min="0" step="any" placeholder="amount" bind:value={amount} />
    <input class="grow" placeholder="what for, e.g. groceries" bind:value={note} />
    <input type="date" bind:value={at} />
    <button onclick={() => add(true)} disabled={!amount}>{p.name} paid</button>
    <button onclick={() => add(false)} disabled={!amount}>I paid</button>
  </div>
  {#if p.entries.length}
    <table class="list">
      <tbody>
        {#each p.entries as e (e.id)}
          <tr>
            <td class="small muted">{e.at}</td>
            <td>{e.note || "—"}<span class="small muted"> · {e.amount > 0 ? `${p.name} paid` : "I paid"}</span></td>
            <td class="num" class:bad={e.amount > 0} class:good={e.amount < 0}>{e.amount > 0 ? "+" : "−"}{money(e.amount)}</td>
            <td><button class="link" onclick={() => deleteEntry(p, e.id)} aria-label="Delete">✕</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  .person { max-width: 760px; margin-bottom: 12px; }
  .entry { flex-wrap: wrap; gap: 8px; }
  .entry .grow { flex: 1; min-width: 160px; }
  input.count { width: 90px; text-align: right; }
</style>
