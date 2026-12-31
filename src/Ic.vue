<script setup>
const ICONOS = {
  casa: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  pesa: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
  grafica: 'M4 19h16M6 15l4-5 4 3 5-7',
  persona: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4-6 8-6s7 2 8 6',
  mas: 'M12 5v14M5 12h14', menos: 'M5 12h14', atras: 'M15 5l-7 7 7 7', sigue: 'M9 5l7 7-7 7', cerrar: 'M6 6l12 12M18 6L6 18',
  ok: 'M5 12.5l4.5 4.5L19 7.5', lupa: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5', arriba: 'M12 19V5M6 11l6-6 6 6', abajo: 'M12 5v14M6 13l6 6 6-6',
  basura: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', lapiz: 'M4 20l1-4L16 5l3 3L8 19z', reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  compartir: 'M12 15V4M8 7.5L12 4l4 3.5M7 11H5v9h14v-9h-2',
  luna: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  amigos: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.5M18 14.8c2 .7 3.2 2.5 3.5 5.2',
  copa: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 3 1 5 4 5M16 6h4c0 3-1 5-4 5M12 14v4M8 20h8', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8v.1',
};
defineProps({ n: { type: String, required: true } });
</script>

<template>
  <svg viewBox="0 0 24 24" class="ic" aria-hidden="true"><path :d="ICONOS[n]" /></svg>
</template>
