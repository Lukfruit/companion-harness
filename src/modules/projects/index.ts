import { defineModule, svelteView, type Json } from "@companion/sdk";
import Projects from "./Projects.svelte";
import { load, replan, st } from "./store.svelte";

export default defineModule({
  manifest: {
    id: "projects",
    name: "Projects",
    icon: "flag",
    version: "0.1.0",
    contract: 1,
    description:
      "Anything you're working towards, made of things: your own (from Your things) or ones other modules " +
      "know. The same overview, to do, shopping list and steps for each.",
  },

  async activate(ctx) {
    await load(ctx);
    // Providers register as they activate: plan once they're all up (the page plans again on open).
    setTimeout(() => void replan(ctx), 3000);

    await ctx.agent.tool({
      name: "projects",
      description:
        "The user's projects (goals made of things) from the last plan: each project's parts with what they have and need, " +
        "what's left to buy and its cost, what's left to do or earn, and what to make, per things provider.",
      run: async () => ({
        planned_at: st.results ? new Date(st.results.at).toISOString() : null,
        projects: st.projects.map((p) => ({
          name: p.name,
          parts: p.parts.map((x) => ({ name: x.name, count: x.count, from: st.results?.names[x.provider] ?? x.provider })),
          plans: (st.results?.byKey[p.key] ?? []).map((s) => ({
            from: s.name, done: s.plan.done, cost_left: s.plan.costText,
            buy: s.plan.buy.filter((b) => b.short > 0).map((b) => ({ name: b.name, n: b.short, each: b.eachText })),
            to_do: s.plan.tasks.filter((t) => t.short > 0).map((t) => ({ name: t.name, n: t.short, how: t.how })),
            to_earn: s.plan.balances.filter((b) => b.short > 0).map((b) => ({ name: b.name, n: b.short })),
            make: s.plan.steps.map((x) => ({ name: x.name, n: x.short, via: x.via })),
          })),
        })),
      }) as unknown as Json,
    });
  },

  mount: svelteView(Projects),
});
