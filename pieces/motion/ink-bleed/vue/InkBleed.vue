<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { type InkBleedOptions, mount } from '../core/ink-bleed';
import '../core/ink-bleed.css';

const props = defineProps<{
  seed?: number;
  progress?: number;
  intensity?: number;
}>();

const root = useTemplateRef<HTMLDivElement>('root');
let piece: PieceInstance<InkBleedOptions> | undefined;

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
  <div ref="root" class="sb-ink-bleed"><slot /></div>
</template>
