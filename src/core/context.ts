// Builds the one ctx object each module gets. Everything a module can do goes through here.

import { type CompanionModule, type CoreContext, type Json, type ModuleContext, type Unsubscribe } from "@companion/sdk";
import { callService, findService, provideService } from "./services";
import { openUrl } from "@tauri-apps/plugin-opener";

import * as bus from "./bus";
import { native } from "./native";
import { debugLog } from "./debug";
import * as bar from "./bar.svelte";
import { defineShared, getShared, setShared } from "./shared.svelte";
import { registerTool } from "./agent.svelte";
import { linkHosts, packContext } from "./packs.svelte";

const SETTINGS_KEY = "__settings";

export interface ContextHandle {
  ctx: ModuleContext;
  /** Clears every timer and listener the module created. */
  dispose(): void;
}

export function createContext(
  module: CompanionModule,
  canNotify: () => boolean,
  /** The module's pack (it adds its own to the ctx, e.g. GW2's api), or null. */
  pack: string | null = null,
): ContextHandle {
  const { id } = module.manifest;
  const cleanups = new Set<Unsubscribe>();
  const track = (fn: Unsubscribe): Unsubscribe => {
    const wrapped = () => {
      fn();
      cleanups.delete(wrapped);
    };
    cleanups.add(wrapped);
    return wrapped;
  };

  const settingsChanged = `${id}:__settings`;
  const readSettings = async () => ({
    ...(module.defaultSettings ?? {}),
    ...((await native.storageGet<Record<string, Json>>(id, SETTINGS_KEY)) ?? {}),
  });

  const base: CoreContext = {
    manifest: module.manifest,

    storage: {
      get: (key) => native.storageGet(id, guardKey(key)),
      set: (key, value) => native.storageSet(id, guardKey(key), value),
      delete: (key) => native.storageSet(id, guardKey(key), null),
    },

    events: {
      on: async (event, handler) => track(bus.on(event, handler)),
      emit: async (event, data = null) => bus.emit(`${id}:${event}`, data),
    },

    timers: {
      every: async (ms, fn, opts = {}) => {
        ms = Math.max(ms, 1000);
        const timerKey = opts.key ? `__timer_${opts.key}` : null;
        let handle: ReturnType<typeof setTimeout> | undefined;
        let stopped = false;

        const run = async () => {
          // Recorded before running, so a failing job still waits out its cooldown.
          if (timerKey) await native.storageSet(id, timerKey, Date.now());
          await Promise.resolve(fn()).catch((e) => console.error(`[${id}] timer`, e));
        };
        const schedule = (delay: number) => {
          if (stopped) return;
          handle = setTimeout(async () => {
            await run();
            schedule(ms);
          }, delay);
        };

        // Keyed timers pick up where the last run left off, even across restarts.
        let first = opts.immediate ? 0 : ms;
        if (timerKey) {
          const last = await native.storageGet<number>(id, timerKey);
          if (typeof last === "number") first = Math.max(0, last + ms - Date.now());
        }
        schedule(first);
        return track(() => {
          stopped = true;
          clearTimeout(handle);
        });
      },
      lastRun: async (key) => {
        const v = await native.storageGet<number>(id, `__timer_${key}`);
        return typeof v === "number" ? v : null;
      },
      after: async (ms, fn) => {
        const handle = setTimeout(() => Promise.resolve(fn()).catch((e) => console.error(`[${id}] timer`, e)), ms);
        return track(() => clearTimeout(handle));
      },
    },

    shared: {
      define: (key, def) => defineShared(id, key, def),
      get: (fullKey) => getShared(fullKey) as never,
      set: (fullKey, value) => setShared(fullKey, value),
      on: async (fullKey, handler) =>
        track(bus.on(`shared:${fullKey}`, (v) => handler(v as number | string | boolean))),
    },

    services: {
      provide: async (name, fn) => track(provideService(id, name, fn)),
      call: (module, name, args) => callService(module, name, args),
      find: async (name) => findService(name),
    },

    agent: {
      tool: async (tool) => track(registerTool(id, tool)),
    },

    openLink: async (url) => {
      const u = new URL(url);
      if (u.protocol !== "https:" || !linkHosts.has(u.hostname)) throw new Error(`link not allowed: ${u.hostname}`);
      await openUrl(u.toString());
    },

    ticker: {
      post: async (m) => bar.post(id, module.manifest.name, m),
      clear: async (msgId) => bar.clear(id, msgId),
    },

    notify: async (title, body) => {
      if (canNotify()) await native.notify(title, body);
    },

    settings: {
      get: readSettings as CoreContext["settings"]["get"],
      set: async (patch) => {
        const next = { ...(await readSettings()), ...patch };
        await native.storageSet(id, SETTINGS_KEY, next);
        bus.emit(settingsChanged, next);
      },
      onChange: async (handler) =>
        track(bus.on(settingsChanged, (s) => handler(s as Record<string, Json>))),
    },

    log: (...args) => {
      console.log(`[${id}]`, ...args);
      debugLog(`[${id}] ${args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ")}`);
    },
  };

  // The pack's part (e.g. GW2's api and market), for its own modules.
  const ctx = Object.assign(base, packContext(pack, id)) as unknown as ModuleContext;

  // A disabled module's messages leave the bar.
  track(() => bar.clear(id));

  return {
    ctx,
    dispose: () => [...cleanups].forEach((fn) => fn()),
  };
}

// Keys starting with "__" belong to the core (settings).
function guardKey(key: string): string {
  if (key.startsWith("__")) throw new Error(`storage keys starting with "__" are reserved`);
  return key;
}
