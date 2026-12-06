<script setup lang="ts">
import { classes, nextPressed } from '../core/__slug__';
import '../core/__slug__.css';

const pressed = defineModel<boolean>('pressed', { default: false });

const props = defineProps<{
  disabled?: boolean;
}>();

function toggle(): void {
  pressed.value = nextPressed(pressed.value, props.disabled);
}
</script>

<template>
  <button
    type="button"
    :class="classes.root"
    :aria-pressed="pressed"
    :disabled="props.disabled"
    @click="toggle"
  >
    <span :class="classes.label"><slot /></span>
  </button>
</template>
