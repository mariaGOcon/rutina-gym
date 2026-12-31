import { ref, computed, watchEffect } from 'vue';

// auto sigue el modo claro u oscuro del móvil. Se recuerda en cada móvil, no en la cuenta
export const TEMAS = [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']];
const leer = () => { try { return localStorage.getItem('tema'); } catch { return null; } };
const mq = matchMedia('(prefers-color-scheme: dark)'), sistema = ref(mq.matches);
mq.addEventListener('change', (e) => (sistema.value = e.matches));

export const tema = ref(TEMAS.some(([t]) => t === leer()) ? leer() : 'auto');
const noche = computed(() => tema.value === 'oscuro' || (tema.value === 'auto' && sistema.value));
export function ponerTema(t) { tema.value = t; try { localStorage.setItem('tema', t); } catch { /* sin almacenamiento */ } }

watchEffect(() => {
  document.documentElement.classList.toggle('noche', noche.value);
  document.querySelector('meta[name=theme-color]').content = noche.value ? '#2f2a59' : '#a99ff5';
});
