# Requirements — Fase 3: Búsqueda por ángulo (el producto)

## Scope

Conectar el visor 3D de F1 con el dataset real de F2: girar la cabeza filtra y ordena las fotos por cercanía angular, con resultados reales (thumbnails hotlinkeados), atribución completa, carga progresiva y estados de error. La página home pasa de placeholders a producto usable.

## Requirements

### REQ-001 — Matching por ángulo (utilidad pura)

Comparar la pose del visor con cada entrada del dataset y ordenar por cercanía.

**Acceptance criteria**:

- [x] `src/lib/matching.ts`: `angleDistance(a, b)` ponderada (yaw 1.0, pitch 1.0, roll 0.5 — el roll pesa menos porque casi no se ve en la foto), con wrap-around correcto para yaw vía `normalizeAngle`
- [x] `searchByAngle(dataset, pose, { tolerance, limit })`: filtra por distancia ≤ tolerancia (default 40° ponderados, configurable) y ordena por cercanía
- [x] Paginación por chunks: `searchByAngle(..., { offset, limit })` devuelve la "página" siguiente (para "mostrar más")
- [x] Tests Vitest: orden por cercanía, wrap-around de yaw (175° vs −175° = 10° de distancia, no 350°), tolerancia excluye lejanos, offsets sin solapamientos

### REQ-002 — Carga del dataset en la web

**Acceptance criteria**:

- [x] La app hace `fetch('/data/dataset.json')` (archivo estático servido por Netlify, generado en F2)
- [x] Fetch con manejo de error: si falta o es inválido, la sección de resultados muestra un error claro con botón "Reintentar" (sin romper el visor ni la página)
- [x] Dataset cacheado en memoria tras el primer fetch (no se re-descarga al girar la cabeza)

### REQ-003 — Wire-up: girar → buscar

**Acceptance criteria**:

- [x] Un solo componente cliente agrupa visor + resultados: el estado de ángulos alimenta `searchByAngle` en vivo durante el drag (recalculo throttled a rAF, sin lag perceptible)
- [x] Grid de resultados reales: thumbnail local versionado (`imageUrl = "data/thumbs/<archivo>"`, servido por el propio sitio; cambio aprobado 2026-11-28, ver change log), `loading="lazy"`, `decoding="async"`, autor, licencia y link a la página original en cada tarjeta (clic abre el original)
- [x] Botón "Mostrar más" carga el siguiente chunk (24 por página)
- [x] El readout del visor sigue funcionando igual que en F1 (drag, sliders, teclado, reduced-motion)

### REQ-004 — Estados de la interfaz

**Acceptance criteria**:

- [x] Estado vacío real: si la búsqueda por el ángulo actual no tiene resultados, mensaje claro ("No hay fotos cerca de ese ángulo — probá acercarte a X" o equivalente en español) en lugar de grid vacío
- [x] Imagen caída (404 del CDN): la tarjeta muestra placeholder CSS en su lugar (onError), sin layout roto
- [x] Accesibilidad: cada thumbnail con `alt` descriptivo ("Referencia: {autor} — {licencia}"), enlaces con texto legible, foco visible, contraste AA mantenido

## Assumptions

- El matching corre **en el cliente** sobre el dataset completo cargado por fetch (~1000 entradas ≈ cientos de KB): aceptable para uso personal y mantiene el sitio 100% estático. Si el dataset creciera a decenas de miles, se movería a un índice pre-computado en build (fuera de esta fase).
- La tolerancia por defecto (40° ponderados) es un punto de partida a calibrar con el spot-check; queda expuesta como constante editable.

## Open questions

- (ninguna que bloquee)

## Clarifications

- BLOCKING: 0 — resuelto en gate; la arquitectura (dataset estático + matching en cliente) deriva de las decisiones del dueño del 2026-11-28 (sitio estático en Netlify, sin funciones dinámicas innecesarias).
- (IMPORTANT → resuelto como assumption) Los thumbnails son servidos por el propio sitio desde `public/data/thumbs/` (versión del dueño, 2026-11-28): **cero requests a terceros** de cualquier tipo, igual que F1. Originalmente esta spec preveía hotlinking de CDNs; el cambio está registrado en el change log.
- (OPTIONAL) Precarga del dataset: se hace al montar la página; si el dueño nota lentitud en su conexión, se puede mover a un prefetch en build (no en esta fase).

## Change log

- 2026-11-28 (pre-implementación, aprobado por el dueño): REQ-003 actualizado — los thumbnails **no** se hotlinkean; el dataset de F2 sirve thumbs locales versionados (`imageUrl = "data/thumbs/<archivo>"`, decisión del dueño en F2 posterior a la escritura de esta spec). La tarjeta conserva lazy/async, `alt`, atribución y link al original; `onError` pasa a cubrir archivos faltantes del dataset. VAL-005 reformulado: **cero requests a terceros** (los thumbs se sirven del propio sitio), lo que restaura el criterio estricto de F1. TASK-003.2 y VAL-005 ajustados en consecuencia.

## Decisions

- **Matching en cliente, sitio 100% estático**: cero funciones serverless para una búsqueda que filtra un JSON en memoria; más simple, más barato, más rápido en frío.
- **"Mostrar más" en vez de scroll infinito**: predecible, accesible y sin listeners de scroll frágiles.
- **Roll con peso 0.5**: el roll apenas se distingue en fotos (cabezas inclinadas se confunden con yaw+pitch en 2D); ponderarlo fuerte empeoraría la relevancia.

## Context

- Esta fase convierte el proyecto en "el producto": la prueba de fuego es el spot-check de 3 ángulos (frontal, 3/4 arriba, perfil abajo) con resultados visualmente correctos.
- El VAL de "cero requests a terceros" de F1 queda reemplazado por "solo requests a CDNs de imágenes del dataset; cero scripts/trackers de terceros".
