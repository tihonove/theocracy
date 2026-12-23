// Состояния каталога этапа 90 (письмо державы о войне, FUN_08162390): канун письма — оно приходит в первые же сутки после
// пуска времени (кнопка Pause). Основа — ai-war (этап 11): соседняя с игроком 32 — у Yaxuna («война всем»), её шаг ИИ —
// дипломатия, мир дольше 4 лет. Правки полей — ❓ показ; само письмо делают правила порта (ИИ и Realm).
// Смотреть: `?view=play&state=built/letter-war&modules=realm=original,economy=original,ai=original,missions=original`, щелчок по
// Pause; только окно — вид `realm-letter` (sel=держава, before=отношение до).

import type { GameState } from '../../src/core/index.ts';
import { AI_STATES } from './ai.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const YAXUNA = 2, IZTAHUACAN = 4, TEOTITLAN = 5, NEUTRALS = 7; // число: державы (TribeName_N), 7 — нейтралы
const REL = { hostile: 2, neutral: 3, friendly: 4, allied: 5 } as const; // число: значения relation (cTribe::RelationName 0x815a600)
const STEP_DIPLOMACY = 3; // число: шаг автомата EmpireAI_Process — дипломатия
const FAST_MS = 10; // число: мс на сутки на шкале 100 (наибольшая у игрока)

const eve = (s0: GameState, env?: BuildEnv): GameState => AI_STATES.find(b => b.id === 'ai-war')!.build(s0, env) as GameState;
function related(s: GameState, other: number, rel: number): GameState {
  const t = s.save.game.tribes;
  t[0].relation[other] = t[other].relation[0] = rel;
  return s;
}

export const LETTER_STATES: readonly BuiltState[] = [
  {
    id: 'letter-war',
    title: 'Письмо державы: Yaxuna объявит войну (нейтралитет)',
    description: 'Канун письма (как ai-war): на следующих сутках Yaxuna объявляет войну — окно Diplomatic Message с текстом neutral ✅ ' +
      '(набор war); закрывают OK и Return, время после — на паузе.',
    build: eve,
  },
  {
    id: 'letter-allied',
    title: 'Письмо державы: войну объявит союзник',
    description: 'letter-war, отношения 0 ↔ 2 = 5 (союз; правка ❓ показ): текст allied ✅ (набор allied) — разрыва союза отдельным письмом нет 📖.',
    build: (s0, env) => related(eve(s0, env), YAXUNA, REL.allied),
  },
  {
    id: 'letter-friendly',
    title: 'Письмо державы: торговый договор (в Prophecy не встречается)',
    description: 'letter-war, отношения 0 ↔ 2 = 4 (правка ❓ показ: в Prophecy такого отношения не получить 📖): текст friendly ✅ (набор friendly).',
    build: (s0, env) => related(eve(s0, env), YAXUNA, REL.friendly),
  },
  {
    id: 'letter-hostile',
    title: 'Письмо державы: границы закрыты (в Prophecy не встречается)',
    description: 'letter-war, отношения 0 ↔ 2 = 2 (правка ❓ показ: в Prophecy такого отношения не получить 📖): текст hostile ✅ (набор hostile).',
    build: (s0, env) => related(eve(s0, env), YAXUNA, REL.hostile),
  },
  {
    id: 'letter-queue',
    title: 'Письма трёх держав в одни сутки',
    description: 'letter-war; нейтральные провинции — игроку, Iztahuacan и Teotitlan знакомы, их шаг ИИ — дипломатия (правки ❓ показ): ' +
      'окно миссии, затем письма Yaxuna → Iztahuacan → Teotitlan одно за другим, дата под ними прежняя ✅ (набор queue).',
    build(s0, env) {
      const s = eve(s0, env), g = s.save.game;
      for (const p of g.realm.provinces.items) if (p.owner === NEUTRALS) p.owner = g.playerTribe;
      for (const t of [IZTAHUACAN, TEOTITLAN]) { related(s, t, REL.neutral); g.empireAI[t]!.state = STEP_DIPLOMACY; }
      return s;
    },
  },
  {
    id: 'letter-fast',
    title: 'Письмо державы на самой быстрой шкале',
    description: 'letter-war, 10 мс на сутки (шкала 100): письмо останавливает время и на быстрой шкале; остаток суток кадра — ' +
      'сразу после закрытия ✅ (набор fast).',
    build(s0, env) { const s = eve(s0, env); s.save.game.realm.msPerDay = FAST_MS; return s; },
  },
];
