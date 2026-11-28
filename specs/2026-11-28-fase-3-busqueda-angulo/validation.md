# Validation — Fase 3: Búsqueda por ángulo (el producto)

## Automated checks

### VAL-001 (ALL) — Typecheck

- [ ] `pnpm typecheck` pasa

### VAL-002 (REQ-001) — Tests de matching

- [ ] `pnpm test` pasa; suites cubren orden por cercanía, wrap-around de yaw (175° vs −175° = 10°), tolerancia y paginación sin solapes

### VAL-003 (ALL) — Build

- [ ] `pnpm build` pasa y el dataset queda servido en `/data/dataset.json`

### VAL-004 (REQ-002, REQ-004) — Comportamiento del cliente

- [ ] Con dataset presente: resultados cargan una vez y no re-descargan al girar (verificado en Network)
- [ ] Con dataset ausente/corrupto: error visible con botón Reintentar, visor sigue operativo
- [ ] Con imagen 404 forzada: la tarjeta muestra placeholder CSS sin romper el layout

### VAL-005 (ALL) — Terceros permitidos únicamente

- [ ] En Network: **cero requests a terceros** (los thumbnails se sirven del propio sitio desde `data/thumbs/`; cambio aprobado 2026-11-28); cero scripts, fuentes o trackers de terceros

## Manual checks

### VAL-006 (REQ-003) — Wire-up en vivo

- [ ] Girar la cabeza actualiza resultados en vivo sin lag perceptible; "Mostrar más" pagina correctamente
- [ ] Regresión F1: drag, sliders, teclado y reduced-motion siguen funcionando

### VAL-007 (REQ-004) — Estado vacío y accesibilidad

- [ ] Ángulo sin resultados → mensaje con sugerencia; navegación por teclado con foco visible; contraste AA

### VAL-008 (REQ-001, REQ-003) — Spot-check de relevancia (la prueba de fuego)

- [ ] Tres ángulos de prueba verificados a ojo con evidencia anotada: frontal (~0/0/0), 3/4 arriba (~pitch +25, yaw −45), perfil abajo (~pitch −20, yaw 90) — los resultados deben "parecerse" al ángulo pedido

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
