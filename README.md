# Angle Ref Personal

Biblioteca de fotos de referencia para dibujar, inspirada en [angleref.com](https://angleref.com) pero de uso personal y open source: girás una cabeza 3D hasta el ángulo que querés dibujar y la herramienta busca fotos reales con licencia abierta cuyas cabezas estén en ese mismo ángulo. También busca poses de cuerpo y manos.

No es SaaS ni tiene cuentas: el catálogo es un dataset JSON generado por un pipeline propio (Wikimedia Commons + NASA Images), con la pose de cabeza calculada offline por MediaPipe Face Landmarker.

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

## El pipeline de ingesta

`pnpm ingest [--sample]` ejecuta (en `scripts/`):

1. **Búsquedas curadas** (`queries.ts`): 9 queries de cabezas contra las APIs abiertas de Wikimedia Commons y NASA Images (sin keys, con User-Agent descriptivo y pausas de cortesía; ante rate limit de Wikimedia respeta el header `Retry-After`).
2. **Normalización y dedup** (`wikimedia.ts`, `nasa.ts`, `types.ts`): cada resultado se convierte a `DatasetEntry` con autor, licencia y link al original. Sin autor o sin licencia → descartada. Duplicados por página original → fuera.
3. **Descarga de thumbnails** (`download.ts`): a `.cache/thumbs/` con concurrencia 4, pausa amable y 1 reintento ante fallo de red.
4. **Pose de cabeza** (`headpose.ts`): MediaPipe Face Landmarker corre en Chromium headless (vía Puppeteer) y estima pitch/yaw/roll en la convención del visor (pitch + = mirando arriba, yaw + = nariz a la derecha, roll + = horario). Sin rostro, rostro demasiado chico (confianza < 0.5) o ángulos fuera de rango → descartada.
5. **Salida**: `public/data/dataset.json` (las entradas con pose) + `public/data/ingest-report.json` (consultadas/aceptadas/descartadas por motivo, distribución de ángulos en buckets de 30°) + los thumbnails aceptados en `public/data/thumbs/` (versionados: la web funciona clon-and-run).

En la **primera corrida** el pipeline descarga a `.cache/models/` (nunca versionado): el modelo oficial `face_landmarker.task` (3.7 MB, Apache 2.0) y el WASM de `@mediapipe/tasks-vision`. También instala Chromium la primera vez que Puppeteer lo necesita (`npx puppeteer browsers install chrome` lo hace manual si hace falta).

## Stack

Waku (React 19 + RSC) · Tailwind CSS v4 · Three.js (visor 3D, chunk perezoso) · MediaPipe Tasks Vision (batch en Node) · Vitest · Netlify.

## Licencias de las fotos

Las fotos provienen de Wikimedia Commons y NASA Images con su licencia en cada tarjeta (CC BY/BY-SA, dominio público, Public Domain NASA). El dataset guarda autor, fuente, licencia y link al original, y la UI muestra la atribución con enlace. Los thumbnails se versionan en el repo para uso personal offline; respetá la licencia de cada foto al usarla (las NC quedan etiquetadas cuando aplique).

## Desarrollo

El proyecto se construye con Spec-Driven Development: ver `specs/constitution/` (mission, tech stack, roadmap) y los specs por fase en `specs/YYYY-MM-DD-*/`.
