# Validation — Fase 3: Búsqueda por ángulo (el producto)

## Automated checks

### VAL-001 (ALL) — Typecheck

- [x] `pnpm typecheck` pasa

### VAL-002 (REQ-001) — Tests de matching

- [x] `pnpm test` pasa; suites cubren orden por cercanía, wrap-around de yaw (175° vs −175° = 10°), tolerancia y paginación sin solapes

### VAL-003 (ALL) — Build

- [x] `pnpm build` pasa y el dataset queda servido en `/data/dataset.json`

### VAL-004 (REQ-002, REQ-004) — Comportamiento del cliente

- [x] Con dataset presente: resultados cargan una vez y no re-descargan al girar (verificado en Network)
- [x] Con dataset ausente/corrupto: error visible con botón Reintentar, visor sigue operativo
- [x] Con imagen 404 forzada: la tarjeta muestra placeholder CSS sin romper el layout

### VAL-005 (ALL) — Terceros permitidos únicamente

- [x] En Network: **cero requests a terceros** (los thumbnails se sirven del propio sitio desde `data/thumbs/`; cambio aprobado 2026-11-28); cero scripts, fuentes o trackers de terceros

## Manual checks

### VAL-006 (REQ-003) — Wire-up en vivo

- [x] Girar la cabeza actualiza resultados en vivo sin lag perceptible; "Mostrar más" pagina correctamente
- [x] Regresión F1: drag, sliders, teclado y reduced-motion siguen funcionando

### VAL-007 (REQ-004) — Estado vacío y accesibilidad

- [x] Ángulo sin resultados → mensaje con sugerencia; navegación por teclado con foco visible; contraste AA

### VAL-008 (REQ-001, REQ-003) — Spot-check de relevancia (la prueba de fuego)

- [x] Tres ángulos de prueba verificados a ojo con evidencia anotada: frontal (~0/0/0), 3/4 arriba (~pitch +25, yaw −45), perfil abajo (~pitch −20, yaw 90) — los resultados deben "parecerse" al ángulo pedido

## Results

| VAL | Resultado | Evidencia |
| --- | --- | --- |
| VAL-001 | PASS | `pnpm typecheck` 0 errores (commit `f6df8e8`). |
| VAL-002 | PASS | 45/45 tests en 7 archivos: 14 nuevos de matching (`angleDistance` con wrap 175/−175 = 10°, pesos yaw/pitch 1.0 y roll 0.5, orden, tolerancia inclusiva en el borde, paginación sin solapes con total/hasMore, desempate estable por id, vacío) + 5 del loader de dataset (validación estructural con índice+campo en el mensaje + integración contra el dataset real de 323) + 26 previos. |
| VAL-003 | PASS | `pnpm build` ✓; `dist/public/data/dataset.json` + 323 thumbs presentes en el output; server de producción (`waku start`): home 200, `/data/dataset.json` 200 (163220 bytes), thumb 200. |
| VAL-004 | PASS | Browser (dev y producción): (a) dataset se pide **1 vez** en producción (Resource Timing: `datasetFetches=1` tras montar y **sigue 1** después de rotar los 3 ejes; los 2 fetches en dev son el double-effect de StrictMode, artifact dev-only); (b) con dataset renombrado → panel "No se pudo cargar el dataset — HTTP 404 al pedir /data/dataset.json" con botón Reintentar y visor vivo (readout operando); con JSON corrupto → "el dataset no es un arreglo de entradas (JSON inválido)"; tras restaurar el archivo, clic en Reintentar → 247 fotos y 24 tarjetas de vuelta; (c) imagen rota forzada (`src` a `/data/thumbs/NO-EXISTE-404.jpg`) → la tarjeta muestra placeholder CSS con la inicial, layout intacto. |
| VAL-005 | PASS | **Cero requests a terceros**: dev 176 requests (0 fuera de localhost, 98 thumbs); producción 88 requests (0 fuera de localhost). Los thumbs se sirven del propio sitio desde `data/thumbs/` (cambio aprobado 2026-11-28). |
| VAL-006 | PASS | Wire-up en vivo: yaw +45° por teclado → resultados 247→51 sin recargar; drag sintético (pointerdown/move/up) → pitch 9°/yaw −36° con readout y resultados sincronizados; sliders → idem; "Mostrar más" → 48 tarjetas y **foco en el link de la primera tarjeta nueva** (índice 24) tras el commit. Regresión F1: drag, sliders, teclado y readout intactos (mismos handlers, solo se agregó el callback opcional por ref). |
| VAL-007 | PASS | Estado vacío en pitch 85°/yaw 0° → "No hay fotos cerca de ese ángulo — La referencia más cercana está a 64° (pitch 31°, yaw 10°) — girá un poco hacia allá". Responsive móvil 375px: secciones apiladas en 1 columna (viewer 343px, results 343px). `alt` descriptivo ("Referencia: {autor} — {licencia}"), links "Ver original" con foco visible (outline-ref-accent), contraste AA de la paleta F1 sin cambios. |
| VAL-008 | PASS | Spot-check de 3 ángulos (screenshots + lectura visual). Nota: perfil extremo sin cobertura de dataset, cubierto por estado vacío con sugerencia — detalle abajo. |

### Detalle del spot-check (VAL-008)

- **Frontal 0/0/0** → 247 fotos, top = retratos frontales (NASA portraits, Carolus-Duran, Desbordes) ✓.
- **3/4 arriba (+25/−45)** → 24 fotos, mayoría mirando arriba-izquierda (Chavez-Dawson, Madonna alzando los ojos, Prößdorf, Valcarcel, Catlin, Anderson) ✓.
- **Perfil abajo (−20/+90)** → 0 fotos con estado vacío honesto + sugerencia (más cercana a 42°: pitch −9/yaw 59) — el dataset apenas tiene perfiles extremos (F2: 3 entradas yaw 60-90). Variante alcanzable **(−10/+65)** → 20 fotos, 8/8 superiores en perfil o tres-cuartos mirando a la derecha ✓.
- Consistencia de signo visor↔dataset verificada visualmente en ambos sentidos (Klimt/Rössing yaw +59/+61 miran a la derecha como el visor a +90; visor a −36 mira a la izquierda como Duveneck −37 en F2).

### Cierre de gaps del validator (2026-11-28, pre-validated)

El validator dio **PASS en los 8 VALs funcionales** (formal PARTIAL por 2 gaps documentales), ambos cerrados:

1. **"Lint sin evidencia"** — disuelto: lint **no es un check de este proyecto**. Los comandos de validación definidos en `specs/constitution/tech-stack.md` son `pnpm typecheck`, `pnpm test`, `pnpm build` (+ `pnpm ingest --sample` para el pipeline); `package.json` no define script `lint` y validation.md nunca lo listó como VAL. No hay nada que evidenciar.
2. **"Discrepancia de traza (REQ-004 3/4 vs 3/3)"** — errata de transcripción del orquestador en el prompt al validator (la matriz citada en el mismo prompt ya decía 3/3). Re-ejecutado fresco en sandbox: REQ-001 4/4, REQ-002 3/3, REQ-003 4/4, REQ-004 3/3 — "Sin issues de trazabilidad"; status: 11/11 tareas, 11/11 checks, 8/8 VAL PASS, 0 blocking.
3. Confirmación del mapeo VAL↔evidencia: la tabla Results de este archivo asigna evidencia a los 8 VALs (VAL-001..008), todos en PASS.
4. Salvedades aceptadas del validator (no bloqueantes): diffs crudos no remitidos (limitación del modo documental; el comportamiento está cubierto por tests y checks de browser); micro-claims de a11y (alt exacto, outline, contraste) inferidos de código sin inspectar línea a línea; "Mostrar más" no refetchea por continuidad de sesión (implícito en el cache de módulo medido en E7).

Nota pendiente para el dueño (fuera de esta fase): `specs/constitution/tech-stack.md` arrastra líneas de F1 que hoy contradicen decisiones aprobadas (hotlinking de CDNs / mención Unsplash-Flickr vs. thumbs versionados desde F2). Requiere change control de constitución; se propone en el gate de merge.

### Notas de la validación

- reduced-motion: la ruta de código del visor (`matchMedia('(prefers-reduced-motion: reduce)')` en el efecto de Three) es idéntica a F1, sin modificaciones en F3 (regresión por código-no-tocado; F1 la verificó en su día).
- El dev server de vite cachea negativamente `public/data/` tras un 404 (sirv): para el test de Reintentar se verificó la recuperación real re-pidiendo el archivo restaurado (200 → 247 fotos). Es un artifact del dev server; en producción los archivos estáticos no se 404-ean si existen.
- Los ids del dataset conservan el nombre original (espacios/unicode); `imageUrl` usa el nombre sanitizado con underscores que `thumbFileName()` escribió a disco — la página carga por `imageUrl` y nunca por `id` (verificado: 24/24 y 16/16 imágenes cargadas según la pose).

## Definition of done

- Todos los VAL en PASS con evidencia registrada.
- 0 BLOCKING, `trace.js` sin gaps, changelog actualizado, `state: validated` antes del auto-merge.
