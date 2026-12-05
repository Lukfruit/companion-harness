// Your things: what you have, how you get more, and your money. Offered to Projects as a things
// provider (index.ts); this module knows nothing about any game. See docs/projects.md.

import { THINGS_SERVICE, type Json, type ModuleContext, type ThingHit, type ThingsSearch } from "@companion/sdk";
import { migrate, OWN_KIND, OWN_PROVIDER, parseMadeFrom, type Ingredient, type Money, type OwnThing, type OwnWay } from "./own";


export const st = $state({
  things: [] as OwnThing[],
  /** Your money's unit for your things' prices ("€", "$"). */
  unit: "",
  /** What you have and put aside, for "done in N days" of what you buy. */
  money: { have: 0, rate: null } as Money,
  /** Other providers' names by id (for things made from theirs). */
  names: {} as Record<string, string>,
});

let ctxRef: ModuleContext | null = null;

/** What Projects kept before this module existed (its handover service), or null. */
type Handover = { things: OwnThing[]; unit: string; money: Money } | null;

export async function load(ctx: ModuleContext) {
  ctxRef = ctx;
  const saved = await ctx.storage.get<OwnThing[]>("things");
  st.things = (saved ?? []).map(migrate);
  st.unit = (await ctx.storage.get<string>("unit")) ?? "";
  st.money = (await ctx.storage.get<Money>("money")) ?? { have: 0, rate: null };
  if (saved === null) await takeOver(ctx);
  // People (who you owe) were kept here at first; they're the People module's now.
  let people = await ctx.storage.get<Json>("people");
  await ctx.services.provide("handover-people", async () => {
    const out = people === null ? null : { people, unit: st.unit };
    if (people !== null) { people = null; await ctx.storage.delete("people"); }
    return out;
  });
  if (people !== null) await ctx.events.emit("handover-people", null);
}

/** Your things used to live in Projects: take them over once (Projects may start after this module). */
async function takeOver(ctx: ModuleContext) {
  const take = async () => {
    const h = await ctx.services.call<Handover>("projects", "handover").catch(() => undefined);
    if (h === undefined) return false;
    if (h) {
      st.things = h.things.map(migrate);
      for (const t of st.things) for (const w of t.ways) for (const i of w.madeOf ?? []) if (i.provider === "projects") i.provider = OWN_PROVIDER;
      st.unit = h.unit;
      st.money = h.money;
    }
    await save();
    return true;
  };
  if (await take()) return;
  const off = await ctx.events.on("projects:handover", () => void take().then((done) => done && off()));
}

const plain = (v: unknown): Json => JSON.parse(JSON.stringify(v));

async function save() {
  const ctx = ctxRef;
  if (!ctx) return;
  await ctx.storage.set("things", plain(st.things));
  await ctx.storage.set("unit", st.unit);
  await ctx.storage.set("money", plain(st.money));
  // Projects plans again when a provider's things change.
  await ctx.events.emit(THINGS_SERVICE, null);
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
/** Saves everything you edit (debounced, so typing doesn't plan every key). */
export function changed() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void save(), 400);
}

/** Other things providers (a game's items…), and their names. */
export const others = async (ctx: ModuleContext) => (await ctx.services.find(THINGS_SERVICE)).filter((id) => id !== ctx.manifest.id);

/**
 * What "made from" names: your things first, else a thing another provider has by exactly that
 * name, else a new thing of yours.
 */
export async function resolveMadeFrom(ctx: ModuleContext, w: OwnWay) {
  const out: Ingredient[] = [];
  const providers = await others(ctx);
  for (const { count, name } of parseMadeFrom(w.madeFrom ?? "")) {
    const lc = name.toLowerCase();
    const mine = st.things.find((x) => x.name.trim().toLowerCase() === lc);
    let hit: (ThingHit & { provider: string }) | null = null;
    if (!mine) {
      for (const id of providers) {
        const ans = await ctx.services.call<ThingsSearch | null>(id, THINGS_SERVICE, { op: "search", q: name, limit: 15 }).catch(() => null);
        const h = ans?.hits.find((x) => x.name.toLowerCase() === lc);
        if (h) { hit = { ...h, provider: id }; break; }
      }
    }
    if (hit) { out.push({ provider: hit.provider, kind: hit.kind, id: hit.id, name: hit.name, icon: hit.icon, count }); continue; }
    const own = mine ?? newThing(name);
    out.push({ provider: OWN_PROVIDER, kind: OWN_KIND, id: own.id, name: own.name, icon: "", count });
  }
  w.madeOf = out;
  changed();
}

/** Things matching a search (for Projects' "add a part"). */
export const searchThings = (q: string, limit = 10): ThingHit[] => {
  const lq = q.trim().toLowerCase();
  if (!lq) return [];
  return st.things.filter((t) => t.name.toLowerCase().includes(lq)).slice(0, limit)
    .map((t) => ({ kind: OWN_KIND, id: t.id, name: t.name, icon: "", have: t.have, balance: t.balance }));
};

// ---- edits ----

/** A new thing of yours (or the one by that name you already have). */
export function newThing(name: string): OwnThing {
  const same = st.things.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (same) return same;
  const t: OwnThing = { id: (st.things.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1, name: name.trim(), have: 0, balance: false, ways: [] };
  st.things.push(t);
  changed();
  return t;
}

/** A new way for a thing of yours, last in its order. */
export function addWay(t: OwnThing, kind: OwnWay["kind"]) {
  t.ways.push({ id: `${kind}${Date.now().toString(36)}`, kind, on: true, ...(kind === "buy" ? { price: null } : kind === "make" ? { madeFrom: "" } : { how: "", rate: null }) });
  changed();
}

/** Moves a way up or down in a thing's order (the first switched on is used). */
export function moveWay(t: OwnThing, i: number, by: -1 | 1) {
  const j = i + by;
  if (j < 0 || j >= t.ways.length) return;
  [t.ways[i], t.ways[j]] = [t.ways[j], t.ways[i]];
  changed();
}

/**
 * Ticks off a thing of yours (a project's To do): done adds what the line still needs to what you
 * have; undone takes back what the line had.
 */
export function tick(id: number, line: { short: number; have: number }, done: boolean) {
  const t = st.things.find((x) => x.id === id);
  if (!t) return;
  t.have = done ? t.have + line.short : Math.max(0, t.have - line.have);
  changed();
}

export function deleteThing(id: number) {
  st.things = st.things.filter((t) => t.id !== id);
  changed();
}
