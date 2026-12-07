<script lang="ts">
import type { HTMLAttributes } from 'svelte/elements';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { mount, type PoolLightFloor, type PoolLightOptions } from '../core/pool-light';
import '../core/pool-light.css';

interface Props extends HTMLAttributes<HTMLDivElement> {
  seed?: number;
  time?: number;
  paused?: boolean;
  speed?: number;
  intensity?: number;
  floor?: PoolLightFloor;
}

let {
  seed,
  time,
  paused,
  speed,
  intensity,
  floor,
  class: className,
  children,
  ...rest
}: Props = $props();

let root: HTMLDivElement;
let piece: PieceInstance<PoolLightOptions> | undefined;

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
  piece?.update({ seed, time, paused, speed, intensity, floor });
});
</script>

<div {...rest} bind:this={root} class={['sb-pool-light', className]}>
  {@render children?.()}
</div>
