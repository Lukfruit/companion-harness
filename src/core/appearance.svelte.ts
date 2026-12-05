// Seasonal themes: the whole app changes look while a pack's season runs (GW2: Wintersday).
// The pack's CSS styles its theme class. The user can turn this off in Settings.

import type { Season } from "@companion/sdk";
import { native } from "./native";
import { seasons } from "./packs.svelte";

export const appearance = $state({ seasonal: true, theme: "", badge: null as Season["badge"] | null });

function apply() {
  const on = appearance.seasonal ? seasons().find((s) => s.running) ?? null : null;
  if (appearance.theme && appearance.theme !== on?.theme) document.documentElement.classList.remove(appearance.theme);
  appearance.theme = on?.theme ?? "";
  appearance.badge = on?.badge ?? null;
  if (on) document.documentElement.classList.add(on.theme);
}

export async function startAppearance(): Promise<void> {
  appearance.seasonal = (await native.storageGet<boolean>("core", "seasonalThemes")) !== false;
  apply();
  // Seasons start at midnight; checking every 10 minutes is plenty.
  setInterval(apply, 10 * 60_000);
}

export async function setSeasonal(on: boolean): Promise<void> {
  appearance.seasonal = on;
  apply();
  await native.storageSet("core", "seasonalThemes", on);
}
