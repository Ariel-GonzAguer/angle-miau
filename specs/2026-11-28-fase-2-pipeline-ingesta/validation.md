# Validation — Fase 2: Pipeline de ingesta (Wikimedia Commons + NASA)

## Automated checks

### VAL-001 (ALL) — Typecheck

- [ ] `pnpm typecheck` pasa

### VAL-002 (REQ-002) — Tests de parsers y dedup

- [ ] `pnpm test` pasa; suites cubren parsers de Wikimedia y NASA sobre fixtures (incluye metadatos faltantes → descarte) y dedup por pageUrl

### VAL-003 (REQ-001, REQ-005) — Integridad del dataset

- [ ] La suite de integridad valida `public/data/dataset.json` generado: schema completo, ángulos en rango, licencia y autor presentes en 100% de las entradas

### VAL-004 (ALL) — Build

- [ ] `pnpm build` pasa (la web sigue funcionando; el pipeline no rompe el build)

### VAL-005 (REQ-003) — Uso correcto de las fuentes

- [ ] En la corrida observada: User-Agent descriptivo en los requests (verificado en logs), concurrencia ≤4 y pausas aplicadas

## Manual checks

### VAL-006 (REQ-004, REQ-005) — Corrida sample E2E

- [ ] `pnpm ingest --sample` corre de punta a punta y produce dataset + reporte con ≥1 entrada útil por fuente (o reporte que explique por qué no)
- [ ] El reporte lista descartes por motivo y distribución de ángulos

### VAL-007 (REQ-004) — Spot-check de precisión

- [ ] 5 fotos aleatorias del dataset: abrir original + comparar a ojo el ángulo reportado (±20° aceptable); evidencia anotada en la tabla de Results

## Results

| VAL | Resultado | Evidencia |
| --- | --- | --- |
| VAL-001 | NOT EXECUTED | - |
| VAL-002 | NOT EXECUTED | - |
| VAL-003 | NOT EXECUTED | - |
| VAL-004 | NOT EXECUTED | - |
| VAL-005 | NOT EXECUTED | - |
| VAL-006 | NOT EXECUTED | - |
| VAL-007 | NOT EXECUTED | - |

## Definition of done

- Todos los VAL en PASS con evidencia registrada.
- 0 BLOCKING, `trace.js` sin gaps, changelog actualizado, `state: validated` antes del auto-merge.
