// The Vite setup every app shares (docs/harness.md). An app's vite.config.ts:
//   import { companionVite } from "companion-harness/vite";
//   export default companionVite({ port: 1420 });

import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath } from "node:url";

/** The harness folder (the real one, when the app links it). */
const harness = fileURLToPath(new URL(".", import.meta.url));

/**
 * @param {{ port: number, alias?: Record<string, string> }} o The dev server's port (the HMR socket
 *   uses the next one), and the app's own aliases (e.g. its pack's shared code).
 */
export function companionVite({ port, alias = {} }) {
  const host = process.env.TAURI_DEV_HOST;
  return defineConfig({
    plugins: [svelte()],
    resolve: {
      alias: [
        // Modules import only from the SDK (isolation rule 1); apps choose general modules by id.
        { find: "@companion/sdk", replacement: `${harness}src/sdk/index.ts` },
        { find: "@companion/harness", replacement: `${harness}src/index.ts` },
        { find: /^@companion\/modules\/([a-z0-9-]+)$/, replacement: `${harness}src/modules/$1/index.ts` },
        ...Object.entries(alias).map(([find, replacement]) => ({ find, replacement })),
      ],
      // One Svelte and one Tauri API for the app and the harness, even when both have node_modules.
      dedupe: ["svelte", "@tauri-apps/api", "@tauri-apps/plugin-opener"],
    },
    clearScreen: false,
    server: {
      port,
      strictPort: true,
      host: host || "127.0.0.1",
      hmr: host ? { protocol: "ws", host, port: port + 1 } : undefined,
      watch: { ignored: ["**/src-tauri/**", "**/rust/**"] },
      fs: { allow: [harness, process.cwd()] },
    },
  });
}
