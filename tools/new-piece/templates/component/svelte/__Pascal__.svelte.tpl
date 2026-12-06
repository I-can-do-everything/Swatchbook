<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import { classes, nextPressed } from '../core/__slug__';
  import '../core/__slug__.css';

  interface Props extends Omit<HTMLButtonAttributes, 'type' | 'aria-pressed'> {
    pressed?: boolean;
    disabled?: boolean;
    onpressedchange?: (pressed: boolean) => void;
  }

  let {
    pressed = $bindable(false),
    disabled = false,
    onpressedchange,
    onclick,
    class: className,
    children,
    ...rest
  }: Props = $props();

  function toggle(event: MouseEvent & { currentTarget: HTMLButtonElement }): void {
    onclick?.(event);
    const next = nextPressed(pressed, Boolean(disabled));
    if (event.defaultPrevented || next === pressed) return;
    pressed = next;
    onpressedchange?.(next);
  }
</script>

<button
  {...rest}
  type="button"
  class={[classes.root, className]}
  aria-pressed={pressed}
  {disabled}
  onclick={toggle}
>
  <span class={classes.label}>{@render children?.()}</span>
</button>
