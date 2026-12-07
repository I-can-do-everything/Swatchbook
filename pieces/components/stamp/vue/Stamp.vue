<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useAttrs, useTemplateRef, watch } from 'vue';
import { classes, mountMark, nextConfirmed, type StampMark, statusText } from '../core/stamp';
import '../core/stamp.css';

defineOptions({ inheritAttrs: false });

const confirmed = defineModel<boolean>('confirmed', { default: false });

const props = defineProps<{
  disabled?: boolean;
  mark?: string;
  seed?: number;
  type?: 'submit' | 'button';
  name?: string;
  value?: string;
}>();

// A class goes on the root, as with any component; every other attribute goes on the button.
// A click listener is called from press, before the stamp, so its preventDefault can stop it.
const attrs = useAttrs();
const buttonAttrs = computed(() => {
  const { class: _class, onClick: _onClick, ...rest } = attrs;
  return rest;
});

const stub = useTemplateRef<HTMLSpanElement>('stub');
let seal: StampMark | undefined;

onMounted(() => {
  if (stub.value) {
    seal = mountMark(stub.value, {
      confirmed: confirmed.value,
      mark: props.mark,
      seed: props.seed,
    });
  }
});

watch(
  () => ({ confirmed: confirmed.value, mark: props.mark, seed: props.seed }),
  (options) => seal?.update(options),
);

onBeforeUnmount(() => {
  seal?.destroy();
  seal = undefined;
});

function press(event: MouseEvent): void {
  for (const listener of [attrs.onClick].flat()) {
    if (typeof listener === 'function') listener(event);
  }
  if (event.defaultPrevented || props.disabled) return;
  seal?.press();
  confirmed.value = nextConfirmed(confirmed.value, props.disabled);
}
</script>

<template>
  <span :class="[classes.root, attrs.class]">
    <button
      v-bind="buttonAttrs"
      :type="props.type ?? 'submit'"
      :class="classes.button"
      :name="props.name"
      :value="props.value"
      :disabled="props.disabled"
      @click="press"
    >
      <span :class="classes.label"><slot /></span>
      <span ref="stub" :class="classes.stub" aria-hidden="true"></span>
    </button>
    <span :class="classes.status" role="status">{{ statusText(confirmed, props.mark) }}</span>
  </span>
</template>
