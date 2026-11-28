/**
 * Declaraciones de módulos no-tipados que el bundler maneja.
 *
 * TS 6 exige que un side-effect import (`import './x.css'`) tenga
 * declaración de módulo; Vite/Tailwind lo resuelven en build, acá le
 * enseñamos al typecheck que es intencional.
 */
declare module '*.css';
