<script lang="ts">
import type { Component } from 'svelte';
import { isMarkup } from '../../shared/harness.js';

interface Props {
  piece: Component<Record<string, unknown>>;
  props: Record<string, unknown>;
  content?: string | undefined;
}

let { piece: Piece, props, content }: Props = $props();
</script>

<!-- Children get one wrapper element, the same in every harness, so screenshots compare. -->
{#if content === undefined}
  <Piece {...props} />
{:else if isMarkup(content)}
  <Piece {...props}><div>{@html content}</div></Piece>
{:else}
  <Piece {...props}><span>{content}</span></Piece>
{/if}
