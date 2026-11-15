// Автопрогон (этап 13): известные падения чужих модулей — каждое с воспроизводящим тестом (tests/playthrough/soak-known.test.ts)
// и строкой во «Входящих» этапа-виновника. `exclude` — команды, которые прогон не даёт (обход падения, блокирующего прогон;
// сейчас пусто); `errors` — падения такта, которые прогон переживает (партия — с последней хорошей точки) и считает
// отдельно: тесты прогона их не роняют, но печатают число.
export interface KnownError { id: string; match: RegExp; owner: string; what: string }

export const SOAK_KNOWN: { exclude: readonly string[]; errors: readonly KnownError[] } = {
  exclude: [],
  errors: [], // combat-route-minus1 исправлено этапом 20 (stages/20-fixes/out/fixes-a.md)
};

/** Ошибки отчёта, кроме известных (и счёт известных по id). */
export function unknownErrors<E extends { message: string }>(errors: readonly E[]): { unknown: E[]; known: Record<string, number> } {
  const known: Record<string, number> = {}, unknown: E[] = [];
  for (const e of errors) {
    const k = SOAK_KNOWN.errors.find(x => x.match.test(e.message));
    if (k) known[k.id] = (known[k.id] ?? 0) + 1; else unknown.push(e);
  }
  return { unknown, known };
}
