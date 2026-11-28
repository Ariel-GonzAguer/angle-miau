import { defineConfig } from 'vitest/config';

// Tests unitarios en Node: las utilidades son puras y los componentes RSC se
// verifican con react-dom/server (sin jsdom ni navegador).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
  },
});
