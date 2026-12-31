<script setup>
import { reactive, ref, computed, watch, nextTick } from 'vue';
import Ic from './Ic.vue';
import Paso from './Paso.vue';
import Foto from './Foto.vue';
import { EJERCICIOS, MUSCULOS } from './ejercicios.js';
import { DIAS, LETRA, uid, clave, fecha, suma, lunesDe, num, corta, nombreZonas } from './util.js';
import { entrarConGoogle, cerrarSesion, mensajeDeAcceso } from './firebase.js';
import { usarDatos } from './datos.js';
import { usarAmigos } from './amigos.js';
import { TEMAS, tema, ponerTema } from './tema.js';
import { codificarDia, descodificarDia } from './compartir.js';

const base = Object.fromEntries(EJERCICIOS.map((e) => [e.id, e]));
const repsBase = (id) => (base[id]?.u === 's' ? [40, 40, 30] : [12, 10, 10]);
const lineaDe = (id, kg) => ({ x: id, sets: repsBase(id).map((r) => ({ kg, reps: r })) });

const { s, estado, reintentar, guardarYa, guardarEntreno, borrarEntreno, guardarDescanso } = usarDatos();
const ui = reactive({ hoja: null, volver: null, toast: null, buscar: '', filtro: 'Todos', elegidos: [], ficha: null, edita: null, metrica: 'kg', rango: 'todo', punto: null, resumen: null, error: '', entrando: false, propio: { n: '', m: 'Pecho' }, nuevo: null, mes: '', diaCal: null, codigo: '', pasado: null, alPasado: false, amigo: null, exAmigos: 'hip-thrust', ocupado: false, miCodigo: '', falloEnlace: false, invitacion: '', invitado: null });
const hoy = ref(new Date()), pantalla = ref(null), grafico = ref(null), ancho = ref(320);
setInterval(() => (hoy.value = new Date()), 60000);
const hoyK = computed(() => clave(hoy.value));
const E = (id) => base[id] || s.propios.find((p) => p.id === id) || { id, n: 'Ejercicio', en: '', m: '', eq: '', pasos: [], u: 'reps' };
const catalogo = computed(() => [...s.propios, ...EJERCICIOS]);

/* Navegación */
function ir(v) {
  if (v === 'crear') prepararNueva();
  if (v === 'entreno' && !s.vivo) return empezar(diaHoy.value || s.rutina?.dias[0]);
  ui.hoja = null; ui.toast = null; s.vista = v;
  nextTick(() => { if (pantalla.value) pantalla.value.scrollTop = 0; });
}
addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarHoja(); });
function cerrarHoja() {
  if (ui.alPasado && ['picker', 'propio'].includes(ui.hoja)) { ui.alPasado = false; ui.hoja = 'pasado'; return; }
  // Cerrar sin querer no pierde lo que llevabas escrito
  if (ui.hoja === 'pasado' && ui.pasado?.ej) { ui.hoja = null; return avisar('Entreno sin guardar', () => { ui.toast = null; ui.hoja = 'pasado'; }); }
  if (ui.hoja === 'recibido') recordar(''); if (ui.hoja === 'invitado') { recordarInvitacion(''); ui.invitado = null; } if (ui.hoja === 'ficha' && ui.volver) { ui.hoja = ui.volver; ui.volver = null; } else ui.hoja = null; }
function abrir(hoja) { ui.volver = null; ui.alPasado = false; ui.toast = null; ui.hoja = hoja; }
function verFicha(id) { ui.volver = ui.hoja; ui.ficha = id; ui.hoja = 'ficha'; }
let tt;
function avisar(txt, deshacer) { clearTimeout(tt); ui.toast = { txt, deshacer }; tt = setTimeout(() => (ui.toast = null), 5000); }

/* Cuenta */
async function google() {
  ui.error = ''; ui.entrando = true;
  try { await entrarConGoogle(); } catch (e) { ui.error = mensajeDeAcceso(e); }
  ui.entrando = false;
}
// Se espera un momento a que suba lo último antes de cerrar la sesión
async function salir() { await Promise.race([guardarYa(), new Promise((r) => setTimeout(r, 2000))]); await cerrarSesion(); }

/* Crear rutina */
function prepararNueva() { ui.nuevo = { paso: 0, nombre: 'Mi rutina', n: 0, dias: [] }; elegirDias(3); }
function elegirDias(n) { const a = ui.nuevo.dias; ui.nuevo.n = n; while (a.length < n) a.push({ zonas: [], nombre: '', ej: [] }); a.length = n; }
const nd = computed(() => ui.nuevo?.dias[ui.nuevo.paso - 1]);
const nombreDia = (d, i) => d.nombre.trim() || nombreZonas(d.zonas) || 'Día ' + (i + 1);
const deZona = (z) => catalogo.value.filter((e) => e.m === z);
function zona(z) { const d = nd.value, i = d.zonas.indexOf(z); if (i < 0) d.zonas.push(z); else { d.zonas.splice(i, 1); d.ej = d.ej.filter((id) => E(id).m !== z); } }
function ponerEj(id) { const a = nd.value.ej, i = a.indexOf(id); i < 0 ? a.push(id) : a.splice(i, 1); }
function subirPantalla() { nextTick(() => { if (pantalla.value) pantalla.value.scrollTop = 0; }); }
function atras() { if (ui.nuevo.paso) { ui.nuevo.paso--; subirPantalla(); } else ir(s.rutina ? 'rutina' : 'hoy'); }
function seguir() { if (ui.nuevo.paso < ui.nuevo.n) { ui.nuevo.paso++; subirPantalla(); } else crearRutina(); }
function crearRutina() {
  const n = ui.nuevo;
  s.rutina = { nombre: n.nombre.trim() || 'Mi rutina', dias: n.dias.map((d, i) => ({ id: uid(), nombre: nombreDia(d, i), zonas: [...d.zonas], ej: d.ej.map((id) => lineaDe(id, kgInicial(id))) })) };
  s.diaSel = 0; s.vivo = null; ir('rutina'); avisar('Rutina creada. Toca un ejercicio para poner tus series.');
}

/* Rutina */
const dia = computed(() => s.rutina?.dias[Math.min(s.diaSel, s.rutina.dias.length - 1)]);
const cuantos = (d) => d.ej.length + (d.ej.length === 1 ? ' ejercicio' : ' ejercicios');
const numSeries = (d) => d.ej.reduce((t, e) => t + e.sets.length, 0);
const kgInicial = (id) => { const a = anterior(id); return a ? Math.max(...a.sets.map((q) => q[0])) : 0; };
const objetivo = (e) => { const r = e.sets.map((q) => q.reps), u = E(e.x).u; return repsTxt(r, u); };
const carga = (e) => { const k = e.sets.map((q) => q.kg), a = Math.min(...k), b = Math.max(...k); return b ? (a === b ? '' : num(a, 2) + ' a ') + num(b, 2) + ' kg' : E(e.x).pc ? 'Peso corporal' : 'Pon tu peso'; };
const zonasDe = (d) => (d ? [...new Set([...(d.zonas || []), ...d.ej.map((e) => E(e.x).m)])].filter((z) => MUSCULOS.includes(z)) : []);
function abrirPicker() { ui.elegidos = []; ui.buscar = ''; ui.filtro = zonasDe(dia.value).length ? 'De este día' : 'Todos'; abrir('picker'); }
const limpio = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const lista = computed(() => { const q = limpio(ui.buscar.trim()); return catalogo.value.filter((e) => (ui.filtro === 'Todos' || e.m === ui.filtro || (ui.filtro === 'De este día' && !ui.alPasado && (q || zonasDe(dia.value).includes(e.m)))) && (!q || limpio(e.n + ' ' + e.en + ' ' + e.eq).includes(q))); });
function marcar(id) { const i = ui.elegidos.indexOf(id); i < 0 ? ui.elegidos.push(id) : ui.elegidos.splice(i, 1); }
function anadir(ids) {
  if (ui.alPasado) { const a = ui.pasado.ej; ids.forEach((id) => a.push(linPasado(id, lineaDe(id, 0).sets))); ui.pasado.abierto = a.length - ids.length; ui.alPasado = false; ui.volver = null; ui.hoja = 'pasado'; return; }
  ids.forEach((id) => dia.value.ej.push(lineaDe(id, kgInicial(id)))); ui.volver = null; ui.hoja = null; avisar(ids.length === 1 ? E(ids[0]).n + ' añadido' : ids.length + ' ejercicios añadidos'); }
function crearPropio() {
  const n = ui.propio.n.trim(); if (!n) return;
  const e = { id: 'p' + uid(), n, en: 'Ejercicio propio', m: ui.propio.m, eq: 'Propio', pasos: [], u: 'reps' };
  s.propios.push(e); ui.propio.n = '';
  if (s.vista === 'crear') { const d = nd.value; if (!d.zonas.includes(e.m)) d.zonas.push(e.m); d.ej.push(e.id); ui.hoja = null; return; }
  ui.buscar = ''; ui.filtro = 'Todos'; ui.elegidos.push(e.id); ui.hoja = 'picker';
}
function editar(e) { ui.edita = e; abrir('editar'); }
const indice = computed(() => dia.value?.ej.indexOf(ui.edita) ?? -1);
// Al poner el primer peso, las series siguientes que siguen a cero toman el mismo
function ponerKg(sets, i, kg) { sets.forEach((q, j) => { if (j === i || (j > i && !q.kg && !q.ok)) q.kg = kg; }); }
function menosSerie(i) { ui.edita.sets.splice(i, 1); }
function masSerie() { const a = ui.edita.sets; a.push({ ...a[a.length - 1] }); }
function moverDia(n) { const a = s.rutina.dias, i = a.indexOf(dia.value), j = i + n; if (j < 0 || j >= a.length) return; const [x] = a.splice(i, 1); a.splice(j, 0, x); s.diaSel = j; }
function mover(n) { const a = dia.value.ej, i = indice.value, j = i + n; if (j < 0 || j >= a.length) return; const [x] = a.splice(i, 1); a.splice(j, 0, x); ui.edita = a[j]; }
function quitar() { const a = dia.value.ej, i = indice.value, [x] = a.splice(i, 1); ui.hoja = null; avisar(E(x.x).n + ' quitado', () => { a.splice(i, 0, x); ui.toast = null; }); }
function nuevoDia() {
  s.rutina.dias.push({ id: uid(), nombre: 'Día ' + (s.rutina.dias.length + 1), zonas: [], ej: [] }); s.diaSel = s.rutina.dias.length - 1; abrir('dia');
}
function borrarDia() { const a = s.rutina.dias, i = a.indexOf(dia.value), [x] = a.splice(i, 1); s.diaSel = Math.max(0, i - 1); ui.hoja = null; avisar(x.nombre + ' borrado', () => { a.splice(i, 0, x); s.diaSel = i; ui.toast = null; }); }

/* Hoy */
// Toca el día que va después del último que hiciste, sin fijarse en el calendario
const diaHoy = computed(() => { const d = s.rutina?.dias || [], u = ordenados.value[ordenados.value.length - 1]; if (!u) return d[0]; let i = d.findIndex((x) => x.id === u.did); if (i < 0) i = d.findIndex((x) => x.nombre === u.dia); return d[(i + 1) % d.length]; });
const hechoHoy = computed(() => s.logs.some((l) => l.f === hoyK.value));
const semana = computed(() => { const L = lunesDe(fecha(hoyK.value)); return LETRA.map((l, i) => { const f = suma(L, i), k = clave(f); return { l, n: f.getDate(), hoy: k === hoyK.value, hecho: s.logs.some((x) => x.f === k), desc: descansa(k), nombre: DIAS[i] }; }); });
const volumen = (l) => l.ej.reduce((t, e) => t + e.sets.reduce((a, [k, r]) => a + k * r, 0), 0);
const del = (desde) => s.logs.filter((l) => l.f >= desde);
const ultimos30 = computed(() => { const x = del(clave(suma(fecha(hoyK.value), -29))); return { n: x.length, kg: x.reduce((t, l) => t + volumen(l), 0) }; });
const record = computed(() => { let mejor = {}, r = null; for (const l of ordenados.value) for (const e of l.ej) { const m = Math.max(...e.sets.map((q) => q[0])); if (m && mejor[e.x] && m > mejor[e.x]) { if (!r || l.f > r.f) r = { x: e.x, kg: m, f: l.f, antes: mejor[e.x] }; } if (m > (mejor[e.x] || 0)) mejor[e.x] = m; } return r; });
const ordenados = computed(() => [...s.logs].sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : 0)));

/* Descansos */
const descansa = (k) => s.descansos.includes(k) && !s.logs.some((l) => l.f === k);
function ponerDescanso(k, si) {
  const i = s.descansos.indexOf(k); if (si === i >= 0) return;
  si ? s.descansos.push(k) : s.descansos.splice(i, 1); guardarDescanso(k, si);
}

/* Calendario */
const porDia = computed(() => { const m = {}; ordenados.value.forEach((l) => (m[l.f] ||= []).push(l)); return m; });
const mesDe = (k) => k.slice(0, 7);
const primerMes = computed(() => mesDe([HACE2, ordenados.value[0]?.f || HACE2, ...s.descansos].sort()[0]));
const largo = (k, o) => { const t = fecha(k).toLocaleDateString('es-ES', o); return t[0].toUpperCase() + t.slice(1); };
const mes = computed(() => {
  const p = fecha(ui.mes + '-01'), n = new Date(p.getFullYear(), p.getMonth() + 1, 0).getDate();
  const dias = Array.from({ length: n }, (_, i) => { const k = clave(suma(p, i)); return { k, n: i + 1, hecho: !!porDia.value[k], desc: descansa(k), futuro: k > hoyK.value, hoy: k === hoyK.value, txt: largo(k, { weekday: 'long', day: 'numeric', month: 'long' }) }; });
  return { titulo: largo(ui.mes + '-01', { month: 'long', year: 'numeric' }), hueco: (p.getDay() + 6) % 7, dias, total: dias.filter((d) => d.hecho).length, desc: dias.filter((d) => d.desc).length };
});
// Al abrir un mes se enseña el último día entrenado o de descanso
function ponerMes(m) { ui.mes = m; ui.diaCal = [...Object.keys(porDia.value), ...s.descansos].filter((k) => mesDe(k) === m).sort().pop() || null; }
function moverMes(n) { const p = fecha(ui.mes + '-01'); ponerMes(mesDe(clave(new Date(p.getFullYear(), p.getMonth() + n, 1)))); }
function calendario() { ponerMes(mesDe(hoyK.value)); abrir('calendario'); }
const hechoEn = (e) => { const u = E(e.x).u; return e.sets.some((q) => q[0]) ? Object.entries(e.sets.reduce((o, [k, r]) => (((o[k] ||= []).push(r)), o), {})).map(([k, r]) => num(k, 2) + ' kg × ' + r.join(', ')).join(' · ') : e.sets.map((q) => q[1]).join(', ') + ' ' + u; };

/* Entrenos pasados: los que hiciste antes de usar la app, o uno que olvidaste apuntar */
const HACE2 = clave(suma(new Date(), -730));
const fechaMala = computed(() => !ui.pasado?.f || ui.pasado.f > hoyK.value || ui.pasado.f < HACE2);
function pasado(f) { ui.pasado = { id: null, f: f || clave(suma(fecha(hoyK.value), -1)), did: null, dia: '', ej: null, abierto: 0 }; abrir('pasado'); }
// Cada ejercicio viene relleno con lo último apuntado o, si no hay nada, con lo de la rutina
const linPasado = (id, sets) => { const a = anterior(id); return { x: id, sets: a ? a.sets.map(([kg, reps]) => ({ kg, reps })) : sets.map((q) => ({ ...q })) }; };
function quePasado(d) { Object.assign(ui.pasado, d ? { did: d.id, dia: d.nombre, ej: d.ej.map((e) => linPasado(e.x, e.sets)) } : { did: null, dia: 'Entreno libre', ej: [] }); }
function corregir(l) { ui.pasado = { id: l.id, f: l.f, did: l.did, dia: l.dia, abierto: 0, ej: l.ej.map((e) => ({ x: e.x, sets: e.sets.map(([kg, reps]) => ({ kg, reps })) })) }; abrir('pasado'); }
const resumenLin = (e) => (faltanKg(e) ? 'Pon los kilos' : hechoEn({ x: e.x, sets: e.sets.map((q) => [q.kg, q.reps]) }));
const faltanKg = (e) => !E(e.x).pc && E(e.x).u !== 's' && !e.sets.some((q) => q.kg);
function pickerPasado() { ui.elegidos = []; ui.buscar = ''; ui.filtro = 'Todos'; abrir('picker'); ui.alPasado = true; }
function verDia(f) { ui.pasado = null; ui.mes = mesDe(f); ui.diaCal = f; ui.toast = null; ui.hoja = 'calendario'; }
function guardarPasado() {
  const mal = ui.pasado.ej.findIndex(faltanKg); if (mal >= 0) { ui.pasado.abierto = mal; ui.pasado.aviso = true; return; }
  const p = ui.pasado, log = { id: p.id || uid(), f: p.f, did: p.did, dia: p.dia.trim() || 'Entreno libre', ej: p.ej.map((e) => ({ x: e.x, sets: e.sets.map((q) => [q.kg, q.reps]) })) };
  const i = s.logs.findIndex((l) => l.id === p.id), antes = s.logs[i]?.f; i < 0 ? s.logs.push(log) : s.logs.splice(i, 1, log);
  guardarEntreno(log, antes);
  ponerDescanso(log.f, false);
  // Si es lo último que hiciste de un ejercicio, la rutina empieza con esos kilos
  log.ej.forEach((e) => { if (anterior(e.x)?.f === log.f) s.rutina?.dias.forEach((d) => d.ej.forEach((r) => { if (r.x === e.x) r.sets.forEach((q, k) => { const h = e.sets[k]; if (h && h[0] > q.kg) q.kg = h[0]; }); })); });
  guardarYa(); verDia(log.f);
}
function borrarPasado() { const i = s.logs.findIndex((l) => l.id === ui.pasado.id), [l] = s.logs.splice(i, 1); borrarEntreno(l); ui.pasado = null; ui.hoja = null; avisar('Entreno borrado', () => { s.logs.push(l); guardarEntreno(l); ui.toast = null; }); }

/* Compartir un día */
const repsTxt = (r, u) => (new Set(r).size === 1 ? `${r.length} × ${r[0]} ${u}` : `${r.join(', ')} ${u}`);
const recibido = computed(() => (ui.codigo ? descodificarDia(ui.codigo, base, MUSCULOS) : null));
const lleno = computed(() => (s.rutina?.dias.length || 0) >= 7);
const enlace = computed(() => (dia.value ? location.origin + location.pathname + '#dia=' + codificarDia(dia.value, E, base, s.user.nombre) : ''));
const puedeCompartir = !!navigator.share;
async function copiarEnlace() { try { await navigator.clipboard.writeText(enlace.value); cerrarHoja(); avisar('Enlace copiado. Pégalo donde quieras.'); } catch { avisar('No he podido copiarlo. Mantén pulsado el enlace para copiarlo.'); } }
async function compartir() {
  try { await navigator.share({ title: dia.value.nombre, text: `Te paso mi día de ${dia.value.nombre.toLowerCase()} para que lo añadas a tu rutina:`, url: enlace.value }); cerrarHoja(); } catch (e) { if (e.name !== 'AbortError') copiarEnlace(); }
}
// Lo recibido se guarda en el móvil hasta que se añade o se cierra, por si antes hay que entrar con Google
const PENDIENTE = 'dia-recibido';
function recordar(c) { ui.codigo = c; try { c ? localStorage.setItem(PENDIENTE, c) : localStorage.removeItem(PENDIENTE); } catch { /* sin almacenamiento */ } }
function abrirRecibido() { if (!ui.codigo) return; if (recibido.value) abrir('recibido'); else { recordar(''); avisar('El enlace está incompleto. Pide que te lo envíen otra vez.'); } }
function mirarEnlace() {
  const c = location.hash.match(/^#dia=([\w-]+)/)?.[1];
  if (c) { history.replaceState(null, '', location.pathname + location.search); recordar(c); } else if (!ui.codigo) { try { ui.codigo = localStorage.getItem(PENDIENTE) || ''; } catch { /* sin almacenamiento */ } }
  if (c && estado.fase === 'lista') abrirRecibido();
  const v = location.hash.match(/^#amigo=(\w{20,40})$/)?.[1];
  if (v) { history.replaceState(null, '', location.pathname + location.search); ui.invitado = null; recordarInvitacion(v); } else if (!ui.invitacion) { try { ui.invitacion = localStorage.getItem(INVITACION) || ''; } catch { /* sin almacenamiento */ } }
  if (v && estado.fase === 'lista') abrirInvitacion();
}
function anadirRecibido() {
  const r = recibido.value; if (!r || lleno.value) return;
  const ej = r.ej.map(({ e, propio, reps }) => {
    let id = e.id;
    if (propio) {
      const ya = s.propios.find((p) => p.m === e.m && limpio(p.n) === limpio(e.n)); id = ya?.id;
      if (!id) { id = 'p' + uid(); s.propios.push({ id, n: e.n, en: 'Ejercicio propio', m: e.m, eq: 'Propio', pasos: [], u: 'reps' }); }
    }
    const kg = kgInicial(id); return { x: id, sets: reps.map((q) => ({ kg, reps: q })) };
  });
  s.rutina ||= { nombre: 'Mi rutina', dias: [] };
  s.rutina.dias.push({ id: uid(), nombre: r.nombre, zonas: r.zonas, ej }); s.diaSel = s.rutina.dias.length - 1;
  recordar(''); ir('rutina'); avisar(r.nombre + ', añadido a tu rutina');
}

// La pestaña del día elegido siempre a la vista
watch(() => [s.diaSel, s.vista], () => nextTick(() => { const b = pantalla.value?.querySelector('.tabs [aria-pressed=true]'); if (b) b.parentElement.scrollLeft = b.offsetLeft - 20; }), { flush: 'post' });

/* Amigos */
// Mejor serie: más kilos y, con los mismos kilos, más repeticiones
const mejorQue = (a, b) => a[0] - b[0] || a[1] - b[1];
const mio = computed(() => {
  const marcas = {}, avisos = [];
  for (const l of ordenados.value) {
    const rec = [];
    for (const e of l.ej) { if (!base[e.x]) continue; const m = [...e.sets].sort(mejorQue).pop(), a = marcas[e.x]; if (a && (m[0] > a[0] || (!m[0] && !a[0] && m[1] > a[1]))) rec.push([e.x, m[0], m[1], a[0] || a[1]]); if (!a || mejorQue(m, a) > 0) marcas[e.x] = [m[0], m[1]]; }
    avisos.push({ f: l.f, dia: l.dia, n: l.ej.length, rec });
  }
  return { id: 'yo', nombre: 'Tú', marcas, avisos: avisos.slice(-6) };
});
const { amigos, crearEnlace, mirar, aceptar, quitar: dejarAmigo, reintentar: recargarAmigos } = usarAmigos({ estado, base, mio: () => mio.value, nombre: () => s.user.nombre });
const gente = computed(() => [mio.value, ...amigos.lista]);
const hace = (f) => { const d = Math.round((fecha(hoyK.value) - fecha(f)) / 864e5); return d <= 0 ? 'Hoy' : d === 1 ? 'Ayer' : d < 7 ? 'Hace ' + d + ' días' : corta(f); };
const novedades = (quien) => quien.flatMap((p) => p.avisos.map((a) => ({ ...a, p }))).sort((a, b) => (a.f < b.f ? 1 : a.f > b.f ? -1 : b.rec.length - a.rec.length));
const deAmigos = computed(() => novedades(amigos.lista).slice(0, 8));
const muro = computed(() => novedades(gente.value).slice(0, 12));
const marcaTxt = (x, m) => (m[0] ? num(m[0], 2) + ' kg' : m[1] + ' ' + E(x).u);
const subida = ([x, kg, r, antes]) => '+' + num((kg || r) - antes, 2) + ' ' + (kg ? 'kg' : E(x).u);
const inicialDe = (p) => (p.id === 'yo' ? s.user.nombre || '?' : p.nombre)[0].toUpperCase();
// Solo ejercicios que has hecho tú y al menos un amigo
const conQuien = (x) => amigos.lista.filter((p) => p.marcas[x]);
const nombres = (l) => new Intl.ListFormat('es').format(l.map((p) => p.nombre));
const comparables = computed(() => Object.keys(mio.value.marcas).filter((x) => conQuien(x).length).sort((a, b) => conQuien(b).length - conQuien(a).length || E(a).n.localeCompare(E(b).n)));
const sinMarca = computed(() => amigos.lista.filter((p) => !p.marcas[exAmigos.value]));
const exAmigos = computed(() => (comparables.value.includes(ui.exAmigos) ? ui.exAmigos : comparables.value[0]));
const ranking = computed(() => { const x = exAmigos.value; if (!x) return []; const l = gente.value.filter((p) => p.marcas[x]).map((p) => ({ p, m: p.marcas[x] })).sort((a, b) => mejorQue(b.m, a.m)), v = (m) => (l[0].m[0] ? m[0] : m[1]); return l.map((q) => ({ ...q, ancho: Math.max(6, Math.round((100 * v(q.m)) / v(l[0].m))) })); });
const amigo = computed(() => amigos.lista.find((p) => p.id === ui.amigo));
const duelo = computed(() => { if (!amigo.value) return []; const a = mio.value.marcas, b = amigo.value.marcas; return Object.keys(a).filter((x) => b[x]).map((x) => ({ x, a: a[x], b: b[x], g: Math.sign(mejorQue(a[x], b[x])) })).sort((p, q) => E(p.x).n.localeCompare(E(q.x).n)); });
function verAmigo(p) { if (p.id === 'yo') return; ui.amigo = p.id; abrir('amigo'); }
async function quitarAmigo() {
  const p = amigo.value; ui.ocupado = true;
  try { await dejarAmigo(p.id); ui.hoja = null; avisar(p.nombre + ' ya no está en tus amigos'); } catch { ui.hoja = null; avisar('No se ha podido quitar. Comprueba la conexión.'); }
  ui.ocupado = false;
}

/* Invitar */
const enlaceAmigo = computed(() => (ui.miCodigo ? location.origin + location.pathname + '#amigo=' + ui.miCodigo : ''));
async function invitar() {
  ui.miCodigo = ''; ui.falloEnlace = false; abrir('invitar');
  try { ui.miCodigo = await crearEnlace(); } catch { ui.falloEnlace = true; }
}
async function copiarInvitacion() { try { await navigator.clipboard.writeText(enlaceAmigo.value); cerrarHoja(); avisar('Enlace copiado. Pégalo donde quieras.'); } catch { avisar('No he podido copiarlo. Mantén pulsado el enlace para copiarlo.'); } }
async function enviarInvitacion() {
  try { await navigator.share({ title: 'Rutina de gym', text: 'Añádeme como amigo y comparamos récords:', url: enlaceAmigo.value }); cerrarHoja(); } catch (e) { if (e.name !== 'AbortError') copiarInvitacion(); }
}
// La invitación recibida se guarda en el móvil, por si antes hay que entrar con Google
const INVITACION = 'invitacion-recibida';
function recordarInvitacion(c) { ui.invitacion = c; try { c ? localStorage.setItem(INVITACION, c) : localStorage.removeItem(INVITACION); } catch { /* sin almacenamiento */ } }
async function abrirInvitacion() {
  const c = ui.invitacion; if (!c || ui.invitado) return;
  let i; try { i = await mirar(c); } catch { return avisar('No he podido abrir la invitación. Comprueba la conexión y vuelve a tocar el enlace.'); }
  if (c !== ui.invitacion || estado.fase !== 'lista') return;
  if (!i || i.propia || i.ya) { recordarInvitacion(''); return avisar(!i ? 'La invitación ha caducado. Pide un enlace nuevo.' : i.propia ? 'Este enlace es el tuyo. Envíaselo a otra persona.' : 'Ya sois amigos.'); }
  ui.invitado = i; if (!ui.hoja) abrir('invitado');
}
async function aceptarAmigo() {
  const i = ui.invitado; ui.ocupado = true;
  try { await aceptar(i); ir('amigos'); avisar(i.nombre + ' y tú ya sois amigos'); recordarInvitacion(''); ui.invitado = null; }
  catch (e) { const sinRed = e.code !== 'permission-denied'; if (!sinRed) { recordarInvitacion(''); ui.invitado = null; } ui.hoja = null; avisar(sinRed ? 'No se ha podido aceptar. Comprueba la conexión y vuelve a tocar el enlace.' : 'La invitación ya no vale. Pide un enlace nuevo.'); if (sinRed) ui.invitado = null; }
  ui.ocupado = false;
}

/* Entreno */
function anterior(id) { for (let i = ordenados.value.length - 1; i >= 0; i--) { const e = ordenados.value[i].ej.find((x) => x.x === id); if (e) return { f: ordenados.value[i].f, sets: e.sets }; } return null; }
function empezar(d) {
  if (!d) return ir('crear');
  if (!d.ej.length) { s.diaSel = s.rutina.dias.indexOf(d); ir('rutina'); return avisar('Añade ejercicios a este día para empezar'); }
  if (!s.vivo) s.vivo = { dia: d.id, nombre: d.nombre, i: 0, ej: d.ej.map((e) => ({ x: e.x, sets: e.sets.map((q) => ({ kg: q.kg, reps: q.reps, ok: false })) })) };
  ui.hoja = null; ui.toast = null; s.vista = 'entreno'; nextTick(() => { if (pantalla.value) pantalla.value.scrollTop = 0; });
}
const act = computed(() => s.vivo?.ej[s.vivo.i]);
const hechas = (e) => e.sets.filter((q) => q.ok).length;
const avance = computed(() => { if (!s.vivo) return 0; const t = s.vivo.ej.reduce((a, e) => a + e.sets.length, 0); return Math.round((100 * s.vivo.ej.reduce((a, e) => a + hechas(e), 0)) / (t || 1)); });
function otraSerie() { const a = act.value.sets, u = a[a.length - 1]; a.push({ kg: u ? u.kg : 0, reps: u ? u.reps : 10, ok: false }); }
function siguiente() { const n = s.vivo.ej.findIndex((e, i) => i > s.vivo.i && hechas(e) < e.sets.length); s.vivo.i = n < 0 ? Math.max(0, s.vivo.ej.findIndex((e) => hechas(e) < e.sets.length)) : n; if (pantalla.value) pantalla.value.scrollTop = 0; }
function terminar() {
  const v = s.vivo, ej = v.ej.map((e) => ({ x: e.x, sets: e.sets.filter((q) => q.ok).map((q) => [q.kg, q.reps]) })).filter((e) => e.sets.length);
  if (!ej.length) { s.vivo = null; ir('hoy'); return avisar('Entreno descartado, no había series marcadas'); }
  const records = ej.map((e) => { const m = Math.max(...e.sets.map((q) => q[0])); const a = Math.max(0, ...s.logs.flatMap((l) => l.ej.filter((x) => x.x === e.x).flatMap((x) => x.sets.map((q) => q[0])))); return a && m > a ? { x: e.x, kg: m, mas: m - a } : null; }).filter(Boolean);
  const log = { id: uid(), f: clave(new Date()), did: v.dia, dia: v.nombre, ej };
  s.logs.push(log); ponerDescanso(log.f, false); guardarEntreno(log);
  const d = s.rutina?.dias.find((x) => x.id === v.dia); let sube = 0;
  d?.ej.forEach((e) => { const h = v.ej.find((x) => x.x === e.x); let si = false; e.sets.forEach((q, i) => { const r = h?.sets[i]; if (r?.ok && r.kg > q.kg) { q.kg = r.kg; si = true; } }); if (si) sube++; });
  guardarYa(); // sin esperar: al terminar es fácil cerrar la app enseguida
  ui.resumen = { dia: v.nombre, ej: ej.length, series: ej.reduce((a, e) => a + e.sets.length, 0), kg: volumen(log), records, sube };
  s.exSel = records[0]?.x || ej[0].x; s.vivo = null; ir('hoy'); ui.hoja = 'resumen';
}
function descartar() { s.vivo = null; ir('hoy'); }

/* Subir peso */
// 12 repeticiones o más en la primera serie, o 10 en las siguientes, y toca subir. Con poco peso se sube de 1 en 1
const masKg = (kg) => Math.round((kg + (kg < 10 ? 1 : 2.5)) * 100) / 100;
const subir = computed(() => {
  const e = act.value; if (!e || E(e.x).u === 's') return null;
  const i = e.sets.findLastIndex((q) => q.ok), sig = e.sets.findIndex((q, j) => j > i && !q.ok); if (sig < 0) return null;
  let kg, reps;
  if (i < 0) [kg, reps] = (anterior(e.x)?.sets || []).filter((q) => q[1] >= 12).sort((a, b) => b[0] - a[0])[0] || [];
  else if (e.sets[i].reps >= (i ? 10 : 12)) ({ kg, reps } = e.sets[i]);
  if (!kg || e.no === i) return null;
  const a = masKg(kg); return e.sets[sig].kg < a ? { i, kg, reps, a } : null;
});
function subirPeso() { const { i, a } = subir.value; act.value.sets.forEach((q, j) => { if (j > i && !q.ok && q.kg < a) q.kg = a; }); }

/* Progreso */
const conDatos = computed(() => { const c = {}; s.logs.forEach((l) => l.ej.forEach((e) => (c[e.x] = (c[e.x] || 0) + 1))); return Object.keys(c).sort((a, b) => c[b] - c[a] || E(a).n.localeCompare(E(b).n)); });
const exSel = computed(() => (conDatos.value.includes(s.exSel) ? s.exSel : conDatos.value[0]));
const sinPeso = computed(() => !!exSel.value && !s.logs.some((l) => l.ej.some((e) => e.x === exSel.value && e.sets.some((q) => q[0]))));
const unidad = computed(() => (sinPeso.value ? (E(exSel.value).u === 's' ? 's' : 'reps') : 'kg'));
const METRICAS = [['kg', 'Peso máximo'], ['rm', '1RM estimada'], ['vol', 'Volumen']];
const medir = (sets, m) => sinPeso.value ? Math.max(...sets.map((q) => q[1])) : m === 'kg' ? Math.max(...sets.map((q) => q[0])) : m === 'rm' ? Math.max(...sets.map((q) => (q[1] > 1 ? q[0] * (1 + q[1] / 30) : q[0]))) : sets.reduce((t, q) => t + q[0] * q[1], 0);
const puntos = computed(() => {
  const dias = { mes: 30, tres: 90, todo: 9999 }[ui.rango], min = clave(suma(fecha(hoyK.value), -dias)); const m = {};
  ordenados.value.forEach((l) => l.ej.forEach((e) => { if (e.x === exSel.value && l.f >= min) (m[l.f] ||= []).push(...e.sets); }));
  return Object.keys(m).sort().map((f) => ({ f, sets: m[f], v: medir(m[f], ui.metrica) }));
});
const cambio = computed(() => { const p = puntos.value; if (!p.length) return null; const a = p[0].v, b = p[p.length - 1].v; return { v: b, dif: b - a, pct: a ? Math.round((100 * (b - a)) / a) : 0 }; });
const linea = computed(() => {
  const p = puntos.value, W = ancho.value, H = 210, x0 = 44, x1 = W - 16, y0 = 178, y1 = 30; if (!p.length) return null;
  let lo = Math.min(...p.map((q) => q.v)), hi = Math.max(...p.map((q) => q.v)); const br = Math.max(hi - lo, hi * 0.08, 1) / 3, mag = 10 ** Math.floor(Math.log10(br)), st = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= br);
  lo = Math.max(0, Math.floor(lo / st) * st); hi = Math.ceil(hi / st) * st; if (hi === lo) hi += st;
  const t0 = +fecha(p[0].f), t1 = +fecha(p[p.length - 1].f), X = (f) => (t1 === t0 ? (x0 + x1) / 2 : x0 + ((fecha(f) - t0) / (t1 - t0)) * (x1 - x0)), Y = (v) => y0 - ((v - lo) / (hi - lo)) * (y0 - y1);
  const pts = p.map((q) => ({ ...q, x: X(q.f), y: Y(q.v) })), ticks = []; for (let v = lo; v <= hi + 1e-6; v += st) ticks.push({ v, y: Y(v) });
  return { W, H, x0, x1, y0, pts, ticks, d: 'M' + pts.map((q) => q.x.toFixed(1) + ' ' + q.y.toFixed(1)).join('L') };
});
const sel = computed(() => (linea.value ? linea.value.pts[ui.punto ?? linea.value.pts.length - 1] || linea.value.pts[linea.value.pts.length - 1] : null));
function apuntar(e) { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) * linea.value.W) / r.width; let m = 0; linea.value.pts.forEach((q, i) => { if (Math.abs(q.x - x) < Math.abs(linea.value.pts[m].x - x)) m = i; }); ui.punto = m; }
function flecha(n) { const t = linea.value.pts.length; ui.punto = Math.min(t - 1, Math.max(0, (ui.punto ?? t - 1) + n)); }
watch([exSel, () => ui.metrica, () => ui.rango], () => (ui.punto = null));
const semanas = computed(() => { const L = lunesDe(fecha(hoyK.value)), max = s.rutina?.dias.length || 1; return Array.from({ length: 8 }, (_, i) => { const a = suma(L, -7 * (7 - i)), b = clave(suma(a, 6)), n = new Set(s.logs.filter((l) => l.f >= clave(a) && l.f <= b).map((l) => l.f)).size; return { n, max, k: clave(a), ya: i === 7 }; }); });
const seriesTxt = (sets) => sinPeso.value ? sets.map((q) => q[1]).join(', ') + ' ' + unidad.value : Object.entries(sets.reduce((o, [k, r]) => (((o[k] ||= []).push(r)), o), {})).map(([k, r]) => num(k, 2) + ' kg × ' + r.join(', ')).join(' · ');
const ro = new ResizeObserver(([e]) => { if (e.contentRect.width) ancho.value = Math.round(e.contentRect.width); });
watch(grafico, (n, a) => { if (a) ro.unobserve(a); if (n) ro.observe(n); }, { flush: 'post' });

addEventListener('hashchange', mirarEnlace); mirarEnlace();

// Al entrar con otra cuenta se empieza de cero en pantalla; quien no tiene rutina va directo a crearla
watch(() => estado.fase, (f) => { if (f === 'lista') { Object.assign(ui, { hoja: null, toast: null, edita: null, resumen: null, nuevo: null, pasado: null, invitado: null, amigo: null }); ir(s.rutina ? 'hoy' : 'crear'); abrirRecibido(); abrirInvitacion(); } });
</script>

<template>
  <div class="app">
  <main ref="pantalla" class="pantalla" :class="[s.vista, { oscura: estado.fase !== 'lista' }]">

    <!-- ACCESO -->
    <section v-if="estado.fase === 'fuera'" class="acceso">
      <svg class="dibujo" viewBox="0 0 390 330" role="img" aria-label="Barra cargada con discos entre hojas">
        <circle cx="306" cy="78" r="46" fill="#d9f57c"/>
        <path d="M60 262C20 190 36 96 104 40c44 62 50 150 4 222z" fill="#a99ff5"/><path d="M104 40C92 120 84 190 82 262" stroke="#1a1a1c" stroke-width="3" fill="none"/>
        <path d="M96 110L58 128M92 150l-44 20M87 192l-36 18M98 110l28 14M94 150l36 14M88 192l34 12" stroke="#1a1a1c" stroke-width="3"/>
        <path d="M330 262c-52-28-70-84-46-140 50 26 74 84 46 140z" fill="#fff"/><path d="M284 122c12 50 26 96 46 140" stroke="#1a1a1c" stroke-width="3" fill="none"/>
        <path d="M190 262c-34-44-30-104 14-146 34 48 26 108-14 146z" fill="#6a5bd8"/>
        <rect x="-10" y="206" width="410" height="12" rx="6" fill="#e9e8ef"/><rect x="-10" y="213" width="410" height="5" fill="#b9b6c9"/>
        <g><rect x="38" y="140" width="30" height="144" rx="12" fill="#d9f57c"/><path d="M56 140h0a12 12 0 0 1 12 12v120a12 12 0 0 1-12 12z" fill="#b5d550"/><rect x="74" y="164" width="22" height="96" rx="9" fill="#a99ff5"/><path d="M87 164a9 9 0 0 1 9 9v78a9 9 0 0 1-9 9z" fill="#8a7de6"/><rect x="102" y="196" width="12" height="32" rx="4" fill="#fff"/></g>
        <g><rect x="322" y="140" width="30" height="144" rx="12" fill="#d9f57c"/><path d="M340 140a12 12 0 0 1 12 12v120a12 12 0 0 1-12 12z" fill="#b5d550"/><rect x="294" y="164" width="22" height="96" rx="9" fill="#a99ff5"/><path d="M307 164a9 9 0 0 1 9 9v78a9 9 0 0 1-9 9z" fill="#8a7de6"/><rect x="276" y="196" width="12" height="32" rx="4" fill="#fff"/></g>
        <ellipse cx="195" cy="292" rx="180" ry="10" fill="#0d0d0f"/>
      </svg>
      <h2>{{ ui.invitacion ? 'Te han invitado a comparar récords' : recibido ? (recibido.de || 'Alguien') + ' te comparte un día' : 'Monta tu rutina y mira cómo subes' }}</h2>
      <p>{{ ui.invitacion ? 'Entra con Google para ver quién te invita y aceptar.' : recibido ? 'Entra con Google para ver «' + recibido.nombre + '» y añadirlo a tu rutina.' : 'Elige tus días, pon tus ejercicios y apunta cada serie.' }}</p>
      <button class="b blanco" type="button" :disabled="ui.entrando" @click="google()"><svg viewBox="0 0 24 24" class="g" aria-hidden="true"><path fill="#4285F4" d="M22 12.2c0-.7-.1-1.400-.2-2H12v3.900h5.600a4.800 4.800 0 0 1-2 3.100v2.600h3.300c2-1.800 3.100-4.500 3.100-7.600z"/><path fill="#34A853" d="M12 22c2.700 0 5-.9 6.800-2.400l-3.300-2.600c-.9.600-2.100 1-3.500 1a6 6 0 0 1-5.700-4.200H2.900v2.600A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.300 13.800a6 6 0 0 1 0-3.700V7.500H2.900a10 10 0 0 0 0 9z"/><path fill="#EA4335" d="M12 6c1.500 0 2.800.5 3.900 1.500l2.900-2.900A10 10 0 0 0 2.900 7.500l3.400 2.600A6 6 0 0 1 12 6z"/></svg>{{ ui.entrando ? 'Entrando…' : 'Continuar con Google' }}</button>
      <p v-if="ui.error" class="error" role="alert">{{ ui.error }}</p>
    </section>

    <!-- ESPERA -->
    <section v-else-if="estado.fase !== 'lista'" class="espera">
      <template v-if="estado.fase === 'fallo'"><h2>No puedo cargar tus datos</h2><p>{{ estado.motivo }}</p><button class="b lima" type="button" @click="reintentar()">Reintentar</button><button class="b plano" type="button" @click="salir()">Cerrar sesión</button></template>
      <p v-else role="status">Cargando tu rutina…</p>
    </section>

    <!-- CREAR -->
    <section v-else-if="s.vista === 'crear' && ui.nuevo" class="hojaBlanca crea">
      <header class="barra">
        <button class="redondo" type="button" aria-label="Volver" @click="atras()"><Ic n="atras"/></button>
        <span class="pasos" :aria-label="'Paso ' + (ui.nuevo.paso + 1) + ' de ' + (ui.nuevo.n + 1)"><i v-for="k in ui.nuevo.n + 1" :key="k" :class="{ on: k <= ui.nuevo.paso + 1 }"></i></span>
      </header>
      <template v-if="ui.nuevo.paso === 0">
        <div><h2>¿Cómo repartes tu rutina?</h2><p class="sub">Elige en cuántos días distintos la divides. Si un día haces pecho y otro pierna, son 2, aunque los repitas en la semana.</p></div>
        <div class="gran"><b>{{ ui.nuevo.n }}</b><span>{{ ui.nuevo.n === 1 ? 'día para todo' : 'días distintos' }}</span></div>
        <div class="siete" role="group" aria-label="Días distintos de la rutina"><button v-for="n in 7" :key="n" type="button" :aria-pressed="ui.nuevo.n === n" @click="elegirDias(n)">{{ n }}</button></div>
        <label class="campo">Nombre de la rutina<input id="r-nombre" v-model="ui.nuevo.nombre" maxlength="40"></label>
        <p v-if="s.rutina" class="peq">Sustituye a «{{ s.rutina.nombre }}». Tu historial de entrenos se mantiene.</p>
        <button class="b negro pie" type="button" @click="seguir()">Elegir zonas y ejercicios</button>
      </template>
      <template v-else>
        <div><p class="sub">Día {{ ui.nuevo.paso }} de {{ ui.nuevo.n }}</p><h2>¿Qué zonas trabajas?</h2></div>
        <div class="chips"><button v-for="z in MUSCULOS" :key="z" type="button" :aria-pressed="nd.zonas.includes(z)" @click="zona(z)">{{ z }}</button></div>
        <template v-if="nd.zonas.length">
          <label class="campo">Nombre del día<input id="n-dia" v-model="nd.nombre" :placeholder="nombreDia(nd, ui.nuevo.paso - 1)" maxlength="40"></label>
          <div v-for="z in nd.zonas" :key="z" class="grupo">
            <div class="fila"><h3>{{ z }}</h3><span class="peq">{{ nd.ej.filter(id => E(id).m === z).length }} {{ nd.ej.filter(id => E(id).m === z).length === 1 ? 'elegido' : 'elegidos' }}</span></div>
            <div v-for="e in deZona(z)" :key="e.id" class="item" :class="{ puesto: nd.ej.includes(e.id) }"><button class="ver" type="button" :aria-label="'Ver ' + e.n" @click="verFicha(e.id)"><Foto :e="e"/><span class="tx"><b>{{ e.n }}</b><small>{{ e.eq }}</small></span></button><button class="pon" type="button" :aria-pressed="nd.ej.includes(e.id)" :aria-label="'Añadir ' + e.n" @click="ponerEj(e.id)"><Ic :n="nd.ej.includes(e.id) ? 'ok' : 'mas'"/></button></div>
          </div>
          <button class="anade" type="button" @click="ui.propio.m = nd.zonas[0]; abrir('propio')"><Ic n="mas"/>Crear ejercicio propio</button>
        </template>
        <p v-else class="sub">Marca una o varias, por ejemplo pecho, tríceps y hombro, y aquí saldrán sus ejercicios.</p>
        <div class="fijo"><button class="b" :class="nd.ej.length ? 'lima' : 'gris'" type="button" @click="seguir()">{{ ui.nuevo.paso < ui.nuevo.n ? 'Siguiente día' : 'Crear rutina' }}{{ nd.ej.length ? ' (' + nd.ej.length + (nd.ej.length === 1 ? ' ejercicio)' : ' ejercicios)') : ' sin ejercicios' }}</button></div>
      </template>
    </section>

    <!-- HOY -->
    <section v-else-if="s.vista === 'hoy'" class="hoy">
      <div class="cabeza">
        <svg class="hojas" viewBox="0 0 390 300" preserveAspectRatio="xMaxYMin slice" aria-hidden="true"><path d="M250 0c-10 60 30 110 90 100 0 40 30 60 70 50V0z" fill="#b9b0f8"/><path d="M-20 210c50-20 90 10 90 60 40-10 70 10 80 50H-20z" fill="#9c91ee"/></svg>
        <header><button class="avatar" type="button" aria-label="Perfil" @click="ir('perfil')">{{ (s.user.nombre || '?')[0] }}</button><p>Hola, {{ s.user.nombre }}</p></header>
        <div v-if="amigos.lista.length" class="estados" role="list" aria-label="Novedades de tus amigos"><button v-for="(a, i) in deAmigos" :key="i" type="button" role="listitem" @click="verAmigo(a.p)"><span class="avatar">{{ inicialDe(a.p) }}</span><span class="tx"><small>{{ a.p.nombre }} · {{ hace(a.f).toLowerCase() }}</small><template v-if="a.rec.length"><b>🏆 {{ E(a.rec[0][0]).n }}, {{ marcaTxt(a.rec[0][0], a.rec[0].slice(1)) }}</b><small>{{ a.rec.length > 1 ? 'Récord, y ' + (a.rec.length - 1) + ' más' : 'Nuevo récord, ' + subida(a.rec[0]) }}</small></template><template v-else><b>💪 {{ a.dia }}</b><small>Ha hecho {{ a.n }} {{ a.n === 1 ? 'ejercicio' : 'ejercicios' }}</small></template></span></button></div>
        <button v-else-if="amigos.fase === 'lista'" class="invita" type="button" @click="invitar()"><Ic n="amigos"/><span>Añade amigos y verás aquí sus récords</span><Ic n="sigue"/></button>
        <template v-if="s.rutina && diaHoy">
          <h2>{{ s.vivo ? 'Entreno en marcha' : (hechoHoy ? 'Lo próximo, ' : 'Te toca ') + diaHoy.nombre.toLowerCase() }}</h2>
          <article class="toca">
            <Foto v-if="diaHoy.ej.length" :e="E(s.vivo ? act.x : diaHoy.ej[0].x)"/>
            <div><span class="tag lima">{{ s.vivo ? 'En marcha' : 'Día ' + (s.rutina.dias.indexOf(diaHoy) + 1) + ' de ' + s.rutina.dias.length }}</span><h3>{{ s.vivo ? s.vivo.nombre : diaHoy.nombre }}</h3><p>{{ s.vivo ? avance + ' % completado' : cuantos(diaHoy) + ' · ' + numSeries(diaHoy) + ' series' }}</p></div>
            <div v-if="s.vivo" class="prog"><i :style="{ width: avance + '%' }"></i></div>
            <button class="b negro" type="button" @click="empezar(diaHoy)">{{ s.vivo ? 'Continuar' : 'Empezar entreno' }}</button>
          </article>
        </template>
        <template v-else><h2>Aún no tienes rutina</h2><article class="toca vacia"><p>Elige cómo la repartes y qué ejercicios haces cada día.</p><button class="b negro" type="button" @click="ir('crear')">Crear mi rutina</button></article></template>
      </div>
      <div class="cuerpo">
        <div v-if="!s.rutina && !s.logs.length" class="falta"><span aria-hidden="true">🏋️</span><h3>Falta crear tu rutina</h3><p class="sub">Cuando la tengas, aquí verás tu semana, tus récords y tu progreso.</p></div>
        <template v-else>
          <div class="fila"><h3>Esta semana</h3><button class="enlace" type="button" @click="calendario()">Ver calendario</button></div>
          <ol class="semana"><li v-for="d in semana" :key="d.n" :class="{ hecho: d.hecho, desc: d.desc, es: d.hoy }"><span>{{ d.l }}</span><b><Ic v-if="d.hecho" n="ok"/><Ic v-else-if="d.desc" n="luna"/><template v-else>{{ d.n }}</template></b><em class="sr">{{ d.nombre }}{{ d.hecho ? ', entrenado' : d.desc ? ', descanso' : '' }}</em></li></ol>
          <button v-if="!hechoHoy" class="descanso" type="button" :aria-pressed="descansa(hoyK)" @click="ponerDescanso(hoyK, !descansa(hoyK))"><Ic n="luna"/><span>{{ descansa(hoyK) ? 'Hoy descansas' : 'Hoy descanso' }}</span><small v-if="descansa(hoyK)">Quitar</small></button>
        </template>
        <button v-if="s.rutina && s.logs.length < 4" class="invita antes" type="button" @click="pasado()"><span class="emoP" aria-hidden="true">🗓️</span><span class="tx"><b>¿Ya entrenabas antes?</b><small>Añade tus últimos entrenos y empieza con tus kilos</small></span><Ic n="sigue"/></button>
        <button v-if="record" class="record" type="button" @click="s.exSel = record.x; ir('progreso')"><span class="copa"><Ic n="copa"/></span><span><small>Último récord, {{ corta(record.f) }}</small>{{ E(record.x).n }}</span><b>{{ num(record.kg) }} <small>kg</small></b></button>
        <div v-if="s.logs.length" class="dosT">
          <article><p>Entrenos</p><b>{{ ultimos30.n }}</b><small>últimos 30 días</small></article>
          <article><p>Peso movido</p><b>{{ num(ultimos30.kg / 1000) }} <small>t</small></b><small>últimos 30 días</small></article>
        </div>
        <template v-if="s.rutina">
          <div class="fila"><h3>¿Prefieres otro día?</h3><button class="enlace" type="button" @click="ir('rutina')">Editar</button></div>
          <button v-for="(d, i) in s.rutina.dias" :key="d.id" class="item" type="button" @click="s.diaSel = i; ir('rutina')"><Foto :e="d.ej.length ? E(d.ej[0].x) : {}"/><span class="tx"><b>{{ d.nombre }}</b><small>{{ cuantos(d) }} · {{ numSeries(d) }} series</small></span><span class="tag" :class="d === diaHoy ? 'lima' : 'lila'">Día {{ i + 1 }}</span></button>
        </template>
      </div>
    </section>

    <!-- RUTINA -->
    <section v-else-if="s.vista === 'rutina'" class="hojaBlanca rut">
      <template v-if="s.rutina">
        <div class="fila arr"><input id="rutina-nombre" v-model="s.rutina.nombre" class="titulo" aria-label="Nombre de la rutina" maxlength="40"><button class="b mini lila" type="button" @click="ir('crear')">Nueva</button></div>
        <div class="tabs" role="group" aria-label="Días de la rutina"><button v-for="(d, i) in s.rutina.dias" :key="d.id" type="button" :aria-pressed="d === dia" @click="s.diaSel = i"><small>Día {{ i + 1 }}</small>{{ d.nombre }}</button><button v-if="s.rutina.dias.length < 7" class="mas" type="button" aria-label="Añadir día" @click="nuevoDia()"><Ic n="mas"/></button></div>
        <div class="fila"><div><h2>{{ dia.nombre }}</h2><p class="sub">{{ cuantos(dia) }} · {{ numSeries(dia) }} series</p></div><span class="accion"><button v-if="dia.ej.length" class="redondo" type="button" aria-label="Compartir este día" @click="abrir('compartir')"><Ic n="compartir"/></button><button class="redondo" type="button" aria-label="Editar este día" @click="abrir('dia')"><Ic n="lapiz"/></button></span></div>
        <button v-for="(e, i) in dia.ej" :key="i + e.x" class="item ej" type="button" @click="editar(e)"><Foto :e="E(e.x)"/><span class="tx"><b>{{ E(e.x).n }}</b><span class="datos"><i>{{ objetivo(e) }}</i><i class="k">{{ carga(e) }}</i></span></span><Ic n="sigue"/></button>
        <button class="anade" type="button" @click="abrirPicker()"><Ic n="mas"/>Añadir ejercicio</button>
        <button v-if="dia.ej.length" class="b negro" type="button" @click="empezar(dia)">{{ s.vivo ? 'Continuar entreno en marcha' : 'Entrenar este día' }}</button>
      </template>
      <div v-else class="nada"><span class="emo" aria-hidden="true">📝</span><h2>Aún no tienes rutina</h2><p>Elige cómo la repartes y qué ejercicios haces cada día.</p><button class="b lima" type="button" @click="ir('crear')">Crear rutina</button></div>
    </section>

    <!-- ENTRENO -->
    <section v-else-if="s.vista === 'entreno' && s.vivo" class="hojaBlanca ent">
      <header class="barra"><button class="redondo" type="button" aria-label="Volver sin terminar" @click="ir('hoy')"><Ic n="atras"/></button><p><b>{{ s.vivo.nombre }}</b><span class="num">{{ avance }} % hecho</span></p><button class="b mini negro" type="button" @click="abrir('fin')">Terminar</button></header>
      <div class="prog"><i :style="{ width: avance + '%' }"></i></div>
      <div class="tira"><button v-for="(e, i) in s.vivo.ej" :key="i" type="button" :aria-pressed="i === s.vivo.i" :aria-label="E(e.x).n" :class="{ lista: hechas(e) === e.sets.length }" @click="s.vivo.i = i"><Foto :e="E(e.x)" fija/><span><Ic v-if="hechas(e) === e.sets.length" n="ok"/><template v-else>{{ hechas(e) }}/{{ e.sets.length }}</template></span></button></div>
      <button class="grande" type="button" :aria-label="'Ver cómo se hace ' + E(act.x).n" @click="verFicha(act.x)"><Foto :key="act.x" :e="E(act.x)"/><span class="tag"><Ic n="info"/>Cómo se hace</span></button>
      <h2>{{ E(act.x).n }}</h2>
      <p v-if="anterior(act.x)" class="sub">Última vez, {{ corta(anterior(act.x).f) }}: {{ anterior(act.x).sets.map(q => (q[0] ? num(q[0], 2) + '×' : '') + q[1]).join(', ') }}</p>
      <p v-else class="sub">Primera vez que lo haces.</p>
      <div v-if="subir && subir.i < 0" class="subir" role="status"><span class="flecha"><Ic n="arriba"/></span><span class="tx"><b>Puedes subir el peso</b><small>La última vez hiciste {{ subir.reps }} con {{ num(subir.kg, 2) }} kg</small></span><button class="redondo" type="button" aria-label="Ahora no" @click="act.no = subir.i"><Ic n="cerrar"/></button><button class="b negro" type="button" @click="subirPeso()">Subir a {{ num(subir.a, 2) }} kg</button></div>
      <div class="series"><div class="cab"><span>Serie</span><span>Kg</span><span>{{ E(act.x).u === 's' ? 'Segundos' : 'Reps' }}</span><span></span></div>
        <template v-for="(q, i) in act.sets" :key="s.vivo.i + '-' + i"><div class="serie" :class="{ ok: q.ok }"><b>{{ i + 1 }}</b><Paso :model-value="q.kg" @update:model-value="ponerKg(act.sets, i, $event)" :paso="2.5" :nombre="'kilos, serie ' + (i + 1)" :id="'kg' + i"/><Paso v-model="q.reps" :paso="E(act.x).u === 's' ? 5 : 1" :nombre="'repeticiones, serie ' + (i + 1)" :id="'rp' + i"/><button class="check" type="button" :aria-pressed="q.ok" :aria-label="'Serie ' + (i + 1) + ' hecha'" @click="q.ok = !q.ok"><Ic n="ok"/></button></div>
        <div v-if="subir && subir.i === i" class="subir" role="status"><span class="flecha"><Ic n="arriba"/></span><span class="tx"><b>Puedes subir el peso</b><small>Has hecho {{ subir.reps }} con {{ num(subir.kg, 2) }} kg</small></span><button class="redondo" type="button" aria-label="Ahora no" @click="act.no = subir.i"><Ic n="cerrar"/></button><button class="b negro" type="button" @click="subirPeso()">Subir a {{ num(subir.a, 2) }} kg</button></div></template>
      </div>
      <div class="fila"><button class="enlace" type="button" @click="otraSerie()">Añadir serie</button><button v-if="act.sets.length > 1" class="enlace" type="button" @click="act.sets.pop()">Quitar la última</button></div>
      <button v-if="avance === 100" class="b lima" type="button" @click="terminar()">Terminar entreno</button>
      <button v-else class="b" :class="hechas(act) === act.sets.length ? 'lima' : 'gris'" type="button" @click="siguiente()">Siguiente ejercicio</button>
    </section>

    <!-- PROGRESO -->
    <section v-else-if="s.vista === 'progreso'" class="hojaBlanca prg">
      <h2>Tu progreso</h2>
      <template v-if="exSel">
        <button class="elige" type="button" @click="abrir('cual')"><Foto :e="E(exSel)"/><span class="tx"><small>Ejercicio</small><b>{{ E(exSel).n }}</b></span><span class="cambia">Cambiar</span></button>
        <div v-if="!sinPeso" class="seg" role="group" aria-label="Qué medir"><button v-for="m in METRICAS" :key="m[0]" type="button" :aria-pressed="ui.metrica === m[0]" @click="ui.metrica = m[0]">{{ m[1] }}</button></div>
        <div v-if="cambio" class="cifra"><div><b>{{ num(cambio.v) }} <small>{{ unidad }}</small></b><p>en tu último entreno</p></div><span class="tag" :class="cambio.dif >= 0 ? 'lima' : 'lila'">{{ cambio.dif > 0 ? '+' : '' }}{{ num(cambio.dif) }} {{ unidad }}{{ cambio.pct ? ' (' + (cambio.pct > 0 ? '+' : '') + cambio.pct + ' %)' : '' }}</span></div>
        <div class="chips"><button v-for="r in [['mes','1 mes'],['tres','3 meses'],['todo','Todo']]" :key="r[0]" type="button" :aria-pressed="ui.rango === r[0]" @click="ui.rango = r[0]">{{ r[1] }}</button></div>
        <div ref="grafico" class="graf">
          <svg v-if="linea" :viewBox="'0 0 ' + linea.W + ' ' + linea.H" :height="linea.H" width="100%" tabindex="0" role="img" :aria-label="'Evolución de ' + E(exSel).n + ', usa las flechas para recorrer los entrenos'" @pointermove="apuntar" @pointerdown="apuntar" @keydown.left.prevent="flecha(-1)" @keydown.right.prevent="flecha(1)">
            <g v-for="t in linea.ticks" :key="t.v"><line :x1="linea.x0" :x2="linea.x1" :y1="t.y" :y2="t.y" class="rej"/><text x="34" :y="t.y + 4" text-anchor="end">{{ num(t.v) }}</text></g>
            <line :x1="sel.x" :x2="sel.x" :y1="22" :y2="linea.y0" class="cruz"/>
            <path :d="linea.d" class="lin"/>
            <circle v-for="(q, i) in linea.pts" :key="i" :cx="q.x" :cy="q.y" r="4" class="pt"/>
            <circle :cx="sel.x" :cy="sel.y" r="7" class="pt sel"/>
            <text :x="linea.x0" y="200">{{ linea.pts.length > 1 ? corta(linea.pts[0].f) : '' }}</text><text :x="linea.x1" y="200" text-anchor="end">{{ corta(linea.pts[linea.pts.length - 1].f) }}</text>
          </svg>
          <p v-else class="peq">No hay entrenos de este ejercicio en este periodo.</p>
          <p v-if="sel" class="lee"><b>{{ num(sel.v) }} {{ unidad }}</b> el {{ corta(sel.f) }}</p>
        </div>
        <div class="fila"><h3>Días entrenados por semana</h3><button class="enlace" type="button" @click="calendario()">Ver calendario</button></div>
        <div class="barras"><div v-for="w in semanas" :key="w.k" :class="{ ya: w.ya }"><b>{{ w.n }}</b><span><i :style="{ height: Math.min(100, 100 * w.n / w.max) + '%' }"></i></span><small>{{ w.ya ? 'Esta' : corta(w.k) }}</small></div></div>
        <button class="anade" type="button" @click="pasado()"><Ic n="mas"/>Añadir entreno pasado</button>
        <h3>Historial de {{ E(exSel).n.toLowerCase() }}</h3>
        <ul class="hist"><li v-for="p in [...puntos].reverse().slice(0, 8)" :key="p.f"><time>{{ corta(p.f) }}</time><span>{{ seriesTxt(p.sets) }}</span></li></ul>
      </template>
      <div v-else class="nada"><span class="emo" aria-hidden="true">📈</span><p>Cuando termines tu primer entreno verás aquí cómo evoluciona cada ejercicio.</p><button class="b lima" type="button" @click="s.rutina ? ir('hoy') : ir('crear')">{{ s.rutina ? 'Ir al entreno de hoy' : 'Crear rutina' }}</button><button class="enlace" type="button" @click="pasado()">Añadir entrenos pasados</button></div>
    </section>

    <!-- AMIGOS -->
    <section v-else-if="s.vista === 'amigos'" class="hojaBlanca ami">
      <div class="fila"><h2>Amigos</h2><button v-if="amigos.fase === 'lista'" class="b mini lila" type="button" @click="invitar()"><Ic n="mas"/>Invitar</button></div>
      <template v-if="amigos.lista.length">
        <div class="grupoA"><button v-for="p in amigos.lista" :key="p.id" type="button" :aria-label="'Compararte con ' + p.nombre" @click="verAmigo(p)"><span class="avatar">{{ inicialDe(p) }}</span>{{ p.nombre }}</button></div>
        <template v-if="exAmigos">
          <h3>Comparar por ejercicio</h3>
          <button class="elige" type="button" @click="abrir('cualA')"><Foto :e="E(exAmigos)"/><span class="tx"><small>Ejercicio</small><b>{{ E(exAmigos).n }}</b></span><span class="cambia">Cambiar</span></button>
          <ol class="rank"><li v-for="(q, i) in ranking" :key="q.p.id" :class="{ yo: q.p.id === 'yo' }"><button type="button" :disabled="q.p.id === 'yo'" @click="verAmigo(q.p)"><b class="pos">{{ i + 1 }}</b><span class="tx"><span class="fila"><b>{{ q.p.nombre }}</b><span><b>{{ marcaTxt(exAmigos, q.m) }}</b><small v-if="q.m[0]"> × {{ q.m[1] }}</small></span></span><i><i :style="{ width: q.ancho + '%' }"></i></i></span></button></li></ol>
          <p v-if="sinMarca.length" class="peq">{{ nombres(sinMarca) }} no {{ sinMarca.length > 1 ? 'han' : 'ha' }} hecho este ejercicio.</p>
        </template>
        <p v-else class="sub">Aún no tienes ejercicios en común con tus amigos. Cuando hagáis el mismo, os podréis comparar aquí.</p>
        <h3>Novedades</h3>
        <ul class="muro"><li v-for="(a, i) in muro" :key="i"><span class="avatar" :class="{ yo: a.p.id === 'yo' }">{{ inicialDe(a.p) }}</span><div><p><b>{{ a.p.nombre }}</b> <small>{{ hace(a.f) }}</small></p><p class="sub">{{ a.dia }} · {{ a.n }} {{ a.n === 1 ? 'ejercicio' : 'ejercicios' }}</p><p v-for="r in a.rec.slice(0, 3)" :key="r[0]" class="pr"><span aria-hidden="true">🏆</span><b>{{ E(r[0]).n }}, {{ marcaTxt(r[0], r.slice(1)) }}</b><span class="tag lima">{{ subida(r) }}</span></p><p v-if="a.rec.length > 3" class="peq">y {{ a.rec.length - 3 }} récords más</p></div></li></ul>
      </template>
      <div v-else-if="amigos.fase === 'fallo'" class="nada"><span class="emo" aria-hidden="true">📡</span><h2>No puedo cargar tus amigos</h2><p>{{ amigos.motivo }}</p><button class="b lima" type="button" @click="recargarAmigos()">Reintentar</button></div>
      <p v-else-if="amigos.fase === 'cargando'" class="sub" role="status">Cargando tus amigos…</p>
      <div v-else class="nada"><span class="emo" aria-hidden="true">🤝</span><h2>Aún no tienes amigos aquí</h2><p>Invítalos con un enlace y podréis comparar vuestros récords.</p><button class="b lima" type="button" @click="invitar()">Invitar a un amigo</button></div>
    </section>

    <!-- PERFIL -->
    <section v-else-if="s.vista === 'perfil'" class="hojaBlanca per">
      <div class="quien"><span class="avatar">{{ (s.user.nombre || '?')[0] }}</span><div><h2>{{ s.user.nombre }}</h2><p class="sub">{{ s.user.email }}</p></div></div>
      <label class="campo">Nombre<input id="p-nombre" v-model="s.user.nombre" maxlength="30"></label>
      <div class="aspecto"><span>Aspecto</span><div class="seg" role="group" aria-label="Aspecto"><button v-for="t in TEMAS" :key="t[0]" type="button" :aria-pressed="tema === t[0]" @click="ponerTema(t[0])">{{ t[1] }}</button></div></div>
      <button class="linea" type="button" @click="ir('crear')">Crear una rutina nueva<Ic n="sigue"/></button>
      <button class="linea" type="button" @click="abrir('propio')">Añadir un ejercicio propio<Ic n="sigue"/></button>
      <button class="linea" type="button" @click="salir()">Cerrar sesión<Ic n="sigue"/></button>
      <p class="peq">Exercise data by <a href="https://repdb.co" target="_blank" rel="noopener">RepDB (repdb.co)</a></p>
    </section>
  </main>

  <nav v-if="estado.fase === 'lista' && ['hoy','rutina','progreso','amigos','perfil'].includes(s.vista)" class="menu" aria-label="Principal">
    <button type="button" :aria-current="s.vista === 'hoy' ? 'page' : null" @click="ir('hoy')"><Ic n="casa"/>Hoy</button>
    <button type="button" :aria-current="s.vista === 'rutina' ? 'page' : null" @click="ir('rutina')"><Ic n="pesa"/>Rutina</button>
    <button type="button" class="play" :aria-label="s.vivo ? 'Continuar entreno' : 'Empezar entreno'" @click="empezar(diaHoy)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.500v13a1 1 0 0 0 1.500.8l10-6.500a1 1 0 0 0 0-1.600l-10-6.500A1 1 0 0 0 8 5.500z"/></svg></button>
    <button type="button" :aria-current="s.vista === 'progreso' ? 'page' : null" @click="ir('progreso')"><Ic n="grafica"/>Progreso</button>
    <button type="button" :aria-current="s.vista === 'amigos' ? 'page' : null" @click="ir('amigos')"><Ic n="amigos"/>Amigos</button>
  </nav>

  <div v-if="ui.toast" class="toast" role="status">{{ ui.toast.txt }}<button v-if="ui.toast.deshacer" type="button" @click="ui.toast.deshacer()">Deshacer</button></div>

  <!-- HOJAS -->
  <div v-if="ui.hoja && estado.fase === 'lista'" class="velo" @click.self="cerrarHoja()">
    <section class="hoja" :class="ui.hoja" role="dialog" aria-modal="true">
      <button v-if="ui.hoja !== 'resumen'" class="redondo cierra" type="button" aria-label="Cerrar" @click="cerrarHoja()"><Ic n="cerrar"/></button>

      <template v-if="ui.hoja === 'picker'">
        <h2>Añadir a {{ ui.alPasado ? 'tu entreno' : dia.nombre.toLowerCase() }}</h2>
        <label class="busca"><Ic n="lupa"/><input id="buscar" v-model="ui.buscar" type="search" placeholder="Busca en español o inglés" aria-label="Buscar ejercicio"></label>
        <div class="chips corre"><button v-for="m in [...(!ui.alPasado && zonasDe(dia).length ? ['De este día'] : []), 'Todos', ...MUSCULOS]" :key="m" type="button" :aria-pressed="ui.filtro === m" @click="ui.filtro = m">{{ m }}</button></div>
        <div class="lista">
          <div v-for="e in lista" :key="e.id" class="item"><button class="ver" type="button" :aria-label="'Ver ' + e.n" @click="verFicha(e.id)"><Foto :e="e"/><span class="tx"><b>{{ e.n }}</b><small>{{ e.m }} · {{ e.eq }}</small></span></button><button class="pon" type="button" :aria-pressed="ui.elegidos.includes(e.id)" :aria-label="'Elegir ' + e.n" @click="marcar(e.id)"><Ic :n="ui.elegidos.includes(e.id) ? 'ok' : 'mas'"/></button></div>
          <p v-if="!lista.length" class="peq">Nada con ese nombre. Puedes crearlo tú.</p>
          <button class="anade" type="button" @click="ui.propio.n = ui.buscar; ui.hoja = 'propio'"><Ic n="mas"/>Crear ejercicio propio</button>
        </div>
        <button v-if="ui.elegidos.length" class="b lima" type="button" @click="anadir([...ui.elegidos])">Añadir {{ ui.elegidos.length }} {{ ui.elegidos.length === 1 ? 'ejercicio' : 'ejercicios' }}</button>
      </template>

      <template v-else-if="ui.hoja === 'ficha'">
        <Foto :e="E(ui.ficha)"/>
        <h2>{{ E(ui.ficha).n }}</h2><p class="sub">{{ E(ui.ficha).en }}</p>
        <p class="tags"><span class="tag lila">{{ E(ui.ficha).m }}</span><span class="tag gris">{{ E(ui.ficha).eq }}</span></p>
        <ol v-if="E(ui.ficha).pasos.length" class="como"><li v-for="p in E(ui.ficha).pasos" :key="p">{{ p }}</li></ol>
        <button v-if="ui.volver === 'picker'" class="b lima" type="button" @click="ui.elegidos.includes(ui.ficha) || marcar(ui.ficha); cerrarHoja()">Elegir este ejercicio</button>
      </template>

      <template v-else-if="ui.hoja === 'propio'">
        <h2>Ejercicio propio</h2>
        <label class="campo">Nombre<input id="propio-n" v-model="ui.propio.n" maxlength="40"></label>
        <div class="chips"><button v-for="m in MUSCULOS" :key="m" type="button" :aria-pressed="ui.propio.m === m" @click="ui.propio.m = m">{{ m }}</button></div>
        <button class="b negro" type="button" :disabled="!ui.propio.n.trim()" @click="s.rutina || ui.alPasado || s.vista === 'crear' ? crearPropio() : ir('crear')">Guardar ejercicio</button>
      </template>

      <template v-else-if="ui.hoja === 'editar' && ui.edita">
        <button class="mini-ficha" type="button" @click="verFicha(ui.edita.x)"><Foto :e="E(ui.edita.x)"/><span class="tx"><h2>{{ E(ui.edita.x).n }}</h2><small>Ver cómo se hace</small></span></button>
        <div class="series"><div class="cab"><span>Serie</span><span>Kg</span><span>{{ E(ui.edita.x).u === 's' ? 'Segundos' : 'Reps' }}</span><span></span></div>
          <div v-for="(q, i) in ui.edita.sets" :key="i" class="serie"><b>{{ i + 1 }}</b><Paso :model-value="q.kg" @update:model-value="ponerKg(ui.edita.sets, i, $event)" :paso="2.5" :nombre="'kilos, serie ' + (i + 1)" :id="'ek' + i"/><Paso v-model="q.reps" :min="1" :paso="E(ui.edita.x).u === 's' ? 5 : 1" :nombre="'repeticiones, serie ' + (i + 1)" :id="'er' + i"/><button class="check quita" type="button" :disabled="ui.edita.sets.length === 1" :aria-label="'Quitar serie ' + (i + 1)" @click="menosSerie(i)"><Ic n="cerrar"/></button></div>
        </div>
        <button class="enlace" type="button" @click="masSerie()">Añadir serie</button>
        <div class="tres"><button type="button" :disabled="indice === 0" @click="mover(-1)"><Ic n="arriba"/>Subir</button><button type="button" :disabled="indice === dia.ej.length - 1" @click="mover(1)"><Ic n="abajo"/>Bajar</button><button type="button" @click="quitar()"><Ic n="basura"/>Quitar</button></div>
        <button class="b negro" type="button" @click="cerrarHoja()">Listo</button>
      </template>

      <template v-else-if="ui.hoja === 'dia'">
        <h2>Editar día</h2>
        <label class="campo">Nombre<input id="dia-n" v-model="dia.nombre" maxlength="30"></label>
        <div class="tres dos"><button type="button" :disabled="s.diaSel === 0" @click="moverDia(-1)"><Ic n="arriba"/>Hacer antes</button><button type="button" :disabled="s.diaSel === s.rutina.dias.length - 1" @click="moverDia(1)"><Ic n="abajo"/>Hacer después</button></div>
        <button class="b negro" type="button" @click="cerrarHoja()">Listo</button>
        <button v-if="s.rutina.dias.length > 1" class="enlace" type="button" @click="borrarDia()">Borrar este día</button>
      </template>

      <template v-else-if="ui.hoja === 'calendario'">
        <h2>Tu calendario</h2>
        <div class="mes"><button class="redondo" type="button" aria-label="Mes anterior" :disabled="ui.mes <= primerMes" @click="moverMes(-1)"><Ic n="atras"/></button><p aria-live="polite"><b>{{ mes.titulo }}</b><small class="cuenta"><i class="hecho"></i>{{ mes.total }} {{ mes.total === 1 ? 'entreno' : 'entrenos' }}<i class="desc"></i>{{ mes.desc }} {{ mes.desc === 1 ? 'descanso' : 'descansos' }}</small></p><button class="redondo" type="button" aria-label="Mes siguiente" :disabled="ui.mes >= hoyK.slice(0, 7)" @click="moverMes(1)"><Ic n="sigue"/></button></div>
        <div class="cal"><span v-for="l in LETRA" :key="l" aria-hidden="true">{{ l }}</span><i v-for="h in mes.hueco" :key="'h' + h"></i><button v-for="d in mes.dias" :key="d.k" type="button" :class="{ hecho: d.hecho, desc: d.desc, es: d.hoy }" :disabled="d.futuro" :aria-pressed="ui.diaCal === d.k" :aria-label="d.txt + (d.hecho ? ', entrenado' : d.desc ? ', descanso' : '')" @click="ui.diaCal = d.k">{{ d.n }}</button></div>
        <div v-if="ui.diaCal && !porDia[ui.diaCal]" class="diaCal"><div><small>{{ largo(ui.diaCal, { weekday: 'long', day: 'numeric', month: 'long' }) }}</small><h3>{{ descansa(ui.diaCal) ? 'Descanso' : 'Sin entreno' }}</h3></div><button class="b lima" type="button" @click="pasado(ui.diaCal)"><Ic n="mas"/>Añadir lo que entrené</button><button class="descanso" type="button" :aria-pressed="descansa(ui.diaCal)" @click="ponerDescanso(ui.diaCal, !descansa(ui.diaCal))"><Ic n="luna"/><span>{{ descansa(ui.diaCal) ? 'Día de descanso' : 'Marcar como descanso' }}</span><small v-if="descansa(ui.diaCal)">Quitar</small></button></div>
        <div v-else-if="ui.diaCal" class="diaCal"><template v-for="l in porDia[ui.diaCal]" :key="l.id"><div><small>{{ largo(l.f, { weekday: 'long', day: 'numeric', month: 'long' }) }}</small><div class="fila"><h3>{{ l.dia }}</h3><button class="enlace" type="button" @click="corregir(l)">Corregir</button></div></div><ul><li v-for="(e, i) in l.ej" :key="i"><button type="button" :aria-label="'Ver ' + E(e.x).n" @click="verFicha(e.x)"><Foto :e="E(e.x)"/><span class="tx"><b>{{ E(e.x).n }}</b><small>{{ hechoEn(e) }}</small></span></button></li></ul></template></div>
        <p v-else class="peq">Toca un día para añadir lo que entrenaste o marcarlo como descanso.</p>
      </template>

      <template v-else-if="ui.hoja === 'pasado' && ui.pasado">
        <h2>{{ ui.pasado.id ? 'Corregir entreno' : 'Añadir entreno pasado' }}</h2>
        <label class="campo">¿Qué día fue?<input id="pas-fecha" v-model="ui.pasado.f" type="date" :min="HACE2" :max="hoyK"></label>
        <p v-if="fechaMala" class="peq" role="alert">Elige una fecha de los últimos dos años, hasta hoy.</p>
        <template v-if="!ui.pasado.ej">
          <h3>¿Qué hiciste?</h3>
          <button v-for="(d, i) in (s.rutina?.dias || []).filter(d => d.ej.length)" :key="d.id" class="item" type="button" @click="quePasado(d)"><Foto :e="E(d.ej[0].x)"/><span class="tx"><b>{{ d.nombre }}</b><small>{{ d.ej.length }} {{ d.ej.length === 1 ? 'ejercicio' : 'ejercicios' }}</small></span><Ic n="sigue"/></button>
          <button class="anade" type="button" @click="quePasado(null)"><Ic n="mas"/>Otros ejercicios</button>
        </template>
        <template v-else>
          <label v-if="!ui.pasado.did" class="campo">Nombre<input id="pas-nombre" v-model="ui.pasado.dia" maxlength="40"></label>
          <h3 v-else>{{ ui.pasado.dia }}</h3>
          <p v-if="ui.pasado.ej.length && !ui.pasado.id" class="sub fin">Cambia lo que fuera distinto. Toca un ejercicio para abrirlo.</p>
          <div v-for="(e, i) in ui.pasado.ej" :key="i" class="linP">
            <button type="button" :aria-expanded="ui.pasado.abierto === i" @click="ui.pasado.abierto = ui.pasado.abierto === i ? -1 : i"><Foto :e="E(e.x)" fija/><span class="tx"><b>{{ E(e.x).n }}</b><small :class="{ sinKg: faltanKg(e) }">{{ resumenLin(e) }}</small></span><Ic :n="ui.pasado.abierto === i ? 'menos' : 'lapiz'"/></button>
            <div v-if="ui.pasado.abierto === i" class="series"><div class="cab"><span>Serie</span><span>Kg</span><span>{{ E(e.x).u === 's' ? 'Segundos' : 'Reps' }}</span><span></span></div>
              <div v-for="(q, k) in e.sets" :key="k" class="serie"><b>{{ k + 1 }}</b><Paso :model-value="q.kg" @update:model-value="ponerKg(e.sets, k, $event)" :paso="2.5" :nombre="'kilos, serie ' + (k + 1)" :id="'pk' + k"/><Paso v-model="q.reps" :min="1" :paso="E(e.x).u === 's' ? 5 : 1" :nombre="'repeticiones, serie ' + (k + 1)" :id="'pr' + k"/><button class="check quita" type="button" :disabled="e.sets.length === 1" :aria-label="'Quitar serie ' + (k + 1)" @click="e.sets.splice(k, 1)"><Ic n="cerrar"/></button></div>
              <div class="fila"><button class="enlace" type="button" @click="e.sets.push({ ...e.sets[e.sets.length - 1] })">Añadir serie</button><button class="enlace" type="button" @click="ui.pasado.ej.splice(i, 1); ui.pasado.abierto = -1">No lo hice</button></div>
            </div>
          </div>
          <button class="anade" type="button" @click="pickerPasado()"><Ic n="mas"/>Añadir ejercicio</button>
          <p v-if="ui.pasado.aviso && ui.pasado.ej.some(faltanKg)" class="nuevoR" role="alert">Faltan los kilos de {{ E(ui.pasado.ej.find(faltanKg).x).n.toLowerCase() }}. Si no lo hiciste, toca «No lo hice».</p>
          <button class="b lima" type="button" :disabled="!ui.pasado.ej.length || fechaMala" @click="guardarPasado()">Guardar entreno</button>
          <button v-if="ui.pasado.id" class="enlace" type="button" @click="borrarPasado()">Borrar este entreno</button>
        </template>
      </template>

      <template v-else-if="ui.hoja === 'compartir'">
        <h2>Compartir {{ dia.nombre.toLowerCase() }}</h2>
        <p class="sub">Quien abra el enlace podrá añadir este día a su rutina. Lleva tu nombre, los ejercicios y las repeticiones, pero no tus kilos.</p>
        <button v-if="puedeCompartir" class="b lima" type="button" @click="compartir()"><Ic n="compartir"/>Enviar enlace</button>
        <button class="b" :class="puedeCompartir ? 'gris' : 'lima'" type="button" @click="copiarEnlace()">Copiar enlace</button>
        <input class="enlaceTxt" readonly aria-label="Enlace para compartir" :value="enlace" @focus="$event.target.select()">
      </template>

      <template v-else-if="ui.hoja === 'recibido' && recibido">
        <div class="deQuien"><small>{{ recibido.de ? recibido.de + ' te comparte' : 'Te comparten' }}</small><h2>{{ recibido.nombre }}</h2></div>
        <div class="diaCal"><ul><li v-for="(q, i) in recibido.ej" :key="i"><Foto :e="q.e"/><span class="tx"><b>{{ q.e.n }}</b><small>{{ repsTxt(q.reps, q.e.u || 'reps') }}</small></span></li></ul></div>
        <p class="sub fin">{{ lleno ? 'Tu rutina ya tiene 7 días, que es el máximo. Borra uno y vuelve a abrir el enlace.' : s.rutina ? 'Se añade como un día más. Tu rutina no cambia en lo demás y los kilos los pones tú.' : 'Será el primer día de tu rutina. Los kilos los pones tú.' }}</p>
        <button v-if="!lleno" class="b lima" type="button" @click="anadirRecibido()">Añadir a mi rutina</button><button class="enlace" type="button" @click="cerrarHoja()">{{ lleno ? 'Cerrar' : 'Ahora no' }}</button>
      </template>

      <template v-else-if="ui.hoja === 'amigo' && amigo">
        <div class="cara"><span><span class="avatar yo">{{ inicialDe(mio) }}</span>Tú</span><b>{{ duelo.filter(q => q.g > 0).length }}<i>a</i>{{ duelo.filter(q => q.g < 0).length }}</b><span><span class="avatar">{{ inicialDe(amigo) }}</span>{{ amigo.nombre }}</span></div>
        <p class="sub centro">{{ duelo.length ? 'Ejercicios en los que va mejor cada persona' : 'Todavía no tenéis ejercicios en común.' }}</p>
        <ul class="duelo"><li v-for="q in duelo" :key="q.x"><p>{{ E(q.x).n }}</p><span :class="{ gana: q.g > 0 }">{{ marcaTxt(q.x, q.a) }}<small v-if="q.a[0]"> × {{ q.a[1] }}</small></span><span :class="{ gana: q.g < 0 }">{{ marcaTxt(q.x, q.b) }}<small v-if="q.b[0]"> × {{ q.b[1] }}</small></span></li></ul>
        <button class="enlace" type="button" @click="ui.hoja = 'quitarA'">Quitar de mis amigos</button>
      </template>

      <template v-else-if="ui.hoja === 'cualA'">
        <h2>Comparar en…</h2>
        <p class="sub fin">Ejercicios que hacéis tú y algún amigo.</p>
        <div class="lista"><button v-for="id in comparables" :key="id" class="item" type="button" :aria-pressed="id === exAmigos" @click="ui.exAmigos = id; cerrarHoja()"><Foto :e="E(id)"/><span class="tx"><b>{{ E(id).n }}</b><small>Con {{ nombres(conQuien(id)) }}</small></span><Ic v-if="id === exAmigos" n="ok"/></button></div>
      </template>

      <template v-else-if="ui.hoja === 'quitarA' && amigo">
        <h2>¿Quitar a {{ amigo.nombre }}?</h2><p class="sub fin">Dejaréis de ver los récords del otro. Para volver a ser amigos hará falta una invitación nueva.</p>
        <button class="b negro" type="button" :disabled="ui.ocupado" @click="quitarAmigo()">{{ ui.ocupado ? 'Quitando…' : 'Quitar' }}</button><button class="enlace" type="button" @click="cerrarHoja()">Cancelar</button>
      </template>

      <template v-else-if="ui.hoja === 'invitar'">
        <h2>Invitar a un amigo</h2>
        <p class="sub fin">Envíale tu enlace. Cuando lo acepte, os veréis en Amigos. Vale 7 días y puede aceptarlo cualquiera que lo tenga.</p>
        <ul class="ve"><li><Ic n="ok"/>Veréis vuestros nombres, qué días entrenáis y vuestros récords con sus kilos.</li><li><Ic n="cerrar"/>No se ven el correo, la rutina ni los descansos.</li></ul>
        <template v-if="ui.falloEnlace"><p class="nuevoR" role="alert">No he podido crear el enlace. Comprueba la conexión.</p><button class="b lima" type="button" @click="invitar()">Reintentar</button></template>
        <template v-else>
          <button v-if="puedeCompartir" class="b lima" type="button" :disabled="!ui.miCodigo" @click="enviarInvitacion()"><Ic n="compartir"/>{{ ui.miCodigo ? 'Enviar enlace' : 'Preparando enlace…' }}</button>
          <button class="b" :class="puedeCompartir ? 'gris' : 'lima'" type="button" :disabled="!ui.miCodigo" @click="copiarInvitacion()">{{ ui.miCodigo || puedeCompartir ? 'Copiar enlace' : 'Preparando enlace…' }}</button>
          <input v-if="ui.miCodigo" class="enlaceTxt" readonly aria-label="Enlace para invitar" :value="enlaceAmigo" @focus="$event.target.select()">
        </template>
      </template>

      <template v-else-if="ui.hoja === 'invitado' && ui.invitado">
        <div class="deQuien"><small>Invitación</small><h2>{{ ui.invitado.nombre }} quiere comparar récords contigo</h2></div>
        <p class="sub fin">Si aceptas, os veréis los nombres, los días que entrenáis y los récords con sus kilos. Podrás quitarlo cuando quieras.</p>
        <button class="b lima" type="button" :disabled="ui.ocupado" @click="aceptarAmigo()">{{ ui.ocupado ? 'Aceptando…' : 'Aceptar' }}</button><button class="enlace" type="button" @click="cerrarHoja()">Ahora no</button>
      </template>

      <template v-else-if="ui.hoja === 'cual'">
        <h2>Elige un ejercicio</h2>
        <div class="lista"><button v-for="id in conDatos" :key="id" class="item" type="button" :aria-pressed="id === exSel" @click="s.exSel = id; cerrarHoja()"><Foto :e="E(id)"/><span class="tx"><b>{{ E(id).n }}</b><small>{{ E(id).m }}</small></span><Ic v-if="id === exSel" n="ok"/></button></div>
      </template>

      <template v-else-if="ui.hoja === 'fin'">
        <h2>¿Terminamos?</h2><p class="sub">Llevas el {{ avance }} % del entreno. Se guardan solo las series marcadas.</p>
        <button class="b lima" type="button" @click="terminar()">Guardar y terminar</button><button class="b gris" type="button" @click="cerrarHoja()">Seguir entrenando</button><button class="enlace" type="button" @click="descartar()">Descartar entreno</button>
      </template>

      <template v-else-if="ui.hoja === 'resumen' && ui.resumen">
        <span class="medalla"><Ic n="copa"/></span><h2>{{ ui.resumen.dia }}, hecho</h2>
        <div class="tresN"><p><b>{{ ui.resumen.ej }}</b>{{ ui.resumen.ej === 1 ? 'ejercicio' : 'ejercicios' }}</p><p><b>{{ ui.resumen.series }}</b>series</p><p><b>{{ num(ui.resumen.kg, 0) }}</b>kg movidos</p></div>
        <p v-for="r in ui.resumen.records" :key="r.x" class="nuevoR"><b>Récord en {{ E(r.x).n.toLowerCase() }}</b>{{ num(r.kg, 2) }} kg, {{ num(r.mas, 2) }} más que antes</p>
        <p v-if="ui.resumen.sube" class="sub">He subido el peso en tu rutina para la próxima vez.</p>
        <button class="b negro" type="button" @click="ir('progreso')">Ver mi progreso</button><button class="enlace" type="button" @click="cerrarHoja()">Volver a hoy</button>
      </template>
    </section>
  </div>
  </div>
</template>
