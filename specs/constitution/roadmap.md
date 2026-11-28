# Roadmap

> Cada fase = un ciclo SDD completo (spec → implement → validate → changelog → merge). Fases pequeñas e independientes; el dueño aprueba el spec de cada una antes de implementar.

## Phase 1 — Cimientos (repo + visor 3D de cabeza)

- [ ] Repo scaffold Waku + React + TS + Tailwind v4 con build/typecheck/test OK en Netlify
- [ ] Visor 3D con Three.js (chunk perezoso): modelo CC0 de cabeza/cráneo, girable por drag y sliders, estado pitch/yaw/roll accesible para la app
- [ ] Página base con grid placeholder de resultados y atribución de ejemplo (estructura final de UI)

## Phase 2 — Pipeline de ingesta (solo Wikimedia Commons + NASA)

- [ ] Config de queries curadas por categoría en `scripts/queries.ts` (términos ES/EN de retratos, poses y manos)
- [ ] Cliente de APIs con paginación + normalización de metadatos (autor, fuente, licencia, link) con tests Vitest de los parsers sobre fixtures reales
- [ ] Batch de estimación de pose de cabeza con MediaPipe Face Landmarker → pitch/yaw/roll por imagen
- [ ] Generación de `data/dataset.json` versionado + reporte de ingesta (cuántas entradas por fuente, descartes y por qué)
- [ ] Modo `--sample` con límite pequeño para pruebas sin descargas masivas

## Phase 3 — Búsqueda por ángulo (el producto)

- [ ] Matching dataset ↔ ángulo del visor: filtro por tolerancia + orden por cercanía, con tests de la utilidad de matching
- [ ] Grid de resultados con thumbnails hotlinkeados, atribución completa (autor, fuente, licencia, link) y paginación/carga progresiva
- [ ] Wire-up completo: girar cabeza → resultados actualizan; spot-check manual de 3 ángulos de prueba documentado en validation.md
- [ ] Estado vacío y errores (dataset vacío, imagen caída) manejados sin romper la página

## Phase 4 — Poses de cuerpo y manos

- [ ] Extensión del pipeline con MediaPipe Pose Landmarker y Hand Landmarker por categoría
- [ ] Tabs/categorías en la UI (heads / poses / hands) con parámetro de búsqueda propio por categoría (poses: similitud de landmarks; hands: categoría + orientación básica)
- [ ] Ingesta inicial de las tres categorías con queries curadas propias
- [ ] Validación de relevancia por spot-check manual por categoría

## Phase 5 — Pulido personal (opcional, a pedido del dueño)

- [ ] Favoritos/colecciones guardadas (decisión de almacenamiento en su propio spec)
- [ ] Timed drawing sessions
- [ ] Guías de ángulos tipo blog
