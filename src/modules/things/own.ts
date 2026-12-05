// Your own things: ones you name, count and price yourself, planned with the SDK's planner.
// Pure. The "Your things" module offers them to Projects as a things provider (docs/projects.md).

import { foreignKind, parseForeign, planner, planToJson, type ThingNode, type ThingsPlan } from "@companion/sdk";

/** The kind of your own things (the provider's own kind, opaque to the engine). */
export const OWN_KIND = "own";
/** The provider id of your own things (this module's id). */
export const OWN_PROVIDER = "things";

/** How many you get over time. */
export interface Rate { n: number; per: "day" | "week" | "month" }
export const perDay = (r: Rate | null | undefined) => (!r || !(r.n > 0) ? 0 : r.per === "day" ? r.n : r.per === "week" ? r.n / 7 : r.n / 30.44);
export const rateText = (r: Rate, unit = "") => `${(Math.round(r.n * 100) / 100).toLocaleString("en-US")}${unit ? ` ${unit}` : ""} a ${r.per}`;

/** One way to get a thing of yours. The first one switched on is used. */
export interface OwnWay {
  id: string;
  kind: "buy" | "make" | "get";
  on: boolean;
  /** buy: what one costs, in your money. */
  price?: number | null;
  /** make: "2 Plank, 10 Nail" (names: yours, or a provider's; unknown ones become yours)… */
  madeFrom?: string;
  /** …as found: whose thing each name is (set when you edit it). */
  madeOf?: Ingredient[];
  /** get: how ("ask Sam", "a week of work"), and how many you get over time, if steady. */
  how?: string;
  rate?: Rate | null;
}

export interface OwnThing {
  id: number;
  name: string;
  have: number;
  /** Earned and spent over time (savings, hours), not goods. */
  balance: boolean;
  /** Ticked off by hand in the To do (a checkbox, or a progress bar when you need several). */
  tick?: boolean;
  ways: OwnWay[];
}

/** Your money: what you have and what you put aside, for "done in N days" of what you buy. */
export interface Money { have: number; rate: Rate | null }

/** One thing a thing of yours is made from: yours (provider "projects") or another provider's. */
export interface Ingredient { provider: string; kind: string; id: number; name: string; icon: string; count: number }


export interface OwnPart { id: number; count: number }

/** "2 Plank, 10 Nail" → [{ count, name }]. A name without a number counts 1. */
export function parseMadeFrom(text: string): { count: number; name: string }[] {
  return text.split(",").map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = /^(\d+(?:\.\d+)?)\s*[x×]?\s+(.+)$/i.exec(x);
    return m ? { count: Number(m[1]), name: m[2].trim() } : { count: 1, name: x };
  });
}

/** Money as "12.5 €" (your unit after the amount). */
export const moneyText = (n: number, unit: string) => `${(Math.round(n * 100) / 100).toLocaleString("en-US")}${unit ? ` ${unit}` : ""}`;

/** The way a thing uses: the first switched on (null: none). */
export const wayOf = (t: OwnThing | undefined) => t?.ways.find((w) => w.on) ?? null;

/** Things saved before ways existed (price / how / madeFrom on the thing): as ways. */
export function migrate(t: OwnThing & { price?: number | null; how?: string; madeFrom?: string; madeOf?: Ingredient[] }): OwnThing {
  if (Array.isArray(t.ways)) return t;
  const ways: OwnWay[] = [];
  if (t.madeFrom?.trim()) ways.push({ id: "make", kind: "make", on: true, madeFrom: t.madeFrom, madeOf: t.madeOf });
  if (t.price != null) ways.push({ id: "buy", kind: "buy", on: true, price: t.price });
  if (t.how?.trim()) ways.push({ id: "get", kind: "get", on: true, how: t.how });
  return { id: t.id, name: t.name, have: t.have, balance: t.balance, tick: t.tick, ways };
}

/** The planner source over your things. `providers`: provider id → name, for other providers' things. */
export function ownSource(things: OwnThing[], providers: Record<string, string> = {}): planner.PlanSource {
  const byId = new Map(things.map((t) => [t.id, t]));
  const byName = new Map(things.map((t) => [planner.lc(t.name), t]));
  const ghosts = new Map<string, number>();
  const ghostNames = new Map<number, string>();
  const ref = (name: string): planner.Ref | null => {
    const t = byName.get(planner.lc(name));
    return t ? { kind: OWN_KIND, id: t.id } : null;
  };
  const ghost = (name: string): planner.Ref => {
    const k = planner.lc(name);
    if (!ghosts.has(k)) { const id = -1 - ghosts.size; ghosts.set(k, id); ghostNames.set(id, name); }
    return { kind: OWN_KIND, id: ghosts.get(k)! };
  };
  // Other providers' things you make yours from: shown by name, got through their provider.
  const foreign = new Map<string, Ingredient>();
  for (const t of things) for (const w of t.ways) for (const i of w.madeOf ?? []) if (i.provider !== OWN_PROVIDER) foreign.set(`${foreignKind(i.provider, i.kind)}:${i.id}`, i);
  const mine = (r: planner.Ref) => (r.kind === OWN_KIND ? byId.get(r.id) : undefined);
  const way = (r: planner.Ref) => wayOf(mine(r));
  const recipe = (r: planner.Ref): planner.Recipe | null => {
    const w = way(r);
    if (w?.kind !== "make") return null;
    const ings = w.madeOf?.length
      ? w.madeOf.map((i) => ({ ref: i.provider === OWN_PROVIDER ? { kind: OWN_KIND, id: i.id } : { kind: foreignKind(i.provider, i.kind), id: i.id }, count: i.count }))
      : parseMadeFrom(w.madeFrom ?? "").map((p) => ({ ref: ref(p.name) ?? ghost(p.name), count: p.count }));
    return ings.length ? { via: "Make", makes: 1, proportional: false, ingredients: ings } : null;
  };
  const priceOf = (r: planner.Ref) => { const w = way(r); return w?.kind === "buy" && w.price != null ? w.price : null; };
  return {
    ref, ghost, recipe,
    meta: (r) => {
      const f = foreign.get(planner.keyOf(r));
      if (f) return { name: f.name, icon: f.icon, rarity: "", bound: true, balance: false };
      const t = mine(r);
      return { name: t?.name ?? ghostNames.get(r.id) ?? "Unknown", icon: "", rarity: "", bound: priceOf(r) === null, balance: !!t?.balance };
    },
    price: (r) => { const p = priceOf(r); return p === null ? undefined : { buy: p, sell: p }; },
    source: (r) => {
      const f = parseForeign(r.kind);
      if (f) return { how: `From ${providers[f.provider] ?? f.provider}` };
      const t = mine(r), w = wayOf(t);
      if (w?.kind !== "get" && !t?.tick) return undefined;
      const how = [w?.kind === "get" ? w.how?.trim() : "", w?.rate ? rateText(w.rate) : "", t?.tick ? "tick it off when done" : ""].filter(Boolean).join(" · ");
      return { how: how || "Get it yourself" };
    },
    taskPart: () => null,
    choice: () => null,
    offers: () => null,
    buyInstead: () => false,
    groupOf: () => null,
    unit: priceOf,
    offerUnit: () => null,
    known: (r) => !!mine(r) || foreign.has(planner.keyOf(r)),
    isCoin: () => false,
    sell: (unitPrice, count) => unitPrice * count,
    stepKind: () => "make",
    splitVia: (split, rest) => ({ kind: "offer", via: `${split.map((s) => `${s.n} from ${s.how}`).join("; ")}${rest > 0 ? `; ${rest} bought` : ""}` }),
    stepRank: () => 0,
    plainHow: () => "No way to get it yet: add one under Your things",
    unknownHow: (r) => (r.id < 0 ? "Not in your things yet: add it under Your things" : null),
  };
}

const days = (d: number) => (d < 1 ? "under a day" : `${Math.ceil(d).toLocaleString("en-US")} day${Math.ceil(d) === 1 ? "" : "s"}`);

/**
 * "Done in about N days" for your own parts, in priority order: earlier projects spend your money
 * and what you earn first. Buying waits for your money; things got at a steady rate take their
 * days; the rest (no rate, ticked off by hand) isn't counted.
 */
export function etas(plans: ThingsPlan[], things: OwnThing[], money: Money, unit: string): (ThingsPlan["eta"])[] {
  const byId = new Map(things.map((t) => [t.id, t]));
  const moneyDay = perDay(money.rate);
  let spent = 0;
  const earned = new Map<number, number>();
  return plans.map((p) => {
    if (p.done) return { text: "Done." };
    let worst = 0, by = "";
    const untimed: string[] = [];
    spent += p.cost;
    const owe = Math.max(0, spent - money.have);
    if (owe > 0) {
      if (moneyDay > 0) { const d = owe / moneyDay; if (d > worst) { worst = d; by = `your money (${rateText(money.rate!, unit)})`; } }
      else untimed.push(`${moneyText(owe, unit)} to buy (set what you put aside a month)`);
    }
    for (const l of [...p.tasks, ...p.balances]) {
      if (l.short <= 0 || l.kind !== OWN_KIND) continue;
      const t = byId.get(l.id), w = wayOf(t);
      const rate = w?.kind === "get" ? perDay(w.rate) : 0;
      if (!rate) { untimed.push(l.name); continue; }
      const n = (earned.get(l.id) ?? 0) + l.short;
      earned.set(l.id, n);
      const d = n / rate;
      if (d > worst) { worst = d; by = `${l.name} (${rateText(w!.rate!)})`; }
    }
    const tip = untimed.length ? `Not counted: ${untimed.slice(0, 6).join(", ")}${untimed.length > 6 ? "…" : ""}.` : undefined;
    if (!by) return { text: untimed.length ? "Can't say when: nothing left has a rate." : "Done.", tip };
    return { text: `Done in about ${days(worst)}. Held back by ${by}.`, tip };
  });
}

/** Plans the parts of each project that are your things, in priority order (what you have goes to the first). */
export function planOwn(projects: { key: string; name: string; parts: OwnPart[] }[], things: OwnThing[], unit: string, providers: Record<string, string> = {}, money: Money = { have: 0, rate: null }): ThingsPlan[] {
  const defs = projects.filter((p) => p.parts.length)
    .map((p) => ({ key: p.key, name: p.name, parts: p.parts.map((x) => ({ ref: { kind: OWN_KIND, id: x.id }, count: x.count })) }));
  if (!defs.length) return [];
  const src = ownSource(things, providers);
  const stock: planner.Stock = new Map(things.filter((t) => t.have > 0).map((t) => [`${OWN_KIND}:${t.id}`, t.have]));
  const plans = planner.planAll(defs, () => src, stock, {}).map((p) => planToJson(p, (n) => moneyText(n, unit)));
  // Which lines and nodes you tick off by hand (the To do shows a checkbox for them).
  const ticks = new Set(things.filter((t) => t.tick).map((t) => t.id));
  const isTick = (kind: string, id: number) => kind === OWN_KIND && ticks.has(id);
  const mark = (n: ThingNode) => { if (isTick(n.kind, n.id)) n.tick = true; n.children.forEach(mark); };
  for (const p of plans) {
    mark(p.root);
    for (const t of p.tasks) if (isTick(t.kind, t.id)) t.tick = true;
  }
  const eta = etas(plans, things, money, unit);
  return plans.map((p, i) => ({ ...p, eta: eta[i] }));
}
