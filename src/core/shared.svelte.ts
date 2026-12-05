// Shared values: module-owned settings that any module or the user can change.
// Persisted in the core's storage; changes are broadcast on the bus as "shared:<full key>".

import type { SharedValueDef } from "@companion/sdk";
import * as bus from "./bus";
import { native } from "./native";

type Value = number | string | boolean;

export const shared = $state({
  defs: {} as Record<string, SharedValueDef & { owner: string }>,
  values: {} as Record<string, Value>,
});

let loaded: Promise<void> | null = null;
function load(): Promise<void> {
  loaded ??= native.storageGet<Record<string, Value>>("core", "shared").then((v) => {
    shared.values = v ?? {};
  });
  return loaded;
}

export async function defineShared(owner: string, key: string, def: SharedValueDef): Promise<void> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(key)) throw new Error(`invalid shared key "${key}"`);
  await load();
  shared.defs[`${owner}.${key}`] = { ...def, owner };
}

export async function getShared(fullKey: string): Promise<Value | null> {
  await load();
  const def = shared.defs[fullKey];
  if (!def) return null;
  const v = shared.values[fullKey];
  return typeof v === typeof def.default ? v : def.default;
}

export async function setShared(fullKey: string, value: Value): Promise<void> {
  await load();
  const def = shared.defs[fullKey];
  if (!def) throw new Error(`no shared value "${fullKey}"`);
  if (typeof value !== typeof def.default) throw new Error(`"${fullKey}" takes a ${typeof def.default}`);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`"${fullKey}" must be a finite number`);
    if (def.min !== undefined) value = Math.max(def.min, value);
    if (def.max !== undefined) value = Math.min(def.max, value);
  }
  shared.values[fullKey] = value;
  await native.storageSet("core", "shared", { ...shared.values });
  bus.emit(`shared:${fullKey}`, value);
}

export async function resetShared(fullKey: string): Promise<void> {
  const def = shared.defs[fullKey];
  if (def) await setShared(fullKey, def.default);
}
