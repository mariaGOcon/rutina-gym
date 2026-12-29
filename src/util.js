export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const LETRA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const uid = () => Math.random().toString(36).slice(2, 9);
export const clave = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fecha = (k) => { const [a, m, d] = k.split('-').map(Number); return new Date(a, m - 1, d); };
export const suma = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const lunesDe = (d) => suma(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -((d.getDay() + 6) % 7));
export const num = (v, dec = 1) => Number(v).toLocaleString('es-ES', { maximumFractionDigits: dec, useGrouping: 'always' });
export const corta = (k) => fecha(k).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
// ['Pecho', 'Tríceps', 'Hombro'] pasa a «Pecho, tríceps y hombro»
export const nombreZonas = (z) => z.map((t, i) => (i ? (i === z.length - 1 ? ' y ' : ', ') + t.toLowerCase() : t)).join('');
