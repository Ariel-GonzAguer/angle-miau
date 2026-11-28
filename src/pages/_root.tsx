import '../styles.css';

import type { ReactNode } from 'react';

type RootElementProps = { children: ReactNode };

// Elemento raíz del documento (API de Waku). Solo acá se declaran los
// atributos de <html>/<head>/<body>: `lang="es"` lo leen los lectores de
// pantalla y `color-scheme: dark` le pide al navegador formularios/scrollbar
// oscuros. Sin service worker ni manifest en Fase 1.
export default async function RootElement({ children }: RootElementProps) {
  return (
    <html lang="es">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta
          name="description"
          content="Angle Ref Personal: girá una cabeza 3D y encontrá fotos de referencia con ese mismo ángulo."
        />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <meta name="theme-color" content="#14161a" />
        <meta name="color-scheme" content="dark" />
      </head>
      <body>{children}</body>
    </html>
  );
}

export const getConfig = async () => {
  return {
    render: 'static',
  } as const;
};
