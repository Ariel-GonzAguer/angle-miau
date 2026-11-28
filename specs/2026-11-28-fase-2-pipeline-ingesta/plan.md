# Plan — Fase 2: Pipeline de ingesta (Wikimedia Commons + NASA)

## TASK-001 (REQ-001) — Config de queries

- [x] 1.1. `scripts/queries.ts` con tipo `QueryConfig` y ≥8 queries de heads (Wikimedia + NASA) apuntando a 300–800 entradas
- [x] 1.2. Validación de config al arrancar del pipeline (categoría, limit) con error claro

> Implementado en commit `841f700`: 9 queries (6 Wikimedia + 3 NASA, suma ≈1000 crudos), `validateQueries()` con mensaje accionable, entrypoint `scripts/ingest.ts` (stub `.mjs` eliminado). `pnpm ingest` y `pnpm ingest --sample` validan al arrancar; verificado también el fallo claro con categoría inválida. Cobertura de la validación añadida post-validator: `scripts/queries.test.ts` (5 tests de mensajes de error y config real, commit de re-entrada a `implemented`).

## TASK-002 (REQ-002, REQ-003) — Clientes, parsers y descargas

- [x] 2.1. `scripts/types.ts` con `DatasetEntry` (común a las fuentes) y helpers de dedup
- [x] 2.2. Cliente Wikimedia (query paginada, extmetadata, iiurlwidth=400, mime jpeg, User-Agent) + parser normalizado
- [x] 2.3. Cliente NASA (search + thumb + pageUrl `details/{nasa_id}`, licencia PD NASA) + parser normalizado
- [x] 2.4. Fixtures JSON reales en `scripts/fixtures/` (incluye caso con metadatos faltantes) + tests Vitest de ambos parsers y dedup
- [x] 2.5. Descarga de thumbnails a `.cache/thumbs/` con concurrencia 4, pausa amable y 1 reintento con backoff (REQ-003)

> Commits `c0beed6` (clientes/parsers/fixtures/tests/download). Fixture NASA real sin photographer/credit → caso de metadatos faltantes de esa fuente es el fallback a `NASA` (decisión del parser, documentada en código). Fixture Wikimedia `wikimedia-search-missing.json` derivada de la respuesta real (página sin Artist + página sin LicenseShortName) para probar ambos descartes. 21/21 tests verdes, typecheck 0.

## TASK-003 (REQ-004) — Pose de cabeza con MediaPipe

- [x] 3.1. Setup del runtime elegido (tasks-vision en Node o Puppeteer headless) con descarga cacheada de modelo+WASM a `.cache/models/`

> **Decisión técnica de runtime (2026-11-28, al implementar)**: camino **B — headless Chromium vía Puppeteer**. Evidencia del camino A (`@mediapipe/tasks-vision` directo en Node): el loader WASM de la librería asume entorno browser y requirió tres shims encadenados (`document.createElement('script')` con carga manual, `self = globalThis`, `vm.runInThisContext` del glue UMD para registrar `self.ModuleFactory`); tras el tercer shim el proceso queda colgado en la creación del landmarker (>4 min sin progreso). El costo de mantenimiento y fragilidad es inaceptable para un pipeline batch. Camino B: FaceLandmarker corre en Chromium headless (su entorno nativo, sin shims), controlado por Puppeteer; el modelo `.task` y el WASM se sirven al browser desde `.cache/models/`. Los binarios se descargan en la primera corrida (nunca versionados). El probe descartado quedó en `scripts/probe.mts` temporal (se elimina al cerrar TASK-003).
- [x] 3.2. `scripts/headpose.ts`: landmarks → pitch/yaw/roll (fórmula documentada) + umbral de confianza + redondeo con `src/lib/angles.ts`

> 3.2 verificado parcialmente: retrato real detectado (pitch −3/yaw 7/roll 1, conf 1) y calibración de **signo de pitch** con render del visor (visor +30 → detector +21, signo correcto, magnitud dentro de la tolerancia ±10–20° del spec). Limitación: el modelo 3D del visor es demasiado estilizado para MediaPipe en yaw/roll (no-face), por lo que la verificación de signos de yaw/roll queda para el spot-check con fotos reales (TASK-004.5, evidencia en validation.md).
- [x] 3.3. Batch sobre `.cache/thumbs/` con descarte motivado (sin rostro / baja confianza)

## TASK-004 (REQ-005) — Salida y modo sample

- [x] 4.1. Generación de `public/data/dataset.json` versionado + reporte con descartes por motivo y distribución de ángulos
- [x] 4.2. `pnpm ingest --sample` (≤20 por fuente) y `pnpm ingest` completo, idempotentes
- [x] 4.3. Suite Vitest de integridad: si `public/data/dataset.json` existe, valida schema, rangos de ángulos y campos de licencia no vacíos
- [x] 4.4. README actualizado: cómo correr el pipeline, descarga de modelo, dónde queda cada cosa
- [x] 4.5. Spot-check manual: 5 fotos del dataset con su ángulo reportado, verificado a ojo (evidencia en validation.md)
