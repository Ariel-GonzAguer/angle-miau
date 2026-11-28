# Validation — Fase 4: Poses de cuerpo y manos

## Automated checks

### VAL-001 (ALL) — Typecheck

- [ ] `pnpm typecheck` pasa

### VAL-002 (REQ-002) — Tests de similitud

- [ ] `pnpm test` pasa; suites cubren similitud coseno (idéntica = 1.0, inválidos = 0) y presets definidos con landmarks válidos

### VAL-003 (REQ-001, REQ-003) — Integridad del dataset v2

- [ ] Suite de integridad: las tres categorías pobladas, landmarks en rango 0..1 con 3 decimales, handedness válido en hands, heads sin cambios de forma

### VAL-004 (ALL) — Build

- [ ] `pnpm build` pasa; la web sirve el dataset v2

### VAL-005 (ALL) — Terceros permitidos únicamente

- [ ] En Network: **cero requests a terceros** — los thumbnails se sirven del propio sitio desde `data/thumbs/` (decisión del dueño 2026-11-28, misma alineación aplicada a F3 en commit 4a3edd5 y a la constitución en cb805d2)

## Manual checks

### VAL-006 (REQ-001, REQ-003) — Corrida completa y reporte

- [ ] `pnpm ingest` completo produce dataset v2 + reporte por categoría con descartes motivados
- [ ] Objetivos indicativos evaluados honestamente en el reporte (aunque no se alcancen, se documenta lo real)

### VAL-007 (REQ-002) — Tabs y presets en la UI

- [ ] Tabs cambian de categoría; presets filtran y ordenan por similitud; tab Cabezas sin regresión (visor + ángulo + resultados)

### VAL-008 (REQ-003) — Spot-check por categoría

- [ ] 5 fotos por categoría verificadas a ojo contra su categoría/preset más cercano, con evidencia anotada en Results

## Results

| VAL | Resultado | Evidencia |
| --- | --- | --- |
| VAL-001 | NOT EXECUTED | - |
| VAL-002 | NOT EXECUTED | - |
| VAL-003 | NOT EXECUTED | - |
| VAL-004 | NOT EXECUTED | - |
| VAL-005 | NOT EXECUTED | - |
| VAL-006 | NOT EXECUTED | - |
| VAL-007 | NOT EXECUTED | - |
| VAL-008 | NOT EXECUTED | - |

## Definition of done

- Todos los VAL en PASS con evidencia registrada.
- 0 BLOCKING, `trace.js` sin gaps, changelog actualizado, `state: validated` antes del auto-merge.
