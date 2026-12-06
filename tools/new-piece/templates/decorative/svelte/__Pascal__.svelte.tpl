<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';
  import type { PieceInstance } from '../../../../shared/runtime/options';
  import { type __Pascal__Options, mount } from '../core/__slug__';
  import '../core/__slug__.css';

  interface Props extends HTMLAttributes<HTMLDivElement> {
__svelteProps__
  }

  let { __propNames__, class: className, children, ...rest }: Props = $props();

  let root: HTMLDivElement;
  let piece: PieceInstance<__Pascal__Options> | undefined;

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
    piece?.update({ __propNames__ });
  });
</script>

<div {...rest} bind:this={root} class={['sb-__slug__', className]}>
  {@render children?.()}
</div>
