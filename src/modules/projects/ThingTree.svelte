<script lang="ts">
  import type { ThingNode } from "@companion/sdk";
  import ThingTree from "./ThingTree.svelte";

  let { node, depth = 0 }: { node: ThingNode; depth?: number } = $props();
  let open = $state(false);
  const amount = (n: number) => (Number.isInteger(n) ? n : Math.round(n * 10) / 10).toLocaleString("en-US");
</script>

<div class="row" style:padding-left="{depth * 18}px">
  {#if node.children.length}
    <button class="link toggle" onclick={() => (open = !open)} aria-label={open ? "Collapse" : "Expand"}><span class="twisty" class:open></span></button>
  {:else}<span class="toggle"></span>{/if}
  {#if node.icon}<img class="item-icon" src={node.icon} alt="" width="20" height="20" />{/if}
  <span class="name" class:good={node.done}>{node.name}</span>
  {#if !node.done && (node.via || node.how)}<span class="small muted how">{node.via ?? node.how}</span>{/if}
  <span class="grow"></span>
  <span class="num small" class:good={node.done}>{amount(node.have)} / {amount(node.need)}</span>
</div>
{#if open}
  {#each node.children as c, i (i)}<ThingTree node={c} depth={depth + 1} />{/each}
{/if}

<style>
  .row { display: flex; align-items: center; gap: 6px; padding-top: 3px; padding-bottom: 3px; border-bottom: 1px solid var(--line); }
  .toggle { width: 18px; display: inline-flex; justify-content: center; }
  .how { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 380px; }
  .grow { flex: 1; }
</style>
