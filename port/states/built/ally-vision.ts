// Состояния каталога этапа 94 (обзор провинций на Realm, +0x40a30, FUN_081f9ff0): открыта — своя и союзная провинция, соседи их
// городов по дороге и провинция отряда игрока; пересчёт — при перерисовке карты после сброса (core/realmmap.ts), поэтому
// бывает «застывший» обзор: союзник объявил войну, отряд исчез. Основа — ai-war (этап 11: 32 — у Yaxuna), realm-march (этап 10).
// Смотреть: вид `realm-vision` (открытые провинции подкрашены) — `?view=realm-vision&state=built/vision-ally-war`; на обычной
// карте Realm обзор не виден — оригинал рисует все провинции (stages/94-ally-vision/out/research.md).

import { createRunner, realmMapDraw, realmMapReset, type GameState } from '../../src/core/index.ts';
import { AI_STATES } from './ai.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { REALM_STATES } from './realm.ts';

const AXOCOPAN = 1, YAXUNA = 2; // число: державы (TribeName_N)
const REL = { war: 1, allied: 5 } as const; // число: значения relation (cTribe::RelationName 0x815a600)
const EMPTY = 31; // число: провинция 31 — соседка 25 (дорога 43)
const FAR = 22; // число: провинция 22 — соседка 31 (дорога 38)
const EMPTY_DAYS = 9; // число: 0x40a20 > 9 суток — пустая провинция уходит нейтралам (economy/food.ts)
const FIELD_PROVINCE = 0; // число: cRealmUnit +0x24 — номер провинции + 1
const US_PER_MS = 1000, DAYS_MAX = 200; // число: мкс в мс; предел суток похода (своё)

const base = (id: string, list: readonly BuiltState[], s0: GameState, env?: BuildEnv): GameState => list.find(b => b.id === id)!.build(s0, env);
/** Канун войны; Yaxuna уже воюет с Axocopan — иначе объявила бы ей войну в ту же минуту, и этот сброс закрыл бы обзор. */
function eve(s0: GameState, env?: BuildEnv): GameState {
  const s = base('ai-war', AI_STATES, s0, env), t = s.save.game.tribes;
  t[AXOCOPAN].relation[YAXUNA] = t[YAXUNA].relation[AXOCOPAN] = REL.war;
  return s;
}
function relate(s: GameState, other: number, rel: number): GameState {
  const t = s.save.game.tribes;
  t[0].relation[other] = t[other].relation[0] = rel;
  return s;
}
/** Сброс карты и кадр Realm: обзор пересчитан. */
const drawn = (s: GameState): GameState => { realmMapReset(s); realmMapDraw(s); return s; };
/** Отряд realm-march идёт входить в чужую 22 и уже на её половине дороги. */
function marched(s0: GameState, env?: BuildEnv): GameState {
  const s = base('realm-march', REALM_STATES, s0, env), r = createRunner(s, env!.realm!, env!.params);
  r.send({ type: 'resume' });
  r.send({ type: 'unitEnter', tribe: 0, unit: 0, province: FAR });
  for (let i = 0; i < DAYS_MAX && s.save.game.realm.realmUnits.items[0]!.fields[FIELD_PROVINCE] !== FAR + 1; i++) r.stepBy(s.save.game.realm.msPerDay * US_PER_MS);
  r.send({ type: 'pause' });
  r.stepBy(0);
  s.save.game.realm.provinces.items[EMPTY].owner = AXOCOPAN; // как в init.dat: иначе 22 открыта и как соседка своей 31
  return s;
}

export const VISION_STATES: readonly BuiltState[] = [
  {
    id: 'vision-ally',
    title: 'Обзор: провинции союзника открыты (канун войны)',
    description: 'ai-war, отношения 0 ↔ 2 = 5 (союз), 1 ↔ 2 = 1 (правки ❓ показ), карта перерисована: провинции Yaxuna и их соседи открыты ✅ ' +
      '(набор allied, before). На следующих сутках Yaxuna объявит войну письмом.',
    build: (s0, env) => drawn(relate(eve(s0, env), YAXUNA, REL.allied)),
  },
  {
    id: 'vision-ally-war',
    title: 'Обзор: союзник объявил войну — его провинции ещё открыты',
    description: 'vision-ally, отношения 0 ↔ 2 = 1 без сброса карты: обзор застыл до ближайшего сброса или загрузки ✅ (набор allied, after).',
    build: (s0, env) => relate(drawn(relate(eve(s0, env), YAXUNA, REL.allied)), YAXUNA, REL.war),
  },
  {
    id: 'vision-ally-loaded',
    title: 'Обзор: то же после загрузки — провинции бывшего союзника закрыты',
    description: 'vision-ally-war после сброса карты (загрузка, смена владельца, новое отношение): обзор пересчитан ✅ (набор allied-load).',
    build: (s0, env) => drawn(relate(eve(s0, env), YAXUNA, REL.war)),
  },
  {
    id: 'vision-break',
    title: 'Обзор: союз, который рвёт сам игрок',
    description: 'ai-war, война 0 ↔ 2 (письма не будет), союз 0 ↔ 1 (правки ❓ показ): Diplomacy → Axocopan → Break Alliance — ' +
      'провинции Axocopan закрываются сразу ✅ (набор break).',
    build: (s0, env) => drawn(relate(relate(eve(s0, env), YAXUNA, REL.war), AXOCOPAN, REL.allied)),
  },
  {
    id: 'vision-loss',
    title: 'Обзор: канун потери пустой провинции 31',
    description: 'ai-war, война 0 ↔ 2; 31 — у игрока, без людей девятые сутки (правки ❓ показ): на следующих сутках она уйдёт нейтралам ' +
      '(«You have lost …»), соседи 31 закроются в тот же кадр ✅ (набор loss).',
    build(s0, env) {
      const s = relate(eve(s0, env), YAXUNA, REL.war), p = s.save.game.realm.provinces.items[EMPTY];
      p.owner = s.save.game.playerTribe;
      for (const l of p.men) { l.groups = []; l.singles = []; }
      p.emptyDays = EMPTY_DAYS;
      return drawn(s);
    },
  },
  {
    id: 'vision-unit',
    title: 'Обзор: чужую провинцию открыл отряд',
    description: 'realm-march, отряд идёт дальше, входить в чужую 22 (unitEnter), и уже на её половине дороги; 31 снова у Axocopan (правка ❓ показ): 22 открыта, пока отряд в ней 📖 (FUN_0812c1a0).',
    build: (s0, env) => drawn(marched(s0, env)),
  },
  {
    id: 'vision-unit-gone',
    title: 'Обзор: отряд исчез, провинция осталась открытой',
    description: 'vision-unit, отряд снят без сброса карты (правка ❓ показ; в игре — вошёл в провинцию): 22 ещё открыта ✅ (набор far).',
    build(s0, env) {
      const s = drawn(marched(s0, env)), r = s.save.game.realm;
      r.realmUnits.items = [];
      for (const c of r.crosses.items) c.units.ids = [];
      for (const d of r.roads.items) d.units.items = [];
      return s;
    },
  },
];
