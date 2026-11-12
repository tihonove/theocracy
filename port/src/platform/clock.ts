// Настоящие часы (шов Clock ядра, src/core/clock.ts): монотонное performance.now() в мкс.
// Платформа игры не знает — интерфейс совпадает структурно.

export interface WallClock { readonly impl: 'real'; nowUs(): number }

export function realClock(now: () => number = () => performance.now()): WallClock {
  return { impl: 'real', nowUs: () => Math.round(now() * 1000) }; // число: мс → мкс
}
