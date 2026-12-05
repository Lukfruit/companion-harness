// Debug logging from the webview into the app's log file (see src-tauri/src/debuglog.rs).
// Calls to Rust are watched: slow ones are logged while they wait, failures are logged, and a
// call with no answer after CALL_TIMEOUT_MS is given up on, so a "Refreshing…" can't hang forever.

import { invoke } from "@tauri-apps/api/core";

/** Longest a call to Rust may take. API calls retry with backoff, so allow a couple of minutes. */
const CALL_TIMEOUT_MS = 150_000;
/** Log a call that is still waiting after this long (and again every time it passes it). */
const SLOW_MS = 10_000;

let queue: string[] = [];
let flushing: ReturnType<typeof setTimeout> | null = null;

export function debugLog(line: string): void {
  queue.push(line);
  flushing ??= setTimeout(() => {
    const lines = queue;
    queue = [];
    flushing = null;
    invoke("debug_log", { lines }).catch(() => {});
  }, 250);
}

let seq = 0;
const inflight = new Map<number, { label: string; since: number }>();

/** Calls still waiting for Rust, oldest first: for the Settings debug section. */
export const pendingCalls = () => [...inflight.values()].sort((a, b) => a.since - b.since);

/** invoke() with logging of slow and failed calls, and a timeout. */
export function watched<T>(cmd: string, args: Record<string, unknown>, label: string): Promise<T> {
  const id = ++seq;
  const since = Date.now();
  inflight.set(id, { label, since });
  const slow = setInterval(() => debugLog(`still waiting ${Math.round((Date.now() - since) / 1000)}s: ${label}`), SLOW_MS);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout: no answer after ${CALL_TIMEOUT_MS / 1000}s (${label})`)), CALL_TIMEOUT_MS);
  });
  return Promise.race([invoke<T>(cmd, args), timeout])
    .then((v) => {
      const ms = Date.now() - since;
      if (ms > SLOW_MS) debugLog(`slow ${Math.round(ms / 1000)}s: ${label}`);
      return v;
    })
    .catch((e) => {
      debugLog(`failed after ${Date.now() - since}ms: ${label}: ${String(e)}`);
      throw e;
    })
    .finally(() => {
      clearInterval(slow);
      clearTimeout(timer);
      inflight.delete(id);
    });
}

/** Uncaught errors and rejected promises go to the log too. */
export function captureErrors(): void {
  window.addEventListener("error", (e) => debugLog(`uncaught: ${e.message} at ${e.filename}:${e.lineno}`));
  window.addEventListener("unhandledrejection", (e) => debugLog(`unhandled rejection: ${String(e.reason?.stack ?? e.reason)}`));
}

export const debugLogPath = () => invoke<string | null>("debug_log_path");
