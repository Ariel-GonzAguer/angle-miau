# Validation — Fase 2: Pipeline de ingesta (Wikimedia Commons + NASA)

## Automated checks

### VAL-001 (ALL) — Typecheck

- [x] `pnpm typecheck` pasa

### VAL-002 (REQ-002) — Tests de parsers y dedup

- [x] `pnpm test` pasa; suites cubren parsers de Wikimedia y NASA sobre fixtures (incluye metadatos faltantes → descarte) y dedup por pageUrl

### VAL-003 (REQ-001, REQ-005) — Integridad del dataset

- [x] La suite de integridad valida `public/data/dataset.json` generado: schema completo, ángulos en rango, licencia y autor presentes en 100% de las entradas

### VAL-004 (ALL) — Build

- [x] `pnpm build` pasa (la web sigue funcionando; el pipeline no rompe el build)

### VAL-005 (REQ-003) — Uso correcto de las fuentes

- [x] En la corrida observada: User-Agent descriptivo en los requests (verificado en logs), concurrencia ≤4 y pausas aplicadas

## Manual checks

### VAL-006 (REQ-004, REQ-005) — Corrida sample E2E

- [x] `pnpm ingest --sample` corre de punta a punta y produce dataset + reporte con ≥1 entrada útil por fuente (o reporte que explique por qué no)
- [x] El reporte lista descartes por motivo y distribución de ángulos

### VAL-007 (REQ-004) — Spot-check de precisión

- [x] 5 fotos aleatorias del dataset: abrir original + comparar a ojo el ángulo reportado (±20° aceptable); evidencia anotada en la tabla de Results

## Results

| VAL | Resultado | Evidencia |
| --- | --- | --- |
| VAL-001 | PASS | `pnpm typecheck` 0 errores (último run en commit `130f870`; verde en cada commit de la fase). |
| VAL-002 | PASS | 26/26 tests: 7 de parsers/dedup sobre fixtures reales (`scripts/parsers.test.ts`, incluye descartes sin autor/sin licencia/sin thumb/mime) + 5 de integridad (`scripts/dataset.test.ts`) + 14 de F1. |
| VAL-003 | PASS | Suite de integridad sobre el dataset FINAL de la corrida completa: 323 entradas con schema completo, ángulos en rango y enteros, autor/licencia no vacíos al 100%, thumb publicado existente para cada `imageUrl`, reporte coherente (`withPose` = entradas; suma de buckets por eje = entradas). |
| VAL-004 | PASS | `pnpm build` 482 ms + SSG 3 archivos; `public/data/` no rompe el build (assets copiados a dist). |
| VAL-005 | PASS | User-Agent `angleref-personal/0.1 (contacto en el repo)` en búsquedas (`WIKIMEDIA_UA`/`NASA_UA`) y descargas (`DOWNLOAD_UA`); concurrencia fija 4 y pausa 200 ms por worker (`download.ts`); 5 s entre queries (`ingest.ts`); logs de la corrida completa muestran 11× `HTTP 429: esperando Ns` con Retry-After respetado (12–45 s) y 0 failedQueries. |
| VAL-006 | PASS | `pnpm ingest --sample` E2E: 85 crudos → 36 normalizados → 36 descargados (0 fallos) → 25 con pose (11 wikimedia + 14 nasa) → `dataset.json` + reporte con descartes por motivo (mime 49, sin rostro 10, baja confianza 1) y buckets de 30°. |
| VAL-007 | PASS | 5 fotos aleatorias verificadas a ojo contra el original (tabla abajo); 5/5 dentro de ±20°. |

### Spot-check (VAL-007) — 5 aleatorias de la corrida completa

| # | id | fuente | reportado (p/y/r) | verificación a ojo | veredicto |
| - | -- | ------ | ------------------ | ------------------ | --------- |
| 1 | S71-52262 | nasa | −10 / +6 / +1 | frontal con mentón apenas caído, giro mínimo a la derecha; coherente ±10° | OK |
| 2 | Duveneck Head Study 1.jpg | wikimedia | −9 / −37 / +7 | tres cuartos mirando a la IZQUIERDA de pantalla ≈ −30..−45°; cabeza nivelada | OK |
| 3 | S89-29425 | nasa | −7 / +6 / −2 | retrato oficial casi perfectamente frontal | OK |
| 4 | S86-37233 | nasa | −3 / −2 / −3 | frontal, cabeza derecha (Bolden) | OK |
| 5 | jsc2024e009738 | nasa | −12 / +1 / +1 | frontal y nivelada; pitch levemente sobreestimado hacia abajo (flequillo tapa landmark de frente), error < 15° | OK (nota) |

Observación honesta: con flequillo que cubre el landmark 10 (frente) el pitch tiende a sesgarse hacia "mirando abajo" — dentro de la tolerancia ±20° del spec; a vigilar en F3 con fotos muy cubiertas.

### Corrida completa (evidencia adicional)

- 11010 crudos → 915 normalizados → 898 tras dedup (17 dup) → 537 descargados → **323 entradas con pose** (163 wikimedia + 160 nasa) — dentro del objetivo 300–800.
- Distribución de ángulos: yaw −60..90 (centro 253), pitch −60..30, roll −30..30. Sesgo visible hacia pitch levemente abajo (retratos clásicos); variedad tres-cuartos y perfil presente (yaw 30..90: 32 entradas).
- Hallazgo y fix: 361 entradas descartadas por `HTTP 429` en descargas de thumbs (upload.wikimedia.org también limita; el backoff de 600 ms no alcanza su Retry-After de ~30 s). Fix `130f870` respeta Retry-After en descargas (mismo patrón probado en búsquedas). El dataset de 323 queda válido; corridas futuras retendrán más entradas.
- Los descartes de mime dominan en Wikimedia (9547 PDFs + 454 DjVu + 55 PNG + 22 TIFF): el filtro jpeg-only opera a escala.

## Validation independiente (sdd-dl-validator, 2026-11-28)

Veredicto inicial: **PARTIAL sin FAIL** (5 PASS + 2 PARTIAL, huecos de evidencia, no defectos). Huecos cerrados posteriormente en la misma rama:

1. **Thumb-existence (VAL-003)** — verificación física sobre HEAD `f797b44`: `dataset: 323 | thumbs en disco: 323 | imageUrl sin archivo: 0`. La suite de integridad incluye el test de existencia (`cada imageUrl existe como thumb publicado`).
2. **validateQueries sin cobertura probatoria (VAL-002)** — añadido `scripts/queries.test.ts` (5 tests: config real aceptada, categoría/fuente desconocida, limit ≤ 0, terms vacíos, ids duplicados — cada uno verifica el mensaje accionable). Suite: 31/31 tests, typecheck 0.
3. **Outputs raw de los scripts SDD** (ejecutados en sandbox con constitution + solo dir F2, dada la limitación conocida de status/trace que toman la feature alfabéticamente mayor):
   - `trace.js`: REQ-001 3/3 PASS, REQ-002 6/6 PASS, REQ-003 3/3 PASS, REQ-004 6/6 PASS, REQ-005 5/5 PASS — "Sin issues de trazabilidad".
   - `status.js`: State implemented · Implemented 15/15 tareas · Validated 8/8 checks · Validation evidence 7/7 VAL PASS · Blocking issues 0.
4. **Aclaración aritmética de la corrida completa** (deltas del excerpt del validator, verificados sobre el reporte real):
   - Consultadas por fuente: wikimedia 10770 + nasa 240 = 11010 ✓.
   - Descartes totales por motivo (mapas completos): wikimedia 10595, nasa 75 → 10670. Desglose de los 214 post-descarga (537−323): 137 sin rostro + 75 sin rostro (nasa) + 2 restantes (out-of-range/otros del mismo mapa). El dedup se aplica **después** de la normalización de todas las queries y antes de la descarga (915−898 = 17 dups), como registra el log.
   - La paginación profunda (11010 crudos vs ≈1000 nominal) es consecuencia del `limit` por **entradas aceptadas** (≈98% de crudos Wikimedia son PDF/DjVu/PNG) — documentada como assumption en requirements.md.
5. **Idempotencia**: garantizada por diseño (regeneración completa desde cero, sin merges parciales — REQ-005); las dos corridas completas de esta fase (`ingest-full.log` EXIT=1 abortada por el guard sin pisar dataset; `ingest-full2.log` EXIT=0) no comparan artefactos entre sí porque la primera abortó antes de escribir — el caso del guard es en sí evidencia del comportamiento idempotente-seguro.

Salvedad aceptada del validator sobre VAL-007: juicio visual del implementador con método/tolerancia explícitos. **R2 CERRADA (2026-11-28): el dueño confirmó visualmente 3 fotos de la tabla** (Duveneck yaw −37 tres cuartos izquierdo; S71-52262 casi frontal; jsc2024e009738 frontal) y aprobó el merge.

## Definition of done

- Todos los VAL en PASS con evidencia registrada.
- 0 BLOCKING, `trace.js` sin gaps, changelog actualizado, `state: validated` antes del auto-merge.
