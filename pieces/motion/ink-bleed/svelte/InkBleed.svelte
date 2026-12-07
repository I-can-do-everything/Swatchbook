<script lang="ts">
import type { HTMLAttributes } from 'svelte/elements';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type InkBleedOptions, mount } from '../core/ink-bleed';
import '../core/ink-bleed.css';

interface Props extends HTMLAttributes<HTMLDivElement> {
  seed?: number;
  progress?: number;
  intensity?: number;
}

let { seed, progress, intensity, class: className, children, ...rest }: Props = $props();

let root: HTMLDivElement;
let piece: PieceInstance<InkBleedOptions> | undefined;

$effect(() => {
  const instance = mount(root);
  piece = instance;
  return () => {
    instance.destroy();
    piece = undefined;
  };
});

// Declared after the mount effect, so it runs second and the first frame has these values.
$effect(() => {
  piece?.update({ seed, progress, intensity });
});
</script>

<div {...rest} bind:this={root} class={['sb-ink-bleed', className]}>
  {@render children?.()}
</div>
