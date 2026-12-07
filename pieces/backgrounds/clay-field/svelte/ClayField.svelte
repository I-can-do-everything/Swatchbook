<script lang="ts">
import type { HTMLAttributes } from 'svelte/elements';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type ClayFieldOptions, mount } from '../core/clay-field';
import '../core/clay-field.css';

interface Props extends HTMLAttributes<HTMLDivElement> {
  seed?: number;
  time?: number;
  paused?: boolean;
  speed?: number;
  intensity?: number;
  nudgeEvery?: number;
}

let {
  seed,
  time,
  paused,
  speed,
  intensity,
  nudgeEvery,
  class: className,
  children,
  ...rest
}: Props = $props();

let root: HTMLDivElement;
let piece: PieceInstance<ClayFieldOptions> | undefined;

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
  piece?.update({ seed, time, paused, speed, intensity, nudgeEvery });
});
</script>

<div {...rest} bind:this={root} class={['sb-clay-field', className]}>
  {@render children?.()}
</div>
