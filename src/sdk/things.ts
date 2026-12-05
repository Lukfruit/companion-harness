// Things providers (docs/projects.md, "Projects knows only things"). A module that knows things
// (your own things, a game's items and currencies…) offers a service named `things`; the Projects
// module asks every provider (`ctx.services.find("things")`) to search its things and to plan the
// parts of projects that are its things. Everything here is plain JSON: services copy their answers.
//
// A provider's thing can be made from another provider's (one of your things from a game item):
// its plan then has a leaf of kind `foreignKind(provider, kind)`, and Projects asks that provider
// for it too (and leaves it out of this provider's tasks).

import type * as P from "./planner";

/** The service name providers offer. */
export const THINGS_SERVICE = "things";

/** Another provider's thing inside a provider's plan: its own kind, marked with the provider. */
export const foreignKind = (provider: string, kind: string) => `x:${provider}:${kind}`;
export const parseForeign = (kind: string) => {
  const m = /^x:([^:]+):(.+)$/.exec(kind);
  return m ? { provider: m[1], kind: m[2] } : null;
};

/** A thing, as its provider knows it (kind and id are the provider's own). */
export interface ThingRef { kind: string; id: number }

export interface ThingHit extends ThingRef {
  name: string;
  icon: string;
  /** How many you have now. */
  have: number;
  /** A balance (currency-like), not goods. */
  balance: boolean;
}

/** A project's parts that are one provider's things. */
export interface ThingsProject { key: string; name: string; parts: (ThingRef & { count: number; name?: string })[] }

export type ThingsRequest =
  | { op: "about" }
  | { op: "search"; q: string; limit?: number }
  /** `providers`: every provider's name by id, for things made from theirs ("From Guild Wars 2"). */
  | { op: "plan"; projects: ThingsProject[]; providers?: Record<string, string> }
  /** Run an action a search answer offered (e.g. download more names). */
  | { op: "action"; id: string }
  /** Make a new thing by this name (a search answer offered `create`); answers a ThingHit. */
  | { op: "create"; name: string }
  /** A line you ticked off in the To do (`tick` lines): done adds what it still needs, undone takes back what it had. */
  | { op: "tick"; kind: string; id: number; done: boolean; short: number; have: number };

export interface ThingNode extends ThingRef {
  name: string; icon: string; rarity: string;
  need: number; have: number; short: number; done: boolean; ready: boolean;
  /** How it's made or got, in the provider's words. */
  via: string | null;
  how: string | null;
  /** Ticked off by hand (see ThingLine.tick). */
  tick?: boolean;
  children: ThingNode[];
}

export interface ThingLine extends ThingRef {
  name: string; icon: string; rarity: string; need: number; have: number; short: number;
  /** Buy lines: price each (the provider's money), and as text. */
  each?: number; eachText?: string;
  /** Tasks: how to get it. */
  how?: string;
  /** Tasks: ticked off by hand in the To do (a checkbox, or a progress bar when you need several). */
  tick?: boolean;
}

export interface ThingStep extends ThingRef {
  name: string; icon: string; rarity: string; via: string; tier: number; short: number; ready: boolean;
  ingredients: ThingLine[];
}

/** One project's plan for the parts that are this provider's things. */
export interface ThingsPlan {
  key: string;
  done: boolean;
  /** The project, its children the parts. */
  root: ThingNode;
  buy: ThingLine[];
  tasks: ThingLine[];
  /** Balances (currencies) still short. */
  balances: ThingLine[];
  steps: ThingStep[];
  /** What buying what's left costs (the provider's money), and as text. */
  cost: number;
  costText: string;
  /** Things with no price (not in the cost). */
  unpriced: number;
  /** When it could be done, in the provider's words ("Done in about 40 days…"), and more on it. */
  eta?: { text: string; tip?: string };
}

export interface ThingsAbout { name: string }
export interface ThingsSearch {
  hits: ThingHit[];
  /** Something the provider can do to find more (a button): run with `{ op: "action", id }`. */
  action?: { id: string; text: string; tip?: string };
  /** The provider can make a new thing by the name searched for (`{ op: "create", name }`): the offer's text. */
  create?: string;
}
export interface ThingsPlans { plans: ThingsPlan[] }

const nodeJson = (n: P.Node): ThingNode => ({
  kind: n.ref.kind, id: n.ref.id, name: n.name, icon: n.icon, rarity: n.rarity,
  need: n.need, have: n.have, short: n.short, done: n.done, ready: n.ready, via: n.via, how: n.how,
  children: n.children.map(nodeJson),
});
const lineJson = (l: P.Line): ThingLine => ({
  kind: l.ref.kind, id: l.ref.id, name: l.name, icon: l.icon, rarity: l.rarity, need: l.need, have: l.have, short: l.short,
});

/**
 * A planner result as a provider's answer. `money` formats the provider's money; `extra` is money
 * the plan spends besides buying (vendors, levels…), added to the cost.
 */
export function planToJson(p: P.Plan, money: (n: number) => string, extra = 0): ThingsPlan {
  const buy = p.buy.map((b) => { const each = b.buy || b.sell; return { ...lineJson(b), each, eachText: money(each) }; });
  const cost = buy.reduce((s, b) => s + b.short * (b.each ?? 0), 0) + extra;
  return {
    key: p.def.key, done: p.complete, root: nodeJson(p.root), buy,
    tasks: p.tasks.map((t) => ({ ...lineJson(t), how: t.how })),
    balances: p.balances.map(lineJson),
    steps: p.steps.map((s) => ({
      kind: s.ref.kind, id: s.ref.id, name: s.name, icon: s.icon, rarity: s.rarity, via: s.via, tier: s.tier, short: s.short,
      ready: s.ready, ingredients: s.ingredients.map(lineJson),
    })),
    cost, costText: money(cost), unpriced: p.unpriced,
  };
}
