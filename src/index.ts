// The harness's entry for an app (docs/harness.md): an app's src/main.ts calls `start()` with its
// recipe. The core's pages are loaded only after, so the core reads the recipe while it loads.

import { mount } from "svelte";
import { captureErrors } from "./core/debug";
import { useSetup, type AppSetup } from "./core/setup";
import "./core/theme.css";

export type { AppSetup } from "./core/setup";

export async function start(recipe: AppSetup) {
  useSetup(recipe);
  captureErrors();
  const { default: App } = await import("./core/App.svelte");
  return mount(App, { target: document.getElementById("app")! });
}
