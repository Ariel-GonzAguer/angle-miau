import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';

import { PLACEHOLDER_REFERENCES, ReferenceGrid } from './reference-grid';

describe('ReferenceGrid (renderizado en servidor)', () => {
  it('con placeholders muestra autor, fuente, licencia y enlace al original', () => {
    const html = renderToString(<ReferenceGrid items={PLACEHOLDER_REFERENCES} />);
    expect(html).toContain('Autora de ejemplo');
    expect(html).toContain('Wikimedia Commons');
    expect(html).toContain('CC BY-SA 4.0');
    expect(html).toContain('Public Domain (NASA)');
    expect(html).toContain('Ver original');
  });

  it('con items vacíos muestra el estado vacío con mensaje claro', () => {
    const html = renderToString(<ReferenceGrid items={[]} />);
    expect(html).toContain('No hay fotos cerca de ese ángulo');
    expect(html).toContain('probá de nuevo');
  });

  it('sin prop items usa los placeholders (vista de F1)', () => {
    const html = renderToString(<ReferenceGrid />);
    expect(html).toContain('Fotógrafo de ejemplo');
  });
});
