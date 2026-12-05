<script lang="ts">
  // The top bar: modules' messages scrolling right to left, like a news ticker.
  // Hover pauses it; clicking a message opens its module; ✕ hides that message.
  import { onDestroy } from "svelte";
  import { current, type Posted } from "./bar.svelte";
  import { host, openTab } from "./host.svelte";

  let now = $state(Date.now());
  const tick = setInterval(() => (now = Date.now()), 1000);
  onDestroy(() => clearInterval(tick));

  /** Hidden this session, by module, id and time (a new run of the same meta shows again). */
  let hidden = $state<string[]>([]);
  const keyOf = (m: Posted) => `${m.module}|${m.id}|${m.at ?? ""}`;
  const shown = $derived(current(now).filter((m) => !hidden.includes(keyOf(m))));

  const countdown = (ms: number) => {
    const s = Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
  };
  const when = (m: Posted) => (m.at === undefined ? "" : m.at > now ? ` in ${countdown(m.at - now)}` : " — now");

  // Scroll speed: about 70 px a second, from the text without the changing countdowns, so the
  // animation doesn't restart every second.
  const base = $derived(shown.map((m) => m.from + m.text).join("  ").length);
  const seconds = $derived(Math.max(12, Math.round((base * 8 + 900) / 70)));
</script>

{#if shown.length}
  <div class="bar" role="marquee" aria-label="Messages">
    {#key seconds}
      <div class="track" style="animation-duration: {seconds}s">
        {#each shown as m (keyOf(m))}
          <span class="msg" class:now={m.at !== undefined && m.at <= now}>
            <button class="open" onclick={() => openTab(m.module)} title="Open {m.from}">
              <span class="from">{m.from}</span>{m.text}<b>{when(m)}</b>
            </button>
            <button class="x" title="Hide this message" onclick={() => (hidden = [...hidden, keyOf(m)])}>✕</button>
          </span>
        {/each}
      </div>
    {/key}
  </div>
{/if}

<style>
  .bar { grid-column: 1 / -1; overflow: hidden; white-space: nowrap; background: var(--panel); border-bottom: 1px solid var(--line); font-size: 13px; }
  .bar:hover .track { animation-play-state: paused; }
  .track { display: inline-flex; gap: 48px; padding: 6px 0 6px 100%; animation: scroll linear infinite; }
  @keyframes scroll { from { transform: translateX(0); } to { transform: translateX(-100%); } }
  @media (prefers-reduced-motion: reduce) {
    .bar { overflow-x: auto; }
    .track { animation: none; padding-left: 12px; }
  }
  .msg { display: inline-flex; align-items: center; gap: 4px; }
  .open { background: none; border: 0; padding: 0; font: inherit; color: var(--text); cursor: pointer; }
  .open b { color: var(--accent); font-weight: 600; font-variant-numeric: tabular-nums; }
  .msg.now .open b { color: var(--good); }
  .from { color: var(--muted); margin-right: 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
  .x { background: none; border: 0; color: var(--muted); cursor: pointer; font-size: 11px; padding: 0 2px; }
  .x:hover { color: var(--text); }
</style>
