# Roadmap

> Cada fase = un ciclo SDD completo (spec → implement → validate → changelog → merge). Fases pequeñas e independientes; el dueño aprueba el spec de cada una antes de implementar.

## Phase 1 — Cimientos (repo + visor 3D de cabeza)

- [x] Repo scaffold Waku + React + TS + Tailwind v4 con build/typecheck/test OK en Netlify
- [x] Visor 3D con Three.js (chunk perezoso): modelo CC0 de cabeza/cráneo, girable por drag y sliders, estado pitch/yaw/roll accesible para la app
- [x] Página base con grid placeholder de resultados y atribución de ejemplo (estructura final de UI)

## Phase 2 — Pipeline de ingesta (solo Wikimedia Commons + NASA)

- [x] Config de queries curadas por categoría en `scripts/queries.ts` (términos ES/EN de retratos, poses y manos)
- [x] Cliente de APIs con paginación + normalización de metadatos (autor, fuente, licencia, link) con tests Vitest de los parsers sobre fixtures reales
- [x] Batch de estimación de pose de cabeza con MediaPipe Face Landmarker → pitch/yaw/roll por imagen
- [x] Generación de `data/dataset.json` versionado + reporte de ingesta (cuántas entradas por fuente, descartes y por qué)
- [x] Modo `--sample` con límite pequeño para pruebas sin descargas masivas

## Phase 3 — Búsqueda por ángulo (el producto)

- [x] Matching dataset ↔ ángulo del visor: filtro por tolerancia + orden por cercanía, con tests de la utilidad de matching
- [x] Grid de resultados con thumbnails versionados servidos por el propio sitio, atribución completa (autor, fuente, licencia, link) y paginación/carga progresiva
- [x] Wire-up completo: girar cabeza → resultados actualizan; spot-check manual de 3 ángulos de prueba documentado en validation.md
- [x] Estado vacío y errores (dataset vacío, imagen caída) manejados sin romper la página

## Phase 4 — Poses de cuerpo y manos

- [ ] Extensión del pipeline con MediaPipe Pose Landmarker y Hand Landmarker por categoría
- [ ] Tabs/categorías en la UI (heads / poses / hands) con parámetro de búsqueda propio por categoría (poses: similitud de landmarks; hands: categoría + orientación básica)
- [ ] Ingesta inicial de las tres categorías con queries curadas propias
- [ ] Validación de relevancia por spot-check manual por categoría

## Phase 5 — Pulido personal (opcional, a pedido del dueño)

- [ ] Favoritos/colecciones guardadas (decisión de almacenamiento en su propio spec)
- [ ] Timed drawing sessions
- [ ] Guías de ángulos tipo blog
