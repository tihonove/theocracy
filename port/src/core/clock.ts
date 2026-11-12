// Шов «часы»: такт сам настенных часов не читает — приращение времени ему отдаёт приложение из Clock.
// Реализации: стоящие и управляемые (здесь — для тестов и лаборатории), настоящие — src/platform/clock.ts
// (performance.now; ядро про них не знает).

export interface Clock {
  /** Имя реализации (для описания набора модулей: `clock=manual`). */
  readonly impl: string;
  /** Монотонное время, мкс (целое). */
  nowUs(): number;
}

/** Стоящие часы: время не идёт (заглушка шва). */
export function stoppedClock(): Clock {
  return { impl: 'stopped', nowUs: () => 0 };
}

export interface ManualClock extends Clock {
  /** Сдвинуть время на dt мкс (тест, кнопка «шаг» лаборатории). */
  advance(dtUs: number): void;
}

/** Управляемые часы: идут только по advance(). */
export function manualClock(startUs = 0): ManualClock {
  let t = startUs;
  return {
    impl: 'manual',
    nowUs: () => t,
    advance(dt: number) { if (dt > 0) t += Math.round(dt); },
  };
}

/** Приращения часов между вызовами: первый вызов — 0. Отрицательное (часы назад) — 0. */
export function clockDeltas(c: Clock): () => number {
  let last: number | undefined;
  return () => {
    const now = c.nowUs();
    const d = last === undefined ? 0 : Math.max(0, now - last);
    last = now;
    return d;
  };
}
