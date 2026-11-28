# Requirements — Fase 1: Cimientos (repo + visor 3D de cabeza)

## Scope

Scaffold completo del repo (`angleref-personal`) con toolchain verificable, el visor 3D de cabeza girable (núcleo interactivo del producto) y la página base con la estructura final de UI usando datos placeholder. Sin APIs, sin pipeline de ingesta, sin dataset real — eso es Fase 2.

## Requirements

### REQ-001 — Scaffold y toolchain

Repo con Waku + React 19 + TypeScript strict + Tailwind CSS v4 + Vitest, listo para trabajar y para deployar a Netlify.

**Acceptance criteria**:

- [ ] `pnpm build` produce build exitoso de Waku
- [ ] `pnpm typecheck` (tsc --noEmit, strict) pasa
- [ ] `pnpm test` corre Vitest con al menos una suite real (utilidades de ángulos)
- [ ] Tailwind v4 con tokens en `@theme` dentro de `src/styles.css`; sin `tailwind.config.js`
- [ ] ~~`.env.example` versionado con placeholders~~ → **removido del alcance** (decisión del dueño 2026-11-28: fuentes solo Wikimedia+NASA, sin API keys; ver Change log). `.env` sigue en `.gitignore` por higiene
- [ ] `README.md` mínimo: qué es, setup local (`pnpm install`, copiar `.env.example`), comandos
- [ ] `netlify.toml` con build command y publish dir correctos (sin deploy automático en esta fase)

### REQ-002 — Visor 3D de cabeza girable

Componente cliente con Three.js (import dinámico, chunk separado) que renderiza una cabeza 3D y permite fijar pitch/yaw/roll.

**Acceptance criteria**:

- [ ] Three.js carga por import dinámico: el chunk no bloquea la carga inicial de la página (verificable en el build/Network)
- [ ] Drag con mouse/touch: horizontal → yaw (−180°..180°), vertical → pitch (−90°..90°)
- [ ] Sliders para pitch, yaw y roll (−45°..45°) sincronizados con el drag
- [ ] El ángulo actual se muestra como texto legible (ej. `pitch 12° · yaw −35° · roll 0°`) y se actualiza en vivo
- [ ] Teclado: flechas izquierda/derecha ajustan yaw ±5°, arriba/abajo ajustan pitch ±5°, con foco visible en el visor
- [ ] `prefers-reduced-motion: reduce`: sin animación de entrada ni auto-rotación
- [ ] Modelo: si existe `public/models/head.glb` se carga; si no, se usa un fallback procedural (cabeza low-poly con geometrías primitivas) sin mostrar error
- [ ] Utilidad pura de ángulos (`normalizeAngle`, `clampAngle`) con tests Vitest que cubren wrap-around de ±180° y clamps
- [ ] En móvil (viewport táctil) el drag funciona sin romper el scroll de la página

### REQ-003 — Página base con estructura final de UI

Página única (home) con el layout que usarán las fases de búsqueda, con datos placeholder.

**Acceptance criteria**:

- [ ] Layout: visor + panel de ángulos a la izquierda, grid de resultados a la derecha; en móvil, visor arriba y grid abajo (una columna)
- [ ] Grid con tarjetas placeholder: thumbnail placeholder (CSS, no imagen externa), autor, fuente, licencia y link de ejemplo
- [ ] Estado vacío con mensaje claro ("girá la cabeza para buscar" o equivalente) cuando no hay resultados
- [ ] UI oscura con tipografía del sistema; cero fuentes, trackers o requests a terceros
- [ ] Headings jerárquicos (`h1` único), controles etiquetados (aria-label) y foco visible en todo lo interactivo

## Assumptions

- La cabeza 3D definitiva (cráneo low-poly CC0) se incorpora más adelante; Fase 1 usa fallback procedural o un `.glb` si el dueño consigue uno. El visor queda agnóstico del modelo (config por ruta).
- El deploy a Netlify de esta fase es solo "config lista"; el primer deploy real se hace por comando del dueño cuando él lo pida.
- `roll` no se controla con drag (solo slider): en la práctica de dibujo se usa poco y evita gestos ambiguos.

## Open questions

- ¿GitHub como forja del repo público? (el push requiere remote del dueño; se pide al mergear).

## Clarifications

- BLOCKING: 0 — resuelto en gate; scope, stack y hosting fueron decididos por el dueño antes de escribir el spec.
- (IMPORTANT → resuelto como assumption) Modelo 3D: fallback procedural + loader `.glb` opcional cubre ambos caminos.
- (OPTIONAL) Sabores visuales (color exacto del tema oscuro): queda a gusto del dueño durante la implementación, no bloquea.

## Change log

- 2026-11-28 — **Cambio aprobado por el dueño**: fuentes de fotos serán solo Wikimedia Commons + NASA (sin Unsplash/Flickr porque exigen API keys que solo el dueño puede crear). Consecuencia: `.env.example` sale del alcance de REQ-001 (no hay keys en este proyecto); `.gitignore` conserva `.env` por higiene. VALs afectados: ninguno (ningún VAL probaba `.env.example`). Aprobación registrada en la ronda de preguntas del 2026-11-28.

## Decisions

- **Three.js puro sin react-three-fiber**: menos peso y menos abstracción para un solo componente 3D.
- **Import dinámico del visor**: la landing de búsqueda debe cargar sin esperar Three (~600 KB).
- **Fallback procedural antes que modelo real**: evita bloquear la fase por sourcing de assets y deja el contrato (`.glb` por config) listo.
- **Dataset de testing = placeholders CSS**: nada de fotos externas hasta que el pipeline de Fase 2 exista (respeta "cero requests a terceros").

## Context

- Estética: UI oscura pensada para convivir con un lienzo de dibujo; sobria, sin decoración.
- El visor es la pieza que el dueño tocará todo el tiempo: la sensación de giro (drag suave, inercia opcional) importa más que la apariencia del modelo en esta fase.
- Restricción de stack de la constitución: sin dependencias nuevas más allá de las listadas en tech-stack.md.
