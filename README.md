# Rutina de gym

Web para el móvil (iPhone y Android): creas tu rutina por días y zonas, apuntas cada serie y ves cómo mejoras en cada ejercicio.

Vue 3 + Vite, acceso con Google (Firebase Authentication), datos en Cloud Firestore y publicación en GitHub Pages.

## Poner en marcha

1. Copia el bloque `firebaseConfig` de la consola de Firebase en `src/firebase-config.js`.
2. En Firebase: activa **Google** en Authentication, añade `tu-usuario.github.io` en Authorized domains y publica las reglas de `firestore.rules`. Cada vez que cambie ese archivo hay que volver a publicarlas.
3. En GitHub: Settings > Pages > Source: **GitHub Actions**. Cada cambio en `main` se publica solo.

## Trabajar en local

```sh
npm install
npm run dev
```

Para probar sin tocar los datos reales, arranca los emuladores (necesitan Java) y la web en otra terminal:

```sh
npx firebase-tools emulators:start --project demo-rutina
VITE_EMULADOR=si npm run dev
```

## Qué se guarda en Firestore

| Dónde | Qué | Quién lo ve |
|---|---|---|
| `users/{uid}` | Nombre, rutina y ejercicios propios | Solo tú |
| `users/{uid}/entrenos/{mes}` | Entrenos y descansos de ese mes | Solo tú |
| `publico/{uid}` | Nombre, récords y últimos entrenos | Tú y tus amigos |
| `amistades/{uidA_uidB}` | Quién es amigo de quién | Los dos amigos |
| `invitaciones/{codigo}` | Enlaces para invitar, valen 7 días | Quien tenga el enlace |

## Créditos de los ejercicios y las ilustraciones

Exercise data by [RepDB (repdb.co)](https://repdb.co)

- **Autor:** RepDB, de Sergei Argutin. © 2026 Sergei Argutin (RepDB).
- **Origen:** [sergei-argutin/exercise-dataset](https://github.com/sergei-argutin/exercise-dataset), edición gratuita.
- **Licencia:** [RepDB Free Tier License v1.0](https://github.com/sergei-argutin/exercise-dataset/blob/HEAD/LICENSE-DATA.md). Permite el uso personal y comercial dentro de aplicaciones, con este crédito visible.
- **Qué incluye este repositorio:** una selección de 101 ejercicios, con sus textos en `src/ejercicios.js` y sus ilustraciones en `public/img`.
- **Cambios:** ilustraciones reducidas, agrupadas por zona y recoloreadas en lila; algunos nombres adaptados.

El archivo `LICENSE` de este repositorio cubre solo el código. No se aplica a `src/ejercicios.js` ni a `public/img`, que siguen bajo la licencia de RepDB: no se pueden republicar ni vender como colección de datos o de imágenes, ni usar con modelos de IA generativa.
