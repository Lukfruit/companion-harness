// Projects: what you're working towards, made of things. Every thing is some module's (your own
// things are the "Your things" module's; a game's items are its pack's): they plan them, through
// their `things` service. This module knows nothing about any game. See docs/projects.md.

import {
  parseForeign, THINGS_SERVICE, type Json, type ModuleContext, type ThingHit, type ThingNode,
  type ThingsAbout, type ThingsPlan, type ThingsPlans, type ThingsSearch,
} from "@companion/sdk";

export interface Part { provider: string; kind: string; id: number; name: string; icon: string; count: number }
export interface Project { key: string; name: string; icon: string; colour: string; parts: Part[] }
/** One provider's share of a project's plan. */
export interface Section { provider: string; name: string; plan: ThingsPlan }
export interface Results { at: number; byKey: Record<string, Section[]>; names: Record<string, string>; errors: string[] }

export const st = $state({
  projects: [] as Project[],
  results: null as Results | null,
  current: "",
  busy: false,
});

let ctxRef: ModuleContext | null = null;

/** Your things before they moved to the "Your things" module (handed over once, then deleted). */
let legacy: { things: Json; unit: Json; money: Json } | null = null;

export async function load(ctx: ModuleContext) {
  ctxRef = ctx;
  st.projects = (await ctx.storage.get<Project[]>("projects")) ?? [];
  st.results = await ctx.storage.get<Results>("results");
  st.current = (await ctx.storage.get<string>("current")) ?? st.projects[0]?.key ?? "";
  // Your things used to be planned here (provider "projects"); they're the "things" module's now.
  const things = await ctx.storage.get<Json>("things");
  if (things !== null) {
    legacy = { things, unit: (await ctx.storage.get<Json>("unit")) ?? "", money: (await ctx.storage.get<Json>("money")) ?? { have: 0, rate: null } };
    let moved = false;
    for (const p of st.projects) for (const x of p.parts) if (x.provider === "projects") { x.provider = "things"; moved = true; }
    if (moved) await ctx.storage.set("projects", plain(st.projects));
  }
  await ctx.services.provide("handover", async () => {
    const out = legacy;
    if (legacy) {
      legacy = null;
      for (const k of ["things", "unit", "money"]) await ctx.storage.delete(k);
    }
    return out;
  });
  if (legacy) await ctx.events.emit("handover", null);
}

const plain = (v: unknown): Json => JSON.parse(JSON.stringify(v));

let saveTimer: ReturnType<typeof setTimeout> | undefined;
/** Saves everything you edit, and plans again (debounced, so typing doesn't plan every key). */
export function changed() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const ctx = ctxRef;
    if (!ctx) return;
    await ctx.storage.set("projects", plain(st.projects));
    await ctx.storage.set("current", st.current);
    await replan(ctx);
  }, 400);
}

const subscribed = new Set<string>();
let replanTimer: ReturnType<typeof setTimeout> | undefined;
/** Providers say when their things change (`<id>:things`): plan again then. */
async function follow(ctx: ModuleContext, ids: string[]) {
  for (const id of ids) {
    if (subscribed.has(id)) continue;
    subscribed.add(id);
    await ctx.events.on(`${id}:${THINGS_SERVICE}`, () => {
      if (replanTimer) clearTimeout(replanTimer);
      replanTimer = setTimeout(() => void replan(ctx), 500);
    });
  }
}

const providersOf = async (ctx: ModuleContext) => (await ctx.services.find(THINGS_SERVICE)).filter((id) => id !== ctx.manifest.id);

type Extra = Record<string, Record<string, { kind: string; id: number; count: number; name: string }[]>>;
const leaves = (n: ThingNode): ThingNode[] => (n.children.length ? n.children.flatMap(leaves) : [n]);

let seq = 0;
/**
 * Plans every project: each provider plans its parts. A provider's thing made from another's (one
 * of your things from a game item) leaves a need for that provider: it's asked again with it, until
 * nothing new is needed. Stored.
 */
export async function replan(ctx: ModuleContext) {
  const my = ++seq;
  st.busy = true;
  const names: Record<string, string> = {};
  const errors: string[] = [];
  try {
    const ids = await providersOf(ctx);
    void follow(ctx, ids);
    for (const id of ids) {
      const about = await ctx.services.call<ThingsAbout | null>(id, THINGS_SERVICE, { op: "about" }).catch(() => null);
      names[id] = about?.name ?? id;
    }
    const plans: Record<string, ThingsPlan[]> = {};
    const failed = new Map<string, string>();
    const ask = async (id: string, extra: Extra) => {
      try {
        const projects = st.projects
          .map((p) => {
            const parts = p.parts.filter((x) => x.provider === id).map(({ kind, id, count, name }) => ({ kind, id, count, name }));
            for (const e of extra[id]?.[p.key] ?? []) {
              const same = parts.find((x) => x.kind === e.kind && x.id === e.id);
              if (same) same.count += e.count; else parts.push({ ...e });
            }
            return { key: p.key, name: p.name, parts };
          })
          .filter((p) => p.parts.length);
        // Asked even with none: the provider then forgets the parts it planned last time.
        const ans = await ctx.services.call<ThingsPlans | null>(id, THINGS_SERVICE, { op: "plan", projects, providers: names });
        plans[id] = ans?.plans ?? [];
        failed.delete(id);
      } catch (e) {
        plans[id] = [];
        failed.set(id, `${names[id] ?? id}: ${String(e)}`);
      }
    };
    // What each provider's plans need from the others.
    const needs = (): Extra => {
      const out: Extra = {};
      for (const [from, list] of Object.entries(plans)) {
        for (const plan of list) {
          for (const n of leaves(plan.root)) {
            const f = parseForeign(n.kind);
            if (!f || f.provider === from || n.short <= 0) continue;
            const l = ((out[f.provider] ??= {})[plan.key] ??= []);
            const same = l.find((x) => x.kind === f.kind && x.id === n.id);
            if (same) same.count += n.short; else l.push({ kind: f.kind, id: n.id, count: n.short, name: n.name });
          }
        }
      }
      return out;
    };
    let extra: Extra = {};
    let queue = ids;
    for (let round = 0; queue.length && round < 4; round++) {
      for (const id of queue) await ask(id, extra);
      const next = needs();
      queue = ids.filter((id) => JSON.stringify(next[id] ?? {}) !== JSON.stringify(extra[id] ?? {}));
      extra = next;
    }
    errors.push(...failed.values());
    const byKey: Record<string, Section[]> = {};
    for (const id of ids) {
      for (const plan of plans[id] ?? []) {
        // Another provider's things are that provider's to plan: not a task here.
        plan.tasks = plan.tasks.filter((t) => !parseForeign(t.kind));
        (byKey[plan.key] ??= []).push({ provider: id, name: names[id], plan });
      }
    }
    // Parts' names follow their provider's (you renamed one of your things, say).
    let renamed = false;
    for (const p of st.projects) {
      for (const x of p.parts) {
        const n = byKey[p.key]?.find((s) => s.provider === x.provider)?.plan.root.children.find((c) => c.kind === x.kind && c.id === x.id);
        if (n && n.name && n.name !== x.name) { x.name = n.name; renamed = true; }
      }
    }
    if (my !== seq) return;
    st.results = { at: Date.now(), byKey, names, errors };
    await ctx.storage.set("results", plain(st.results));
    if (renamed) await ctx.storage.set("projects", plain(st.projects));
  } finally {
    if (my === seq) st.busy = false;
  }
}

/** Things matching a search, by provider. */
export type Hit = ThingHit & { provider: string; from: string };
export type SearchAction = { provider: string; id: string; text: string; tip?: string };
/** Last search's offers: a provider's button to find more, and to make a new thing by that name. */
export const found = $state({ actions: [] as SearchAction[], creates: [] as { provider: string; text: string }[], running: "" });

export async function search(ctx: ModuleContext, q: string): Promise<Hit[]> {
  found.actions = [];
  found.creates = [];
  if (!q.trim()) return [];
  const out: Hit[] = [];
  const answers: { id: string; ans: ThingsSearch | null }[] = [];
  for (const id of await providersOf(ctx)) {
    answers.push({ id, ans: await ctx.services.call<ThingsSearch | null>(id, THINGS_SERVICE, { op: "search", q, limit: 15 }).catch(() => null) });
  }
  // Providers you add things to (your own) first.
  answers.sort((a, b) => Number(!a.ans?.create) - Number(!b.ans?.create));
  for (const { id, ans } of answers) {
    const from = st.results?.names[id] ?? id;
    for (const h of ans?.hits ?? []) out.push({ ...h, provider: id, from });
    if (ans?.action) found.actions.push({ provider: id, ...ans.action });
    if (ans?.create) found.creates.push({ provider: id, text: ans.create });
  }
  return out;
}

/** Runs a provider's action (e.g. downloading more names). */
export async function runAction(ctx: ModuleContext, a: SearchAction) {
  found.running = a.provider + a.id;
  try {
    await ctx.services.call(a.provider, THINGS_SERVICE, { op: "action", id: a.id });
  } finally {
    found.running = "";
  }
}

/** Asks a provider to make a new thing by this name (a search offered it). */
export async function createThing(ctx: ModuleContext, provider: string, name: string): Promise<Hit | null> {
  const h = await ctx.services.call<ThingHit | null>(provider, THINGS_SERVICE, { op: "create", name }).catch(() => null);
  return h ? { ...h, provider, from: st.results?.names[provider] ?? provider } : null;
}

/** Ticks off a line in the To do (its provider counts it). */
export async function tick(ctx: ModuleContext, provider: string, line: { kind: string; id: number; short: number; have: number }, done: boolean) {
  await ctx.services.call(provider, THINGS_SERVICE, { op: "tick", kind: line.kind, id: line.id, done, short: line.short, have: line.have }).catch(() => null);
}

// ---- edits ----

export const currentProject = () => st.projects.find((p) => p.key === st.current) ?? null;

const COLOURS = ["#6aa9ff", "#e0a64a", "#7cc47a", "#d07ad0", "#e07070", "#5fc9c0"];

export function newProject() {
  const key = `p${Date.now().toString(36)}`;
  st.projects.push({ key, name: "New project", icon: "🎯", colour: COLOURS[st.projects.length % COLOURS.length], parts: [] });
  st.current = key;
  changed();
}

export function deleteProject(key: string) {
  st.projects = st.projects.filter((p) => p.key !== key);
  if (st.current === key) st.current = st.projects[0]?.key ?? "";
  changed();
}

/** Moves a project up or down: earlier projects take what you have first. */
export function moveProject(key: string, by: -1 | 1) {
  const i = st.projects.findIndex((p) => p.key === key), j = i + by;
  if (i < 0 || j < 0 || j >= st.projects.length) return;
  [st.projects[i], st.projects[j]] = [st.projects[j], st.projects[i]];
  changed();
}

export function addPart(p: Project, hit: { provider: string; kind: string; id: number; name: string; icon: string }, count = 1) {
  const same = p.parts.find((x) => x.provider === hit.provider && x.kind === hit.kind && x.id === hit.id);
  if (same) same.count += count;
  else p.parts.push({ provider: hit.provider, kind: hit.kind, id: hit.id, name: hit.name, icon: hit.icon, count });
  changed();
}
