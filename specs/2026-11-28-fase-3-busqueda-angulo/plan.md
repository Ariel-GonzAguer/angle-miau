# Plan — Fase 3: Búsqueda por ángulo (el producto)

## TASK-001 (REQ-001) — Matching por ángulo

- [x] 1.1. `src/lib/matching.ts`: `angleDistance` ponderada con wrap de yaw + `searchByAngle` con tolerancia, orden y offset/limit
- [x] 1.2. Tests: orden, wrap-around (175 vs −175 = 10°), tolerancia, paginación sin solapes

## TASK-002 (REQ-002) — Carga del dataset

- [x] 2.1. Loader de dataset con cache en memoria, estados loading/error y botón Reintentar
- [x] 2.2. Copia el dataset de F2 a la ruta servida (`/data/dataset.json` desde `public/data/`)

## TASK-003 (REQ-003) — Wire-up y grid real

- [x] 3.1. Isla cliente que agrupa visor + resultados: ángulos → `searchByAngle` throttled a rAF
- [x] 3.2. `ReferenceCard` real: thumbnail local versionado (`data/thumbs/`, cambio aprobado 2026-11-28) con lazy, autor, licencia, link al original, `alt` descriptivo, onError → placeholder CSS
- [x] 3.3. Paginación "Mostrar más" (24 por página) con foco gestionado al insertar tarjetas
- [x] 3.4. Readout y controles del visor intactos (regresión de F1: drag, sliders, teclado, reduced-motion)

## TASK-004 (REQ-004) — Estados y pulido

- [x] 4.1. Estado vacío real con sugerencia ("probá un ángulo cercano")
- [x] 4.2. Revisión de accesibilidad (foco, contraste AA, jerarquía de headings) y responsive (1 columna móvil)
- [x] 4.3. Spot-check manual de 3 ángulos (frontal, 3/4 arriba, perfil abajo) con evidencia en validation.md
