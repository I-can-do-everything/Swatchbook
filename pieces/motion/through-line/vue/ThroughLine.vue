<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { mount, type ThroughLineOptions, type ThroughLineSide } from '../core/through-line';
import '../core/through-line.css';

const props = defineProps<{
  progress?: number;
  side?: ThroughLineSide;
}>();

const root = useTemplateRef<HTMLDivElement>('root');
let piece: PieceInstance<ThroughLineOptions> | undefined;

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
  <div ref="root" class="sb-through-line"><slot /></div>
</template>
