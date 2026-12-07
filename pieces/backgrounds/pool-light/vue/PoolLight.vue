<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { PieceInstance } from '../../../../shared/runtime/options';
import { mount, type PoolLightFloor, type PoolLightOptions } from '../core/pool-light';
import '../core/pool-light.css';

const props = defineProps<{
  seed?: number;
  time?: number;
  paused?: boolean;
  speed?: number;
  intensity?: number;
  floor?: PoolLightFloor;
}>();

const root = useTemplateRef<HTMLDivElement>('root');
let piece: PieceInstance<PoolLightOptions> | undefined;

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
  <div ref="root" class="sb-pool-light"><slot /></div>
</template>
