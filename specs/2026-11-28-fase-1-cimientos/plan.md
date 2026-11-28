# Plan — Fase 1: Cimientos (repo + visor 3D de cabeza)

## TASK-001 (REQ-001) — Scaffold del repo

- [x] 1.1. Inicializar proyecto Waku + React 19 + TS strict con pnpm (`package.json`, `tsconfig.json` con strict, `waku.config.ts` si aplica)
- [x] 1.2. Integrar Tailwind CSS v4 (`@tailwindcss/vite`, `src/styles.css` con `@theme`: paleta oscura, escala tipográfica del sistema)
- [x] 1.3. Configurar Vitest con un primer test real de `src/lib/angles.ts` (normalizeAngle/clampAngle: wrap-around ±180°, clamps de pitch/roll)
- [x] 1.4. Agregar scripts: `dev`, `build`, `typecheck`, `test`, `ingest` (stub que falla con mensaje claro hasta Fase 2)
- [x] 1.5. ~~`.env.example`~~ Sin env vars de fuentes (decisión del dueño: Wikimedia+NASA sin keys; Change log REQ-001). `.gitignore` mantiene `.env` por higiene
- [x] 1.6. `netlify.toml` (build command `pnpm build`, publish dir de Waku) y `README.md` mínimo
- [x] 1.7. Verificar en local: `pnpm build && pnpm typecheck && pnpm test` en verde (build ✓ 285ms, typecheck ✓, 11 tests ✓)

## TASK-002 (REQ-002) — Utilidades de ángulos y visor 3D

- [x] 2.1. `src/lib/angles.ts`: `normalizeAngle`, `clampAngle`, `formatAngles` (puras, tipadas) con sus tests en verde
- [x] 2.2. Componente cliente `HeadViewer`: escena Three.js (luz 3 puntos, fondo transparente), import dinámico de `three` verificado como chunk separado
- [x] 2.3. Fallback procedural: cabeza low-poly con primitivas (cráneo esférico achatado + caja mandíbula + nariz) orientada mirando a cámara
- [x] 2.4. Loader opcional de modelo `.glb` (GLTFLoader dinámico): **config-driven** (`MODEL_URL` en head-viewer.tsx, null por defecto) — sin request ni 404 en consola hasta que exista un modelo real; si se configura y falla, queda el fallback sin error visible
- [x] 2.5. Interacción drag (pointer events unificados mouse/touch): yaw horizontal, pitch vertical, con clamps; `touch-action` correcto para no romper scroll
- [x] 2.6. Sliders pitch/yaw/roll sincronizados bidireccionalmente con el drag (mismo estado, sin loops)
- [x] 2.7. Readout textual del ángulo actualizado en vivo + control por teclado (flechas ±5°) con foco visible
- [x] 2.8. `prefers-reduced-motion`: detectar y desactivar animación de entrada/auto-rotación

## TASK-003 (REQ-003) — Página base y grid placeholder

- [x] 3.1. Layout responsive de la home: aside visor+ángulos (izquierda) y sección resultados (derecha); una columna en móvil
- [x] 3.2. `ReferenceCard` placeholder: bloque CSS como thumbnail + autor + fuente + licencia + link (datos de ejemplo hardcodeados en un array local)
- [x] 3.3. Estado vacío con mensaje según ángulo actual y jerarquía de headings correcta (h1 único)
- [x] 3.4. Revisión de accesibilidad básica: aria-labels en sliders y canvas, foco visible, contraste AA del tema oscuro
- [x] 3.5. Verificación de "cero requests a terceros" en Network (solo assets propios) y carga perezosa del chunk de Three confirmada
