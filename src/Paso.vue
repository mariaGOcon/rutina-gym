<script setup>
import { computed } from 'vue';
import Ic from './Ic.vue';

const p = defineProps({ modelValue: { type: Number, required: true }, paso: { type: Number, default: 1 }, min: { type: Number, default: 0 }, max: { type: Number, default: 999 }, nombre: String, id: String });
const emit = defineEmits(['update:modelValue']);
const ajustar = (v) => Math.min(p.max, Math.max(p.min, Math.round(v * 100) / 100));
const texto = computed(() => String(p.modelValue).replace('.', ','));
const poner = (v) => emit('update:modelValue', ajustar(v));
function escribir(e) {
  const v = parseFloat(e.target.value.replace(',', '.'));
  if (!isNaN(v)) poner(v);
  e.target.value = String(isNaN(v) ? p.modelValue : ajustar(v)).replace('.', ',');
}
</script>

<template>
<span class="paso">
  <button type="button" :aria-label="'Bajar ' + nombre" @click="poner(modelValue - paso)"><Ic n="menos"/></button>
  <input :id="id" :aria-label="nombre" inputmode="decimal" autocomplete="off" :value="texto" @change="escribir" @focus="$event.target.select()">
  <button type="button" :aria-label="'Subir ' + nombre" @click="poner(modelValue + paso)"><Ic n="mas"/></button>
</span>
</template>
