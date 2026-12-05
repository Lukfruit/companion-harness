// Runs the module lifecycle: discover → enable (activate) → disable (deactivate).
// Mounting and unmounting views is done by ModuleView.svelte.

import type { CompanionModule, Json } from "@companion/sdk";
import { createContext, type ContextHandle } from "./context";
import { native } from "./native";
import { access, brand, packs, refreshAccess, withAccess } from "./packs.svelte";
import { discoverModules } from "./registry";
import { registerTool, startAgentBridge } from "./agent.svelte";
import { getShared, setShared, shared } from "./shared.svelte";

const CORE = "core";

export interface Entry {
  module: CompanionModule;
  enabled: boolean;
  notifications: boolean;
  /** True while activated. The ctx itself lives in `handles`, outside reactive state. */
  active: boolean;
  error: string | null;
}

// Kept out of $state so modules get their real ctx object, not a reactive proxy.
const handles = new Map<string, ContextHandle>();

export function contextFor(entry: Entry) {
  return handles.get(entry.module.manifest.id)?.ctx ?? null;
}

interface CorePrefs {
  enabled: Record<string, boolean>;
  notifications: Record<string, boolean>;
}

const discovered = discoverModules();
const rawModules = new Map(discovered.modules.map((m) => [m.manifest.id, m]));

/** The module object as it was exported, not the reactive copy inside `host`. */
export function moduleFor(entry: Entry): CompanionModule {
  return rawModules.get(entry.module.manifest.id)!;
}

export const host = $state({
  entries: discovered.modules.map<Entry>((module) => ({
    module,
    enabled: true,
    notifications: true,
    active: false,
    error: null,
  })),
  rejected: discovered.rejected,
  /** Each module's pack, and what it extends (registry.ts). */
  origins: discovered.origins,
  /** Module id of the open tab, or "settings". */
  tab: discovered.modules[0]?.manifest.id ?? "settings",
  ready: false,
});

/** Open a module's page (or "settings"); remembered for the next start. */
export function openTab(id: string): void {
  host.tab = id;
  void native.storageSet(CORE, "tab", id);
}

/** The module's pack's access (its key), or null when its pack has none. */
export function accessOf(entry: Entry) {
  const pack = host.origins[entry.module.manifest.id]?.pack ?? null;
  const p = withAccess.find((x) => x.pack.id === pack);
  return p ? { access: p.parts.access!, status: access[p.pack.id] ?? { hasKey: false, scopes: [] } } : null;
}

/** Scopes the module needs that its pack's key doesn't give. */
export function missingScopes(entry: Entry): string[] {
  const a = accessOf(entry);
  if (!a) return [];
  const need = entry.module.manifest.permissions ?? [];
  return need.filter((s) => !a.status.scopes.includes(s));
}

export async function startHost(): Promise<void> {
  const list = host.entries.map((e) => ({
    id: e.module.manifest.id,
    permissions: [...(e.module.manifest.permissions ?? []), ...(e.module.manifest.optionalPermissions ?? [])],
  }));
  for (const p of packs) await p.parts.modules?.(list);
  const prefs = await loadPrefs();
  for (const e of host.entries) {
    const id = e.module.manifest.id;
    e.enabled = prefs.enabled[id] ?? true;
    e.notifications = prefs.notifications[id] ?? true;
  }
  // Reopen the page that was open last time, if its module is still there and on.
  const last = await native.storageGet<string>(CORE, "tab");
  if (last === "settings" || host.entries.some((e) => e.enabled && e.module.manifest.id === last)) host.tab = last!;
  await refreshAccess();
  await startAgentBridge();
  registerCoreTools();
  await Promise.all(host.entries.filter((e) => e.enabled).map(activate));
  host.ready = true;
}


export async function setEnabled(entry: Entry, enabled: boolean): Promise<void> {
  entry.enabled = enabled;
  await savePrefs();
  if (enabled) await activate(entry);
  else await deactivate(entry);
  if (!enabled && host.tab === entry.module.manifest.id) openTab("settings");
}

export async function setNotifications(entry: Entry, on: boolean): Promise<void> {
  entry.notifications = on;
  await savePrefs();
}

async function activate(entry: Entry): Promise<void> {
  const id = entry.module.manifest.id;
  if (handles.has(id)) return;
  const module = moduleFor(entry);
  const handle = createContext(module, () => {
    const live = host.entries.find((e) => e.module.manifest.id === id);
    return !!live?.notifications;
  }, host.origins[id]?.pack ?? null);
  handles.set(id, handle);
  entry.active = true;
  entry.error = null;
  try {
    await module.activate?.(handle.ctx);
  } catch (err) {
    entry.error = String(err);
    console.error(`[core] ${id} failed to activate`, err);
  }
}

async function deactivate(entry: Entry): Promise<void> {
  const id = entry.module.manifest.id;
  const handle = handles.get(id);
  if (!handle) return;
  entry.active = false;
  try {
    await moduleFor(entry).deactivate?.();
  } catch (err) {
    console.error(`[core] ${id} deactivate`, err);
  }
  handle.dispose();
  handles.delete(id);
}

async function loadPrefs(): Promise<CorePrefs> {
  const saved = await native.storageGet<CorePrefs>(CORE, "prefs");
  return { enabled: saved?.enabled ?? {}, notifications: saved?.notifications ?? {} };
}

async function savePrefs(): Promise<void> {
  const prefs: CorePrefs = { enabled: {}, notifications: {} };
  for (const e of host.entries) {
    prefs.enabled[e.module.manifest.id] = e.enabled;
    prefs.notifications[e.module.manifest.id] = e.notifications;
  }
  await native.storageSet(CORE, "prefs", prefs as never);
}

// Tools the core itself offers to agents.
function registerCoreTools(): void {
  registerTool("app", {
    name: "status",
    description:
      `Overview of the ${brand} app: which modules are enabled, and for each pack's key (${withAccess.map((p) => p.parts.access!.title).join(", ") || "none"}) whether it is set and its permissions.`,
    run: () => ({
      access: Object.fromEntries(withAccess.map((p) => {
        const s = access[p.pack.id];
        return [p.parts.access!.title, s?.hasKey ? { set: true, permissions: s.scopes } : { set: false }];
      })),
      modules: host.entries.map((e) => ({
        id: e.module.manifest.id,
        name: e.module.manifest.name,
        description: e.module.manifest.description ?? null,
        enabled: e.enabled,
        missingPermissions: missingScopes(e),
      })),
    }),
  });
  registerTool("app", {
    name: "get_shared_values",
    description:
      "List shared values (settings that modules share, such as the research note cost) with their current values.",
    run: async () => {
      const out: Record<string, Json> = {};
      for (const [key, def] of Object.entries(shared.defs)) {
        out[key] = { label: def.label, value: await getShared(key), default: def.default, unit: def.unit ?? null };
      }
      return out;
    },
  });
  registerTool("app", {
    name: "set_shared_value",
    description:
      "Change a shared value, e.g. key \"research-notes.noteCost\" to 50. Use get_shared_values first to see the keys. Only do this when the user asks.",
    input: {
      type: "object",
      properties: { key: { type: "string" }, value: { type: ["number", "string", "boolean"] } },
      required: ["key", "value"],
    },
    run: async (args) => {
      await setShared(String(args.key), args.value as number | string | boolean);
      return { key: args.key, value: await getShared(String(args.key)) };
    },
  });
}
