> Written while building GW2 Companion (2026-12-05), before the harness split (harness.md): it
> mentions the GW2 pack, which is now the gw2-companion app's.

# Projects: design

The goal: the app's planning (Legendaries today) works for any **project**: another GW2 goal, a
goal in another game, or something in real life. And the app itself isn't tied to GW2: what's
GW2-specific sits in one **pack** that another game (or "life") could replace.

This doc is the plan and its status. Read it before working on the SDK split, the planner, or a
Projects module. Related: `docs/solver.md` (routes solver, "done in N days"), `UI.md`, `AGENTS.md`.

## Why

A legendary is a project in disguise: a goal made of parts, each part made of other parts or
things; for each thing what you have, what's short and the ways to get it (buy, make, earn, a
vendor, a task); and from that progress, a shopping list, a to-do list and "done in about N days".
None of that is GW2. What is GW2: where the tree comes from (the recipe API and the wiki data in
`legendaries/data.ts`), how things are counted (your account), the trading post, and a few game
facts (festivals, the wiki).

## What's game-neutral already

- The module system: modules, services, namespaced events, storage, timers, shared values,
  notifications, the ticker, agent tools, settings (`src/core/`, `src/sdk/`).
- The UI kit (`src/core/theme.css`, `UI.md`).
- The routes solver and "done in N days" (`conversions/solver/`): resources, offers, caps, rates,
  time and a market value. Names are just data.
- History and rates (`wallet/history.ts`): daily records, each day's rise, a 90-day average,
  guesses until measured.

## The layers (target)

1. **Core**: the module system, storage, events, solver, history and rates, UI kit. No game in it.
2. **A pack** (one per world: GW2, another game, life). It provides:
   - **data**: where amounts come from (GW2: the API and the key; life: typed in, a CSV, an app);
   - **market**: what things are worth and the fees (GW2: the trading post, its 5% + 10% fees,
     buy orders; life: prices you type, or none);
   - **calendar**: events and resets (GW2: Wintersday, daily and weekly resets);
   - **links**: where to read about a thing (GW2: the wiki).
3. **Modules**, written against the core and whatever the pack provides.

## The generic project

- **Name, icon, colour**: editable ("Xiuquatl", "Kitchen renovation", "Max Smithing").
- **A tree of parts.** Each part is a *thing* with a count. A thing is got by one of these ways:
  - **have**: counted by the thing's provider (a pack's data, or a number you type);
  - **buy**: a price (the pack's market, or typed);
  - **make**: from other parts (a recipe);
  - **task**: a checkbox or a progress bar (an achievement, "get the permit");
  - **earn**: a rate a day (Karma, savings a month), timed by "done in N days".
  Several ways per thing, in your order, with switches: as Conversions does today.
- **Views**: the same as Legendaries: Overview tree, To do, Shopping list, Crafting/steps, and
  "Done in about N days, held back by …".

## Rule: Projects knows only "things"

(Decided 2026-12-05.) The Projects module and the planner engine never mention GW2 items or
currencies, or any game's kinds. They know **things**: a name, an icon, how many you have, whether
it's a balance (earned and spent over time: a currency, money, hours) or goods (made, bought,
offered), its price if it has one, and the ways to get it. Things come from **providers**:
- a built-in one in Projects: things you name, count and price yourself;
- providers other modules offer through a service (`things`): the GW2 pack's (its items and
  wallet currencies, counted from the account, priced by the trading post, with recipes and
  vendors) lives in GW2 modules, not in Projects. Another game or a "life" pack adds its own.
Projects asks providers to search, count, price and list ways; it shows what they return. A
project's part stores the provider's id for the thing (opaque to Projects).

## Plan (phases)

Each phase leaves the app working as before. Tick them off here as they land.

### Phase 1: the GW2 pack inside the SDK — DONE (see "Status")

Move the GW2-specific SDK pieces out of `src/sdk/index.ts` into `src/sdk/gw2.ts`, re-exported from
the SDK so no module changes: `TP_FEES`, `sellProceeds`, `FESTIVALS`/`festival`, `wikiUrl`,
`SalesVolume`, buy orders (`BuyOrder`, `myBuyOrders`, `bidState`, `rebidAt`, `REBID_DAYS_KEY`),
and the link hosts the core allows (`GW2_LINK_HOSTS`, used by `core/context.ts`). Still in the core
for now: `ApiScope` and `ctx.api` (the GW2 API client) and `ctx.market` (trading post volumes):
they become the pack's **data** and **market** in phase 5. So does `describeError`, whose messages name the GW2
API (it stays in the core; the pack will supply the wording).

### Phase 2: split the planner (the big one) — DONE

`legendaries/plan.ts` mixes the generic planning with GW2 catalog lookups. Split it into:
- `src/sdk/planner.ts` (generic, pure; was planned as `planner/engine.ts`): things, stock, ways (have/buy/make/task/earn) with order
  and switches, splits by caps, pools ("any of"), the hold-back of what other parts need, the
  tree, to-do, shopping list, steps. Input: a tree source + stock + prices + options.
- `legendaries/source.ts` (GW2): builds the tree from the catalog (recipes, vendors, trade-ins,
  achievements, crafting disciplines) for the engine.
Legendaries must plan exactly as before: check with the offline harnesses in the scratchpad
(`ltest/sw.mjs`, `ord3.mjs`, `sync.mjs` against the saved `legendaries.json`) before and after:
same buy list, same splits, same costs.

### Phase 2b: generic things in the engine — DONE

The engine still says `Ref = { kind: "item" | "currency"; id: number }` and branches on the two
kinds (about 25 places in `src/sdk/planner.ts`). What the branches mean, and the generic form:
- "currency" = a **balance**: earned and spent, shown as a currency line, never made, never got
  from an offer, never a pool. → the source says so: `meta(r).balance`.
- "item" = **goods**: made, bought, offered, pooled, given by tasks. → everything not a balance.
- `Ref` becomes `{ kind: string; id: number | string }` (the provider's own kind and id; the key
  stays `kind:id`); the engine never compares `kind` to a literal.
- `Owned` (items / currencies maps) becomes one `stock: Map<key, number>`; GW2 builds it.
- `ProjectDef.itemId` becomes `thing?: Ref`.
- GW2-only options and features (`variants`, `missing` achievement parts, `noteCopper`, crafting
  `Leveling`/`choice`) stay optional in the engine's options/source, or move into the GW2 source's
  own options; a source without them leaves them out.
Check byte-identical for Legendaries as in phase 2.

### Phase 3: a Projects module — DONE

Create, rename, give an icon; build a tree from things (see the rule above): your own things, or
things a provider module offers. The same tabs as Legendaries, on the engine. "Done in N days"
through the existing Conversions `finish` (its `needs` input is already generic). Projects
contains nothing about GW2. The GW2 provider (a `things` service: search, count, price, ways) is
added to a GW2 module in the same phase, so a GW2 goal works as a project from day one.

### Phase 4: Legendaries extends Projects — DONE (2026-12-05), then reworked

Reworked the same day as **packs extend modules** (`docs/packs.md`): Legendaries moved to
`src/packs/gw2/legendaries/` as the GW2 pack's extension of Projects; `ModuleManifest.extends`
below was replaced by `defineExtension`. File names below (`legendaries/plan.ts`…) are now under
`src/packs/gw2/`.


Decided: Legendaries **is** Projects with a GW2 coat of paint, like a subclass of a base class,
not a second module next to it. In the GW2 app there is no Projects tab; the Legendaries page
stays legendaries-only. (The first idea, "New project from a legendary" templates inside
Projects, was dropped.)
- `ModuleManifest.extends` (SDK): a module names the module it extends. The registry loads only
  the extending one when both are present (the base gets no tab, settings, services or timers;
  its saved data stays on disk). Legendaries has `extends: "projects"`.
- What they share is the base: the SDK's planner engine and things contract. Projects is that
  base with your own things and a generic page; Legendaries is it with the GW2 source and the
  legendaries page.
- Left in Legendaries for now: its `things` provider (GW2 parts for Projects). With Projects
  replaced in the GW2 app nothing calls it; it belongs to the GW2 pack (phase 5), for a build that
  has Projects and GW2 data but not Legendaries.

### Phase 5: packs for real — DONE (2026-12-05), see docs/packs.md

`ctx.api`/`ctx.market`/calendar/links behind a pack interface the host loads; a second pack (a
"life" pack with typed-in data and prices first) to prove the interface. Done when a second world
actually needs it, so the interface is shaped by two real cases.

## Rules carried over

- Pages read stored results; heavy work runs after the regular account check (AGENTS.md).
- Modules import only `@companion/sdk`; modules talk through services and events.
- No change in behaviour without the user asking: each phase is a refactor until phase 3.

## Status

- Phase 1: done (2026-12-05). `src/sdk/gw2.ts`; `src/sdk/index.ts` re-exports it.
- Phase 2: done (2026-12-05). The planner engine is `src/sdk/planner.ts`, exported as
  `planner` (`import { planner } from "@companion/sdk"`). It plans `ProjectDef`s (key, name,
  optional `itemId`) whose things may come from `TaskInfo`s (achievement-like: id, parts to plan,
  parts bought with other things), and reads everything through a `PlanSource` (`ref`, `ghost`,
  `meta` with `bound`, `recipe`, `sources`, `choice`, `offers`, `buyInstead`, `groupOf`, `unit`,
  `offerUnit`, `hasItem`, `isCoin`, `sell`). Its types take the project and task types as
  parameters (`Plan<D, A>`, `Node<A>`, `Task<A>`). Legendaries: `source.ts` (`tables()` and
  `gw2Source(cat)`: GW2's coin, account-bound flags and trading post fees live here),
  `plan.ts` (the facade: `Plan = planner.Plan<LegendaryDef, AchievementRef>`, `planAll(defs,
  cat, …)`, `combinePlans` adding the legendary fields). Checked byte-identical at each step with
  `ltest/split/` (`build.cjs` strips the files, `snap.mjs` plans four option sets on `frozen.json`,
  a frozen copy of the saved account: prices move while the app runs).
  Still GW2-flavoured in the engine, harmless for now: `Ref` is `{ kind: "item" | "currency",
  id: number }`, `Leveling`/`choice` speak of crafting disciplines, `PlanOptions` has GW2-ish
  fields (variants, missing achievement parts, noteCopper). A non-GW2 source can leave them empty.
- Phase 2b: done (2026-12-05). The engine knows only things: `Ref = { kind: string; id }` (the
  provider's own kind, never compared by the engine), one `Stock` map by `kind:id` (no money in
  it), `ProjectDef.thing`. A thing's `meta()` says `balance` (currency-like) or goods, and `bound`;
  nodes carry `balance`. The source also answers `price`, `source`, `taskPart`, `known`,
  `stepKind` (GW2: "Mystic Forge", "Trade in", "Vendor" wording), `plainHow`/`unknownHow` (the
  To do's wording). GW2-only options (`method`, `noteCopper`, `crafting`, `veto`/`allow`,
  `variants`, `switches`, `groups`) moved to Legendaries' own `PlanOptions` (source.ts), with
  `Owned`, `Prices` and `stockOf()`. Checked against the snapshot: identical except the new
  `balance` field. Left in the engine as generic vocabulary: `Method` craft/vendor, `Leveling`
  (a skill to level before making), costs in copper (the money's smallest unit).
- Phase 3: first version done (2026-12-05).
  - Core/SDK: `ctx.services.find(name)` lists the modules offering a service. `src/sdk/things.ts`:
    the `things` service contract (`about`, `search`, `plan`; JSON answers: `ThingsPlan` with a
    tree, buy/tasks/balances/steps, cost as number and text) and `planToJson()`. The engine plans
    projects made of parts (`ProjectDef.parts`; the root is marked `project`).
  - `src/modules/projects/` (no game in it): projects (name, emoji icon, colour, priority order,
    parts from any provider), Your things (have, price in your money unit, how you get it, "made
    from" as text like "2 Plank, 10 Nail", balance or goods), tabs Parts / Overview / To do /
    Shopping list / Steps, one section per provider. Your things are planned in the module
    (`own.ts`); the rest by each provider. Results are stored (`results`) and re-planned on
    edits, on page open, and when a provider emits `<id>:things`. Agent tool `projects`.
  - GW2 provider: Legendaries' `things` service (items and currencies in its catalog; projects'
    GW2 parts are planned after your legendaries, which take what you own first). Emits
    `legendaries:things` with its plan change.
  - Since (same day):
    - Search finds any GW2 item: Item Search keeps the names of every trading post item
      (`names` storage, one string; downloaded when you press "Find any Guild Wars 2 item", about
      140 calls, offered again after a month) and serves `item-search/names` (your items first).
      The GW2 provider searches all currencies, the catalog, then those names. A provider can
      offer such a button in its search answer (`action`, run with `{ op: "action", id }`).
    - A picked GW2 thing the catalog lacks is added (`addThings`: item, recipes followed down),
      then priced, and the project plans again.
    - Your things can be made from other providers' things: "made from" names are matched to your
      things, else a provider's thing with exactly that name, else a new thing of yours
      (`madeOf`). Your things are planned first; what they need of a provider's things (refs
      `x:<provider>:<kind>`) is added to that provider's parts for the project.
    - "Done in N days": Legendaries' `needs` includes projects' GW2 parts (`project:<key>`),
      Conversions times them with the rest, and the GW2 provider's plan answer carries `eta`.
      Needs changing makes Legendaries emit `plan`; a new finish makes it emit `things`.
- Phase 3, your own things (2026-12-05):
  - Ways: each thing has ways in your order, each switched on or off: buy (a price), make
    ("made from", your things or a provider's), get (how, and optionally a rate: N a day / week /
    month). The first switched-on way is used (no splitting across ways yet). Things saved before
    are migrated (make, buy, get from their old fields).
  - Tick off: a setting on a thing of yours (`tick`): its To do line is a checkbox, or a progress
    bar (+1, all done) when a project needs several; ticking adds to what you have; "undo" under
    the list. Only your things: providers' things (GW2) stay counted automatically.
  - Earning: your money has a "have" and a rate ("put aside 200 a month"); `etas()` in `own.ts`
    gives each project's own section "Done in about N days. Held back by …": buying waits for
    your money, things got at a rate take their days, in priority order (earlier projects spend
    money and earnings first); things with no rate or ticked by hand are "not counted".
  - Left as is: searching GW2 account-bound items you don't own (only trading post names and
    your items); the Parts tab shows the provider's whole need for a thing also used by your
    things' recipes; not checked in the running app yet.
- Engine vocabulary (2026-12-05): the engine names no game. It speaks of tasks, balances, money,
  make or offer (`Method`, `Choice` with `makeCost`/`offerCost`), skills to level (`Leveling`:
  skill, cost, who), containers (`Container`, `ContainerBuy`), `offerMoney`/`levelMoney`,
  `toMake`, leaves `balance`/`money`; step kinds are the source's own strings, and the source
  writes how a thing from several offers reads (`splitVia`) and orders step kinds (`stepRank`).
  GW2 keeps its own words in Legendaries: `source.ts` (the GW2 examples, `ConversionRule`,
  `vetoKey`, craft/vendor, disciplines, forge, bundles) and `plan.ts`, which turns each engine
  plan into GW2's shape (achievement, currencies, gold, crafts, vendorCopper, levelCopper,
  craftCopper, bundles/forge) and keeps GW2-only helpers (`exchanges`, `usedFromStock`). The
  engine's own helpers run on the plan behind each GW2 plan. Checked against the snapshot:
  identical except the `balance` field.
- Phases 4–5: not started.

## Your things: a module of its own (2026-12-05)

Your own things, their ways, "tick off" and your money moved out of Projects into the general
module **Your things** (`src/modules/things/`, id `things`): it's what you have and earn, like a
wallet, and Projects is what you work towards. It offers your things to Projects through the
`things` service like any other provider (`own.ts` plans them, with "done in N days").
- Projects only coordinates providers: each plans its parts; a provider's thing made from
  another's (`foreignKind` leaves, now part of the things contract) becomes a need of that
  provider, asked again until nothing new is needed (at most 4 rounds).
- The things contract gained `create` (a search offers "New thing of yours: …"), `tick` (lines
  and nodes you tick off by hand carry `tick: true`; the To do calls the provider), and the
  providers' names in `plan` requests.
- Things saved in Projects before move over once (Projects' `handover` service; parts with
  provider "projects" become "things").
- In the GW2 app the Account module (`wallet`) extends Your things, as Legendaries extends Projects.
- People (2026-12-05): a ledger per person ("Brother paid 40 € for groceries" adds to what you
  owe him, "I paid 20 €" takes away). First a tab in Your things, then its own general module
  `people` (`src/modules/people/`), so an app can leave it out (a game app has no use for it). It
  has its own money unit, an `owed` service and a `people` agent tool. Not counted in your money
  or "done in N days" yet. Data kept in Your things moves over once (its `handover-people`).
