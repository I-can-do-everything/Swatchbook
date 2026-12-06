<script lang="ts">
import { pieces } from '../lib/pieces.generated';
</script>

<svelte:head><title>Swatchbook server rendering check</title></svelte:head>

<main>
  {#if pieces.length === 0}
    <p>No pieces yet.</p>
  {/if}
  {#each pieces as { id, meta, component: Piece } (id)}
    <section data-piece={id}>
      {#if meta.example?.children}
        <Piece {...meta.example?.props}>{meta.example.children}</Piece>
      {:else}
        <Piece {...meta.example?.props} />
      {/if}
    </section>
  {/each}
</main>
