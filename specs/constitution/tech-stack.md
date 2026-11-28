# Tech Stack

## Language and runtime

- **TypeScript (strict)** sobre **Node.js ≥ 20** y **pnpm** (VM: node v24, pnpm 12).
- Monorepo simple (un solo package.json): `src/` (web), `scripts/` (pipeline de ingesta), `data/` (dataset JSON generado).

## Framework

- **Waku** (React 19 + RSC) — mayoría de la página renderizada en servidor, JS cliente mínimo.
- **React 19** como único runtime de UI.
- **Three.js** (import dinámico, chunk separado) solo para el visor 3D de la cabeza. Sin react-three-fiber: un componente cliente con Three puro es suficiente y pesa menos.
- Hosting: **Netlify** (static + serverless si se necesita endpoint). Deploy solo por comando del dueño.

## Database and storage

- **Sin base de datos.** El catálogo es un **dataset JSON versionado en el repo** (`data/`), regenerable con el pipeline.
- Búsqueda por ángulo = filtrado/ordenamiento en memoria (dataset de miles de entradas cabe en RAM) o pre-indexado en el build.
- Los thumbnails **no se guardan**: se hotlinkean las URLs de origen (CDNs de Unsplash/Flickr/Wikimedia) con atribución visible.
- Persistencia de usuario (favoritos, si algún día entra en scope): decisión diferida; Firebase Firestore es el candidato del stack habitual, se especificará en su propia fase.

## Pose estimation

- **MediaPipe Tasks Vision** (`@mediapipe/tasks-vision`) corriendo **offline en Node, en batch** durante la ingesta — nunca en el browser del visitante ni por request.
- Cabezas: Face Landmarker (478 landmarks) → derivación de pitch/yaw/roll.
- Cuerpo/manos: Pose Landmarker / Hand Landmarker → landmarks normalizados para matching por categoría.
- El pipeline guarda en el dataset: url, autor, fuente, licencia, link original, categoría, ángulos/landmarks, fecha de ingesta.
- Fuentes de fotos (decisión del dueño 2026-11-28): **Wikimedia Commons** (API `action=query` + `extmetadata` para artista/licencia; User-Agent descriptivo obligatorio) y **NASA Images API** (todo dominio público). Sin API keys: no existe `.env` para fuentes. Las licencias CC NC (no comercial) se **incluyen etiquetadas** para uso personal, con su licencia visible en la UI.

## Styling

- **Tailwind CSS v4** con `@tailwindcss/vite`; tokens en `@theme` dentro de `src/styles.css`, sin `tailwind.config.js`.
- Tipografía del sistema; UI oscura pensada para usarla junto a un lienzo de dibujo.
- `prefers-reduced-motion` respetado en el visor 3D (sin auto-rotación si el usuario lo pide).

## Testing

- **Vitest** para: integridad del dataset (cada entrada con url/autor/licencia/ángulos válidos), utilidades de matching por ángulo, y parsers de respuesta de las APIs.
- `pnpm build` + `pnpm typecheck` como smoke gate de cada cambio.

## Key libraries

- `waku`, `react`, `react-dom` — framework (decisión del dueño).
- `tailwindcss`, `@tailwindcss/vite` — estilos.
- `three` — visor 3D (import dinámico).
- `@mediapipe/tasks-vision` — estimación de pose en batch (devDependency del pipeline).
- `vitest` — testing.
- Cliente HTTP: `fetch` nativo. Sin SDKs de Unsplash/Flickr.
- Hotlinks permitidos: **solo** los CDNs de imágenes de las fuentes del dataset (`upload.wikimedia.org`, `images-assets.nasa.gov`) cargados como `<img>`. Prohibidos: scripts, fuentes, fonts, iframes y trackers de terceros; cero analytics.
- Prohibido agregar dependencias sin aprobación.

## Validation commands

- Typecheck: `pnpm typecheck`
- Tests: `pnpm test`
- Build: `pnpm build`
- Pipeline de ingesta (muestra reducida): `pnpm ingest --sample` (corre con keys del `.env` local, nunca en CI público)

## Conventions

- Nombres de archivo en kebab-case; componentes React en PascalCase.
- Dataset generado vive en `data/` y **sí se versiona** (es la fuente de búsqueda); los thumbnails crudos de trabajo viven en `.cache/` (ignorado).
- Las queries curadas de ingesta se declaran en un archivo de config del pipeline (`scripts/queries.ts`), editables por el dueño.
- Mensajes de commit en inglés, estilo conventional commits (`feat:`, `chore:`, `fix:`).
- Comentarios de código en español; **texto visible de la UI en español** (decisión del dueño 2026-11-28; los términos técnicos pitch/yaw/roll quedan en inglés).
- Sin API keys de fuentes: Wikimedia y NASA no las necesitan, no existe `.env` para este proyecto (decisión del dueño 2026-11-28). Si algún día se agregara una fuente con key, se especifica en su propia fase.

## Flujo de fases (decisión del dueño 2026-11-28)

- Specs de F2–F4 aprobadas por adelantado en una sola pasada; el agente ejecuta las fases de forma autónoma.
- **Auto-merge aprobado**: al terminar cada fase, con todos los VAL en PASS según el validator independiente y `trace.js` limpio, se actualiza el changelog y se mergea a main **sin preguntar**. Esto implica: cada fase trabaja en rama `phase-N-<nombre>` con **commits por TASK** (para que el merge y el changelog tengan diff real).
- **Fuera del auto-merge** (siguen pidiendo permiso): `git push` a remotes, deploy a Netlify, cambiar un REQ aprobado (change control), y agregar dependencias nuevas.
