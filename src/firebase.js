import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator } from 'firebase/firestore';
import { firebaseConfig } from './firebase-config.js';

const emulador = import.meta.env.VITE_EMULADOR === 'si';
export const configurado = emulador || !!firebaseConfig.apiKey;

export let auth = null;
export let db = null;
if (configurado) {
  const app = initializeApp(emulador ? { apiKey: 'demo', projectId: 'demo-rutina', authDomain: 'localhost' } : firebaseConfig);
  auth = getAuth(app);
  auth.languageCode = 'es';
  // Guarda una copia en el móvil: se puede entrenar sin cobertura y se sincroniza al volver
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (emulador) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
}

// Ventana emergente y no redirección: la redirección falla fuera de Firebase Hosting
export function entrarConGoogle() {
  if (!auth) return Promise.reject({ code: 'sin-configurar' });
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, google);
}
export const cerrarSesion = () => signOut(auth);

export function mensajeDeAcceso(e) {
  const textos = {
    'auth/popup-closed-by-user': '',
    'auth/cancelled-popup-request': '',
    'auth/popup-blocked': 'El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes y prueba otra vez.',
    'auth/network-request-failed': 'No hay conexión. Prueba cuando vuelvas a tener internet.',
    'auth/unauthorized-domain': 'Esta dirección no está autorizada en Firebase (Authentication > Settings > Authorized domains).',
    'sin-configurar': 'Falta conectar la app con Firebase (src/firebase-config.js).',
  };
  return textos[e.code] ?? 'No se ha podido entrar. Prueba otra vez en un momento.';
}
