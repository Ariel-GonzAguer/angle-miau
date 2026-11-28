import { AngleSearch } from '../components/angle-search';

// Home (Fase 3): el producto. La isla AngleSearch agrupa visor + resultados
// reales del dataset (matching en vivo, atribución completa, paginación).
export default function HomePage() {
  return (
    <>
      <title>Angle Ref Personal — referencias por ángulo de cabeza</title>

      <h1 className="sr-only">Angle Ref Personal: buscador de referencias por ángulo</h1>

      <AngleSearch />
    </>
  );
}
