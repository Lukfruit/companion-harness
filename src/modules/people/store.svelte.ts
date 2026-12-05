// People: money between you and someone, a ledger per person. Knows nothing about your things or
// any game; other modules (and agents) read it through its `owed` service and agent tool.

import type { Json, ModuleContext } from "@companion/sdk";

/**
 * `amount` > 0: they paid for you (you owe them more); < 0: you paid them (back), or paid for them.
 */
export interface LedgerEntry { id: string; at: string; amount: number; note: string }
export interface Person { id: string; name: string; entries: LedgerEntry[] }

/** What you owe this person now (negative: they owe you). */
export const owed = (p: Person) => Math.round(p.entries.reduce((s, e) => s + e.amount, 0) * 100) / 100;

export const st = $state({
  people: [] as Person[],
  /** Your money's unit ("€", "$"). */
  unit: "",
});

/** "12.5 €" (or "12.5" with no unit). */
export const money = (n: number) => {
  const v = Math.round(Math.abs(n) * 100) / 100;
  return st.unit ? `${v} ${st.unit}` : String(v);
};

let ctxRef: ModuleContext | null = null;

export async function load(ctx: ModuleContext) {
  ctxRef = ctx;
  const saved = await ctx.storage.get<Person[]>("people");
  st.people = saved ?? [];
  st.unit = (await ctx.storage.get<string>("unit")) ?? "";
  if (saved === null) await takeOver(ctx);
}

/** People were kept in Your things at first: take them over once (it may start after this module). */
async function takeOver(ctx: ModuleContext) {
  const take = async () => {
    const h = await ctx.services.call<{ people: Person[]; unit: string } | null>("things", "handover-people").catch(() => undefined);
    if (h === undefined) return false;
    if (h) { st.people = h.people; st.unit = h.unit; }
    await save();
    return true;
  };
  if (await take()) return;
  const off = await ctx.events.on("things:handover-people", () => void take().then((done) => done && off()));
}

const plain = (v: unknown): Json => JSON.parse(JSON.stringify(v));

async function save() {
  const ctx = ctxRef;
  if (!ctx) return;
  await ctx.storage.set("people", plain(st.people));
  await ctx.storage.set("unit", st.unit);
  await ctx.events.emit("changed", null);
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
export function changed() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void save(), 400);
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => new Date().toISOString().slice(0, 10);

export function addPerson(name: string): Person {
  const p: Person = { id: newId(), name: name.trim() || "Someone", entries: [] };
  st.people.push(p);
  changed();
  return p;
}

/** They paid for you (`theyPaid`: you owe them more), or you paid them (back). */
export function addEntry(p: Person, amount: number, theyPaid: boolean, note = "", at = today()) {
  if (!(amount > 0)) return;
  p.entries.unshift({ id: newId(), at, amount: theyPaid ? amount : -amount, note: note.trim() });
  changed();
}

export function deleteEntry(p: Person, id: string) {
  p.entries = p.entries.filter((e) => e.id !== id);
  changed();
}

export function deletePerson(id: string) {
  st.people = st.people.filter((p) => p.id !== id);
  changed();
}
