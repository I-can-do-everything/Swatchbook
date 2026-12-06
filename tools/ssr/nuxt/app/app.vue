<script setup lang="ts">
import { pieces } from './pieces.generated';
</script>

<template>
  <main>
    <p v-if="pieces.length === 0">No pieces yet.</p>
    <section v-for="piece in pieces" :key="piece.id" :data-piece="piece.id">
      <component :is="piece.component" v-bind="piece.meta.example?.props ?? {}">
        <template v-if="piece.meta.example?.children">{{ piece.meta.example.children }}</template>
      </component>
    </section>
  </main>
</template>
