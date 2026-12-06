// The planner engine (exported from the SDK as `planner`): expands each project down to what you
// still need, using what you own. Pure functions over a plan source (what things are and how
// they're got), your stock and prices. No game or world in here: a source brings its own words
// and examples (see docs/projects.md).

/** A project: what to plan. A source can add its own fields. */
export interface ProjectDef {
  key: string;
  name: string;
  /** The thing the project makes, when the source knows it (else it's looked up by name). */
  thing?: Ref;
  /** A project made of these parts instead of one thing (the root is the project itself). */
  parts?: { ref: Ref; count: number }[];
}

/** A task that gives a thing: what the engine reads of it. */
export interface TaskInfo {
  name: string;
  /** Its id, for progress the source or page tracks ("missing" in the options is by this id). */
  id?: number;
  /** Parts that are things to make or buy: the missing ones become part of the plan (the source resolves them: `taskPart`). */
  plan?: { name: string }[];
  /** Parts bought with other things: part name → what it costs. */
  needs?: Record<string, { name: string; count: number }[]>;
}

/** One way to get a thing from an offer, as the source resolves it. */
export interface Way {
  how: string; limit?: number; perDay?: number; perWeek?: number; makes: number; stockOnly: boolean; off: boolean;
  /** What it's paid in (names), for switching it off by what you won't spend. */
  paidIn: string[]; ingredients: { ref: Ref; count: number }[];
}

/** Everything the engine reads about things. */
export interface PlanSource {
  /** A thing by name (null if unknown). */
  ref(name: string): Ref | null;
  /** A stand-in for a name the source doesn't know. */
  ghost(name: string): Ref;
  /**
   * How to show a thing, and what it is: `balance`: earned and spent over time (money and the
   * like): never made, offered or pooled, listed as a balance; else goods. `bound`: goods that can't be
   * bought or sold (earned only).
   */
  meta(r: Ref): { name: string; icon: string; rarity: string; bound: boolean; balance: boolean };
  /** Its market prices (best buy order, lowest listing), if it has them. */
  price(r: Ref): { buy: number; sell: number } | undefined;
  /** How to make it, if it's made. */
  recipe(r: Ref): Recipe | null;
  /** Where it comes from when it isn't made: how, and the task that gives it. */
  source(r: Ref): { how: string; task?: TaskInfo | null } | undefined;
  /** A task part to plan, as a thing (null if the source doesn't know it). */
  taskPart(part: { name: string }): Ref | null;
  /** Make it or get it from an offer, for things with both (null otherwise). */
  choice(r: Ref): Choice | null;
  /** Offers to get it from, in your order (null if none). */
  offers(r: Ref): { usable: Way[]; ordered: boolean; options: WayOption[] } | null;
  /** Cheaper to buy than to make. */
  buyInstead(r: Ref): boolean;
  /** A pool's members ("any of"), or null. */
  groupOf(r: Ref): Ref[] | null;
  /** What one costs (in the money's smallest unit), or null without a price. */
  unit(r: Ref): number | null;
  /** What one costs from an offer, or null. */
  offerUnit(o: { makes: number; ingredients: { ref: Ref; count: number }[] }): number | null;
  /** Whether the source knows this thing. */
  known(r: Ref): boolean;
  /** What to say about a thing that isn't made, bought or given by a task (e.g. "can't be bought"). */
  plainHow(tradeable: boolean): string;
  /** What to say about a thing the source doesn't know (a ghost), or null. */
  unknownHow(r: Ref): string | null;
  /** The money: spent, never counted as stock. */
  isCoin(r: Ref): boolean;
  /** What selling `count` at `unitPrice` brings after the market's fees. */
  sell(unitPrice: number, count: number): number;
  /** What kind of step a recipe's or offer's `via`/`how` is, in the source's words. */
  stepKind(via: string): StepKind;
  /** How a thing got from offers reads, and its step kind: `split` the offers used, `rest` bought. */
  splitVia(split: { how: string; n: number }[], rest: number): { kind: StepKind; via: string };
  /** Where a kind of step goes in the steps list (lower first; equal: by tier). */
  stepRank(kind: StepKind): number;
}

/** Builds the source for one plan (it may read the plan's options: what's kept, your order…). */
export type SourceFactory = (opts: PlanOptions) => PlanSource;

/** Choices the planner can't make alone (a source adds its own: see its options type). */
export interface PlanOptions {
  /** Task id → names of its parts still missing (planned when the task lists them as things). */
  missing?: Map<number, string[]>;
  /** Project keys to make another of: the copy you own stays yours. */
  another?: string[];
  /** Containers bought with spare things before planning (their average contents count as owned). */
  containers?: Container[];
  /** Your preference order of the ways to get a thing: thing name → way ids, first = preferred. */
  order?: Record<string, string[]>;
  /** Stock (by ref key) the rest of the plans need: a way in your order doesn't count it as spare. Set by planAll. */
  holdBack?: Map<string, number>;
  /** Amounts to keep, by name: never spent by the plan. */
  keep?: Record<string, number>;
}

/** How a step gets its output, in the source's words ("make" when the source doesn't say). */
export type StepKind = string;

/** For things you can make or get from an offer: which. */
export type Method = "make" | "offer";
export interface Choice { method: Method; auto: boolean; makeCost: number; offerCost: number; level: Leveling | null }
/** One way to get a thing, as listed (switched off when it's paid in something you won't spend). */
export interface WayOption { how: string; paidIn: string[]; off: boolean; limit?: number }

/** A thing: its provider's own kind and id (the engine never looks inside `kind`). */
export type Ref = { kind: string; id: number };
/** What you own: amount by ref key (`kind:id`). Money (the source's `isCoin`) isn't in it. */
export type Stock = Map<string, number>;
/** A thing that isn't made: bought, from a task, a balance to earn, money to pay, or unknown. */
export type LeafKind = "buy" | "task" | "balance" | "money" | "unknown";



/** A skill to level before you can make what the plan makes, and what that costs. */
export interface Leveling { skill: string; from: number; to: number; cost: number; who: string | null }

export interface Node<A extends TaskInfo = TaskInfo> {
  ref: Ref;
  name: string;
  icon: string;
  rarity: string;
  need: number;
  /** Taken from what you own (after higher-priority projects took theirs). */
  have: number;
  short: number;
  /** How it's made, when it still has to be made. */
  via: string | null;
  /** How many are made (or got from offers). */
  made: number;
  children: Node<A>[];
  /** What kind of thing it is when it can't be made from parts. */
  leaf: LeafKind | null;
  how: string | null;
  tradeable: boolean;
  /** A balance (earned and spent over time), not goods. */
  balance: boolean;
  /** Nothing left to do for it. */
  done: boolean;
  /** Short, but every ingredient is covered: can be made right now. */
  ready: boolean;
  /** The task that gives it, if any. */
  task: A | null;
  /** How it's made (when it is), in the source's words. */
  kind: StepKind | null;
  /** For things with several offers: how many from each, and what that costs. */
  split?: { how: string; n: number; cost: { ref: Ref; count: number }[]; perDay?: number; perWeek?: number }[];
  /** All the ways to get it, and whether each is switched off. */
  options?: WayOption[];
  /** A pool ("any mix of…"): its children are the members used. */
  group?: boolean;
  /** The root of a project made of parts: not a thing to get itself. */
  project?: boolean;
}

/** One step of the making order: everything the plan makes of one thing, merged. */
export interface Step {
  ref: Ref; name: string; icon: string; rarity: string;
  kind: StepKind;
  via: string;
  /** 1 = made only from things you have or buy; higher = needs earlier steps first. */
  tier: number;
  short: number;
  ready: boolean;
  ingredients: Line[];
  split?: Node["split"];
}

export interface Line { ref: Ref; name: string; icon: string; rarity: string; need: number; have: number; short: number }

export type Task<A extends TaskInfo = TaskInfo> = Line & { kind: LeafKind; how: string; task: A | null };

export interface Plan<D extends ProjectDef = ProjectDef, A extends TaskInfo = TaskInfo> {
  def: D;
  root: Node<A>;
  /** Nothing left to get. */
  complete: boolean;
  buy: (Line & { buy: number; sell: number })[];
  tasks: Task<A>[];
  /** Balances still to earn or spend. */
  balances: Line[];
  /** Money paid to offers and containers. */
  offerMoney: number;
  /** What's made, as it appears in the tree. */
  toMake: { node: Node<A>; ready: boolean }[];
  /** The making order: steps merged per thing, earliest tier first. */
  steps: Step[];
  /** Top-level parts and whether each is done. */
  parts: { node: Node<A>; done: boolean }[];
  /** Money to buy what's left: at the lower (buy order) and the higher (listing) price. */
  costOrders: number;
  costInstant: number;
  unpriced: number;
  /** Things with two ways to get them (by id): the way used, whether it was picked automatically, and the cost of each. */
  choices: Map<number, Choice>;
  /** Skills to level for what the plan makes, and the money that takes (also in total costs). */
  levels: Leveling[];
  levelMoney: number;
  /** Containers bought with spare things (on the first plan that needs what they give). */
  containers?: ContainerBuy[];
}

export const keyOf = (r: Ref) => `${r.kind}:${r.id}`;
export const lc = (s: string) => s.trim().toLowerCase();

export interface Recipe {
  via: string; makes: number; proportional: boolean; ingredients: { ref: Ref; count: number }[];
  /**
   * Needed once before making it at all, however many are made (a recipe to learn): planned the
   * first time the plans make it, not again.
   */
  once?: { ref: Ref; count: number }[];
}


/** A container (or a conversion of things you own): bought with `cost` (names), gives `yields` on average. */
export interface Container {
  output: string; how: string; on: boolean;
  cost: { name: string; count: number }[];
  /** The average of each thing one gives. */ yields?: Record<string, number>;
  /** Only spends what you own; never bought for. */ stockOnly?: boolean;
}

/** Containers the plan buys with spare things. */
export interface ContainerBuy {
  how: string; output: string; n: number;
  cost: { ref: Ref; name: string; count: number }[];
  /** Expected contents (counted as owned by the plan). */
  yields: { ref: Ref; name: string; count: number }[];
  /** Money paid for them. */
  money: number;
  /** Only converts what you own (no purchase). */
  stockOnly?: boolean;
  /** Makes a balance the other containers spend. */
  feeds?: boolean;
}

/**
 * Money a part of the tree still takes: buys at the lower price, and money paid to offers (not
 * skill levels). For filling in how far along a part is.
 */
export function nodeMoney(n: Node, price: (r: Ref) => { buy: number; sell: number } | undefined): number {
  if (n.balance) return n.leaf === "money" ? n.short : 0;
  if (n.short <= 0) return 0;
  if (!n.via && n.leaf === "buy" && !n.group) { const p = price(n.ref); return n.short * (p?.buy || p?.sell || 0); }
  return n.children.reduce((a, c) => a + nodeMoney(c, price), 0);
}

/**
 * Plans the projects in priority order. What you own is one shared pool: the first project takes
 * what it needs, the next one gets what's left.
 *
 * Containers paid with spare things are decided first: a plan without them shows what's still
 * needed; each is bought while one more brings in at least its cost (money, plus what its goods
 * would net if sold) in things the plan needs; their average contents then count as owned.
 * Feeders (containers that make a balance) run only when another container needs more of that
 * balance than is spare.
 *
 * `stock`: what you own (null: plan as if you owned nothing yet).
 */
export function planAll(defs: ProjectDef[], src: SourceFactory, owned: Stock | null, opts: PlanOptions = {}): Plan[] {
  // With your order set, plan once to see what the rest of the plans need of each thing a way
  // could spend, then plan again holding that back.
  if (owned && !opts.holdBack && Object.values(opts.order ?? {}).some((o) => o.length)) {
    const first = planOnce(defs, src, owned, opts);
    const total = new Map<string, number>(), byWays = new Map<string, number>();
    for (const p of first) {
      for (const c of p.balances) total.set(keyOf(c.ref), (total.get(keyOf(c.ref)) ?? 0) + c.need);
      for (const b of offerLines(p)) for (const sp of b.split) for (const c of sp.cost) byWays.set(keyOf(c.ref), (byWays.get(keyOf(c.ref)) ?? 0) + c.count);
    }
    const holdBack = new Map([...total].map(([k, n]) => [k, Math.max(0, n - (byWays.get(k) ?? 0))]));
    return planAll(defs, src, owned, { ...opts, holdBack });
  }
  const containers = (opts.containers ?? []).filter((c) => c.on && c.yields);
  if (!containers.length || !owned) return planOnce(defs, src, owned, opts);
  const first = planOnce(defs, src, owned, opts);
  const t = src(opts);
  const makesBalance = (b: Container) => Object.keys(b.yields!).some((n) => { const r = t.ref(n); return !!r && t.meta(r).balance; });
  const feeders = containers.filter(makesBalance);
  const consumers = containers.filter((b) => !makesBalance(b));

  // What the plan still needs (to buy, or to make), to value yields.
  const need = new Map<string, number>();
  for (const p of first) for (const b of p.buy) need.set(keyOf(b.ref), (need.get(keyOf(b.ref)) ?? 0) + b.short);
  for (const p of first) for (const s of p.steps) if (!t.meta(s.ref).balance) need.set(keyOf(s.ref), (need.get(keyOf(s.ref)) ?? 0) + s.short);
  // What the plan already takes from your stock isn't spare.
  const used = new Map<string, number>();
  for (const p of first) for (const c of p.balances) used.set(keyOf(c.ref), (used.get(keyOf(c.ref)) ?? 0) + c.have);
  for (const [k, n] of usedGoods(first)) used.set(k, n);
  const keepOf = (r: Ref) => {
    const name = t.meta(r).name;
    return Object.entries(opts.keep ?? {}).find(([n]) => lc(n) === lc(name))?.[1] ?? 0;
  };
  const membersOf = (r: Ref) => t.groupOf(r);
  const byPrice = (ms: Ref[]) => [...ms].sort((a, b) => (t.unit(a) ?? Infinity) - (t.unit(b) ?? Infinity));

  const spare = new Map<string, number>();
  const delta = new Map<string, { ref: Ref; n: number }>();
  const spareOf = (r: Ref): number => {
    const ms = membersOf(r);
    if (ms) return ms.reduce((s, m) => s + spareOf(m), 0);
    const k = keyOf(r);
    if (!spare.has(k)) {
      const have = owned.get(k) ?? 0;
      spare.set(k, Math.max(0, have - keepOf(r) - (used.get(k) ?? 0)));
    }
    return spare.get(k)!;
  };
  const change = (r: Ref, n: number) => {
    const k = keyOf(r);
    spare.set(k, spareOf(r) + n);
    const d = delta.get(k) ?? { ref: r, n: 0 };
    d.n += n;
    delta.set(k, d);
  };
  /** Use `count` (a pool: its cheapest members first). Returns what that would have sold for, or null if short. */
  const spend = (r: Ref, count: number, commit: boolean): number | null => {
    if (t.meta(r).balance) {
      if (spareOf(r) < count) return null;
      if (commit) change(r, -count);
      return 0;
    }
    const ms = membersOf(r) ?? [r];
    let left = count, value = 0;
    for (const m of membersOf(r) ? byPrice(ms) : ms) {
      if (left <= 0) break;
      const n = Math.min(spareOf(m), left);
      value += t.sell(t.unit(m) ?? 0, n);
      if (commit && n) change(m, -n);
      left -= n;
    }
    return left > 0 ? null : value;
  };
  type Cost = { name: string; count: number; ref: Ref };
  const costsOf = (b: Container): Cost[] | null => {
    const c = b.cost.map((x) => ({ ...x, ref: t.ref(x.name) }));
    return c.some((x) => !x.ref) ? null : (c as Cost[]);
  };
  const isCoin = (r: Ref) => t.isCoin(r);
  const counts = new Map<Container, number>();
  const got = new Map<Container, Map<string, { ref: Ref; name: string; n: number }>>();
  const record = (b: Container, yields: { ref: Ref; name: string; avg: number }[]) => {
    counts.set(b, (counts.get(b) ?? 0) + 1);
    const m = got.get(b) ?? new Map();
    for (const y of yields) {
      const e = m.get(keyOf(y.ref)) ?? { ref: y.ref, name: y.name, n: 0 };
      e.n += y.avg;
      m.set(keyOf(y.ref), e);
      change(y.ref, y.avg);
    }
    got.set(b, m);
  };
  // A yield into a pool counts as the member the plan buys for it (its cheapest).
  const yieldsOf = (b: Container) => Object.entries(b.yields!).map(([name, avg]) => {
    const r = t.ref(name);
    const ms = r ? membersOf(r) : null;
    const pick = ms ? byPrice(ms).find((m) => t.unit(m) !== null) ?? null : r;
    return { name, avg, ref: pick };
  }).filter((y): y is { name: string; avg: number; ref: Ref } => !!y.ref);

  /** Make at least `amount` of a balance spare with the feeders (in order). */
  const feed = (cur: Ref, amount: number): boolean => {
    for (const f of feeders) {
      const fy = yieldsOf(f);
      if (!fy.some((y) => keyOf(y.ref) === keyOf(cur))) continue;
      const cost = costsOf(f);
      if (!cost) continue;
      for (let i = 0; spareOf(cur) < amount && i < 100_000; i++) {
        if (cost.some((c) => !isCoin(c.ref) && spend(c.ref, c.count, false) === null)) break;
        cost.forEach((c) => !isCoin(c.ref) && spend(c.ref, c.count, true));
        record(f, fy);
      }
      if (spareOf(cur) >= amount) return true;
    }
    return spareOf(cur) >= amount;
  };

  // What a unit of a balance would bring if spent on its best container and the contents sold:
  // spending it on the plan has to beat that.
  const resale = (yields: { ref: Ref; avg: number }[]) => yields.reduce((s, y) => s + t.sell(t.unit(y.ref) ?? 0, 1) * y.avg, 0);
  const worth = new Map<string, number>();
  for (const b of consumers) {
    const cost = costsOf(b);
    const cur = cost?.filter((c) => !isCoin(c.ref));
    if (!cost || cur?.length !== 1 || !t.meta(cur[0].ref).balance) continue;
    const coin = cost.filter((c) => isCoin(c.ref)).reduce((s, c) => s + c.count, 0);
    const each = Math.max(0, (resale(yieldsOf(b)) - coin) / cur[0].count);
    const k = keyOf(cur[0].ref);
    worth.set(k, Math.max(worth.get(k) ?? 0, each));
  }

  for (const b of consumers) {
    const cost = costsOf(b);
    if (!cost) continue;
    const coinEach = cost.filter((c) => isCoin(c.ref)).reduce((s, c) => s + c.count, 0);
    const yields = yieldsOf(b);
    for (let i = 0; i < 100_000; i++) {
      // What one more brings: what the plan still needs at market prices (it saves buying
      // them), the rest at what it would sell for…
      let needed = 0, rest = 0;
      for (const y of yields) {
        const use = Math.min(y.avg, Math.max(0, need.get(keyOf(y.ref)) ?? 0));
        needed += use * (t.unit(y.ref) ?? 0);
        rest += t.sell(t.unit(y.ref) ?? 0, 1) * (y.avg - use);
      }
      const value = needed + rest;
      // …against money, what its goods would net if sold, and what its balance could fetch elsewhere.
      let inputs = 0;
      for (const c of cost) {
        if (isCoin(c.ref)) continue;
        if (t.meta(c.ref).balance) { inputs += (worth.get(keyOf(c.ref)) ?? 0) * c.count; continue; }
        const v = spend(c.ref, c.count, false);
        if (v === null) { inputs = Infinity; break; }
        inputs += v;
      }
      if (needed <= 0 || value < coinEach + inputs) break;
      // Short of a balance? Let the feeders make it.
      if (cost.some((c) => t.meta(c.ref).balance && !isCoin(c.ref) && spareOf(c.ref) < c.count && !feed(c.ref, c.count))) break;
      cost.forEach((c) => !isCoin(c.ref) && spend(c.ref, c.count, true));
      for (const y of yields) need.set(keyOf(y.ref), (need.get(keyOf(y.ref)) ?? 0) - y.avg);
      record(b, yields);
    }
  }
  if (!counts.size) return first;

  const after = new Map(owned);
  for (const { ref, n } of delta.values()) {
    const k = keyOf(ref);
    after.set(k, Math.max(0, Math.floor((after.get(k) ?? 0) + n + 1e-9)));
  }
  const bought: ContainerBuy[] = [...counts].map(([b, n]) => {
    const cost = costsOf(b)!;
    return {
      how: b.how, output: b.output, n, stockOnly: !!b.stockOnly, feeds: makesBalance(b),
      money: cost.filter((c) => isCoin(c.ref)).reduce((s, c) => s + c.count, 0) * n,
      cost: cost.map((c) => ({ ref: c.ref, name: c.name, count: c.count * n })),
      yields: [...got.get(b)!.values()].map((y) => ({ ref: y.ref, name: y.name, count: Math.floor(y.n + 1e-9) })).filter((y) => y.count > 0),
    };
  });
  // Feeders first: they make what the others spend.
  bought.sort((a, b) => Number(b.feeds) - Number(a.feeds));
  const plans = planOnce(defs, src, after, opts);
  // Each container shows on the first plan (in priority order) that needs something it gives;
  // its contents go to the shared pool all the same.
  const needsOf = first.map((p) => new Set([
    ...p.buy.filter((x) => x.short > 0).map((x) => keyOf(x.ref)),
    ...p.steps.filter((x) => x.short > 0 && !t.meta(x.ref).balance).map((x) => keyOf(x.ref)),
  ]));
  const ownerOf = (b: ContainerBuy): number => {
    // A feeder goes with a container that spends what it makes.
    if (b.feeds) {
      const fed = bought.find((c) => !c.feeds && c.cost.some((x) => b.yields.some((y) => keyOf(y.ref) === keyOf(x.ref))));
      return fed ? ownerOf(fed) : 0;
    }
    const i = needsOf.findIndex((n) => b.yields.some((y) => n.has(keyOf(y.ref))));
    return i < 0 ? 0 : i;
  };
  for (const b of bought) {
    const p = plans[ownerOf(b)];
    if (!p) continue;
    (p.containers ??= []).push(b);
    p.offerMoney += b.money;
  }
  return plans;
}

function planOnce(defs: ProjectDef[], src: SourceFactory, owned: Stock | null, opts: PlanOptions): Plan[] {
  const t = src(opts);
  const pool: Stock = new Map(owned ?? []);
  // Making another: the copy you own stays yours.
  for (const d of defs) {
    if (!d.thing) continue;
    const k = keyOf(d.thing);
    if (opts.another?.includes(d.key) && pool.has(k)) pool.set(k, Math.max(0, pool.get(k)! - 1));
  }
  // What you keep isn't there to spend.
  for (const [name, n] of Object.entries(opts.keep ?? {})) {
    const r = t.ref(name);
    if (r) pool.set(keyOf(r), Math.max(0, (pool.get(keyOf(r)) ?? 0) - n));
  }

  // What you own at the start (the pool shrinks as parts take from it).
  const owns = new Map(pool);
  /** What ways in your order have taken so far, across all parts. */
  const usedByWays = new Map<string, number>();
  /** Recipes' `once` things already planned (by ref key). */
  const onceDone = new Set<string>();
  /** What you have of something (a pool: of all its members). */
  const stock = (r: Ref): number => {
    const members = t.groupOf(r);
    return members ? members.reduce((s, m) => s + (pool.get(keyOf(m)) ?? 0), 0) : pool.get(keyOf(r)) ?? 0;
  };

  const expand = (r: Ref, need: number, depth: number): Node => {
    const members = t.groupOf(r);
    if (members) {
      // Any mix: what you own first (cheapest first), then buy the cheapest.
      const gm = t.meta(r);
      const sorted = [...members].sort((a, b) => (t.unit(a) ?? Infinity) - (t.unit(b) ?? Infinity));
      const children: Node[] = [];
      let left = need;
      for (const mr of sorted) {
        if (left <= 0) break;
        const take = Math.min(pool.get(keyOf(mr)) ?? 0, left);
        if (take > 0) { children.push(expand(mr, take, depth + 1)); left -= take; }
      }
      const have = need - left;
      const buyable = sorted.find((mr) => t.unit(mr) !== null);
      if (left > 0 && buyable) children.push(expand(buyable, left, depth + 1));
      return {
        ref: r, name: gm.name, icon: gm.icon, rarity: gm.rarity, need, have, short: left,
        via: null, made: 0, children, leaf: left > 0 && !buyable ? "unknown" : null,
        how: left > 0 && !buyable ? `Any of: ${sorted.map((mr) => t.meta(mr).name).join(", ")}` : null,
        tradeable: true, balance: false, done: left <= 0, ready: children.every((c) => c.done), task: null, kind: null, group: true,
      };
    }
    const m = t.meta(r);
    const k = keyOf(r);
    const avail = pool.get(k) ?? 0;
    const have = Math.min(avail, need);
    if (have) pool.set(k, avail - have);
    const short = need - have;
    const tradeable = !m.balance && !m.bound;
    const node: Node = {
      ref: r, name: m.name, icon: m.icon, rarity: m.rarity, need, have, short,
      via: null, made: 0, children: [], leaf: null, how: null, tradeable, balance: m.balance, done: short <= 0, ready: false,
      task: (!m.balance && t.source(r)?.task) || null,
      kind: null,
    };
    if (short <= 0) return node;

    const found = !m.balance && depth < 12 ? t.offers(r) : null;
    if (found) node.options = found.options;
    const offers = found?.usable;
    if (offers?.length) {
      // In order (the source lists the thriftiest first): an offer is used as far as your stock
      // of what only it asks for lasts (and its limit); the last open-ended one takes the rest.
      const open = offers.filter((o) => !o.stockOnly);
      // The open-ended way that takes the rest: the cheapest when all of them have prices, else
      // the last listed (ones paid in balances: the source's order).
      const unlimited = open.filter((o) => !o.limit && !o.perDay);
      const priced = unlimited.map((o) => ({ o, c: t.offerUnit(o) }));
      // Only daily-limited offers: the first (thriftiest) takes the rest; it just takes days.
      const allDaily = open.length > 0 && open.every((o) => o.perDay);
      let fallback: (typeof offers)[number] | undefined = allDaily ? open[0]
        : unlimited.length > 1 && priced.every((x) => x.c !== null)
        ? priced.sort((a, b) => a.c! - b.c!)[0].o
        : unlimited[unlimited.length - 1] ?? open[open.length - 1];
      // In your order: the rest goes to the first way that can keep going, a daily
      // one (it takes days) before the open-ended one if you put it first. Ways before it are used
      // as far as your stock lasts.
      if (found!.ordered && fallback) fallback = open.find((o) => o.perDay && !o.limit) ?? fallback;
      // On the market too: the open-ended way only if it beats buying. A daily offer paid in
      // things without a price can't be compared, so it stays.
      const price = tradeable ? t.unit(r) : null;
      if (fallback && price !== null) {
        const c = t.offerUnit(fallback);
        if (c === null ? !fallback.perDay : c >= price) fallback = undefined;
      }
      const fallbackKeys = new Set((fallback?.ingredients ?? []).map((i) => keyOf(i.ref)));
      const counts = new Map<(typeof offers)[number], number>();
      const spent = new Map<string, number>();
      let left = short;
      for (const o of offers) {
        // In your order, the way that takes the rest is the last one used: those after it stay unused.
        if (found!.ordered && o === fallback) break;
        if (left <= 0 || o === fallback || (allDaily && fallback)) continue;
        // Skipped when buying is cheaper. One paid in things without a price can't be compared:
        // it's used as far as your stock of those lasts.
        const unit = t.offerUnit(o);
        if (price !== null && !o.stockOnly && unit !== null && unit >= price) continue;
        let n = Math.min(left, o.limit ?? Infinity);
        for (const i of o.ingredients) {
          const k = keyOf(i.ref);
          // A daily-limited offer is limited by the balances you have to earn; what has a price
          // is bought for it.
          if (o.perDay && t.unit(i.ref) !== null) continue;
          // In your order, only what can't be bought or made limits a way: the rest is got for it.
          if (found!.ordered && (t.unit(i.ref) !== null || (!t.meta(i.ref).balance && (t.offers(i.ref) || t.recipe(i.ref))))) continue;
          // In your order: only what's spare, i.e. what you own less what the rest of the plans need
          // (whichever part the planner reaches first), and no more than is still left.
          const left0 = found!.ordered && opts.holdBack
            ? Math.min(stock(i.ref), (owns.get(k) ?? 0) - (opts.holdBack.get(k) ?? 0) - (usedByWays.get(k) ?? 0))
            : stock(i.ref);
          if (!fallbackKeys.has(k)) n = Math.min(n, Math.floor(Math.max(0, left0 - (spent.get(k) ?? 0)) / i.count) * o.makes);
        }
        if (n > 0) {
          counts.set(o, n);
          left -= n;
          for (const i of o.ingredients) spent.set(keyOf(i.ref), (spent.get(keyOf(i.ref)) ?? 0) + i.count * Math.ceil(n / o.makes));
          for (const i of o.ingredients) usedByWays.set(keyOf(i.ref), (usedByWays.get(keyOf(i.ref)) ?? 0) + i.count * Math.ceil(n / o.makes));
        }
      }
      if (left > 0 && fallback) { counts.set(fallback, left); left = 0; }
    if (counts.size) {
      node.split = offers.filter((o) => counts.has(o)).map((o) => ({
        how: o.how, n: counts.get(o)!, perDay: o.perDay, perWeek: o.perWeek,
        cost: o.ingredients.map((i) => ({ ref: i.ref, count: i.count * Math.ceil(counts.get(o)! / o.makes) })),
      }));
      const totals = new Map<string, { ref: Ref; count: number }>();
      for (const s of node.split) for (const c of s.cost) {
        const e = totals.get(keyOf(c.ref)) ?? { ref: c.ref, count: 0 };
        e.count += c.count;
        totals.set(keyOf(c.ref), e);
      }
      const said = t.splitVia(node.split, left);
      node.kind = said.kind;
      node.via = said.via;
      node.made = short - left;
      node.children = [...totals.values()].map((i) => expand(i.ref, i.count, depth + 1));
      // The rest is cheaper to buy.
      if (left > 0) node.children.push({ ...node, need: left, have: 0, short: left, via: null, made: 0, children: [], leaf: "buy", done: false, ready: false, kind: null, split: undefined, options: undefined });
      node.ready = node.children.every((c) => c.done);
      return node;
    }
    }

    const rec = depth < 12 && !(tradeable && t.buyInstead(r)) ? t.recipe(r) : null;
    if (rec) {
      node.via = rec.via;
      node.kind = t.stepKind(rec.via);
      node.made = rec.proportional ? short / rec.makes : Math.ceil(short / rec.makes);
      node.children = rec.ingredients.map((i) => expand(i.ref, Math.ceil(i.count * node.made), depth + 1));
      for (const o of rec.once ?? []) {
        if (onceDone.has(keyOf(o.ref))) continue;
        onceDone.add(keyOf(o.ref));
        node.children.push(expand(o.ref, o.count, depth + 1));
      }
      node.ready = node.children.every((c) => c.done);
      return node;
    }
    const src = m.balance ? undefined : t.source(r);
    // A task that asks for things: the missing ones are part of the plan too.
    const want = node.task?.id ? opts.missing?.get(node.task.id) : undefined;
    const parts = (node.task?.plan ?? []).filter((p) => want?.includes(p.name)).map((p) => t.taskPart(p)).filter((x): x is Ref => !!x);
    if (parts.length && depth < 12) node.children = parts.map((p) => expand(p, 1, depth + 1));
    // …or parts bought with other things.
    const needs = Object.entries(node.task?.needs ?? {}).filter(([name]) => want?.includes(name));
    if (needs.length && depth < 12) {
      const totals = new Map<string, { ref: Ref; count: number }>();
      for (const [, list] of needs) for (const c of list) {
        const cr = t.ref(c.name);
        if (!cr) continue;
        const e = totals.get(keyOf(cr)) ?? { ref: cr, count: 0 };
        e.count += c.count;
        totals.set(keyOf(cr), e);
      }
      node.children.push(...[...totals.values()].map((i) => expand(i.ref, i.count, depth + 1)));
    }
    if (m.balance) node.leaf = t.isCoin(r) ? "money" : "balance";
    else if (tradeable && t.price(r)) node.leaf = "buy";
    else if (src) node.leaf = "task";
    else node.leaf = tradeable ? "buy" : "unknown";
    node.how = src?.how ?? t.unknownHow(r);
    return node;
  };

  /** A project made of parts: a root that is done when its parts are. */
  const projectRoot = (def: ProjectDef, parts: { ref: Ref; count: number }[]): Node => {
    const children = parts.map((p) => expand(p.ref, p.count, 1));
    const done = children.every((c) => c.done);
    return {
      ref: { kind: "project", id: 0 }, name: def.name, icon: "", rarity: "", need: 1, have: done ? 1 : 0, short: done ? 0 : 1,
      via: null, made: 0, children, leaf: null, how: null, tradeable: false, balance: false, done,
      ready: children.every((c) => c.done || c.ready), task: null, kind: null, project: true,
    };
  };

  return defs.map((def) => {
    const root = def.parts ? projectRoot(def, def.parts) : expand(t.ref(def.name) ?? (def.thing && t.known(def.thing) ? def.thing : t.ghost(def.name)), 1, 0);
    const plan = summarize(def, root, t);
    plan.choices = new Map();
    const visit = (n: Node) => {
      const c = !n.balance && n.short > 0 ? t.choice(n.ref) : null;
      if (c) plan.choices.set(n.ref.id, c);
      if (c?.method === "make" && c.level && !plan.levels.some((l) => l.skill === c.level!.skill)) plan.levels.push(c.level);
      n.children.forEach(visit);
    };
    visit(root);
    plan.levelMoney = plan.levels.reduce((s, l) => s + l.cost, 0);
    return plan;
  });
}

function summarize(def: ProjectDef, root: Node, t: PlanSource): Plan {
  const buy = new Map<string, Plan["buy"][number]>();
  const tasks = new Map<string, Plan["tasks"][number]>();
  const balances = new Map<string, Line>();
  const toMake: Plan["toMake"] = [];
  let offerMoney = 0;

  const line = (n: Node): Line => ({ ref: n.ref, name: n.name, icon: n.icon, rarity: n.rarity, need: 0, have: 0, short: 0 });
  const add = <L extends Line>(map: Map<string, L>, n: Node, make: () => L) => {
    const k = keyOf(n.ref);
    const l = map.get(k) ?? map.set(k, make()).get(k)!;
    l.need += n.need;
    l.have += n.have;
    l.short += n.short;
  };

  // Children first, so making steps come out in the order they can be done. Returns the
  // node's tier: how many making-steps deep its chain goes.
  const tierOf = new Map<Node, number>();
  const walk = (n: Node): number => {
    let below = 0;
    for (const c of n.children) below = Math.max(below, walk(c));
    const tier = n.via && n.short > 0 ? below + 1 : below;
    tierOf.set(n, tier);
    visit(n);
    return tier;
  };
  const visit = (n: Node) => {
    if (n.balance) {
      if (n.leaf === "money") offerMoney += n.short;
      else add(balances, n, () => line(n));
      return;
    }
    if (n.short <= 0 || n.group || n.project) return;
    if (n.via) toMake.push({ node: n, ready: n.ready });
    else if (n.leaf === "buy") add(buy, n, () => ({ ...line(n), buy: t.price(n.ref)?.buy ?? 0, sell: t.price(n.ref)?.sell ?? 0 }));
    else add(tasks, n, () => ({ ...line(n), kind: n.leaf ?? "unknown", task: n.task, how: n.how ?? t.plainHow(n.tradeable) }));
  };
  walk(root);

  // The same thing can be made in several places of the tree: one step for all of them.
  const merged = new Map<string, Step & { parts: Map<string, Line> }>();
  for (const { node: n, ready } of toMake) {
    const k = keyOf(n.ref);
    let s = merged.get(k);
    if (!s) {
      s = { ref: n.ref, name: n.name, icon: n.icon, rarity: n.rarity, kind: n.kind ?? "make", via: n.via ?? "",
        tier: 0, short: 0, ready: true, ingredients: [], parts: new Map(), split: n.split ? [] : undefined };
      merged.set(k, s);
    }
    s.tier = Math.max(s.tier, tierOf.get(n) ?? 1);
    s.short += n.short;
    s.ready &&= ready;
    if (n.split) s.split = mergeSplit([...s.split!, ...n.split]);
    for (const c of n.children) {
      const l = s.parts.get(keyOf(c.ref)) ?? s.parts.set(keyOf(c.ref), { ...line(c) }).get(keyOf(c.ref))!;
      l.need += c.need;
      l.have += c.have;
      l.short += c.short;
    }
  }
  const steps: Step[] = [...merged.values()]
    .map(({ parts, ...s }) => ({ ...s, ingredients: [...parts.values()] }))
    .sort((a, b) => t.stepRank(a.kind) - t.stepRank(b.kind) || a.tier - b.tier || Number(b.ready) - Number(a.ready) || a.name.localeCompare(b.name));

  const buyList = [...buy.values()];
  let costOrders = 0, costInstant = 0, unpriced = 0;
  for (const b of buyList) {
    if (!b.buy && !b.sell) unpriced++;
    costOrders += b.short * (b.buy || b.sell);
    costInstant += b.short * (b.sell || b.buy);
  }
  buyList.sort((a, b) => b.short * (b.buy || b.sell) - a.short * (a.buy || a.sell));

  return {
    def, root, complete: root.done,
    buy: buyList,
    tasks: [...tasks.values()],
    balances: [...balances.values()],
    offerMoney, toMake, steps,
    parts: root.children.map((node) => ({ node, done: node.done })),
    costOrders: Math.round(costOrders), costInstant: Math.round(costInstant), unpriced,
    choices: new Map(), levels: [], levelMoney: 0,
  };
}

/** Things got from several offers, merged across the tree. */
export function offerLines(p: Plan): (Line & { split: NonNullable<Node["split"]>; options: NonNullable<Node["options"]> })[] {
  const out = new Map<string, Line & { split: NonNullable<Node["split"]>; options: NonNullable<Node["options"]> }>();
  const walk = (n: Node) => {
    if (n.options && n.need > 0) {
      const k = keyOf(n.ref);
      const e = out.get(k) ?? out.set(k, { ref: n.ref, name: n.name, icon: n.icon, rarity: n.rarity, need: 0, have: 0, short: 0, split: [], options: n.options }).get(k)!;
      e.need += n.need;
      e.have += n.have;
      e.short += n.short;
      e.split.push(...(n.split ?? []));
    }
    n.children.forEach(walk);
  };
  walk(p.root);
  return [...out.values()].map((e) => ({ ...e, split: mergeSplit(e.split) }));
}

/**
 * All projects as one plan: what you still need across everything, after each project took its
 * share of what you own (in priority order), so the totals add up. Leveling a skill is counted
 * once.
 */
export function combinePlans(plans: Plan[]): Plan {
  const merge = <L extends Line>(lists: L[][]): L[] => {
    const out = new Map<string, L>();
    for (const l of lists.flat()) {
      const k = keyOf(l.ref);
      const e = out.get(k);
      if (!e) { out.set(k, { ...l }); continue; }
      e.need += l.need;
      e.have += l.have;
      e.short += l.short;
    }
    return [...out.values()];
  };
  const steps = new Map<string, Step>();
  for (const s of plans.flatMap((p) => p.steps)) {
    const k = keyOf(s.ref);
    const e = steps.get(k);
    if (!e) { steps.set(k, { ...s, ingredients: s.ingredients.map((i) => ({ ...i })), split: s.split ? [...s.split] : undefined }); continue; }
    e.short += s.short;
    e.tier = Math.max(e.tier, s.tier);
    e.ready &&= s.ready;
    e.ingredients = merge([e.ingredients, s.ingredients]);
    if (s.split) e.split = mergeSplit([...(e.split ?? []), ...s.split]);
  }
  const levels = new Map<string, Leveling>();
  for (const l of plans.flatMap((p) => p.levels)) if ((levels.get(l.skill)?.cost ?? -1) < l.cost) levels.set(l.skill, l);
  const buy = merge(plans.map((p) => p.buy)).sort((a, b) => b.short * (b.buy || b.sell) - a.short * (a.buy || a.sell));
  const root: Node = {
    ...plans[0].root, ref: { kind: "all", id: 0 }, name: "All projects", need: 1, have: 0, short: 1,
    via: null, children: plans.map((p) => p.root), task: null, kind: null, done: plans.every((p) => p.complete),
  };
  const sum = (f: (p: Plan) => number) => plans.reduce((s, p) => s + f(p), 0);
  return {
    def: { key: "all", name: "All projects" },
    root, complete: root.done,
    buy, tasks: merge(plans.map((p) => p.tasks)), balances: merge(plans.map((p) => p.balances)),
    offerMoney: sum((p) => p.offerMoney), toMake: plans.flatMap((p) => p.toMake),
    steps: [...steps.values()].sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name)),
    parts: plans.map((p) => ({ node: p.root, done: p.complete })),
    costOrders: sum((p) => p.costOrders), costInstant: sum((p) => p.costInstant), unpriced: buy.filter((b) => !b.buy && !b.sell).length,
    choices: new Map(plans.flatMap((p) => [...p.choices])),
    levels: [...levels.values()], levelMoney: [...levels.values()].reduce((s, l) => s + l.cost, 0),
    containers: plans.flatMap((p) => p.containers ?? []),
  };
}

/** One line per offer: the same thing got in several places of the tree, added up. */
export function mergeSplit(split: NonNullable<Node["split"]>): NonNullable<Node["split"]> {
  const out = new Map<string, NonNullable<Node["split"]>[number]>();
  for (const s of split) {
    const e = out.get(s.how);
    if (!e) { out.set(s.how, { ...s, cost: s.cost.map((c) => ({ ...c })) }); continue; }
    e.n += s.n;
    for (const c of s.cost) {
      const x = e.cost.find((y) => keyOf(y.ref) === keyOf(c.ref));
      if (x) x.count += c.count; else e.cost.push({ ...c });
    }
  }
  return [...out.values()];
}

/** How much of each thing the plans take from what you own (pools count their members), by ref key. */
export function usedFromStockAll(plans: Plan[]): Map<string, number> {
  const out = new Map<string, number>();
  const walk = (n: Node) => {
    if (!n.group && n.have > 0) { const k = keyOf(n.ref); out.set(k, (out.get(k) ?? 0) + n.have); }
    n.children.forEach(walk);
  };
  plans.forEach((p) => walk(p.root));
  return out;
}

/** Like usedFromStockAll, goods only (not balances). */
function usedGoods(plans: Plan[]): Map<string, number> {
  const out = new Map<string, number>();
  const walk = (n: Node) => {
    if (!n.balance && !n.group && n.have > 0) { const k = keyOf(n.ref); out.set(k, (out.get(k) ?? 0) + n.have); }
    n.children.forEach(walk);
  };
  plans.forEach((p) => walk(p.root));
  return out;
}
