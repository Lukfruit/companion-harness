# The harness and its apps (2026-12-05)

Three repositories, side by side in one folder (`~/Developer/`):

```
companion-harness/   this one: core, SDK, general modules, Rust core. Public (MIT).
gw2-companion/       the GW2 pack + its app recipe. Public (MIT).
life-companion/      Life Companion: the general modules, later a Wise pack. Private.
```

Shared code lives only here. An app holds its own packs, its recipe and its native extras, and
nothing else, so a core change is made once, here, and both apps get it.

## An app

- `package.json`: depends on `"companion-harness": "file:../companion-harness"` (a link to this
  folder, so a change here shows up in the app's next `tauri dev`).
- `vite.config.ts`: `companionVite({ port })` from `companion-harness/vite` (aliases
  `@companion/sdk`, `@companion/harness`, `@companion/modules/<id>`; one Svelte for both).
- `tsconfig.json`: the same aliases for type-checking (see life-companion's).
- `src/main.ts`: the recipe, `start({ name, modules, packs, packModules, agent })`. `modules`
  are the general modules it includes (`import things from "@companion/modules/things"`); the
  two globs pick up its packs (`src/packs/<pack>/pack.ts`) and their modules
  (`src/packs/<pack>/<id>/index.ts`). An app leaves out what it doesn't want (GW2 has no People).
- `src-tauri/`: the app crate. It depends on `companion-core` (`rust/` here) and the core's two
  plugins (so its capability file can grant their permissions), and its `run()` is:

  ```rust
  companion_core::builder()
      .setup(|app| { companion_core::setup(app, &CONFIG)?; /* its own state */ Ok(()) })
      .invoke_handler(companion_core::handler![its_command, …])
  ```

  `CONFIG` is its agent port, name and instructions. Its own commands (GW2: API, key, market)
  stay in the app; `companion_core::debuglog` and `storage` are there for them.
- Its own identifier, ports and icons in `tauri.conf.json`: each app keeps its own data folder.

## Rules

- A change every app could use goes here. Something only one app needs goes in that app; when
  it needs something the core can't do, add a general hook here (as packs and `modules()` were),
  not that app's behaviour.
- After a change here, run `npm run check:all`: it type-checks and builds the harness and every
  app next to it that uses it, Rust included.

## Publishing

Locally the apps use this folder by path. A published app can't: before pushing one, push this
repository too, then point the app at it:

- `package.json`: `"companion-harness": "github:Lukfruit/companion-harness#v0.1.0"`
- `src-tauri/Cargo.toml`: `companion-core = { git = "https://github.com/Lukfruit/companion-harness", tag = "v0.1.0" }`
  (Cargo finds the `companion-core` crate in the repository's `rust/` folder).

A published app still develops against the local folder, without changing those lines (see
gw2-companion's README): `npm run harness:local` links `../companion-harness` into its
node_modules, and a `.cargo/config.toml` (not committed) patches the git crate to the local path.
To release a harness change: commit, tag (`v0.1.1`…), push with tags, then bump the tag in the
apps.
