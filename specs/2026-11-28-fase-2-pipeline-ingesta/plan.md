# Plan — Fase 2: Pipeline de ingesta (Wikimedia Commons + NASA)

## TASK-001 (REQ-001) — Config de queries

- [ ] 1.1. `scripts/queries.ts` con tipo `QueryConfig` y ≥8 queries de heads (Wikimedia + NASA) apuntando a 300–800 entradas
- [ ] 1.2. Validación de config al arrancar del pipeline (categoría, limit) con error claro

## TASK-002 (REQ-002) — Clientes y parsers

- [ ] 2.1. `scripts/types.ts` con `DatasetEntry` (común a las fuentes) y helpers de dedup
- [ ] 2.2. Cliente Wikimedia (query paginada, extmetadata, iiurlwidth=400, mime jpeg, User-Agent) + parser normalizado
- [ ] 2.3. Cliente NASA (search + thumb + pageUrl `details/{nasa_id}`, licencia PD NASA) + parser normalizado
- [ ] 2.4. Fixtures JSON reales en `scripts/fixtures/` (incluye caso con metadatos faltantes) + tests Vitest de ambos parsers y dedup
- [ ] 2.5. Descarga de thumbnails a `.cache/thumbs/` con concurrencia 4, pausa amable y 1 reintento con backoff (REQ-003)

## TASK-003 (REQ-004) — Pose de cabeza con MediaPipe

- [ ] 3.1. Setup del runtime elegido (tasks-vision en Node o Puppeteer headless) con descarga cacheada de modelo+WASM a `.cache/models/`
- [ ] 3.2. `scripts/headpose.ts`: landmarks → pitch/yaw/roll (fórmula documentada) + umbral de confianza + redondeo con `src/lib/angles.ts`
- [ ] 3.3. Batch sobre `.cache/thumbs/` con descarte motivado (sin rostro / baja confianza)

## TASK-004 (REQ-005) — Salida y modo sample

- [ ] 4.1. Generación de `public/data/dataset.json` versionado + reporte con descartes por motivo y distribución de ángulos
- [ ] 4.2. `pnpm ingest --sample` (≤20 por fuente) y `pnpm ingest` completo, idempotentes
- [ ] 4.3. Suite Vitest de integridad: si `public/data/dataset.json` existe, valida schema, rangos de ángulos y campos de licencia no vacíos
- [ ] 4.4. README actualizado: cómo correr el pipeline, descarga de modelo, dónde queda cada cosa
- [ ] 4.5. Spot-check manual: 5 fotos del dataset con su ángulo reportado, verificado a ojo (evidencia en validation.md)
