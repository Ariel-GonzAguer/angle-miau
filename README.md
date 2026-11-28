# Angle Ref Personal

Biblioteca de fotos de referencia para dibujar, inspirada en [angleref.com](https://angleref.com) pero de uso personal y open source: girás una cabeza 3D hasta el ángulo que querés dibujar y la herramienta busca fotos reales con licencia abierta cuyas cabezas estén en ese mismo ángulo. También busca poses de cuerpo y manos por similitud con presets.

No es SaaS ni tiene cuentas: el catálogo es un dataset JSON generado por un pipeline propio (Wikimedia Commons + NASA Images), con la pose de cabeza calculada offline por MediaPipe Face Landmarker y las poses de cuerpo/manos por Pose Landmarker y Hand Landmarker.

## Setup

```bash
pnpm install
pnpm dev
```

No necesita API keys: las fuentes de fotos (Wikimedia Commons, NASA) son abiertas.

## Comandos

- `pnpm dev` — servidor de desarrollo
- `pnpm build` — build de producción
- `pnpm typecheck` — TypeScript strict
- `pnpm test` — Vitest
- `pnpm ingest --sample` — pipeline de ingesta en modo muestra (≤20 crudos por fuente, corrida rápida)
- `pnpm ingest` — corrida completa: regenera el dataset desde cero (idempotente)
- `pnpm ingest --resume` — continúa una corrida completa desde el checkpoint (`.cache/ingest-entries.json`, escrito query a query): pensado para cuando la VM se apaga por fuera a mitad de corrida. Las descargas además reutilizan los thumbs ya presentes en `.cache/thumbs/`.

## El pipeline de ingesta

`pnpm ingest [--sample]` ejecuta (en `scripts/`):

1. **Búsquedas curadas** (`queries.ts`): queries de las tres categorías — cabezas, poses de cuerpo (figuras completas) y manos como sujeto principal — contra las APIs abiertas de Wikimedia Commons y NASA Images (sin keys, con User-Agent descriptivo y pausas de cortesía; ante rate limit de Wikimedia respeta el header `Retry-After`).
2. **Normalización y dedup** (`wikimedia.ts`, `nasa.ts`, `types.ts`): cada resultado se convierte a `DatasetEntry` con autor, licencia, categoría y link al original. Sin autor o sin licencia → descartada. Duplicados por página original → fuera.
3. **Descarga de thumbnails** (`download.ts`): a `.cache/thumbs/` con concurrencia 4, pausa amable y 1 reintento ante fallo de red.
4. **Detección por categoría** (`headpose.ts`, `pose-landmark.ts`, `hand-landmark.ts`, sobre el harness compartido `landmarker-harness.ts`): MediaPipe corre en Chromium headless (vía Puppeteer) en batch.
   - **Cabezas**: Face Landmarker estima pitch/yaw/roll en la convención del visor (pitch + = mirando arriba, yaw + = nariz a la derecha, roll + = horario). Sin rostro, rostro demasiado chico (confianza < 0.5) o ángulos fuera de rango → descartada.
   - **Poses**: Pose Landmarker (33 landmarks) guarda coordenadas normalizadas 0..1 con 3 decimales y una confianza proxy (visibilidad media de los landmarks core). Sin persona, persona incompleta (algún landmark core con visibilidad < 0.5) o confianza baja → descartada.
   - **Manos**: Hand Landmarker (21 landmarks + handedness) guarda las coordenadas y el lado (`left`/`right`). Sin mano detectable → descartada.
5. **Salida**: `public/data/dataset.json` (las entradas aceptadas, con `category` por entrada y los campos propios de cada una) + `public/data/ingest-report.json` (consultadas/aceptadas/descartadas por categoría y motivo, distribución de ángulos de cabeza en buckets de 30°) + los thumbnails aceptados en `public/data/thumbs/` (versionados: la web funciona clon-and-run).

En la **primera corrida** el pipeline descarga a `.cache/models/` (nunca versionado): los modelos oficiales `face_landmarker.task`, `pose_landmarker_lite.task` y `hand_landmarker.task` (Apache 2.0) y el WASM de `@mediapipe/tasks-vision`. También instala Chromium la primera vez que Puppeteer lo necesita (`npx puppeteer browsers install chrome` lo hace manual si hace falta).

## Buscar poses y manos (F4)

La web tiene tres tabs: **Cabezas** (el visor 3D de siempre), **Poses** y **Manos**. En Poses y Manos se elige un preset (de pie, sentado, brazos arriba, caminando, reclinado, agachado / mano abierta, puño, señalando, sosteniendo), se ajusta la similitud mínima con el slider y el grid ordena las referencias por parecido (similitud coseno sobre landmarks clave, `src/lib/poses.ts`). Los presets son constantes editables en ese mismo archivo: para añadir uno, agregá un objeto `{ id, label, vector }` a `POSE_PRESETS` o `HAND_PRESETS` con las proporciones del esqueleto de MediaPipe (8 landmarks clave para poses: hombros 11/12, codos 13/14, caderas 23/24, rodillas 25/26; 7 para manos: muñeca 0, puntas 4/8/12/16/20, MCP medio 9).

## Stack

Waku (React 19 + RSC) · Tailwind CSS v4 · Three.js (visor 3D, chunk perezoso) · MediaPipe Tasks Vision (batch en Node) · Vitest · Netlify.

## Licencias de las fotos

Las fotos provienen de Wikimedia Commons y NASA Images con su licencia en cada tarjeta (CC BY/BY-SA, dominio público, Public Domain NASA). El dataset guarda autor, fuente, licencia y link al original, y la UI muestra la atribución con enlace. Los thumbnails se versionan en el repo para uso personal offline; respetá la licencia de cada foto al usarla (las NC quedan etiquetadas cuando aplique).

## Desarrollo

El proyecto se construye con Spec-Driven Development: ver `specs/constitution/` (mission, tech stack, roadmap) y los specs por fase en `specs/YYYY-MM-DD-*/`.
