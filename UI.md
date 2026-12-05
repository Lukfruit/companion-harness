# UI guide

Every tab should look like the same app. The look lives in one file, `src/core/theme.css`, which is
loaded for the whole app: use its variables and classes instead of writing your own. Add to it
(and to this guide) when a new piece is needed in more than one module; keep module `<style>`
blocks for layout that only that page has.

## Colours (CSS variables)

| Variable | For |
|---|---|
| `--bg`, `--panel`, `--hover`, `--line` | page background, panels, hover/raised background, borders |
| `--text`, `--muted` | text, secondary text |
| `--accent` | links, highlights, the collapse arrow |
| `--good`, `--warn`, `--bad` | done / attention / errors |

They change with the theme (e.g. a pack's seasonal look), so never hard-code colours.

## Controls

`input`, `select`, `textarea` and `button` are styled globally and are the same height side by
side. Don't restyle them per module. `button.primary` is the main action; `button.link` looks like a
link. Put a row of controls in a `.toolbar`; give the one that should stretch (a search box) `.grow`:

```svelte
<div class="toolbar">
  <input class="grow" type="search" placeholder="Search…" />
  <select>…</select>
  <button>Refresh</button>
</div>
```

## Building blocks

| Class | What |
|---|---|
| `.card` / `.cards` | a panel / a responsive grid of panels |
| `table.list` | a plain data table (header row, row lines); `th.num` / `td.num` for numbers |
| `.num` | right-aligned, tabular figures: every column of numbers |
| `.small`, `.muted` | 12 px text, grey text: notes and secondary lines |
| `.good`, `.warn`, `.bad`, `.error` | status colours |
| `.tabs` | tabs inside a page: `<div class="tabs" role="tablist">` with `<button class:on={tab === "x"}>`; remember the open tab in storage |
| `.chip` | an icon followed by its text, kept on one line |
| `img.item-icon` | an item or currency icon (rounded corners) |
| `<details>` | collapsible sections get the app's accent arrow automatically |
| `data-tip="…"` | a tooltip that shows at once on hover (use it instead of `title` for explanations) |
| `.info` | the ⓘ that carries one: `<span class="info" data-tip="…">ⓘ</span>` |
| `.twisty` (`.open`) | the same arrow for a hand-made toggle: `<span class="twisty" class:open={open}></span>` |

## Conventions

- Headings: `h1` for the page title (one per page), `h2` for sections.
- Icons: 16 px inline in text (`.chip`), 20–28 px in table rows, 24 px in card headers.
- Amounts: `toLocaleString("en-US")`.
- Long lists: a search box or a sort `<select>` in a `.toolbar` above them; remember the choice in
  the module's storage.
- Sidebar icons are 24×24 line drawings in `src/core/icons.ts`.
- Messages for the user that shouldn't need a tab switch go to the top bar: `ctx.ticker.post(…)`.
