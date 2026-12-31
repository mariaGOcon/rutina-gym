import { reactive, watch } from 'vue';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, deleteField, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase.js';

/*
  users/{uid}                 nombre, rutina y ejercicios propios
  users/{uid}/entrenos/{mes}  un documento por mes (2026-12), con sus entrenos y descansos: { entrenos: { id: entreno }, descansos: { '2026-12-31': true } }
  El entreno a medias se queda en el móvil (localStorage) hasta que se termina.
*/
const copia = (v) => JSON.parse(JSON.stringify(v ?? null));
// Firestore no admite listas dentro de listas: [[60, 12]] se guarda como [{ kg: 60, reps: 12 }]
const aNube = ({ id, ...l }) => ({ ...l, ej: l.ej.map((e) => ({ x: e.x, sets: e.sets.map(([kg, reps]) => ({ kg, reps })) })) });
const deNube = (id, l) => ({ ...l, id, ej: l.ej.map((e) => ({ x: e.x, sets: e.sets.map((q) => [q.kg, q.reps]) })) });
const mesDe = (f) => f.slice(0, 7);
const esMes = (id) => /^\d{4}-\d{2}$/.test(id);
// Saca los entrenos de los documentos. Los de la primera versión de la app eran un documento cada uno
function entrenosDe(docs) {
  const m = new Map();
  docs.forEach((d) => { if (!esMes(d.id)) m.set(d.id, deNube(d.id, d.data())); });
  docs.forEach((d) => { if (esMes(d.id)) Object.entries(d.data().entrenos || {}).forEach(([id, l]) => m.set(id, deNube(id, l))); });
  return [...m.values()];
}
const descansosDe = (docs) => docs.flatMap((d) => (esMes(d.id) ? Object.keys(d.data().descansos || {}) : [])).sort();
const claveVivo = (uid) => 'entreno-' + uid;

export function usarDatos() {
  const s = reactive({ user: { nombre: '', email: '' }, rutina: null, logs: [], descansos: [], propios: [], vivo: null, vista: 'hoy', diaSel: 0, exSel: null });
  // fase: espera, fuera (sin sesión), cargando, lista o fallo
  const estado = reactive({ fase: auth ? 'espera' : 'fuera', motivo: '' });
  let uid = null, guardado = '', reloj = 0, soltar = [], usuario = null;

  const ficha = () => copia({ nombre: s.user.nombre, rutina: s.rutina, propios: s.propios });
  const fallo = (e) => { estado.motivo = e.code === 'permission-denied' ? 'Firebase no da permiso. Revisa las reglas de Firestore.' : 'Comprueba la conexión y prueba otra vez.'; estado.fase = 'fallo'; };

  function guardarYa() {
    clearTimeout(reloj); reloj = 0;
    if (estado.fase !== 'lista') return Promise.resolve();
    const f = ficha(), txt = JSON.stringify(f);
    if (txt === guardado) return Promise.resolve();
    guardado = txt;
    return setDoc(doc(db, 'users', uid), f).catch(fallo);
  }
  // merge: añade el entreno al mes sin tocar los demás, también si se guarda sin conexión
  // antes: la fecha que tenía, por si al corregirlo pasa a otro mes
  function guardarEntreno(l, antes) {
    const c = copia(l), col = collection(db, 'users', uid, 'entrenos'), lote = writeBatch(db);
    if (antes && mesDe(antes) !== mesDe(c.f)) lote.set(doc(col, mesDe(antes)), { entrenos: { [c.id]: deleteField() } }, { merge: true });
    lote.set(doc(col, mesDe(c.f)), { entrenos: { [c.id]: aNube(c) } }, { merge: true });
    lote.commit().catch(fallo);
  }
  function borrarEntreno(l) { setDoc(doc(db, 'users', uid, 'entrenos', mesDe(l.f)), { entrenos: { [l.id]: deleteField() } }, { merge: true }).catch(fallo); }
  function guardarDescanso(f, si) { setDoc(doc(db, 'users', uid, 'entrenos', mesDe(f)), { descansos: { [f]: si ? true : deleteField() } }, { merge: true }).catch(fallo); }
  // Pasa los entrenos sueltos de la primera versión a su mes. Copia y borrado van juntos: o se hace todo o nada
  function agruparPorMes(docs) {
    const sueltos = docs.filter((d) => !esMes(d.id)), col = collection(db, 'users', uid, 'entrenos');
    for (let i = 0; i < sueltos.length; i += 200) {
      const lote = writeBatch(db), meses = {};
      sueltos.slice(i, i + 200).forEach((d) => { const l = d.data(); (meses[mesDe(l.f)] ||= {})[d.id] = l; lote.delete(d.ref); });
      Object.entries(meses).forEach(([mes, entrenos]) => lote.set(doc(col, mes), { entrenos }, { merge: true }));
      lote.commit().catch(() => { /* se intenta otra vez al volver a abrir */ });
    }
  }

  function dejar() { clearTimeout(reloj); reloj = 0; soltar.forEach((f) => f()); soltar = []; }

  function cargar(u) {
    dejar(); usuario = u; uid = u.uid; estado.fase = 'cargando'; guardado = '';
    let vivo = null;
    try { vivo = JSON.parse(localStorage.getItem(claveVivo(uid))); } catch { /* sin almacenamiento */ }
    Object.assign(s, { user: { nombre: (u.displayName || '').split(' ')[0], email: u.email || '' }, rutina: null, logs: [], descansos: [], propios: [], vivo, diaSel: 0, exSel: null });
    let hayFicha = false, hayEntrenos = false, agrupado = false;
    const listo = () => { if (hayFicha && hayEntrenos && estado.fase !== 'lista') { estado.fase = 'lista'; guardarYa(); } };

    const espera = setTimeout(() => { if (estado.fase === 'cargando') fallo({}); }, 12000);
    soltar.push(() => clearTimeout(espera));
    soltar.push(onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, (d) => {
      // Sin conexión, «no existe» puede ser solo que aún no se ha descargado: no hay que tratarlo como cuenta nueva
      if (!d.exists() && d.metadata.fromCache) { if (!navigator.onLine) fallo({}); return; }
      if (d.exists() && (!hayFicha || (!d.metadata.hasPendingWrites && !reloj))) {
        const { nombre = '', rutina = null, propios = [] } = d.data(), f = { nombre, rutina, propios };
        // Solo se cambia lo que hay en pantalla si viene algo distinto, por ejemplo de otro móvil
        if (!igual(f, ficha())) { s.user.nombre = nombre; s.rutina = rutina; s.propios = propios; }
        guardado = JSON.stringify(ficha());
      }
      hayFicha = true; listo();
    }, fallo));
    soltar.push(onSnapshot(collection(db, 'users', uid, 'entrenos'), { includeMetadataChanges: true }, (q) => {
      if (q.empty && q.metadata.fromCache && navigator.onLine) return;
      if (!hayEntrenos || q.docChanges().length) { s.logs = entrenosDe(q.docs); s.descansos = descansosDe(q.docs); }
      if (!agrupado && !q.metadata.fromCache) { agrupado = true; agruparPorMes(q.docs); }
      hayEntrenos = true; listo();
    }, fallo));
  }
  const reintentar = () => usuario && cargar(usuario);

  if (auth) onAuthStateChanged(auth, (u) => {
    if (u) return cargar(u);
    dejar(); uid = null; usuario = null; estado.fase = 'fuera';
    Object.assign(s, { user: { nombre: '', email: '' }, rutina: null, logs: [], descansos: [], propios: [], vivo: null });
  });

  // Los cambios se agrupan para no gastar una escritura por cada toque
  watch(() => [s.user.nombre, s.rutina, s.propios], () => {
    if (estado.fase !== 'lista' || JSON.stringify(ficha()) === guardado) return;
    clearTimeout(reloj); reloj = setTimeout(guardarYa, 1000);
  }, { deep: true });
  watch(() => s.vivo, (v) => {
    if (estado.fase !== 'lista') return;
    try { v ? localStorage.setItem(claveVivo(uid), JSON.stringify(v)) : localStorage.removeItem(claveVivo(uid)); } catch { /* sin almacenamiento */ }
  }, { deep: true });
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarYa(); });
  addEventListener('pagehide', guardarYa);

  return { s, estado, reintentar, guardarYa, guardarEntreno, borrarEntreno, guardarDescanso };
}

// Firestore devuelve las claves en otro orden, así que se comparan ordenadas
function igual(a, b) { return JSON.stringify(ordenar(a)) === JSON.stringify(ordenar(b)); }
function ordenar(v) {
  if (Array.isArray(v)) return v.map(ordenar);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])]));
  return v;
}
