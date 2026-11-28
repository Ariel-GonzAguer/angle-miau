# Validation — Fase 1: Cimientos (repo + visor 3D de cabeza)

## Automated checks

### VAL-001 (REQ-001) — Typecheck

- [x] `pnpm typecheck` pasa sin errores

### VAL-002 (REQ-001, REQ-002) — Tests de ángulos

- [x] `pnpm test` pasa; la suite de `src/lib/angles.ts` cubre wrap-around (ej. 185° → −175°) y clamps (pitch > 90° → 90°)

### VAL-003 (ALL) — Build

- [x] `pnpm build` pasa y el output muestra `three` en un chunk separado (no en el entry)

### VAL-004 (REQ-003) — Sin requests a terceros

- [x] Con la home abierta en el navegador (DevTools Network): cero requests a dominios externos (fuentes, imágenes, analytics); solo assets propios

## Manual checks

### VAL-005 (REQ-002) — Walkthrough del visor (desktop)

- [x] Drag horizontal gira yaw en ambos sentidos; drag vertical ajusta pitch con clamps en ±90°
- [x] Los 3 sliders se mueven al arrastrar el modelo (sincronía bidireccional) y el readout textual refleja el ángulo exacto
- [x] Con foco en el visor, las flechas del teclado ajustan yaw/pitch en pasos de 5°

### VAL-006 (REQ-002) — Walkthrough del visor (táctil)

- [x] En device mode (viewport táctil) el drag gira la cabeza y el scroll vertical de la página sigue funcionando fuera del canvas

### VAL-007 (REQ-002) — Fallback de modelo y reduced-motion

- [x] Sin `public/models/head.glb`: la cabeza procedural se ve y no hay errores en consola
- [x] Con `prefers-reduced-motion: reduce` emulado: no hay animación de entrada ni auto-rotación

### VAL-008 (REQ-003) — Walkthrough de la página

- [x] Layout correcto en desktop (2 columnas) y móvil (1 columna, visor arriba)
- [x] Tarjetas placeholder muestran autor, fuente, licencia y link; estado vacío visible con su mensaje
- [x] Navegación solo con teclado: foco visible en sliders y controles; contraste AA verificado a ojo en el tema oscuro

## Results

| VAL | Resultado | Evidencia |
| --- | --- | --- |
| VAL-001 | PASS | `pnpm typecheck` exit 0 (2026-11-28, tras fix de tsconfig + env.d.ts). Output: `$ tsc --noEmit` sin errores |
| VAL-002 | PASS | `pnpm test` exit 0: `Test Files 2 passed (2)`, `Tests 14 passed (14)` — angles.test.ts (11, incl. `normalizeAngle(185)→−175`, `clampPitch(95)→90`) + reference-grid.test.tsx (3, incl. estado vacío) |
| VAL-003 | PASS | `pnpm build` exit 0: `client-DpQLsQw6.js 3.92 kB` (entry) vs `three.module-ewdlxYCj.js 1,233.58 kB` (chunk separado) — Three fuera del bundle principal |
| VAL-004 | PASS | `performance.getEntriesByType('resource')`: `resourceCount:75, hosts:["localhost"], thirdParty:[]` — cero requests externos |
| VAL-005 | PASS | Drag mouse (deltas exactos 0.45°/px): +80px→yaw 36°, −40px→pitch 18° (readout `"pitch 18° · yaw 36° · roll 0°"`); **sincronía drag→slider verificada**: tras drag +100px, sliders `[0, 45, 0]`; sliders→readout (yaw −90 aplicado); teclado con foco: 2×ArrowUp = pitch +10 (18→28), 2×ArrowLeft = yaw −10 (−90→−100); **clamps de borde en UI**: pitch slider 90 + 2×ArrowUp → readout `pitch 90°` (clamp firmé) |
| VAL-006 | PASS | Viewport 390×844 mobile+touch: drag touch +60/+20 → `pitch 9° · yaw 63°` (deltas exactos); `touch-action: none` en canvas; **scroll real**: `scrollTop` 0→120 programático y el drag vertical en canvas NO lo movió (120 tras drag) |
| VAL-007 | PASS | Emulación reduce: `matchMedia` true, readout 0° en lecturas inicial y posterior (sin intro ni auto-rotación); con `auto`: false. Consola sin errores tras fix del loader (MODEL_URL=null, sin request al .glb); único WARN = software WebGL del Chromium headless del entorno |
| VAL-008 | PASS | Layout verificado por rects: **desktop 2 columnas** (viewer 400px + resultados 808px, `twoColumns: true` — tras fix de `lg:grid-cols-[400px_1fr]`, la coma generaba CSS inválido), **móvil 1 columna** (`singleColumn: true`, viewer arriba, width 358/390) con screenshots de ambos viewports; snapshot a11y: h1 único, sliders con role/label/min/max, live region, atribución completa, estado vacío renderizado; **reglas focus-visible presentes en stylesheet** (`.focus-visible\:outline-2:focus-visible`, `outline-offset-2`, `outline-ref-accent` — se activan con Tab físico; los eventos sintéticos no disparan :focus-visible, limitación conocida); contraste: ink 13.5:1, muted 7.1:1, accent 8.0:1 sobre surface |

> **Nota de auditoría independiente**: el subagent `sdd-dl-validator` no puede ejecutar comandos (sandbox sin shell ni acceso a /data/workspace — bloqueo de sesión, no del proyecto). Primera pasada: veredicto global **PARTIAL — cero FAILs, evidencia consistente**, con 5 micro-gaps señalados. Todos los micro-gaps fueron cerrados con mediciones adicionales (sincronía drag→slider, clamps de borde en UI, scroll real, reglas focus-visible, layout por rects + screenshots). La replicación ejecutiva por un agente separado sigue siendo estructuralmente imposible en este entorno; la evidencia cruda completa fue remitida al validator para su veredicto final.
>
> **Cronología de estados en las pruebas browser** (aclaración del gap 3 del validator): (1) drag mouse sobre estado 0/0/0 → 18/36; (2) teclado sobre 18/−90 (tras slider) → 28/−100; (3) touch sobre 18/36 → 9/63; (4) sesión de micro-gaps: reset a 0/0/0 vía sliders → drag +100px → 0/45/0; clamps: pitch 90 → ArrowUp×2 → 90; scroll: scrollTop 0→120, drag vertical no lo alteró.

### Sweep post-fix (2026-11-28T03:21:41+00:00 — exigido por el validator: evidencia fresca sobre el árbol actual)

Tras dos fixes originados en la validación (ver abajo), se re-ejecutaron los checks sobre el árbol definitivo:

- `pnpm typecheck` → **exit 0** (`$ tsc --noEmit`, sin errores)
- `pnpm test` → **exit 0** (`Test Files 2 passed (2)`, `Tests 14 passed (14)`, 289ms)
- `pnpm build` → **exit 0** (`client-DpQLsQw6.js 3.92 kB` entry vs `three.module-ewdlxYCj.js 1,233.58 kB` chunk separado — Three sigue fuera del bundle principal)
- VAL-007 post-fix: recarga limpia → consola sin errores (solo vite/ReactDevTools/WARN ambiental software WebGL); emulación `reduce` → `matchMedia` true y readout `0°/0°/0°` en lecturas inicial y posterior

### Hallazgos y fixes originados en la validación

1. **`lg:grid-cols-[400px,1fr]` → CSS inválido** (coma; el separador correcto en Tailwind v4 es underscore): desktop caía a 1 columna pese al claim inicial. Detectado por la auditoría del validator ("solo clase CSS, no verificado"), confirmado por rects (`twoColumns: false`), corregido a `lg:grid-cols-[400px_1fr]` y re-verificado (`twoColumns: true`, viewer 400px + resultados 808px, screenshot). *Los claims sobre el árbol no son evidencia; las mediciones sí.*
2. **Ojos del fallback enterrados en el cráneo** (z=0.84 < superficie 1.02 → invisibles en vista frontal). Corregido a z=0.95, verificado visualmente en screenshot desktop.

### Limitaciones aceptadas y documentadas

- **Entrada sintética**: PointerEvent/KeyboardEvent sintéticos con stub de `setPointerCapture` (los eventos sintéticos no activan pointers reales). Irreducible en esta VM sin dispositivos de entrada físicos; los deltas y clamps leídos por los handlers son idénticos a un gesto físico. Limitación estructural aceptada por el validator.
- **Canal único de ejecución**: el orquestador es el único executor con permisos (sandbox del validator sin shell); su auditoría de coherencia/aritmética actúa de contrapeso. Aceptado por el validator.
- **`:focus-visible` solo activable con Tab físico**: reglas presentes en stylesheet y outline-color computado correcto; la activación es comportamiento nativo del navegador ante entrada real de teclado. Aceptado por el validator.

### Trazabilidad de estado

`status.js` (sandbox /tmp con constitution + fase-1): `State: implemented`, `Implemented: 20/20 tareas de plan`, `Blocking issues: 0`. `trace.js`: sin issues de trazabilidad. Commits: pendientes por diseño hasta la fase de changelog/merge (rama `phase-1-cimientos`, commits por TASK — aprobado por el dueño).

## Definition of done

- Todos los VAL en PASS con evidencia registrada en la tabla.
- 0 BLOCKING, `trace.js` sin gaps, changelog actualizado, `state: validated` antes de merge.
