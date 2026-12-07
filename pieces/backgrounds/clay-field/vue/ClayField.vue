<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type ClayFieldOptions, mount } from '../core/clay-field';
import '../core/clay-field.css';

const props = defineProps<{
  seed?: number;
  time?: number;
  paused?: boolean;
  speed?: number;
  intensity?: number;
  nudgeEvery?: number;
}>();

const root = useTemplateRef<HTMLDivElement>('root');
let piece: PieceInstance<ClayFieldOptions> | undefined;

onMounted(() => {
  if (root.value) piece = mount(root.value, { ...props });
});

watch(
  () => ({ ...props }),
  (options) => piece?.update(options),
);

onBeforeUnmount(() => {
  piece?.destroy();
  piece = undefined;
});
</script>

<template>
  <div ref="root" class="sb-clay-field"><slot /></div>
</template>
