import { defineModule, svelteView, THINGS_SERVICE, type Json, type ThingsRequest } from "@companion/sdk";
import Things from "./Things.svelte";
import { moneyText, OWN_KIND, planOwn, rateText, wayOf } from "./own";
import { load, newThing, searchThings, st, tick } from "./store.svelte";

export default defineModule({
  manifest: {
    id: "things",
    name: "Your things",
    icon: "box",
    version: "0.1.0",
    contract: 1,
    description:
      "What you have, how you get more (buy at a price, make from other things, or get some other way at a steady rate), " +
      "and your money with what you put aside. Projects plans with them.",
  },

  async activate(ctx) {
    await load(ctx);

    // Your things as a things provider (docs/projects.md): Projects searches and plans them here.
    await ctx.services.provide(THINGS_SERVICE, (args) => {
      const req = args as unknown as ThingsRequest;
      switch (req.op) {
        case "about":
          return { name: "Yours" };
        case "search": {
          const hits = searchThings(req.q, req.limit ?? 10);
          const exact = hits.some((h) => h.name.toLowerCase() === req.q.trim().toLowerCase());
          return { hits, ...(req.q.trim() && !exact ? { create: `New thing of yours: “${req.q.trim()}”` } : {}) } as unknown as Json;
        }
        case "create": {
          const t = newThing(req.name);
          return { kind: OWN_KIND, id: t.id, name: t.name, icon: "", have: t.have, balance: t.balance };
        }
        case "plan": {
          st.names = req.providers ?? st.names;
          const projects = req.projects.map((p) => ({ key: p.key, name: p.name, parts: p.parts.filter((x) => x.kind === OWN_KIND).map((x) => ({ id: x.id, count: x.count })) }));
          return { plans: planOwn(projects, st.things, st.unit, st.names, st.money) } as unknown as Json;
        }
        case "tick":
          if (req.kind === OWN_KIND) tick(req.id, req, req.done);
          return { ok: true };
        default:
          return null;
      }
    });

    await ctx.agent.tool({
      name: "your_things",
      description:
        "The user's own things (what they have and how they get more: buy at a price, make from other things, or get at a rate), " +
        "and their money (what they have and put aside). Use it to tell whether they can afford something " +
        "(with the people tool, if the app has it, for what they owe).",
      run: () => ({
        money: { have: moneyText(st.money.have, st.unit), puts_aside: st.money.rate ? rateText(st.money.rate, st.unit) : null },
        things: st.things.map((t) => {
          const w = wayOf(t);
          return {
            name: t.name, have: t.have, balance: t.balance, ticked_off_by_hand: !!t.tick,
            way: !w ? null : w.kind === "buy" ? `buy at ${w.price ?? "?"}` : w.kind === "make" ? `make from ${w.madeFrom}` : `get: ${w.how}${w.rate ? ` (${rateText(w.rate)})` : ""}`,
          };
        }),
      }) as unknown as Json,
    });
  },

  mount: svelteView(Things),
});
