<script lang="ts">
  import type { ModuleContext } from "@companion/sdk";
  import { OWN_PROVIDER, type Rate } from "./own";
  import { addWay, changed, deleteThing, moveWay, newThing, resolveMadeFrom, st } from "./store.svelte";

  let { ctx }: { ctx: ModuleContext } = $props();

  const PERS: Rate["per"][] = ["day", "week", "month"];
  const setRate = (holder: { rate?: Rate | null }, n: string, per?: Rate["per"]) => {
    const v = n === "" ? null : Number(n);
    holder.rate = v === null || !(v > 0) ? null : { n: v, per: per ?? holder.rate?.per ?? "week" };
    changed();
  };
</script>

<div class="toolbar money">
  <label class="small">Money <input class="unit" placeholder="€" bind:value={st.unit} oninput={changed} /></label>
  <label class="small">you have <input class="count" type="number" min="0" step="any" bind:value={st.money.have} oninput={changed} /></label>
  <label class="small">you put aside <input class="count" type="number" min="0" step="any" placeholder="—" value={st.money.rate?.n ?? ""}
    oninput={(e) => setRate(st.money, e.currentTarget.value, st.money.rate?.per ?? "month")} /></label>
  <select value={st.money.rate?.per ?? "month"} onchange={(e) => setRate(st.money, String(st.money.rate?.n ?? ""), e.currentTarget.value as Rate["per"])}>
    {#each PERS as per (per)}<option value={per}>a {per}</option>{/each}
  </select>
  <span class="info" data-tip="What you have and put aside time how long buying takes in a project's “Done in about N days”. Projects earlier in the list spend it first.">ⓘ</span>
  <span class="grow"></span>
  <button onclick={() => newThing("New thing")}>Add a thing</button>
</div>
{#if st.things.length}
  <table class="list things">
    <thead><tr><th>Thing</th><th class="num">Have</th><th>Ways, in your order
      <span class="info" data-tip="The first way switched on is used: buy it at a price, make it from other things (yours or another provider's, e.g. “2 Plank, 10 Nail”), or get it some other way, optionally at a steady rate.">ⓘ</span></th>
      <th>Tick off <span class="info" data-tip="Ticked off by hand in a project's To do: a checkbox, or a progress bar when a project needs several.">ⓘ</span></th>
      <th>Balance <span class="info" data-tip="Earned and spent over time (savings, hours), rather than goods you buy or make.">ⓘ</span></th><th></th></tr></thead>
    <tbody>
      {#each st.things as t (t.id)}
        <tr>
          <td><input bind:value={t.name} oninput={changed} /></td>
          <td class="num"><input class="count" type="number" min="0" bind:value={t.have} oninput={changed} /></td>
          <td class="ways">
            {#each t.ways as w, i (w.id)}
              <div class="way" class:off={!w.on}>
                <input type="checkbox" bind:checked={w.on} onchange={changed} aria-label="Use this way" />
                {#if w.kind === "buy"}
                  <span class="small">Buy at</span>
                  <input class="count" type="number" min="0" step="any" placeholder="price" value={w.price ?? ""}
                    oninput={(e) => { w.price = e.currentTarget.value === "" ? null : e.currentTarget.valueAsNumber; changed(); }} />
                {:else if w.kind === "make"}
                  <span class="small">Make from</span>
                  <input class="grow" placeholder="e.g. 2 Plank, 10 Nail" bind:value={w.madeFrom} oninput={() => { w.madeOf = undefined; changed(); }}
                    onchange={() => resolveMadeFrom(ctx, w)} />
                {:else}
                  <span class="small">Get</span>
                  <input class="grow" placeholder="how, e.g. ask Sam" bind:value={w.how} oninput={changed} />
                  <input class="count" type="number" min="0" step="any" placeholder="rate" value={w.rate?.n ?? ""}
                    oninput={(e) => setRate(w, e.currentTarget.value)} aria-label="How many over time" />
                  <select value={w.rate?.per ?? "week"} onchange={(e) => setRate(w, String(w.rate?.n ?? ""), e.currentTarget.value as Rate["per"])}>
                    {#each PERS as per (per)}<option value={per}>a {per}</option>{/each}
                  </select>
                {/if}
                <button class="link" onclick={() => moveWay(t, i, -1)} aria-label="Earlier">↑</button>
                <button class="link" onclick={() => moveWay(t, i, 1)} aria-label="Later">↓</button>
                <button class="link" onclick={() => { t.ways.splice(i, 1); changed(); }} aria-label="Remove">✕</button>
              </div>
              {#if w.kind === "make" && w.madeOf?.some((x) => x.provider !== OWN_PROVIDER)}
                <div class="small muted">{w.madeOf.filter((x) => x.provider !== OWN_PROVIDER).map((x) => `${x.name} (${st.names[x.provider] ?? x.provider})`).join(", ")}</div>
              {/if}
            {/each}
            <div class="small add-way">Add a way:
              <button class="link small" onclick={() => addWay(t, "buy")}>buy</button>
              <button class="link small" onclick={() => addWay(t, "make")}>make</button>
              <button class="link small" onclick={() => addWay(t, "get")}>get</button></div>
          </td>
          <td><input type="checkbox" bind:checked={t.tick} onchange={changed} /></td>
          <td><input type="checkbox" bind:checked={t.balance} onchange={changed} /></td>
          <td><button class="link" onclick={() => deleteThing(t.id)} aria-label="Delete">✕</button></td>
        </tr>
      {/each}
    </tbody>
  </table>
{:else}<p class="muted">None yet. Add one here, or type a new name when adding a part to a project.</p>{/if}


<style>
  input.count { width: 72px; text-align: right; }
  input.unit { width: 60px; margin-left: 6px; }
  table.list { max-width: 960px; }
  .things input:not([type="checkbox"]) { width: 100%; }
  .things input.count { width: 80px; }
  .ways { min-width: 420px; }
  .way { display: flex; align-items: center; gap: 6px; margin: 2px 0; }
  .way.off { opacity: 0.55; }
  .way .grow { flex: 1; }
  .add-way { margin-top: 2px; }
  .money { gap: 10px; flex-wrap: wrap; }
</style>
