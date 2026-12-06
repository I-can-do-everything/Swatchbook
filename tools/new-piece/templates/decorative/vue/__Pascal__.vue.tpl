<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type __Pascal__Options, mount } from '../core/__slug__';
import '../core/__slug__.css';

const props = defineProps<{
  seed?: number;
  time?: number;
  paused?: boolean;
  speed?: number;
  intensity?: number;
}>();

const root = useTemplateRef<HTMLDivElement>('root');
let piece: PieceInstance<__Pascal__Options> | undefined;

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
  <div ref="root" class="sb-__slug__"><slot /></div>
</template>
