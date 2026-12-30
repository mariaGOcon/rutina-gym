// Un día de la rutina viaja entero dentro del enlace (#dia=...): no pasa por la base de datos.
// Lleva nombre, zonas, ejercicios y repeticiones. Los kilos no se incluyen.
const aTexto = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deTexto = (t) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
export function codificarDia(d, E, base, de) {
  return aTexto({ v: 1, de, n: d.nombre, z: d.zonas || [], e: d.ej.map((e) => [base[e.x] ? e.x : { n: E(e.x).n, m: E(e.x).m }, e.sets.map((q) => q.reps)]) });
}
// El enlace puede venir cortado o cambiado: solo se acepta lo que tiene sentido
export function descodificarDia(t, base, MUSCULOS) {
  try {
    const o = deTexto(t), txt = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    const ej = o.e.slice(0, 30).map(([x, reps]) => {
      const r = Array.isArray(reps) ? reps.slice(0, 12).map((q) => Math.round(q)).filter((q) => q >= 1 && q <= 999) : [];
      if (!r.length) return null;
      if (typeof x === 'string') return Object.hasOwn(base, x) ? { e: base[x], reps: r } : null;
      return txt(x?.n, 40) && MUSCULOS.includes(x.m) ? { e: { n: txt(x.n, 40), m: x.m }, propio: true, reps: r } : null;
    }).filter(Boolean);
    return ej.length ? { de: txt(o.de, 30), nombre: txt(o.n, 40) || 'Día compartido', zonas: Array.isArray(o.z) ? MUSCULOS.filter((z) => o.z.includes(z)) : [], ej } : null;
  } catch { return null; }
}
