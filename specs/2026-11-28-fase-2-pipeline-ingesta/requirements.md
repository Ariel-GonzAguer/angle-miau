# Requirements — Fase 2: Pipeline de ingesta (Wikimedia Commons + NASA)

## Scope

Pipeline batch en Node (`scripts/`) que consulta las APIs abiertas de Wikimedia Commons y NASA Images, descarga thumbnails a `.cache/`, estima la pose de cabeza con MediaPipe Face Landmarker y genera `public/data/dataset.json` (versionado) + reporte de ingesta. Solo categoría `heads`. Sin API keys. La web no cambia en esta fase (queda con placeholders).

## Requirements

### REQ-001 — Config de queries curadas

`scripts/queries.ts` exporta la config tipada de búsquedas: categoría, fuente (`wikimedia` | `nasa`), términos de búsqueda (EN/ES orientados a retratos con variedad de ángulos) y límite por query.

**Acceptance criteria**:

- [x] `scripts/queries.ts` exporta un array tipado de queries con: `id`, `category: 'heads'`, `source`, `terms`, `limit`
- [x] Al menos 8 queries de heads (mezclando "looking up", "looking down", "profile", "three quarter", "looking away", "portrait" genéricos) con límites que apunten a un dataset inicial de 300–800 entradas
- [x] El pipeline valida la config al arrancar (categoría válida, limit > 0) y falla con mensaje claro si está mal

### REQ-002 — Clientes y parsers de las APIs

Cliente HTTP (fetch nativo) + parser por fuente, con normalización a un tipo común `DatasetEntry` y tests sobre fixtures JSON reales guardadas en el repo.

**Acceptance criteria**:

- [x] Wikimedia Commons: `action=query` + `generator=search` + `prop=imageinfo` con `extmetadata` (Artist, LicenseShortName, LicenseUrl, DateTimeOriginal), solo `image/jpeg`, thumbnail de ~400px vía `iiurlwidth`
- [x] NASA Images: `https://images-api.nasa.gov/search?q=...&media_type=image`, link de thumbnail + página original `images.nasa.gov/details/{nasa_id}`, licencia "Public Domain (NASA)"
- [x] Normalización a `DatasetEntry`: `id`, `source`, `pageUrl`, `imageUrl`, `author`, `license`, `licenseUrl`, `category`, `fetchedAt` — sin campos vacíos de metadatos esenciales (sin autor → se usa el nombre del archivo o se descarta; sin licencia → se descarta)
- [x] Dedup por `pageUrl` entre queries y fuentes
- [x] `User-Agent` descriptivo (política de Wikimedia): `angleref-personal/0.1 (contacto en el repo)`
- [x] Tests Vitest de ambos parsers con fixtures JSON reales en `scripts/fixtures/` (una respuesta de ejemplo por fuente, con caso de metadatos faltantes)

### REQ-003 — Descarga de thumbnails

Descarga a `.cache/thumbs/` con control de carga y respeto por las fuentes.

**Acceptance criteria**:

- [x] Descarga con concurrencia máxima 4 y pausa amable entre ráfagas (≥200 ms)
- [x] Reintento simple (1 reintento con backoff corto) ante fallo de red; error definitivo → entrada descartada con motivo en el reporte
- [x] Nada de `.cache/` se versiona (ya en `.gitignore`)

### REQ-004 — Estimación de pose de cabeza (MediaPipe Face Landmarker)

Para cada thumbnail: detectar rostro, calcular pitch/yaw/roll desde los landmarks y descartar lo no utilizable.

**Acceptance criteria**:

- [x] Face Landmarker corre con el modelo oficial (`face_landmarker.task`) y WASM de `@mediapipe/tasks-vision`, descargados a `.cache/models/` en la primera corrida (nunca versionados; descarga documentada en README)
- [x] Runtime de MediaPipe: primero se intenta `@mediapipe/tasks-vision` directo en Node; si la API de imágenes no es compatible con Node, se usa headless Chromium vía Puppeteer corriendo el mismo FaceLandmarker (decisión técnica documentada en plan.md al implementar; el REQ se cumple con cualquiera de los dos mientras genere landmarks reales)
- [x] Cálculo de ángulos documentado en el código: yaw por posición horizontal del tip de la nariz relativa a la línea/posición de ojos y contorno; pitch por relación vertical entre frente, nariz y mentón; roll por el ángulo de la línea interocular
- [x] Confianza de detección < umbral (0.5) o sin rostro → descartada con motivo en el reporte
- [x] Ángulos redondeados a enteros y en convención del visor (yaw −180..180 via `normalizeAngle`, pitch −90..90, roll −45..45) usando `src/lib/angles.ts`
- [x] Cada entrada del dataset con pose lleva `angles: { pitch, yaw, roll }` y `poseConfidence`

### REQ-005 — Salida: dataset versionado + reporte

**Acceptance criteria**:

- [x] Dataset se genera en `public/data/dataset.json` (servible estático y versionado; actualiza la convención "data/" de la constitución, registrada como decisión)
- [x] `data/ingest-report.json` (o el mismo reporte impreso al final): por fuente — consultadas, aceptadas, descartadas por motivo (sin rostro, sin licencia, error de red); distribución de ángulos en buckets de 30°
- [x] Modo `pnpm ingest --sample`: límite reducido (≤20 por fuente) para pruebas rápidas
- [x] Corrida completa regenera el dataset desde cero (idempotente, sin merges parciales)
- [x] Schema check del dataset: cada entrada cumple el tipo `DatasetEntry` con `angles` en rango — verificado por una suite Vitest que valida el archivo generado si existe

## Assumptions

- La fórmula de pitch/yaw/roll desde landmarks es aproximada (±10–20° típico): suficiente para búsqueda por ángulo con tolerancia; la precisión fina no es objetivo de esta fase.
- El dataset inicial apunta a 300–800 cabezas pero el número real depende de lo que devuelvan las queries; el reporte lo hace visible.
- Los binarios del modelo MediaPipe se descargan en runtime (licencia Apache 2.0, no se redistribuyen en el repo).
- **(aclarada en validación, 2026-11-28)** El `limit` de cada query limita las **entradas aceptadas**, no los requests: los descartes de mime en Wikimedia (≈98% de los crudos son PDF/DjVu/PNG para términos de retratos) obligan a paginación profunda con `gsroffset`. Corrida real: 11010 crudos → 323 entradas con pose. El objetivo 300–800 se mide sobre el dataset final, como pide REQ-005.

## Open questions

- (ninguna — ver Clarifications)

## Clarifications

- BLOCKING: 0 — resuelto en gate; las decisiones de fuentes (Wikimedia+NASA), licencias NC incluidas y ausencia de keys fueron tomadas por el dueño el 2026-11-28.
- (IMPORTANT → resuelto como assumption) Runtime de MediaPipe en Node: caminos A (tasks-vision directo) y B (headless Chromium) aceptados por el REQ; se elige al implementar según lo que funcione, documentado en plan.md.
- (OPTIONAL) Idioma de los términos de búsqueda: se usan en inglés (los catálogos de Commons/NASA están mayormente en inglés); query con fallback ES si un término no rinde.

## Change log

- 2026-11-28 — REQ-005 ampliado: los thumbs aceptados se publican en `public/data/thumbs/` y **se versionan** (`imageUrl = "data/thumbs/<archivo>"`). Motivo: el REQ definió dónde vive `dataset.json` pero no cómo la web (F3) muestra las fotos; el dueño eligió versionar los thumbs (~20MB en git) sobre URLs remotas (hotlinking a Commons) o copia sin versionar. Alcance: `ingest.ts` publica los thumbs, la suite de integridad valida su existencia. VALs afectados: ninguno invalidado — se amplía la evidencia de los VAL de REQ-005. Decisión aprobada por el dueño en sesión.

## Decisions

- **Dataset en `public/data/`**: sirve estático desde Netlify sin funciones; el repo versiona el resultado para que la web funcione clon-and-run.
- **Thumbs versionados (2026-11-28, gap del REQ-005)**: `public/data/thumbs/` se versiona junto al dataset; `imageUrl` apunta a `data/thumbs/<archivo sanitizado>`. Sin hotlinking; clon-and-run literal. Aprobado por el dueño.
- **Regeneración completa por corrida**: evita estados mixtos entre corridas con queries distintas; el reporte conserva la trazabilidad de lo descartado.
- **Sin keys, sin `.env`**: coherente con la decisión del dueño; el pipeline corre con `pnpm ingest` a secas.

## Context

- Wikimedia exige User-Agent descriptivo y cortesía de rate: el pipeline lo implementa desde el día 1 (no es opcional).
- El spot-check de precisión (¿el ángulo reportado se parece al real?) se hace en esta fase con 5 fotos y se repite en F3 con la UI final.
