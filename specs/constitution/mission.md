# Mission

## Overview

**Angle Ref Personal** es una biblioteca de fotos de referencia para dibujar, inspirada en angleref.com, pero de uso **personal y open source** (no SaaS, no venta). El usuario gira un modelo 3D de cabeza en pantalla hasta el ángulo que quiere dibujar (pitch/yaw/roll) y la herramienta muestra fotos reales de personas cuyas cabezas están en ese mismo ángulo, con su crédito y licencia. Además busca **poses de cuerpo** y **manos** por categorías. Público: un único usuario (su dueño) + cualquiera que clone el repo.

## Motivation

Encontrar referencias fotográficas con el ángulo de cabeza exacto es lento con buscadores tradicionales: hay que adivinar keywords ("mujer mirando arriba tres cuartos") y filtrar licencias a mano. angleref.com demostró el modelo de producto; esta versión personal existe para tenerlo **bajo control propio**: catálogo reproducible, sin cuentas, sin analytics, sin dependencia del servicio de terceros, y abierto para quien quiera clonarlo.

## Success metrics

- **DoD por fase**: cada `specs/*-*/validation.md` con todos los VAL en PASS.
- **Relevancia de búsqueda**: girar la cabeza a 3 ángulos de prueba (ej. 3/4 arriba, perfil abajo, frontal) devuelve fotos verificadas a ojo como "mismo ángulo" (spot-check manual, checklist en validation.md).
- **Trazabilidad de licencia**: 100% del dataset tiene autor + fuente + licencia + enlace original; cero fotos sin atribución.
- **Reproducibilidad**: el pipeline de ingesta corre de cero con un comando y produce el dataset JSON sin pasos manuales.
- **Seguridad de keys**: cero keys en el cliente o en el repo (verificado con grep + .env.example documentado).

## Scope

### In scope

- Visor 3D de cabeza (modelo low-poly CC0) girable con drag/sliders → pitch/yaw/roll.
- Buscador de **cabezas por ángulo** sobre un dataset indexado localmente (JSON).
- Pipeline de ingesta batch: consulta APIs abiertas (Wikimedia Commons, NASA Images — sin API keys) por queries curadas, descarga thumbnails, estima pose de cabeza con MediaPipe y genera el dataset con metadatos de licencia. *(Unsplash y Flickr descartadas por decisión del dueño 2026-11-28: requieren gestionar API keys.)*
- Categorías **poses de cuerpo** y **manos** con detección MediaPipe Pose/Hands en el mismo pipeline.
- Grid de resultados con atribución obligatoria (autor, fuente, licencia, link) y enlace al original.
- Deploy personal en Netlify (sitio estático + funciones solo si hacen falta).

### Out of scope

- Cuentas de usuario, multiusuario, auth, SaaS, monetización.
- Timed drawing sessions y guías SEO tipo blog (posible fase futura si el dueño la pide).
- Colecciones guardadas / favoritos en la nube (posible fase futura; decisión de almacenamiento se toma entonces).
- Hostear las imágenes: desde la decisión del dueño 2026-11-28 (tech-stack.md, cb805d2) los thumbnails se descargan y versionan en `public/data/thumbs/` con atribución completa — el sitio no hace requests a terceros en runtime.
- Fotos con licencia no atribuible o de uso dudoso; NC (no comercial) es aceptable porque es uso personal, pero siempre etiquetada.
