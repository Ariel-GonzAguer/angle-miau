# Requirements — Fase 4: Poses de cuerpo y manos

## Scope

Extender el pipeline (F2) con detección de cuerpo (Pose Landmarker) y manos (Hand Landmarker), y extender la UI (F3) con tabs por categoría y búsqueda propia para poses y manos. El visor 3D sigue siendo el buscador de cabezas; poses y manos se buscan por presets + similitud.

## Requirements

### REQ-001 — Pipeline: detección de cuerpo y manos

**Acceptance criteria**:

- [x] `scripts/queries.ts` suma queries de categorías `poses` (cuerpo completo visible) y `hands` (manos como sujeto principal), con ≥6 queries por categoría
- [x] Pose Landmarker (33 landmarks) sobre cada thumbnail de `poses`: guarda `landmarks` normalizados (coordenadas 0..1 relativas al frame, redondeadas a 3 decimales) y `poseConfidence`; descarte motivado si no hay persona completa o confianza < umbral (0.5)
- [x] Hand Landmarker (21 landmarks + handedness) sobre `hands`: guarda `landmarks` normalizados y `hand: 'left'|'right'`; descarte motivado sin mano detectable
- [x] Misma mecánica de descarga/reintentos/timeout que F2 (reuso del código existente, sin duplicarlo)
- [x] El dataset pasa a tener `category: 'heads' | 'poses' | 'hands'` con los campos propios de cada una; las entradas existentes de heads no cambian (dataset compatible hacia atrás)

### REQ-002 — Búsqueda por presets + similitud

**Acceptance criteria**:

- [x] `src/lib/poses.ts`: similitud coseno entre vectores de landmarks clave (poses: codos-hombros-caderas-rodillas; hands: dedos + orientación de muñeca), normalizada a 0..1
- [x] Presets de pose definidos en el repo (vector de referencia + etiqueta en español): mínimo 6 — de pie, sentado, brazos arriba, caminando, reclinado, agachado. Para manos: mínimo 4 presets — mano abierta, puño, señalando, sosteniendo
- [x] UI con tabs Cabezas / Poses / Manos: en Poses y Manos se elige un preset (chips clicables) y el grid ordena por similitud descendente con tolerancia mínima configurable
- [x] En la tab Cabezas todo funciona igual que en F3 (regresión)
- [x] Tests Vitest de similitud (pose idéntica = 1.0, pose espejada con simetría esperada alta, vectors inválidos → 0)

### REQ-003 — Ingesta inicial completa de las tres categorías

**Acceptance criteria**:

- [x] Corrida completa del pipeline produce dataset con las tres categorías pobladas (objetivo indicativo: ≥300 heads, ≥150 poses, ≥100 hands — el reporte muestra lo real)
- [x] Reporte de ingesta por categoría con descartes motivados
- [x] Spot-check manual: 5 fotos por categoría verificadas a ojo contra su categoría/preset más cercano (evidencia en validation.md)

## Assumptions

- Los presets de pose son vectores de referencia aproximados (no capturas exactas): el matching por similitud ordena "lo más parecido disponible", no exige coincidencia perfecta.
- La similitud de manos usa los 21 landmarks + handedness; manos en la cara o parcialmente ocultas pueden dar similitudes raras — el spot-check calibra la tolerancia.
- La pose "ideal" de los presets se construyó a mano desde las proporciones del esqueleto de MediaPipe; quedan en `src/lib/poses.ts` como constantes editables.

## Open questions

- (ninguna que bloquee)

## Clarifications

- BLOCKING: 0 — resuelto en gate. La decisión de diseño relevante (presets + similitud en vez de visor 3D de cuerpo) se registra como Decision y es ajustable en change control si el dueño quiere un maniquí 3D más adelante.
- (IMPORTANT → resuelto como assumption) Sin visor 3D para poses: recrear el cuerpo girable de angleref (muñeco articulado) multiplicaría el trabajo de esta fase; los presets cubren el caso de uso práctico. Si el dueño lo quiere, es una fase propia.
- (OPTIONAL) Auto-detección de "manos cerca de la cara" para descartar falsos positivos de hands: se intenta si el spot-check muestra ruido; no es criterio de aceptación.

## Change log

- 2026-11-28 (pre-validación): **VAL-005 alineado a la decisión aprobada de thumbnails** — decía "solo thumbnails de los CDNs de las fuentes" (texto de F1, previo a la decisión de F2); ahora exige cero requests a terceros con thumbs servidos del propio sitio. Mismo cambio ya aprobado y aplicado en F3 (4a3edd5) y en la constitución (cb805d2); se registra acá por trazabilidad. Alcance: VAL-005 únicamente; los demás VALs intactos.
- 2026-11-29 (pre-validación): **aclaración no-material de la invariante de landmarks (REQ-001)** — el texto decía "coordenadas 0..1" sin distinguir ejes: x/y son coordenadas de imagen (clampadas a 0..1 en los detectores, commit 6775c97+) y **z es profundidad relativa a la cadera media, puede ser negativa** (rango observado en el dataset real: -1.75..0.79; los tests validan |z| ≤ 2 y redondeo a 3 decimales). Sin cambio de comportamiento ni de UI; los detectores futuros clampan x/y. VAL-003 y VAL-001 actualizados a esta invariante. Nota: el dataset actual conserva la extrapolación de borde original (37 coordenadas x/y fuera de 0..1, 36 positivas con máximo 1.161 y una negativa de −0.001, documentadas en los tests con cota 1.2) — el clamp aplica a corridas futuras.

## Decisions

- **Presets en vez de visor para poses/manos**: el valor está en encontrar fotos parecidas rápido; un muñeco 3D articulado es costo alto para el mismo resultado práctico.
- **Similitud coseno sobre landmarks clave**: simple, explicable y testeable sin dependencias nuevas.
- **Dataset compatible hacia atrás**: heads no cambia de forma; la UI migra a tabs sin migración de datos.

## Context

- Con esta fase el catálogo cubre los tres usos de referencia de dibujo: ángulo de cabeza, pose de cuerpo y manos.
- La calidad percibida depende del spot-check: es el gate humano mínimo dentro de la validación de cada fase.
