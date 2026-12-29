<script setup>
import Ic from './Ic.vue';

// e: ejercicio. k: 0 posición inicial, 1 posición final. mueve: alterna las dos
defineProps({ e: { type: Object, required: true }, k: { type: Number, default: 0 }, mueve: Boolean });
// Cada zona es una sola imagen: una fila por ejercicio, dos columnas (inicio y final)
const fondo = (e, k) => ({
  backgroundImage: `url(${import.meta.env.BASE_URL}img/${e.m.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}.webp)`,
  backgroundSize: `200% ${e.de * 100}%`,
  backgroundPosition: `${k * 100}% ${(100 * e.fila) / Math.max(1, e.de - 1)}%`,
});
</script>

<template>
<span class="foto" :class="{ mueve }">
  <template v-if="e.de">
    <i :style="fondo(e, k)"></i>
    <i v-if="mueve" class="dos" :style="fondo(e, 1)"></i>
  </template>
  <Ic v-else n="pesa"/>
</span>
</template>
