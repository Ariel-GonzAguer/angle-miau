import { HeadViewer } from '../components/head-viewer';
import { PLACEHOLDER_REFERENCES, ReferenceGrid } from '../components/reference-grid';

// Home (Fase 1): visor a la izquierda, resultados a la derecha. El grid usa
// placeholders; F3 lo conecta al dataset real. El estado vacío se demuestra
// en el <details> del pie de la sección (es el componente real con items=[]).
export default function HomePage() {
  return (
    <>
      <title>Angle Ref Personal — referencias por ángulo de cabeza</title>

      <h1 className="sr-only">Angle Ref Personal: buscador de referencias por ángulo</h1>

      <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
        <section aria-label="Visor de ángulo" className="space-y-4">
          <p className="text-sm text-ref-muted">
            Girá la cabeza hasta el ángulo que querés dibujar. Los resultados de la derecha se
            ajustan a esa pose (en Fase 3).
          </p>
          <HeadViewer />
        </section>

        <section aria-label="Resultados" className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Resultados</h2>
            <p className="text-caption text-ref-muted">
              vista previa — el dataset real llega en Fase 2/3
            </p>
          </div>

          <ReferenceGrid items={PLACEHOLDER_REFERENCES} />

          <details className="panel p-4 text-sm">
            <summary className="cursor-pointer text-ref-muted hover:text-ref-ink">
              Ejemplo: estado sin resultados
            </summary>
            <div className="mt-3">
              <ReferenceGrid items={[]} />
            </div>
          </details>
        </section>
      </div>
    </>
  );
}
