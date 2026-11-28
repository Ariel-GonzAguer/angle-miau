# Angle Ref Personal

Biblioteca de fotos de referencia para dibujar, inspirada en [angleref.com](https://angleref.com) pero de uso personal y open source: girás una cabeza 3D hasta el ángulo que querés dibujar y la herramienta busca fotos reales con licencia abierta cuyas cabezas estén en ese mismo ángulo. También busca poses de cuerpo y manos.

No es SaaS ni tiene cuentas: el catálogo es un dataset JSON generado por un pipeline propio (Unsplash + Flickr + Wikimedia Commons), con la pose de cabeza calculada offline por MediaPipe.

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
- `pnpm ingest --sample` — pipeline de ingesta en modo muestra (Fase 2)

## Stack

Waku (React 19 + RSC) · Tailwind CSS v4 · Three.js (visor 3D, chunk perezoso) · MediaPipe Tasks Vision (batch en Node) · Vitest · Netlify.

## Licencias de las fotos

Las fotos no se redistribuyen: el dataset guarda URL, autor, fuente y licencia (Unsplash License, CC BY/BY-SA/PD…) y la UI muestra la atribución con enlace al original. Respetá la licencia de cada foto al usarla.

## Desarrollo

El proyecto se construye con Spec-Driven Development: ver `specs/constitution/` (mission, tech stack, roadmap) y los specs por fase en `specs/YYYY-MM-DD-*/`.
