# Packs extend modules: design and plan

> Written while building GW2 Companion, before the harness split (docs/harness.md): paths like
> `src/packs/<pack>/` are now an app's (e.g. `gw2-companion/src/packs/gw2/`), and `src/modules/`
> is this repository's.

Written 2026-12-05. Follows `docs/projects.md` (phases 1–4). Keep this file up to date as steps land.

## The idea

A **module** is general (Projects: goals made of things). A **pack** is a world (Guild Wars 2: its
API, items, trading post, legendaries). A pack **extends** a module the way a subclass extends a
base class: the GW2 version of Projects is Projects with GW2's coat of paint, not a second module
next to it. Without the pack, the module is its plain self.

So in the GW2 app there is one module, Projects, shown as **Legendaries**: the GW2 pack's
extension gives it its name, icon, page, data and services. (Phase 4 first did this the other
way round, a module `extends` another module; this replaces that.)

## Layers

- **Core** (`src/core`): loads modules and pack extensions, runs their lifecycle, storage, API
  client, agent bridge.
- **SDK** (`src/sdk`): what modules and packs may import (`@companion/sdk`): the module contract,
  the planner engine, the things contract; for now also the GW2 pieces the core itself uses
  (API scopes, `ctx.api`, `ctx.market` and `SalesVolume`, the festival calendar).
- **Modules** (`src/modules/<id>/index.ts`): general features (Projects).
- **Packs** (`src/packs/<pack>/<id>/index.ts`): one world each. A pack's folder is either a module
  of its own (`defineModule`: Account, Conversions, Item Search, Loot Log, Magic Mirrors, Research
  Notes, Reset Timers) or an extension of a general module (`defineExtension`: Legendaries extends
  Projects). Its shared code is `src/packs/gw2/gw2.ts`, imported as `@companion/gw2` (trading post
  fees, wiki links, buy orders).

Rules: modules import only `@companion/sdk`; pack code imports `@companion/sdk`, its pack's shared
code (`@companion/gw2`) and its own folder's files. No module imports another module's folder,
and the core and general modules never import a pack.

## The extension contract

```ts
defineExtension({
  manifest: { id: "legendaries", extends: "projects", name, icon, version, contract, permissions, description },
  activate(ctx, base) { … },   // overrides the base's; `base` is the base module (call base.activate(ctx) for "super")
  deactivate() { … },
  mount,                       // overrides the base's page
  defaultSettings, settings,   // override the base's, when given
});
```

- The core finds extensions (`src/packs/*/*/index.ts`) and composes each with the module it
  extends: one entry in the app, with the extension's manifest (id, name, icon, permissions),
  and each part the extension gives in place of the base's. What it doesn't give, the base's is
  used (like methods a subclass doesn't override).
- The composed entry keeps the **extension's id**: storage, services, events, agent tools, tab,
  and on/off setting stay under it. So Legendaries keeps `legendaries` (your saved data, the
  `legendaries/needs`, `offers`, `reserved`… services Conversions, Account and Magic Mirrors
  call, `legendaries:plan`, its agent tools): nothing else changes.
- The base module isn't listed or loaded on its own when extended. Its saved data stays on disk.
- One extension per module; a second is refused (listed under problems in Settings), as is an
  extension of a module that isn't there.
- Settings shows the entry under the extension's name, noting what it extends.

## Plan

1. SDK: `ModuleExtension`, `defineExtension`, `ExtensionManifest` (`extends` required); remove
   `ModuleManifest.extends` (phase 4's version).
2. Core: the registry discovers `src/packs/*/*/index.ts`, checks them (id, contract, target
   exists, one per module), and composes each with its base; the base isn't listed. Settings
   notes "extends Projects".
3. Move `src/modules/legendaries/` to `src/packs/gw2/legendaries/`; its `index.ts` becomes a
   `defineExtension` with `extends: "projects"`. No other code change. Its `things` provider
   (GW2 parts for Projects) moves with it: it's now the pack's, unused while the pack replaces
   Projects' page.
4. Docs and harnesses: paths in `docs/*.md`, AGENTS.md, the scratchpad snapshot (`ltest/split`).
5. Verify: type-check and build; Legendaries plans byte-identically (both snapshots); the app
   lists Legendaries (not Projects) with the same id, so saved data, services and tab work.

## Phase 5: the pack gives the world — DONE (2026-12-05)

What the core still did for GW2 moves behind a **pack definition**, `src/packs/<pack>/pack.ts`
(`definePack`), which the core loads at start. The core then knows no game: with no pack, the app
is Projects and the core's own features (settings, agent access, ticker, debug log).

```ts
definePack({
  id: "gw2", name: "Guild Wars 2",
  start(core) {             // core.invoke(cmd, args, label?): a native command (logged)
    return {
      brand: "GW2 Companion",                   // sidebar title
      links: ["wiki.guildwars2.com", …],        // sites modules may open
      context: (moduleId) => ({ api, market }), // added to the ctx of the pack's own modules
      access: { title: "GW2 API key", intro, page, noKey, status, save, clear },
      errorText: (code) => …,                   // "no_key" → "Add a GW2 API key in Settings."
      season: (now) => …,                       // Wintersday: theme class, name, dates, badge
    };
  },
});
```

- `ctx.api` and `ctx.market` become the GW2 pack's. They're still written `ctx.api` in GW2 code:
  `@companion/gw2` adds them to `ModuleContext` by declaration merging, and the core puts them on
  the ctx of the pack's modules only (a general module's ctx has none). `ApiScope`, `ApiOptions`,
  `SalesVolume`, `festival` move to `@companion/gw2`; manifest `permissions` become plain
  strings (the pack's access scopes).
- Settings: the key section is drawn from the pack's `access` (title, text, link, which module
  needs which scope), one per pack that has one. The "needs more access" notice on a tab uses
  the module's pack. The seasonal-theme switch lists the packs' seasons; Wintersday's CSS moves
  to the pack.
- `describeError`: the SDK's generic text, after the packs' `errorText`.
- The agent's `app__status` tool names the brand and each pack's access instead of "GW2 API key".
- Stays native (Rust), unchanged: the GW2 API client, key store, DataWars2 download and the
  link allowlist in the capability file. Packs reach them through `core.invoke`. Moving Rust
  code into packs is out of scope.
- Not done: a second pack. The design doc wanted one to shape the interface; the user chose to
  do phase 5 without it, so the interface is shaped by GW2 and a pack-less app (Projects alone).

Done as planned, verified (type-check, build, both Legendaries snapshots identical; the core,
SDK and Projects mention GW2 only in example comments). Also moved to the pack: the coin colour
variables and rarity classes (`src/packs/gw2/theme.css`). `ModuleContext` = the core's
`CoreContext` + what packs declare. Left: the engine's `rarity` field (a neutral label any world
can use, empty for your own things); the agent server's name `gw2-companion` in the Claude
command and the app's bundle id (the app's own name, Rust/Tauri config).
Checked (2026-12-05, review): the built app run in headless Chrome with a stand-in native layer
(no GW2 API): starts with no errors; sidebar "GW2 Companion" without Projects; Settings' key
section, module list ("Guild Wars 2 pack · extends Projects") and seasonal line come from the
pack; modules' `ctx.api` reaches the native commands; with the date faked to Dec 20 the
Wintersday class and ❄ are on; an API failure shows the pack's text ("Could not reach the GW2
API."). Fixed in review: removing a key refreshes through `refreshAccess` (errors handled), and
Settings names the pack ("Guild Wars 2 pack", not the folder name). Not checked in the Tauri app.

Steps were: (1) SDK pack contract, `ModuleContext` without api/market; (2) `@companion/gw2` gets the
API, market, scopes, festival, augmentation; `packs/gw2/pack.ts`; (3) core: registry finds packs,
host keeps access per pack, context adds pack context and pack links, appearance/App/Settings
from the packs; (4) verify: check, build, Legendaries snapshots, grep the core and SDK for GW2.

## Account extends Your things (2026-12-05)

The general module **Your things** (`src/modules/things/`: your things, their ways, your money)
split out of Projects; the GW2 pack's Account module (`wallet`) extends it with `defineExtension`,
as Legendaries extends Projects. Account keeps its id, data, page and timers; Settings shows
"Guild Wars 2 pack · extends Your things". Life Companion has the same
shared code without the pack.

## Later

- GW2 modules become extensions instead, once a general base exists for them.
- Phase 5 of `docs/projects.md`: `ctx.api`/`ctx.market`/calendar/links behind a pack interface.

## Status

- (2026-12-05) Plan written, and steps 1–5 done:
  - SDK: `ModuleExtension`, `ExtensionManifest`, `defineExtension`, `extendModule` (composes an
    extension with its base; the core uses it). `ModuleManifest.extends` removed.
  - Core: `registry.ts` finds `src/packs/*/*/index.ts` and puts each extension in its base's place
    (refused, and listed under problems in Settings: unknown base, second extension, bad id or
    contract).
  - Legendaries moved to `src/packs/gw2/legendaries/` unchanged except `defineExtension`; it
    replaces all of Projects' parts (own activate, page), so Projects' code doesn't run in the
    GW2 app. Its `things` provider moved with it.
  - Verified: type-check and build; both Legendaries snapshots identical to before the move.
  - Then (same day): the other GW2 modules moved to `src/packs/gw2/` as the pack's own modules;
    `src/sdk/gw2.ts` became the pack's `src/packs/gw2/gw2.ts` (`@companion/gw2`), except what
    the core uses: `SalesVolume` (ctx.market) and `festival` (the seasonal theme) are in
    `sdk/index.ts`, the sites links may open in `core/context.ts`. Settings shows each module's
    pack and what it extends ("Guild Wars 2 pack · extends Projects"). Ids unchanged, so saved data,
    services and events are untouched. Not checked on screen.
