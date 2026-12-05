<script lang="ts">
  import { onMount } from "svelte";
  import type { ModuleContext, ThingHit } from "@companion/sdk";
  import ThingTree from "./ThingTree.svelte";
  import {
    addPart, changed, createThing, currentProject, deleteProject, found, moveProject, newProject, replan, runAction, search, st, tick,
    type Section,
  } from "./store.svelte";

  let { ctx }: { ctx: ModuleContext } = $props();

  type Tab = "parts" | "overview" | "todo" | "shopping" | "steps";
  let tab = $state<Tab>("parts");
  onMount(async () => {
    tab = (await ctx.storage.get<Tab>("tab")) ?? "parts";
    void replan(ctx);
  });
  const setTab = (t: Tab) => { tab = t; void ctx.storage.set("tab", t); };

  const project = $derived(currentProject());
  const sections = $derived<Section[]>(project ? st.results?.byKey[project.key] ?? [] : []);
  const amount = (n: number) => (Number.isInteger(n) ? n : Math.round(n * 10) / 10).toLocaleString("en-US");
  const when = (t: number) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  /** A part's node in the plan (have / need), by provider and thing. */
  const nodeOf = (provider: string, kind: string, id: number) =>
    sections.find((s) => s.provider === provider)?.plan.root.children.find((c) => c.kind === kind && c.id === id);
  const partsDone = $derived(project ? project.parts.filter((x) => nodeOf(x.provider, x.kind, x.id)?.done).length : 0);
  const costs = $derived(sections.filter((s) => s.plan.cost > 0).map((s) => `${s.plan.costText}${sections.length > 1 ? ` (${s.name})` : ""}`));

  // ---- adding parts ----
  let q = $state("");
  let count = $state(1);
  let hits = $state<(ThingHit & { provider: string; from: string })[]>([]);
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  const onSearch = () => {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => { hits = await search(ctx, q); }, 250);
  };
  const pick = (h: { provider: string; kind: string; id: number; name: string; icon: string }) => {
    if (!project) return;
    addPart(project, h, Math.max(1, count || 1));
    q = ""; hits = [];
  };
  /** A new thing by the name searched for, made by the provider that offered it (your things). */
  const addNew = async (provider = found.creates[0]?.provider) => {
    if (!project || !q.trim() || !provider) return;
    const h = await createThing(ctx, provider, q.trim());
    if (h) pick(h);
  };

  let confirmDelete = $state(false);

  /** Ticks a To do line off (or back) with its provider. */
  const tickOff = (s: Section, line: { kind: string; id: number; short: number; have: number }, done: boolean) => void tick(ctx, s.provider, line, done);
</script>

<div class="toolbar">
  <span class="grow"></span>
  <span class="small muted">{#if st.busy}Planning…{:else if st.results}Planned {when(st.results.at)}{/if}</span>
  <button onclick={() => replan(ctx)} disabled={st.busy}>Refresh</button>
</div>
{#each st.results?.errors ?? [] as e (e)}<p class="error small">{e}</p>{/each}

<div class="toolbar">
  <select value={st.current} onchange={(e) => { st.current = e.currentTarget.value; confirmDelete = false; changed(); }}>
    {#each st.projects as p (p.key)}<option value={p.key}>{p.icon} {p.name}</option>{/each}
    {#if !st.projects.length}<option value="">No projects yet</option>{/if}
  </select>
  <button class="primary" onclick={newProject}>New project</button>
  {#if project}
    <button onclick={() => moveProject(project.key, -1)} aria-label="Earlier" data-tip="Earlier: takes what you have first">↑</button>
    <button onclick={() => moveProject(project.key, 1)} aria-label="Later" data-tip="Later">↓</button>
  {/if}
</div>

{#if project}
  <div class="card head" style:border-left-color={project.colour}>
    <div class="toolbar">
      <input class="emoji" maxlength="4" bind:value={project.icon} oninput={changed} aria-label="Icon" />
      <input class="grow name" bind:value={project.name} oninput={changed} aria-label="Name" />
      <input type="color" bind:value={project.colour} oninput={changed} aria-label="Colour" />
      {#if confirmDelete}
        <button class="bad" onclick={() => { deleteProject(project.key); confirmDelete = false; }}>Delete it</button>
        <button onclick={() => (confirmDelete = false)}>Keep</button>
      {:else}<button onclick={() => (confirmDelete = true)}>Delete</button>{/if}
    </div>
    <p class="small muted">
      {partsDone} of {project.parts.length} parts done{#if costs.length} · left to buy: {costs.join(" + ")}{/if}
      {#if sections.some((s) => s.plan.unpriced)} · some things have no price{/if}
    </p>
    {#each sections.filter((s) => s.plan.eta) as s (s.provider)}
      <p class="small">{s.plan.eta!.text}{#if s.plan.eta!.tip} <span class="info" data-tip={s.plan.eta!.tip}>ⓘ</span>{/if}</p>
    {/each}
  </div>

  <div class="tabs" role="tablist">
    {#each [["parts", "Parts"], ["overview", "Overview"], ["todo", "To do"], ["shopping", "Shopping list"], ["steps", "Steps"]] as [k, label] (k)}
      <button class:on={tab === k} onclick={() => setTab(k as Tab)}>{label}</button>
    {/each}
  </div>

  {#if tab === "parts"}
    <div class="toolbar add">
      <input class="grow" type="search" placeholder="Add a part: search your things and others" bind:value={q} oninput={onSearch}
        onkeydown={(e) => e.key === "Enter" && !hits.length && void addNew()} />
      <label class="small">Count <input class="count" type="number" min="1" step="1" bind:value={count} /></label>
    </div>
    {#if q.trim()}
      <table class="list hits">
        <tbody>
          {#each hits as h (h.provider + h.kind + h.id)}
            <tr class="pick" onclick={() => pick(h)}>
              <td class="icon">{#if h.icon}<img class="item-icon" src={h.icon} alt="" width="20" height="20" />{/if}</td>
              <td>{h.name}<span class="small muted"> · {h.from}{h.balance ? " · balance" : ""}</span></td>
              <td class="num small muted">have {amount(h.have)}</td>
            </tr>
          {/each}
          {#each found.actions as a (a.provider + a.id)}
            <tr><td class="icon"></td><td colspan="2">
              <button onclick={async () => { await runAction(ctx, a); hits = await search(ctx, q); }} disabled={!!found.running}>{found.running === a.provider + a.id ? "Working…" : a.text}</button>
              {#if a.tip}<span class="info" data-tip={a.tip}>ⓘ</span>{/if}</td></tr>
          {/each}
          {#each found.creates as c (c.provider)}
            <tr class="pick" onclick={() => addNew(c.provider)}><td class="icon">+</td><td>{c.text}</td><td></td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    {#if project.parts.length}
      <table class="list">
        <thead><tr><th></th><th>Part</th><th>From</th><th class="num">Have</th><th class="num">Need</th><th></th></tr></thead>
        <tbody>
          {#each project.parts as x, i (x.provider + x.kind + x.id)}
            {@const n = nodeOf(x.provider, x.kind, x.id)}
            <tr>
              <td class="icon">{#if x.icon}<img class="item-icon" src={x.icon} alt="" width="20" height="20" />{/if}</td>
              <td class:good={n?.done}>{x.name}</td>
              <td class="small muted">{st.results?.names[x.provider] ?? `${x.provider} (not available)`}</td>
              <td class="num">{n ? amount(n.have) : "—"}</td>
              <td class="num"><input class="count" type="number" min="1" step="1" bind:value={x.count} oninput={changed} /></td>
              <td><button class="link" onclick={() => { project.parts.splice(i, 1); changed(); }} aria-label="Remove">✕</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else}<p class="muted">No parts yet: search above to add what this project needs.</p>{/if}

  {:else if tab === "overview"}
    {#each sections as s (s.provider)}
      {#if sections.length > 1}<h2>{s.name}</h2>{/if}
      <div class="tree">{#each s.plan.root.children as c, i (i)}<ThingTree node={c} />{/each}</div>
    {:else}<p class="muted">Nothing planned yet.</p>{/each}

  {:else if tab === "todo"}
    {@const any = sections.some((s) => s.plan.tasks.some((t) => t.short > 0) || s.plan.balances.some((b) => b.short > 0))}
    {#each sections as s (s.provider)}
      {@const tasks = s.plan.tasks.filter((t) => t.short > 0)}
      {@const bal = s.plan.balances.filter((b) => b.short > 0)}
      {#if tasks.length || bal.length}
        {#if sections.length > 1}<h2>{s.name}</h2>{/if}
        <table class="list">
          <tbody>
            {#each bal as b (b.kind + b.id)}
              <tr><td class="icon">{#if b.icon}<img class="item-icon" src={b.icon} alt="" width="20" height="20" />{/if}</td>
                <td>{b.name}<div class="small muted">to earn</div></td><td class="num">{amount(b.short)}</td></tr>
            {/each}
            {#each tasks as t (t.kind + t.id)}
              <tr><td class="icon">{#if t.tick}
                    {#if t.need <= 1}<input type="checkbox" checked={false} onchange={() => tickOff(s, t, true)} aria-label="Done" />{/if}
                  {:else if t.icon}<img class="item-icon" src={t.icon} alt="" width="20" height="20" />{/if}</td>
                <td>{t.name}<div class="small muted">{t.how}</div>
                  {#if t.tick && t.need > 1}
                    <div class="progress"><progress value={t.have} max={t.need}></progress>
                      <button class="link small" onclick={() => tickOff(s, { ...t, short: 1, have: 0 }, true)}>+1</button>
                      <button class="link small" onclick={() => tickOff(s, t, true)}>all done</button></div>
                  {/if}</td>
                <td class="num">{t.tick && t.need > 1 ? `${amount(t.have)} / ${amount(t.need)}` : amount(t.short)}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    {/each}
    {#if !any}<p class="muted">Nothing to do besides buying and making.</p>{/if}
    {@const ticked = sections.flatMap((s) => s.plan.root.children.filter((c) => c.done && c.tick).map((c) => ({ s, c })))}
    {#if ticked.length}
      <p class="small muted">Done: {#each ticked as { s, c }, i (s.provider + c.kind + c.id)}{i ? ", " : ""}{c.name}
        <button class="link small" onclick={() => tickOff(s, c, false)}>undo</button>{/each}</p>
    {/if}

  {:else if tab === "shopping"}
    {@const any = sections.some((s) => s.plan.buy.some((b) => b.short > 0))}
    {#each sections as s (s.provider)}
      {@const buy = s.plan.buy.filter((b) => b.short > 0)}
      {#if buy.length}
        {#if sections.length > 1}<h2>{s.name}</h2>{/if}
        <table class="list">
          <thead><tr><th></th><th>Buy</th><th class="num">How many</th><th class="num">Each</th></tr></thead>
          <tbody>
            {#each buy as b (b.kind + b.id)}
              <tr><td class="icon">{#if b.icon}<img class="item-icon" src={b.icon} alt="" width="20" height="20" />{/if}</td>
                <td>{b.name}</td><td class="num">{amount(b.short)}</td><td class="num">{b.each ? b.eachText : "no price"}</td></tr>
            {/each}
          </tbody>
        </table>
        <p class="small">In all: <b>{s.plan.costText}</b></p>
      {/if}
    {/each}
    {#if !any}<p class="muted">Nothing to buy.</p>{/if}

  {:else if tab === "steps"}
    {@const any = sections.some((s) => s.plan.steps.length)}
    {#each sections as s (s.provider)}
      {#if s.plan.steps.length}
        {#if sections.length > 1}<h2>{s.name}</h2>{/if}
        <table class="list">
          <thead><tr><th></th><th>Make</th><th class="num">How many</th><th>From</th></tr></thead>
          <tbody>
            {#each s.plan.steps as x (x.kind + x.id)}
              <tr><td class="icon">{#if x.icon}<img class="item-icon" src={x.icon} alt="" width="20" height="20" />{/if}</td>
                <td class:good={x.ready}>{x.name}<div class="small muted">{x.via}{x.ready ? " · ready" : ""}</div></td>
                <td class="num">{amount(x.short)}</td>
                <td class="small">{x.ingredients.map((g) => `${amount(g.need)} ${g.name}`).join(", ")}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    {/each}
    {#if !any}<p class="muted">Nothing to make.</p>{/if}
  {/if}
{:else}<p class="muted">Make a project: something you're working towards, with the things it takes.</p>{/if}

<style>
  .head { border-left: 4px solid var(--line); margin: 8px 0; max-width: 860px; }
  .head p { margin: 6px 0 0; }
  input.emoji { width: 52px; text-align: center; font-size: 18px; }
  input.name { font-size: 16px; }
  input.count { width: 72px; text-align: right; }
  table.list { max-width: 860px; }
  .icon { width: 28px; }
  .hits { margin-bottom: 12px; }
  tr.pick { cursor: pointer; }
  tr.pick:hover { background: var(--hover); }
  .tree { max-width: 860px; }
  h2 { font-size: 15px; margin: 16px 0 6px; }
  .progress { display: flex; align-items: center; gap: 8px; }
  .progress progress { width: 160px; }
</style>
