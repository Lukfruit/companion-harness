// Collects the app's modules: the general ones it chose, and its packs' (src/packs/<pack>/<folder>/
// index.ts, given to start()): a pack's module is either its own, or an extension that stands in
// for a module it extends (docs/packs.md). Nothing here names a module.

import { CONTRACT_VERSION, extendModule, type CompanionModule, type ModuleExtension } from "@companion/sdk";
import { setup, type ModuleFile } from "./setup";

const RESERVED = new Set(["core", "settings"]);
const ID = /^[a-z0-9-]{1,64}$/;

/** Where a module came from, for the settings page. */
export interface Origin {
  /** The pack's folder (e.g. "gw2"), or null for a module of the app. */
  pack: string | null;
  /** The name of the module it extends, if it's an extension. */
  extends: string | null;
}

export interface Discovered {
  modules: CompanionModule[];
  origins: Record<string, Origin>;
  rejected: { path: string; reason: string }[];
}

export function discoverModules(): Discovered {
  const app: [string, ModuleFile][] = setup.modules.map((m, i) => [`modules/${m?.manifest?.id ?? i}`, { default: m }]);
  const packs = Object.entries(setup.packModules ?? {});
  const modules: CompanionModule[] = [];
  const origins: Record<string, Origin> = {};
  const rejected: Discovered["rejected"] = [];
  const skip = (path: string, reason: string) => {
    rejected.push({ path, reason });
    console.warn(`[registry] skipped ${path}: ${reason}`);
  };
  const check = (id: string, contract: number) =>
    !ID.test(id) ? `invalid id "${id}"`
    : RESERVED.has(id) ? `id "${id}" is reserved`
    : origins[id] ? `duplicate id "${id}"`
    : contract !== CONTRACT_VERSION ? `written for contract ${contract}, app supports ${CONTRACT_VERSION}`
    : null;
  const packOf = (path: string) => /(?:^|\/)packs\/([^/]+)\//.exec(path)?.[1] ?? null;

  // Modules: the app's, then the packs' own.
  const extensions: [string, ModuleExtension][] = [];
  for (const [path, file] of [...app, ...packs]) {
    const m = file.default;
    if (m && "extends" in (m.manifest ?? {}) && packOf(path)) { extensions.push([path, m as ModuleExtension]); continue; }
    const reason = !m || typeof (m as CompanionModule).mount !== "function" ? "no default export with a mount() function" : check(m.manifest?.id, m.manifest?.contract);
    if (reason) { skip(path, reason); continue; }
    origins[m.manifest.id] = { pack: packOf(path), extends: null };
    modules.push(m as CompanionModule);
  }

  // Extensions stand in for the module they extend: one entry, under the extension's manifest.
  const extendedBy = new Map<string, string>();
  for (const [path, x] of extensions) {
    const { id, contract, extends: base } = x.manifest;
    const at = modules.findIndex((m) => m.manifest.id === base);
    const reason =
      at < 0 ? `extends "${base}", which isn't there`
      : extendedBy.has(base) ? `"${base}" is already extended by ${extendedBy.get(base)}`
      : id === base ? null
      : check(id, contract);
    if (reason || contract !== CONTRACT_VERSION) { skip(path, reason ?? `written for contract ${contract}, app supports ${CONTRACT_VERSION}`); continue; }
    extendedBy.set(base, id);
    delete origins[base];
    origins[id] = { pack: packOf(path), extends: modules[at].manifest.name };
    modules[at] = extendModule(modules[at], x);
    console.info(`[registry] ${id} extends ${base}`);
  }

  modules.sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));
  return { modules, origins, rejected };
}
