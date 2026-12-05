// The top bar's messages. Modules post through ctx.ticker; the core shows them in App.svelte.

import type { TickerMessage } from "@companion/sdk";

export interface Posted extends TickerMessage {
  module: string;
  /** Module name, shown before the text. */
  from: string;
}

export const ticker = $state({ messages: [] as Posted[] });

export function post(module: string, from: string, m: TickerMessage): void {
  const next: Posted = { id: String(m.id), text: String(m.text).slice(0, 200), at: m.at, until: m.until, module, from };
  const i = ticker.messages.findIndex((x) => x.module === module && x.id === next.id);
  if (i >= 0) {
    const old = ticker.messages[i];
    // Unchanged: leave it, so the bar doesn't restart.
    if (old.text === next.text && old.at === next.at && old.until === next.until) return;
    ticker.messages[i] = next;
  } else ticker.messages.push(next);
}

export function clear(module: string, id?: string): void {
  ticker.messages = ticker.messages.filter((x) => !(x.module === module && (id === undefined || x.id === id)));
}

/** Messages still current at `now`, oldest first. */
export const current = (now: number) => ticker.messages.filter((m) => !m.until || m.until > now);
