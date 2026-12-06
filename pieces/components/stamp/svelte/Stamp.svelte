<script lang="ts">
import type { HTMLButtonAttributes } from 'svelte/elements';
import { classes, mountMark, nextConfirmed, type StampMark, statusText } from '../core/stamp';
import '../core/stamp.css';

interface Props extends Omit<HTMLButtonAttributes, 'type' | 'name' | 'value'> {
  confirmed?: boolean;
  disabled?: boolean;
  mark?: string;
  seed?: number;
  type?: 'submit' | 'button';
  name?: string;
  value?: string;
  onconfirmedchange?: (confirmed: boolean) => void;
}

let {
  confirmed = $bindable(false),
  disabled = false,
  mark,
  seed,
  type = 'submit',
  name,
  value,
  onconfirmedchange,
  onclick,
  class: className,
  children,
  ...rest
}: Props = $props();

let stub: HTMLSpanElement;
let seal: StampMark | undefined;

$effect(() => {
  const instance = mountMark(stub);
  seal = instance;
  return () => {
    instance.destroy();
    seal = undefined;
  };
});

// Declared after the mount effect, so it runs second and the first impression has these values.
$effect(() => {
  seal?.update({ confirmed, mark, seed });
});

function press(event: MouseEvent & { currentTarget: HTMLButtonElement }): void {
  onclick?.(event);
  if (event.defaultPrevented || disabled) return;
  seal?.press();
  const next = nextConfirmed(confirmed, Boolean(disabled));
  if (next === confirmed) return;
  confirmed = next;
  onconfirmedchange?.(next);
}
</script>

<span class={[classes.root, className]}>
  <button {...rest} {type} {name} {value} class={classes.button} {disabled} onclick={press}>
    <span class={classes.label}>{@render children?.()}</span>
    <span bind:this={stub} class={classes.stub} aria-hidden="true"></span>
  </button>
  <span class={classes.status} role="status">{statusText(confirmed, mark)}</span>
</span>
