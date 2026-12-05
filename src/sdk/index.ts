// @companion/sdk — the only thing a module may import from the app.
// Contract version 1. Every ctx method returns a Promise and passes plain JSON,
// so the same contract can later run across an iframe boundary (see design doc).

import { mount as svelteMount, unmount as svelteUnmount, type Component } from "svelte";

export const CONTRACT_VERSION = 1;

export interface ModuleManifest {
  /** Lowercase letters, digits and dashes. Also the storage and event namespace. */
  id: string;
  /** Tab label. */
  name: string;
  /** Icon name from the core's icon set (see src/core/icons.ts). */
  icon: string;
  /** The module's own semver. */
  version: string;
  /** Contract version the module was written for. */
  contract: 1;
  /**
   * Access scopes the module needs, from its pack's access (for GW2: API key permissions). Without
   * them the core shows a notice instead of the tab.
   */
  permissions?: string[];
  /**
   * Scopes for extra features. The tab still opens without them; authenticated calls fail
   * with "missing_scope:<scope>" until the user's key has every scope listed here and above.
   */
  optionalPermissions?: string[];
  /** One line shown in the settings page. */
  description?: string;
}

export interface TimerOptions {
  /** Run once right away. With `key`: only if the cooldown since the last run is over. */
  immediate?: boolean;
  /**
   * Remember the last run across restarts under this name. The first run after a restart
   * waits for the rest of the cooldown instead of running again straight away.
   */
  key?: string;
}

/** A question an AI agent can ask this module (see Settings → Agent access). */
export interface AgentTool {
  /** Lowercase letters, digits and _. Agents see it as "<module_id>__<name>". */
  name: string;
  /** What it answers and when to use it. Agents read this to decide. */
  description: string;
  /** JSON Schema of the arguments object. */
  input?: Record<string, unknown>;
  /**
   * Answer from data you already have. Don't call the API here.
   * Return plain data (objects, arrays, strings, numbers); it is sent to the agent as JSON.
   */
  run(args: Record<string, Json>): unknown;
}

/** A value any module can read, change and watch. Shown and editable on the Settings page. */
export interface SharedValueDef {
  default: number | string | boolean;
  label: string;
  description?: string;
  /** For numbers. */
  min?: number;
  max?: number;
  step?: number;
  /** Shown after the input, e.g. "copper". */
  unit?: string;
}

/** A message in the app's top bar (the ticker). */
export interface TickerMessage {
  /** Your id for it: posting the same id again replaces it. */
  id: string;
  text: string;
  /** Optional time it's about: the bar adds a live countdown ("in 4:32"), then "now". */
  at?: number;
  /** Optional: removed automatically after this time (epoch ms). */
  until?: number;
}

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type Unsubscribe = () => void;

/**
 * What a module can do. The core's part is `CoreContext`; a pack adds its own to its modules
 * (e.g. GW2's `api` and `market`, declared in "@companion/gw2" by declaration merging).
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ModuleContext extends CoreContext {}

/** The core's part of a module's ctx. */
export interface CoreContext {
  /** This module's manifest. */
  readonly manifest: ModuleManifest;

  storage: {
    get<T = Json>(key: string): Promise<T | null>;
    set(key: string, value: Json): Promise<void>;
    delete(key: string): Promise<void>;
  };

  events: {
    /** Listen to "<module-id>:<event>", e.g. "wallet:updated". */
    on(event: string, handler: (data: Json) => void): Promise<Unsubscribe>;
    /** Emit an event; others receive it as "<your-id>:<event>". */
    emit(event: string, data?: Json): Promise<void>;
  };

  timers: {
    every(ms: number, fn: () => void | Promise<void>, opts?: TimerOptions): Promise<Unsubscribe>;
    /** When a keyed timer last ran (epoch ms), or null. */
    lastRun(key: string): Promise<number | null>;
    after(ms: number, fn: () => void | Promise<void>): Promise<Unsubscribe>;
  };

  /**
   * Shared values: named settings that belong to one module but that any module (or the user,
   * on the Settings page) can read, change and watch. Full keys are "<owner-id>.<key>".
   */
  shared: {
    /** Declare one of your values: it becomes "<your-id>.<key>". */
    define(key: string, def: SharedValueDef): Promise<void>;
    /** Current value, or the default, or null if nobody defined it. */
    get<T extends number | string | boolean>(fullKey: string): Promise<T | null>;
    /** Change any module's value. Type must match its default; numbers are kept within min/max. */
    set(fullKey: string, value: number | string | boolean): Promise<void>;
    /** Called with the new value whenever it changes. */
    on(fullKey: string, handler: (value: number | string | boolean) => void): Promise<Unsubscribe>;
  };

  /**
   * Module-to-module calls. A module offers a named function; others call it by module id and
   * name. Arguments and results are copied as plain JSON. Removed when the module is disabled.
   */
  services: {
    provide(name: string, fn: (args: Json) => unknown): Promise<Unsubscribe>;
    /** Rejects with "no_service:<module>/<name>" if the module isn't there or is disabled. */
    call<T = unknown>(module: string, name: string, args?: Json): Promise<T>;
    /** Ids of the modules offering a service by this name (enabled ones), e.g. every `things` provider. */
    find(name: string): Promise<string[]>;
  };

  agent: {
    /** Offer a tool to AI agents. Removed automatically when the module is disabled. */
    tool(tool: AgentTool): Promise<Unsubscribe>;
  };

  /**
   * The app's top bar: short messages that scroll past whatever tab is open, e.g. "Hammerhart
   * Rumble! in 4:32". Clicking one opens your tab. Your messages go when your module is disabled.
   */
  ticker: {
    post(message: TickerMessage): Promise<void>;
    clear(id: string): Promise<void>;
  };

  /** Show an OS notification, if the user allowed them for this module. */
  notify(title: string, body: string): Promise<void>;

  /** Open a link in the user's browser. Only the sites the packs allow (`links`). */
  openLink(url: string): Promise<void>;

  settings: {
    get<T extends Record<string, Json>>(): Promise<T>;
    set(patch: Record<string, Json>): Promise<void>;
    onChange(handler: (settings: Record<string, Json>) => void): Promise<Unsubscribe>;
  };

  log(...args: unknown[]): void;
}

/** Draws into `el`; returns a function that removes what it drew. */
export type MountFn = (el: HTMLElement, ctx: ModuleContext) => () => void;

export interface CompanionModule {
  manifest: ModuleManifest;
  /** Default settings, merged under whatever the user saved. */
  defaultSettings?: Record<string, Json>;
  /** Background work while the module is enabled. */
  activate?(ctx: ModuleContext): void | Promise<void>;
  /** Extra cleanup. Timers and event listeners are removed for you. */
  deactivate?(): void | Promise<void>;
  /** Draw the module's tab. */
  mount: MountFn;
  /** Optional panel on the settings page. */
  mountSettings?: MountFn;
}

/** Identity function that gives modules type checking. */
export function defineModule(module: CompanionModule): CompanionModule {
  return module;
}

/** A pack extension's manifest: a module's, plus the module it extends. */
export interface ExtensionManifest extends ModuleManifest {
  /** Id of the module this extends (e.g. "projects"). */
  extends: string;
}

/**
 * A pack's extension of a module (src/packs/<pack>/<id>/index.ts): the module with a world's
 * coat of paint, like a subclass of a base class (docs/packs.md). The app shows one module, under
 * this manifest (its id: storage, services, events, tab). Each part given here replaces the
 * base's; parts left out are the base's.
 */
export interface ModuleExtension {
  manifest: ExtensionManifest;
  defaultSettings?: Record<string, Json>;
  /** Replaces the base's. `base` is the module extended: `base.activate?.(ctx)` runs its own ("super"). */
  activate?(ctx: ModuleContext, base: CompanionModule): void | Promise<void>;
  deactivate?(base: CompanionModule): void | Promise<void>;
  mount?: MountFn;
  mountSettings?: MountFn;
}

/** Identity function that gives pack extensions type checking. */
export function defineExtension(extension: ModuleExtension): ModuleExtension {
  return extension;
}

/** The module an extension makes of its base (used by the core). */
export function extendModule(base: CompanionModule, ext: ModuleExtension): CompanionModule {
  const { extends: _base, ...manifest } = ext.manifest;
  return {
    manifest,
    defaultSettings: ext.defaultSettings ?? base.defaultSettings,
    activate: ext.activate ? (ctx) => ext.activate!(ctx, base) : base.activate,
    deactivate: ext.deactivate ? () => ext.deactivate!(base) : base.deactivate,
    mount: ext.mount ?? base.mount,
    mountSettings: ext.mountSettings ?? base.mountSettings,
  };
}

/** Turn a Svelte component that takes `{ ctx }` into a mount function. */
export function svelteView(component: Component<{ ctx: ModuleContext }>): MountFn {
  return (el, ctx) => {
    const instance = svelteMount(component, { target: el, props: { ctx } });
    return () => void svelteUnmount(instance);
  };
}

/** The packs' texts for their error codes (the core adds each pack's `errorText`). */
export const errorTexts: ((code: string) => string | null)[] = [];

/** Read a human message out of an error (e.g. one thrown by a pack's ctx.api). */
export function describeError(err: unknown): string {
  const text = String(err instanceof Error ? err.message : err);
  for (const f of errorTexts) {
    const t = f(text);
    if (t) return t;
  }
  return text;
}

// ---- packs (docs/packs.md) ----

/** What the core gives a pack. */
export interface PackCore {
  /** Call a native (Rust) command; with a label it's timed and shown in the debug log. */
  invoke<T>(cmd: string, args?: Record<string, unknown>, label?: string): Promise<T>;
}

/** Whether the user's key is set, and what it may do. */
export interface AccessStatus { hasKey: boolean; scopes: string[] }

/** A pack's account access: a key the user pastes in Settings, with scopes modules need. */
export interface PackAccess {
  /** Settings heading, e.g. "GW2 API key". */
  title: string;
  /** How to get a key, e.g. "Create a key on your ArenaNet account page, then paste it here." */
  intro: string;
  /** Where keys are made. */
  page: { url: string; text: string };
  /** On a tab that needs access, with no key set. */
  noKey: string;
  status(): Promise<AccessStatus>;
  /** Checks and stores a key; rejects with a readable message. */
  save(key: string): Promise<AccessStatus>;
  clear(): Promise<void>;
}

/** A seasonal look (e.g. Wintersday): on now, or the next run. */
export interface Season {
  /** Class put on the page while it runs (the pack's CSS styles it). */
  theme: string;
  name: string;
  start: number;
  end: number;
  running: boolean;
  /** Shown by the app's name while it runs. */
  badge?: { text: string; title: string };
}

/** What a pack gives the app once started. */
export interface PackParts {
  /** The app's name in the sidebar (e.g. "GW2 Companion"). */
  brand?: string;
  /** Sites modules may open (https only). */
  links?: string[];
  /** Added to the ctx of the pack's own modules (e.g. GW2's `api` and `market`). */
  context?(moduleId: string): Record<string, unknown>;
  access?: PackAccess;
  /** Human text for one of the pack's error codes, or null. */
  errorText?(code: string): string | null;
  season?(now: number): Season | null;
  /**
   * Called once at startup, before any module starts, with every module and the permissions it
   * declares (e.g. so native code checks a module's calls against them).
   */
  modules?(list: { id: string; permissions: string[] }[]): Promise<void> | void;
}

/** A world for the app (src/packs/<id>/pack.ts): the game's data, access, links and looks. */
export interface Pack {
  /** The pack's folder name, e.g. "gw2". */
  id: string;
  name: string;
  start(core: PackCore): PackParts;
}

/** Identity function that gives packs type checking. */
export function definePack(pack: Pack): Pack {
  return pack;
}

// The project planner engine (docs/projects.md): `import { planner } from "@companion/sdk"`.
export * as planner from "./planner";
// What a things provider answers (Projects asks every module offering `things`).
export * from "./things";
