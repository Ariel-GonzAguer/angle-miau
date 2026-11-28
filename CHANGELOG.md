# Changelog

<!-- sdd-changelog:last-commit=d48357a605b5c1ddf62c17dc37642485c357821a -->

## 2026-11-28

**Phase 1 — Cimientos** (repo + visor 3D de cabeza): first complete SDD cycle — constitution, approved specs for phases 1–4, scaffold, interactive 3D head viewer (drag / sliders / keyboard, lazy-loaded Three chunk, procedural fallback), home layout with attributed placeholder grid. 14 unit tests, typecheck and build green; zero third-party requests verified in browser.

- feat: scaffold waku project with tailwind v4 and vitest
- feat: add 3d head viewer with angle controls
- feat: add home layout with reference grid
- docs(specs): add approved feature specs for phases 1-4
- docs(specs): record phase 1 validation evidence and feature states
- chore(specs): add project constitution

Fixed during independent validation (found by measurement, re-verified post-fix):

- fix(ui): desktop two-column layout — `lg:grid-cols-[400px,1fr]` (comma) generated invalid CSS and silently collapsed to one column; corrected to `lg:grid-cols-[400px_1fr]` and verified by rects + screenshots. *Los claims sobre el árbol no son evidencia; las mediciones sí.*
- fix(viewer): procedural fallback eyes moved from z=0.84 to z=0.95 — they were buried inside the skull surface (1.02) and invisible from the front view.
