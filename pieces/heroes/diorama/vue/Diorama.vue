<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type DioramaOptions, mount } from '../core/diorama';
import '../core/diorama.css';

const props = defineProps<{
  seed?: number;
  time?: number;
  paused?: boolean;
  speed?: number;
  intensity?: number;
}>();

const root = useTemplateRef<HTMLDivElement>('root');
let piece: PieceInstance<DioramaOptions> | undefined;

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
  <div ref="root" class="sb-diorama"><slot /></div>
</template>
