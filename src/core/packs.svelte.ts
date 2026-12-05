// The app's packs (its src/packs/<id>/pack.ts, given to start()): each gives the app a world (docs/packs.md). Started once;
// the rest of the core reads what they give from here and names no game itself.

import { invoke } from "@tauri-apps/api/core";
import { errorTexts, type AccessStatus, type Pack, type PackCore, type PackParts, type Season } from "@companion/sdk";
import { watched } from "./debug";
import { setup } from "./setup";

const found = setup.packs ?? {};

const core: PackCore = {
  invoke: <T>(cmd: string, args: Record<string, unknown> = {}, label?: string) =>
    label ? watched<T>(cmd, args, label) : invoke<T>(cmd, args),
};

export interface Started { pack: Pack; parts: PackParts }

/** Every pack, started (a pack that fails to start is left out and logged). */
export const packs: Started[] = Object.entries(found).flatMap(([path, f]) => {
  try {
    const pack = f.default;
    const parts = pack.start(core);
    if (parts.errorText) errorTexts.push(parts.errorText);
    return [{ pack, parts }];
  } catch (err) {
    console.error(`[packs] ${path} failed to start`, err);
    return [];
  }
});

/** A pack's name by id (its folder name when it isn't loaded). */
export const packName = (id: string) => packs.find((p) => p.pack.id === id)?.pack.name ?? id;

/** The app's name: the first pack's brand, else the app's own. */
export const brand = packs.find((p) => p.parts.brand)?.parts.brand ?? setup.name;

/** Sites modules may open: every pack's. */
export const linkHosts = new Set(packs.flatMap((p) => p.parts.links ?? []));

/** What a pack adds to one of its modules' ctx. */
export function packContext(packId: string | null, moduleId: string): Record<string, unknown> {
  const p = packs.find((x) => x.pack.id === packId);
  return p?.parts.context?.(moduleId) ?? {};
}

/** Packs with account access (a key), and its state per pack id. */
export const withAccess = packs.filter((p) => p.parts.access);
export const access = $state<Record<string, AccessStatus>>({});

export async function refreshAccess(): Promise<void> {
  for (const p of withAccess) {
    try {
      access[p.pack.id] = await p.parts.access!.status();
    } catch (err) {
      console.error(`[packs] ${p.pack.id} access status`, err);
      access[p.pack.id] = { hasKey: true, scopes: [] };
    }
  }
}

/** The packs' seasons (on now or next). */
export const seasons = (now = Date.now()): Season[] => packs.flatMap((p) => p.parts.season?.(now) ?? []);
