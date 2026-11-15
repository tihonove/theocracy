// Автопрогон (этап 13): известные падения чужих модулей, которые прогон обходит (команду не даёт) — каждое с
// воспроизводящим тестом (tests/playthrough/soak-known.test.ts) и строкой во «Входящих» этапа-виновника. Пусто — обходов нет.
export const SOAK_KNOWN: { exclude: readonly string[]; why: Record<string, string> } = {
  exclude: [],
  why: {},
};
