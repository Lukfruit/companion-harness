<script lang="ts">
  import type { ModuleContext } from "@companion/sdk";
  import { addPerson, changed, st } from "./store.svelte";
  import PersonCard from "./PersonCard.svelte";

  let { ctx: _ }: { ctx: ModuleContext } = $props();

  let newName = $state("");
  const add = () => {
    if (!newName.trim()) return;
    addPerson(newName);
    newName = "";
  };
</script>

<div class="toolbar">
  <input placeholder="Name, e.g. Brother" bind:value={newName} onkeydown={(e) => e.key === "Enter" && add()} />
  <button onclick={add} disabled={!newName.trim()}>Add a person</button>
  <label class="small">Money <input class="unit" placeholder="€" bind:value={st.unit} oninput={changed} /></label>
  <span class="info" data-tip="Money between you and someone: what they paid for you, and what you paid them back. Agents see what you owe.">ⓘ</span>
</div>
{#each st.people as p (p.id)}
  <PersonCard {p} />
{:else}<p class="muted">No one yet. Add someone who pays for things for you, or who you pay for.</p>{/each}

<style>
  input.unit { width: 60px; margin-left: 6px; }
</style>
