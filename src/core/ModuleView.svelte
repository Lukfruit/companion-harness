<script lang="ts">
  // Mounts one module's view (or settings panel) into a div and unmounts it when the tab changes.
  import type { MountFn, ModuleContext } from "@companion/sdk";

  let { mountFn, ctx }: { mountFn: MountFn; ctx: ModuleContext } = $props();
  let error = $state<string | null>(null);

  function attach(el: HTMLElement) {
    let cleanup: (() => void) | undefined;
    try {
      cleanup = mountFn(el, ctx);
    } catch (err) {
      error = String(err);
      console.error(`[core] ${ctx.manifest.id} failed to mount`, err);
    }
    return () => {
      try { cleanup?.(); } catch (err) { console.error(err); }
      el.replaceChildren();
    };
  }
</script>

{#if error}
  <p class="error">This module failed to draw: {error}</p>
{:else}
  {#key mountFn}
    <div class="mount" {@attach attach}></div>
  {/key}
{/if}

<style>
  .mount { height: 100%; }
  .error { color: var(--bad); }
</style>
