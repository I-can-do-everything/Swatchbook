<script lang="ts">
import type { HTMLAttributes } from 'svelte/elements';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { mount, type ThroughLineOptions, type ThroughLineSide } from '../core/through-line';
import '../core/through-line.css';

interface Props extends HTMLAttributes<HTMLDivElement> {
  progress?: number;
  side?: ThroughLineSide;
}

let { progress, side, class: className, children, ...rest }: Props = $props();

let root: HTMLDivElement;
let piece: PieceInstance<ThroughLineOptions> | undefined;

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
  piece?.update({ progress, side });
});
</script>

<div {...rest} bind:this={root} class={['sb-through-line', className]}>
  {@render children?.()}
</div>
