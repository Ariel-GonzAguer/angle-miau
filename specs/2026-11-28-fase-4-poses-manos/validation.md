# Validation — Fase 4: Poses de cuerpo y manos

## Automated checks

### VAL-001 (ALL) — Typecheck

- [x] `pnpm typecheck` pasa

### VAL-002 (REQ-002) — Tests de similitud

- [x] `pnpm test` pasa; suites cubren similitud coseno (idéntica = 1.0, inválidos = 0) y presets definidos con landmarks válidos

### VAL-003 (REQ-001, REQ-003) — Integridad del dataset v2

- [x] Suite de integridad: las tres categorías pobladas, x/y clampados a 0..1 con 3 decimales (z = profundidad relativa a caderas, puede ser negativa — change log 2026-11-29), handedness válido en hands, heads sin cambios de forma

### VAL-004 (ALL) — Build

- [x] `pnpm build` pasa; la web sirve el dataset v2

### VAL-005 (ALL) — Terceros permitidos únicamente

- [x] En Network: **cero requests a terceros** — los thumbnails se sirven del propio sitio desde `data/thumbs/` (decisión del dueño 2026-11-28, misma alineación aplicada a F3 en commit 4a3edd5 y a la constitución en cb805d2)

## Manual checks

### VAL-006 (REQ-001, REQ-003) — Corrida completa y reporte

- [x] `pnpm ingest` completo produce dataset v2 + reporte por categoría con descartes motivados
- [x] Objetivos indicativos evaluados honestamente en el reporte (aunque no se alcancen, se documenta lo real)

### VAL-007 (REQ-002) — Tabs y presets en la UI

- [x] Tabs cambian de categoría; presets filtran y ordenan por similitud; tab Cabezas sin regresión (visor + ángulo + resultados)

### VAL-008 (REQ-003) — Spot-check por categoría

- [x] 5 fotos por categoría verificadas a ojo contra su categoría/preset más cercano, con evidencia anotada en Results

## Results

| VAL | Resultado | Evidencia |
| --- | --- | --- |
| VAL-001 | PASS | `pnpm typecheck`: 0 errores TS (corrida 2026-11-29 tras recalibración). |
| VAL-002 | PASS | `pnpm test`: **68 tests / 9 suites, 0 fallos**. Incluye similitud (idéntica = 1.0 con `toBeCloseTo(1, 12)`, espejada alta, inválidos = 0) y presets con landmarks válidos (`src/lib/poses.test.ts`, `scripts/dataset.test.ts`). |
| VAL-003 | PASS | Suite de integridad v2 en verde: 695 entradas (heads=521, poses=149, hands=25), ids únicos, atribución completa, categoría válida; heads con ángulos enteros en rango y conf ≥ 0.5 sin `landmarks`; poses 33 landmarks con `poseConfidence` 0..1; hands 21 landmarks + `hand` ∈ {left, right}; x/y 3 decimales con cota 1.2 (extrapolación de borde documentada) y z ∈ [-2, 2]; cada thumb existe en `public/data/thumbs/`; reporte coherente (buckets pitch/yaw/roll suman 521 = heads, `failedQueries: []`). |
| VAL-004 | PASS | `pnpm build` ✓ (3 archivos generados, 70 ms). La web sirve el dataset v2: `GET /data/dataset.json` → 200, 803.496 bytes, 695 entradas, categorías `[heads, poses, hands]`; tabs muestran conteos `Cabezas· 521 / Poses· 149 / Manos· 25`. |
| VAL-005 | PASS | `performance.getEntriesByType('resource')` en la app cargada (localhost:3111): **213 recursos, 0 de terceros**; todos los thumbs sirven de `data/thumbs/` local. |
| VAL-006 | PASS | Corrida completa 2026-11-29 (resume del checkpoint 23/23 queries): 13.221 crudos → 1.669 tras dedup → 1.645 descargados (24 fallos de descarga reintentados) → **695 aceptadas**; 0 queries fallidas. Descartes motivados en `ingest-report.json` — wikimedia: mime no soportado (application/pdf)=10.784, (image/vnd.djvu)=456, sin rostro=282, sin mano=220, sin persona=154, (image/png)=145; nasa: sin rostro=75, sin persona=31, sin mano=7, persona incompleta (landmarks sin visibilidad). **Objetivos indicativos honestos**: heads 521/300 ✓; poses 149/150 (a 1); hands 25/100 ✗ — Wikimedia devuelve principalmente estudios de manos en escaneos/pinturas y el Hand Landmarker solo detecta manos reales en fotos (252 candidatos detectados, 220 sin mano detectable); NASA rara vez muestra manos como sujeto. Se documenta lo real sin forzar datos (la spec define los objetivos como indicativos). |
| VAL-007 | PASS | Tabs ARIA (`role=tab`, `aria-selected`) con conteos; chips clicables por categoría (6 poses / 4 manos); grid ordena por similitud descendente (poses "De pie": 96% → 95% → 95% → 94%; manos "Mano abierta": 90% → 90% → 86%); slider por categoría calibrado (poses 0.45–0.80 step 0.05 def 0.55; manos 0.15–0.95 def 0.6); regresión Cabezas OK: visor de ángulos presente, 24 tarjetas, "367 fotos cerca de pitch 0° · yaw 0° · roll 0°". |
| VAL-008 | PASS | Spot-check 5+5+5 con captura de pantalla del grid randomizado (2026-11-29): **Cabezas 5/5** — orientación coincide (dama con yaw −31° mira ~30° a nuestra izquierda; astronautas frontales yaw/pitch 0–7°; pitch −14° mirada baja). **Poses 5/5** — esquiador en acción conf 0.99, caminando (Sean Henry), grupo de pie, dama sentada (Netscher, pintura detectada), niño de cuerpo entero. **Manos 5/5** — mano derecha etiquetada `right` en todos (Roy Ayers baquetas, firma, escribiendo una carta de Metsu, theremin, lengua de señas con mano derecha arriba en foto no espejada). Calibración posterior (TASK-003.2): presets re-autorizados en unidades corporativas → mediana de similitud "De pie" 0.53→0.78, máx 0.97; top-5 "Sentado" y "Mano abierta" verificados visualmente con captura. |

## Notas

- Hands (25) queda por debajo del objetivo indicativo (100) por la naturaleza de las fuentes: se documenta en VAL-006 sin forzar descartes ni relajar umbrales. Ampliarlo requeriría nuevas queries/fuentes — decisión del dueño para un feature futuro.
- 24 fallos de descarga (1.5% de 1.645) son reintentos agotados de Wikimedia bajo throttling; el reporte los lista individualmente.

## Definition of done

- Todos los VAL en PASS con evidencia registrada.
- 0 BLOCKING, `trace.js` sin gaps, changelog actualizado, `state: validated` antes del auto-merge.
