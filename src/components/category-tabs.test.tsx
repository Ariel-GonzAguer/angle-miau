import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';

import { CategoryTabs, TabPanel } from './category-tabs';

describe('CategoryTabs (REQ-002/F4, renderizado en servidor)', () => {
  it('renderiza las tres categorías con roles ARIA de tab', () => {
    const html = renderToString(
      <CategoryTabs active="heads" onChange={() => {}} counts={{ heads: 323, poses: 12, hands: 8 }} />,
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('Cabezas');
    expect(html).toContain('Poses');
    expect(html).toContain('Manos');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('aria-selected="false"');
    expect(html).toContain('· <!-- -->323');
  });

  it('marca como seleccionado el tab activo', () => {
    const html = renderToString(
      <CategoryTabs active="poses" onChange={() => {}} counts={{ poses: 7 }} />,
    );
    expect(html).toContain('aria-selected="false"');
    // El tab poses es el segundo: su aria-selected=true aparece una vez.
    const selected = html.match(/aria-selected="true"/g) ?? [];
    expect(selected).toHaveLength(1);
  });

  it('sin conteos no muestra cifras', () => {
    const html = renderToString(<CategoryTabs active="heads" onChange={() => {}} />);
    expect(html).not.toContain('· ');
  });

  it('TabPanel sólo renderiza el panel activo con ids ARIA consistentes', () => {
    const heads = renderToString(
      <>
        <TabPanel category="heads" active="heads">
          <p>contenido cabezas</p>
        </TabPanel>
        <TabPanel category="poses" active="heads">
          <p>contenido poses</p>
        </TabPanel>
      </>,
    );
    expect(heads).toContain('id="panel-heads"');
    expect(heads).toContain('aria-labelledby="tab-heads"');
    expect(heads).toContain('contenido cabezas');
    expect(heads).not.toContain('contenido poses');
  });
});
