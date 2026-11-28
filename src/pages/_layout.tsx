import type { ReactNode } from 'react';

type RootLayoutProps = { children: ReactNode };

// Shell mínimo: wordmark (sin heading — el h1 único vive en la página) y pie
// discreto. El layout completo de búsqueda vive en index.tsx.
export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-ref-bg text-ref-ink">
      <header className="border-b border-ref-border">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <p className="font-mono text-sm font-bold tracking-wide">
            angle<span className="text-ref-accent">ref</span>
            <span className="ml-2 rounded-full border border-ref-border px-2 py-0.5 text-[10px] font-normal text-ref-muted">
              personal
            </span>
          </p>
          <p className="text-caption text-ref-muted">referencias para dibujar · uso personal</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      <footer className="border-t border-ref-border py-4">
        <p className="mx-auto w-full max-w-7xl px-4 text-caption text-ref-muted sm:px-6">
          Fotos de Wikimedia Commons y NASA con su licencia atribuida en cada tarjeta. Proyecto
          personal open source.
        </p>
      </footer>
    </div>
  );
}

export const getConfig = async () => {
  return {
    render: 'static',
  } as const;
};
