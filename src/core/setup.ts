// What the app gave `start()` (src/index.ts): its name, its general modules, its packs and their
// modules, and how agents know it. Set before the rest of the core loads, which reads it from here.

import type { CompanionModule, ModuleExtension, Pack } from "@companion/sdk";

export type ModuleFile = { default: CompanionModule | ModuleExtension };

export interface AppSetup {
  /** The app's name (the sidebar shows a pack's brand instead, if one gives it). */
  name: string;
  /** General modules the app includes (from `@companion/modules/<id>`). */
  modules: CompanionModule[];
  /** The app's packs: `import.meta.glob("./packs/*\/pack.ts", { eager: true })`. */
  packs?: Record<string, { default: Pack }>;
  /** The packs' modules: `import.meta.glob("./packs/*\/*\/index.ts", { eager: true })`. */
  packModules?: Record<string, ModuleFile>;
  agent: {
    /** The name agents add it under (`claude mcp add … <name>`). */
    name: string;
    /** A question an agent could ask it, for Settings. */
    example: string;
  };
}

export let setup: AppSetup = { name: "Companion", modules: [], agent: { name: "companion", example: "" } };

export function useSetup(s: AppSetup) {
  setup = s;
}
