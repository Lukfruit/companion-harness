import type { UserConfig } from "vite";

/** The Vite setup every app shares: its dev server port (HMR uses the next), and its own aliases. */
export function companionVite(o: { port: number; alias?: Record<string, string> }): UserConfig;
