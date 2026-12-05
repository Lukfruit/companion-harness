# companion-harness

The shared part of modular companion apps: a thin core that loads self-contained modules as tabs,
packs that bring a world (a game, a bank…) with its own modules, and agent access (MCP) so an AI
agent can ask the app questions. Tauri 2 (Rust) + Svelte 5 / TypeScript.

It isn't an app on its own: an app is a small recipe on top of it (docs/harness.md). Apps built
on it: [gw2-companion](https://github.com/Lukfruit/gw2-companion) (Guild Wars 2).

## What's here

```
src/core/        Shell: registry, context factory, host lifecycle, sidebar, settings page, theme
src/sdk/         @companion/sdk: the module contract, packs, the things contract, the planner engine
src/modules/     General modules an app can include:
                   things    Your things: what you have, how you get more, your money
                   projects  Projects: goals made of things, planned (to do, shopping list, when)
                   people    People: who you owe, and who owes you
src/index.ts     start(recipe): what an app's src/main.ts calls
vite.js          companionVite({ port }): the Vite setup every app shares
rust/            companion-core: storage, notifications, debug log, agent server, handler! macro
docs/            harness.md (how apps are built), packs.md, projects.md
UI.md            The shared look: classes and variables in src/core/theme.css
```

## Develop

```sh
npm install
npm run check          # type-check the harness
npm run check:all      # + type-check, build and cargo check every app next to it
cd rust && cargo test  # Rust core tests
```

Run an app from its own folder (`npm run tauri dev` there); it uses this folder directly.

## Add a general module

`src/modules/<id>/index.ts`:

```ts
import { defineModule, svelteView } from "@companion/sdk";
import MyTab from "./MyTab.svelte";

export default defineModule({
  manifest: { id: "my-module", name: "My Module", icon: "chart", version: "0.1.0", contract: 1 },
  activate(ctx) { /* background work: ctx.timers, ctx.storage, ctx.events, ctx.services */ },
  mount: svelteView(MyTab),   // MyTab receives { ctx } as a prop
});
```

Then an app includes it: `import mine from "@companion/modules/my-module"` in its recipe. Import
only from `@companion/sdk`; talk to other modules only through `ctx.events` and `ctx.services`.

A world goes in an app as a pack (`src/packs/<pack>/pack.ts` with `definePack`), with its own
modules and extensions of general ones (`defineExtension`, e.g. GW2's Legendaries extends
Projects). See docs/packs.md.

MIT licence.
