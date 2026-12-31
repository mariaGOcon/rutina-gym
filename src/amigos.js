import { reactive, watch } from 'vue';
import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase.js';

/*
  publico/{uid}                      lo único que ven los amigos: nombre, mejores marcas y últimos entrenos
  amistades/{uidA_uidB}              una por pareja, con los dos uid en orden alfabético
  invitaciones/{codigo}              quién invita. El código va en el enlace y vale 7 días
  users/{uid}/privado/invitacion     el código que tienes activo, para volver a usarlo
*/
const DIA = 864e5, VALE = 7 * DIA;
const pareja = (a, b) => (a < b ? [a, b] : [b, a]);
const idPareja = (a, b) => pareja(a, b).join('_');
const nuevoCodigo = () => [...crypto.getRandomValues(new Uint8Array(24))].map((n) => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('');

// Lo escribe el móvil de otra persona: solo se acepta lo que tiene sentido
const cifra = (v, max) => (Number.isFinite(v) && v >= 0 ? Math.min(v, max) : 0);
const texto = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
function leerPublico(id, d, base) {
  const vale = (x) => typeof x === 'string' && Object.hasOwn(base, x);
  const marcas = Object.fromEntries(Object.entries(d?.marcas || {}).filter(([x, m]) => vale(x) && m).map(([x, m]) => [x, [cifra(m.kg, 999), cifra(m.reps, 999)]]).filter(([, m]) => m[0] || m[1]));
  const avisos = (Array.isArray(d?.avisos) ? d.avisos : []).filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(a?.f)).slice(0, 6)
    .map((a) => ({ f: a.f, dia: texto(a.dia, 40) || 'Entreno', n: cifra(a.n, 99), rec: (Array.isArray(a.rec) ? a.rec : []).filter((r) => vale(r?.x)).slice(0, 20).map((r) => [r.x, cifra(r.kg, 999), cifra(r.reps, 999), cifra(r.antes, 999)]) }));
  return { id, nombre: texto(d?.nombre, 30) || 'Sin nombre', marcas, avisos };
}
const aPublico = (nombre, { marcas, avisos }) => ({
  nombre: texto(nombre, 30),
  marcas: Object.fromEntries(Object.entries(marcas).map(([x, [kg, reps]]) => [x, { kg, reps }])),
  avisos: avisos.map((a) => ({ f: a.f, dia: a.dia, n: a.n, rec: a.rec.map(([x, kg, reps, antes]) => ({ x, kg, reps, antes })) })),
});

export function usarAmigos({ estado, base, mio, nombre }) {
  // fase: cargando, lista o fallo. Si los amigos fallan, el resto de la app sigue funcionando
  const a = reactive({ fase: 'cargando', motivo: '', lista: [], codigo: '', caduca: 0 });
  const escuchas = new Map();
  let uid = null, soltar = [], reloj = 0;
  const memoria = () => 'publico-' + uid;

  const ordenar = () => a.lista.sort((p, q) => p.nombre.localeCompare(q.nombre));
  function poner(p) { const i = a.lista.findIndex((q) => q.id === p.id); i < 0 ? a.lista.push(p) : (a.lista[i] = p); ordenar(); }
  function olvidar(id) { escuchas.get(id)?.(); escuchas.delete(id); a.lista = a.lista.filter((p) => p.id !== id); }
  function parar() { clearTimeout(reloj); reloj = 0; soltar.forEach((f) => f()); soltar = []; [...escuchas.keys()].forEach(olvidar); Object.assign(a, { fase: 'cargando', lista: [], codigo: '', caduca: 0 }); uid = null; }

  function empezar() {
    parar(); uid = auth.currentUser?.uid; if (!uid) return;
    const yo = uid;
    soltar.push(onSnapshot(doc(db, 'users', uid, 'privado', 'invitacion'), (d) => { a.codigo = d.data()?.codigo || ''; a.caduca = d.data()?.caduca || 0; }, () => {}));
    soltar.push(onSnapshot(query(collection(db, 'amistades'), where('uids', 'array-contains', uid)), { includeMetadataChanges: true }, (q) => {
      if (q.empty && q.metadata.fromCache && navigator.onLine) return;
      // Hasta que Firebase no confirma la amistad, no deja leer lo del amigo
      const ids = q.docs.filter((d) => !d.metadata.hasPendingWrites).map((d) => d.data().uids.find((u) => u !== yo));
      [...escuchas.keys()].filter((id) => !ids.includes(id)).forEach(olvidar);
      ids.filter((id) => !escuchas.has(id)).forEach((id) => escuchas.set(id, onSnapshot(doc(db, 'publico', id), (d) => { if (d.exists() || !d.metadata.fromCache) poner(leerPublico(id, d.data(), base)); }, () => olvidar(id))));
      a.fase = 'lista';
    }, (e) => { a.fase = 'fallo'; a.motivo = e.code === 'permission-denied' ? 'Firebase no da permiso. Falta publicar las reglas nuevas de Firestore.' : 'Comprueba la conexión y prueba otra vez.'; }));
  }

  // Solo se publica si hay alguien que lo pueda ver, y solo cuando cambia
  const ficha = () => JSON.stringify(aPublico(nombre(), mio()));
  async function publicar() {
    clearTimeout(reloj); reloj = 0; if (!uid || estado.fase !== 'lista') return;
    const clave = memoria(), txt = ficha();
    try { if (localStorage.getItem(clave) === txt) return; } catch { /* sin almacenamiento */ }
    await setDoc(doc(db, 'publico', uid), JSON.parse(txt));
    try { localStorage.setItem(clave, txt); } catch { /* sin almacenamiento */ }
  }
  const intentar = () => publicar().catch(() => { /* se intenta otra vez con el siguiente cambio */ });
  watch(() => (estado.fase === 'lista' && (a.lista.length || a.codigo) ? ficha() : ''), (t) => { if (!t) return; clearTimeout(reloj); reloj = setTimeout(intentar, 1500); });
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && reloj) intentar(); });
  watch(() => estado.fase, (f) => (f === 'lista' ? empezar() : parar()), { flush: 'sync' });

  // Sin conexión Firestore espera sin avisar: se corta a los 10 segundos
  const conLimite = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no({ code: 'unavailable' }), 10000))]);

  // Un solo enlace activo por persona. Se reutiliza mientras le quede al menos un día
  async function crearEnlace() {
    await conLimite(publicar());
    if (a.codigo && a.caduca - Date.now() > DIA) return a.codigo;
    const codigo = nuevoCodigo(), lote = writeBatch(db);
    if (a.codigo) lote.delete(doc(db, 'invitaciones', a.codigo));
    lote.set(doc(db, 'invitaciones', codigo), { de: uid, nombre: texto(nombre(), 30), creada: serverTimestamp() });
    lote.set(doc(db, 'users', uid, 'privado', 'invitacion'), { codigo, caduca: Date.now() + VALE });
    await conLimite(lote.commit());
    return codigo;
  }
  // Devuelve { de, nombre, propia, ya }, o null si el enlace ya no vale
  async function mirar(codigo) {
    try {
      const d = await conLimite(getDoc(doc(db, 'invitaciones', codigo)));
      if (!d.exists()) return null;
      const { de, nombre: n } = d.data();
      // Si no sois amigos, Firebase responde con un permiso denegado
      const ya = de !== uid && await conLimite(getDoc(doc(db, 'amistades', idPareja(uid, de)))).then((x) => x.exists(), () => false);
      return { codigo, de, nombre: texto(n, 30) || 'Alguien', propia: de === uid, ya };
    } catch (e) { if (e.code === 'permission-denied') return null; throw e; }
  }
  async function aceptar({ de, codigo }) {
    await conLimite(publicar());
    await conLimite(setDoc(doc(db, 'amistades', idPareja(uid, de)), { uids: pareja(uid, de), codigo, creada: serverTimestamp() }));
  }
  // Al quitar a alguien también deja de valer tu enlace, para que no pueda volver a entrar con él
  async function quitar(id) {
    const lote = writeBatch(db);
    lote.delete(doc(db, 'amistades', idPareja(uid, id)));
    if (a.codigo) { lote.delete(doc(db, 'invitaciones', a.codigo)); lote.delete(doc(db, 'users', uid, 'privado', 'invitacion')); }
    await conLimite(lote.commit());
  }
  return { amigos: a, crearEnlace, mirar, aceptar, quitar, reintentar: empezar };
}
