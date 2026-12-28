// Состояния каталога этапа 107 (замечание 76: союзник-«красные» посреди передачи провинций объявляет войну): Iztahuacan — союзник
// игрока десятый год, первая передача (Realm_DailyTick 0x81f94a0, раз в 7 суток) — через DAYS_LEFT суток. Основа — новая партия,
// правки полей — ❓ показ; передачи и войну делают правила порта (EmpireAI_CalculateDiplomacy 0x8052ae0).
// Смотреть: `?view=play&state=built/ally-annex&modules=realm=original,economy=original,ai=original,missions=original`, щелчок по Pause.

import { homeProvince, type GameState } from '../../src/core/index.ts';
import { ECONOMY_STATES } from './economy.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const AXOCOPAN = 1, IZTAHUACAN = 4, TEOTITLAN = 5; // число: державы (TribeName_N)
const REL = { war: 1, neutral: 3, allied: 5 } as const; // число: значения relation (cTribe::RelationName 0x815a600)
const FRONT = 9; // число: провинция 9 — соседка 14 (единственная дорога Iztahuacan к Teotitlan, как в save09 человека)
const SIDE = 30; // число: провинция 30 — соседка 21 и 34; в новой партии нейтральная
const YEAR = 365, WEEK = 7; // число: сутки года; передача — раз в 7 суток союза
const BIRTH_ACC = 31 * 200 * 86400; // число: накопитель рождений — 31 из 36,5 суток периода при 200 взрослых (econ-crowd, 10 в год): раб родится через ≈ 5 суток
const DAYS_LEFT = 1; // число: суток до первой передачи (показ)

function relate(s: GameState, a: number, b: number, rel: number, since: number): void {
  const t = s.save.game.tribes;
  t[a].relation[b] = t[b].relation[a] = rel;
  t[a].modification[b] = t[b].modification[a] = since;
}
/** Союз 0 ↔ 4 почти 10 лет, война 4 ↔ 5 через дорогу 14–9; 30 — у Axocopan, с ней мир моложе 4 лет. */
function annexing(s0: GameState, env?: BuildEnv): GameState {
  if (!env) throw new Error('нужен BuildEnv.params (src/lab/build-env.ts)');
  const s = ECONOMY_STATES.find(b => b.id === 'econ-crowd')!.build(s0, env) as GameState, params = env.params;
  const g = s.save.game, day = g.realm.day, p = g.realm.provinces.items;
  const first = Math.ceil((YEAR * params.ALLIED_JOIN_YEARS) / WEEK) * WEEK; // первые сутки ≥ порога, кратные 7
  relate(s, g.playerTribe, IZTAHUACAN, REL.allied, day - first + DAYS_LEFT);
  relate(s, IZTAHUACAN, TEOTITLAN, REL.war, day);
  relate(s, IZTAHUACAN, AXOCOPAN, REL.neutral, day); // меньше 4 лет — цель войны не она, и «занятой» Iztahuacan она не делает
  relate(s, g.playerTribe, TEOTITLAN, REL.neutral, day); // то же для войны Teotitlan игроку
  p[FRONT].owner = TEOTITLAN;
  p[SIDE].owner = AXOCOPAN;
  homeProvince(s.save).birthAccumulator = BIRTH_ACC; // роды между передачами: их место среди суток кадра и меняет ход (§3 research.md)
  return s;
}

export const ALLY_ANNEX_STATES: readonly BuiltState[] = [
  {
    id: 'ally-annex',
    title: 'Союзник отдаёт провинции: граница с врагом — одна',
    description: 'Iztahuacan — союзник почти 10 лет, воюет с Teotitlan через дорогу 14–9 (правки ❓ показ). Каждые 7 суток игроку уходит ' +
      'случайная её провинция ✅; ушла 14 — воевать больше не с кем, и на ближайшей дипломатии (≤ 5 суток) она объявляет войну игроку ✅ (save09). ' +
      'После загрузки на одной скорости 14 уходит последней — войны нет; скорость 1 (b) до третьих суток и сразу 100 (m) — порядок другой, война.',
    build: annexing,
  },
  {
    id: 'ally-annex-neutral',
    title: 'Союзник отдаёт провинции: рядом нейтралы',
    description: 'ally-annex, но соседка 21 и 34 — провинция 30 — нейтральная: пока такая граница есть, войны игроку нет и без врага ✅ (ctrl-neutral).',
    build(s0, env) {
      const s = annexing(s0, env), p = s.save.game.realm.provinces.items[SIDE];
      p.owner = NEUTRALS;
      return s;
    },
  },
];
const NEUTRALS = 7; // число: нейтралы (EmpireAI_CalculateDiplomacy)
