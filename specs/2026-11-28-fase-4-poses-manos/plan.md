# Plan — Fase 4: Poses de cuerpo y manos

## TASK-001 (REQ-001) — Pipeline de poses y manos

- [x] 1.1. Queries de `poses` y `hands` en `scripts/queries.ts` (≥6 por categoría)
- [x] 1.2. Pose Landmarker (33 landmarks normalizados + confianza) con reuso de descarga/reintentos de F2
- [x] 1.3. Hand Landmarker (21 landmarks + handedness) con descarte motivado
- [x] 1.4. Dataset v2 con `category` y campos por categoría, compatible con heads existente + reporte por categoría

## TASK-002 (REQ-002) — Similitud y presets

- [x] 2.1. `src/lib/poses.ts`: similitud coseno sobre landmarks clave (poses y manos) con tests (idéntica = 1.0, inválidos = 0)
- [x] 2.2. Presets: ≥6 de cuerpo y ≥4 de manos, con etiquetas en español, como constantes editables
- [x] 2.3. UI de tabs (Cabezas/Poses/Manos) con chips de presets y grid ordenado por similitud; tab Cabezas sin regresiones

## TASK-003 (REQ-003) — Ingesta completa y calibración

- [ ] 3.1. Corrida completa de las tres categorías con dataset versionado y reporte por categoría
- [ ] 3.2. Calibración de tolerancias por categoría según resultados del spot-check
- [ ] 3.3. Spot-check manual: 5 fotos por categoría contra su categoría/preset (evidencia en validation.md)
- [x] 3.4. README actualizado (pipeline completo, categorías, cómo añadir presets)
