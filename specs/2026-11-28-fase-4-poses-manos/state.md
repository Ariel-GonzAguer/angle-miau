---
state: merged
feature: fase-4-poses-manos
branch: merged a main (rama eliminada)
base: main
updated: 2026-11-29
blockers: []
---

# Estado

## Decisiones aprobadas

- 2026-11-28: Spec aprobada por adelantado por el dueño (ronda única junto con F2/F3); incluye esquema de ramas phase-N y commits por TASK con auto-merge con todo PASS.
- 2026-11-28: Resume del pipeline de ingesta (checkpoint por query + reuso de thumbs) ante los stop/prendido externos de la VM — decisión del dueño.
- 2026-11-29: Validación independiente PASS (validator con fuentes primarias verificadas): 8/8 VALs PASS, trace sin gaps, READY FOR MERGE bajo la cláusula de auto-merge. Condiciones cosméticas del validator (mission.md actualizado, conteo de extrapolación corregido a 37 coordenadas) aplicadas en el commit de changelog.

## Próximos pasos

- Changelog commiteado → merge ff a main → state: merged → borrar rama. Phase 5 del roadmap es opcional y requiere decisión del dueño.
