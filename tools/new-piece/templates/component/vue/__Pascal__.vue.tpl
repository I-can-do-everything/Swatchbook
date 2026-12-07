<script setup lang="ts">
import { computed, useAttrs } from 'vue';
import { classes, nextPressed } from '../core/__slug__';
import '../core/__slug__.css';

defineOptions({ inheritAttrs: false });

const pressed = defineModel<boolean>('pressed', { default: false });

const props = defineProps<{
  disabled?: boolean;
}>();

// Attributes and the class go on the button. A click listener is called from toggle, before
// the toggle itself, so that its preventDefault can stop it.
const attrs = useAttrs();
const buttonAttrs = computed(() => {
  const { onClick: _onClick, ...rest } = attrs;
  return rest;
});

function toggle(event: MouseEvent): void {
  for (const listener of [attrs.onClick].flat()) {
    if (typeof listener === 'function') listener(event);
  }
  if (event.defaultPrevented) return;
  pressed.value = nextPressed(pressed.value, props.disabled);
}
</script>

<template>
  <button
    v-bind="buttonAttrs"
    type="button"
    :class="classes.root"
    :aria-pressed="pressed"
    :disabled="props.disabled"
    @click="toggle"
  >
    <span :class="classes.label"><slot /></span>
  </button>
</template>
