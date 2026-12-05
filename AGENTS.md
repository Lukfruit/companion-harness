# Notes for coding agents

## What this is

The shared core of several apps (docs/harness.md). Apps live next to it (`../gw2-companion`,
`../life-companion`) and use this folder directly; they hold only their packs and recipe.

- Nothing here knows a game, a bank or any other world: those are an app's packs.
- No network calls, keys or accounts in the core or the general modules (`src/modules/`).
- An app needing something new gets a general hook here (as packs, extensions and the packs'
  `modules()` came about), never that app's behaviour.
- Agent tools answer from saved data.
- After any change, run `npm run check:all` (harness plus every app, Rust included) and fix
  what breaks in the apps.

## UI

- Read `UI.md` before building or changing a page. Use the shared classes and variables in
  `src/core/theme.css` (controls, `.toolbar`, `.card`, `table.list`, `.num`…) instead of writing
  new ones in a module; add a piece there (and to `UI.md`) when more than one module needs it.
