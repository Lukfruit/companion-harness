import { defineModule, svelteView, type Json } from "@companion/sdk";
import People from "./People.svelte";
import { load, money, owed, st } from "./store.svelte";

export default defineModule({
  manifest: {
    id: "people",
    name: "People",
    icon: "users",
    version: "0.1.0",
    contract: 1,
    description: "Money between you and someone: what they paid for you, what you paid back, and who owes whom.",
  },

  async activate(ctx) {
    await load(ctx);

    // What you owe each person now (negative: they owe you), for other modules.
    await ctx.services.provide("owed", () => ({ unit: st.unit, people: st.people.map((p) => ({ name: p.name, owed: owed(p) })) }));

    await ctx.agent.tool({
      name: "people",
      description:
        "What the user owes people, or is owed, with the latest entries (who paid what, for what). " +
        "Weigh it when they ask whether they can afford something: their money (from their things) minus what they owe, " +
        "if they mean to pay it back first.",
      run: () => ({
        people: st.people.map((p) => {
          const n = owed(p);
          return {
            name: p.name,
            balance: n > 0 ? `you owe ${money(n)}` : n < 0 ? `owes you ${money(n)}` : "even",
            latest: p.entries.slice(0, 10).map((e) => ({ date: e.at, what: e.note, ...(e.amount > 0 ? { they_paid: money(e.amount) } : { you_paid: money(e.amount) }) })),
          };
        }),
      }) as unknown as Json,
    });
  },

  mount: svelteView(People),
});
