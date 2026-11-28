# Changelog

<!-- sdd-changelog:last-commit=dce296a0f97c468765899cb44a7328d402f366f3 -->

## 2026-11-28

**Phase 3 — Búsqueda por ángulo** (el producto): the viewer now searches the real dataset — weighted angle matching (yaw/pitch 1.0, roll 0.5, yaw wrap-around), dataset loaded once into a module cache with loading/error/Retry states, live results while rotating (throttled to rAF by the viewer), versioned local thumbnails with full attribution, "Mostrar más" pagination with focus management, honest empty state suggesting the nearest reference, and CSS placeholder for broken images. 45 tests, typecheck and production build green (dataset + 323 thumbs served); zero third-party requests in dev and prod. Independent validation PASS on all 8 VALs (spot-check verified viewer↔dataset angle-sign consistency in both directions).

- feat(search): weighted angle matching with yaw wrap-around (TASK-001)
- feat(search): dataset loader with module cache and retry (TASK-002)
- feat(search): wire viewer to real results with progressive grid and states (TASK-003, TASK-004)
- docs(specs): align F3 thumbnails with F2 versioned-thumbs decision (owner-approved change)
- docs(specs): close phase 3 implementation with full validation evidence

## 2026-11-28

**Phase 2 — Pipeline de ingesta** (Wikimedia Commons + NASA → dataset con pose): first full data cycle — curated queries, API clients with normalization and full attribution, courteous downloads (rate-limit aware, Retry-After respected), MediaPipe Face Landmarker headpose in headless Chromium, versioned dataset in `public/data/` (323 entries with pose, 163 wikimedia + 160 nasa) plus an ingest report with per-source discard reasons and 30° angle buckets. 31 tests, typecheck and build green; independent validation PASS 7/7 (two evidence gaps closed in a documented micro-cycle).

- feat(ingest): typed query config with startup validation (TASK-001)
- feat(ingest): API clients, parsers, fixtures and downloads (TASK-002)
- feat(ingest): end-to-end pipeline with pose batch and dataset output (TASK-003.3, TASK-004.1-4.3)
- docs(readme): document the ingest pipeline (TASK-004.4)
- docs(specs): close phase 2 implementation, all tasks and evidence complete
- data(ingest): full-run dataset, 323 entries with pose
- test(ingest): validateQueries coverage + validator evidence (re-validation)

Found by measurement and fixed:

- fix(viewer): pitch positive looks up, roll positive clockwise — screenshots at pitch 30 showed the rendered head looking *down*, contradicting the UI semantics (ArrowUp / upward drag increase pitch). Three.js rotates +X downward, so pitch and roll enter negated. Verified visually at pitch 30 and roll 20; the convention (pitch + = up, roll + = clockwise) is now shared with `scripts/headpose.ts`, which labels the dataset.
- fix(ingest): resilient searches for datacenter rate limits — Wikimedia rate-limits datacenter IPs hard (~30-45s Retry-After per search; pagination requests get 429'd too). politeFetch honors Retry-After up to 3 tries, per-query failures are contained and recorded, and a guard refuses to overwrite an existing dataset when fewer than 10 entries survive.
- fix(ingest): respect Retry-After on thumbnail downloads — the first full run discarded 361 entries to HTTP 429 because a 600ms backoff never fits upload.wikimedia.org's ~30s window. Same proven pattern as search applied to downloads; the 323-entry dataset stays valid, future runs will retain more.

## 2026-11-28

**Phase 1 — Cimientos** (repo + visor 3D de cabeza): first complete SDD cycle — constitution, approved specs for phases 1–4, scaffold, interactive 3D head viewer (drag / sliders / keyboard, lazy-loaded Three chunk, procedural fallback), home layout with attributed placeholder grid. 14 unit tests, typecheck and build green; zero third-party requests verified in browser.

- feat: scaffold waku project with tailwind v4 and vitest
- feat: add 3d head viewer with angle controls
- feat: add home layout with reference grid
- docs(specs): add approved feature specs for phases 1-4
- docs(specs): record phase 1 validation evidence and feature states
- docs(specs): add validation checklists for phases 2-4
- chore(specs): mark phase 1 complete in roadmap
- chore(specs): add project constitution

Fixed during independent validation (found by measurement, re-verified post-fix):

- fix(ui): desktop two-column layout — `lg:grid-cols-[400px,1fr]` (comma) generated invalid CSS and silently collapsed to one column; corrected to `lg:grid-cols-[400px_1fr]` and verified by rects + screenshots. *Los claims sobre el árbol no son evidencia; las mediciones sí.*
- fix(viewer): procedural fallback eyes moved from z=0.84 to z=0.95 — they were buried inside the skull surface (1.02) and invisible from the front view.
