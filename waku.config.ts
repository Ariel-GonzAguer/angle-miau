import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'waku/config';

// Tailwind v4 vía plugin oficial de Vite: los tokens viven en `@theme`
// (src/styles.css) y no existe tailwind.config.js. Sin fuentes ni CDNs de
// terceros: el CSS servido se genera en build y es 100% propio.
export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
  },
});
