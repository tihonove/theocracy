// Игрушечный ИИ (этап 11, критерий 9) — доказательство шва `ai`: вторая реализация AiModule, которая сама ведёт провинцию
// ТЕМИ ЖЕ командами, что игрок (build, assignWorkers, educate, train — команды экономики через типы ядра), а правила
// (место, цена, кто и сколько помещается, стройка, кого и как долго учит школа) — у модуля экономики. Подключение — строки
// реестра (src/registry.ts: `ai=toy`; чтобы экономика вела провинции ИИ, как игрока, — `economy=withPeople`), ядро о них
// не знает. Модуль импортирует только ядро.
// Это не поведение оригинала: формул и чисел баланса здесь нет — только выбор «что делать» и места фундамента.
//
// Раз в сутки за племя (think): первая своя провинция (по номеру) →
//   1. нет своего фундамента TOY_BUILDING (поле) — `build` у своего поля: игрушка смотрит карту (ctx.terrain) и пробует
//      по суткам лучшие окна травы; не подошло — экономика откажет (buildRefused), завтра — следующее;
//   2. свободные рабы племени → на свой фундамент, остальные — в первую готовую свою школу (`assignWorkers`: сколько
//      поместится и кто свободен — решает экономика); в сутки, когда ставит фундамент, — никуда (завтра — на стройку);
//   3. школе — `educate` той же касты, сколько учеников (экономика срежет до назначенных рабов);
//   4. квота наместника на эту касту — `train`.

import { BUILDING_TYPES, CASTES, type AiModule, type AiObservation, type Building, type Command, type GameState, type Man, type Province, type ProvinceTerrain, type SimContext } from '../core/index.ts';

/** Что строит игрушка (выбор игрушки, не правило игры). */
export const TOY_BUILDING = BUILDING_TYPES.indexOf('Farm1');
const PALACE = BUILDING_TYPES.indexOf('Bossbld');
const SLAVE = CASTES.indexOf('Slave');
/** Глаза игрушки: окно клеток вокруг места, где всё — трава без построек (байт клетки = 2 — тип «трава», как читает
 *  cBuilding::vslot5; обход — линейным индексом сетки движка, как в проверке места экономики). Окно с запасом: судья —
 *  экономика (placeError), игрушка лишь выбирает, куда попробовать. */
const GRASS = 2; // число: тип клетки «трава» (байт [0] клетки, ProvinceTerrain.flags)
const WIN = 5; // число: окно 5×5 клеток (запас под след постройки — выбор игрушки)
const REACH = 30; // число: радиус поиска от своего поля (выбор игрушки)
const TRIES = 8; // число: перебор лучших мест по суткам (выбор игрушки)
function grassAt(t: ProvinceTerrain, x: number, y: number): boolean {
  const base = t.w * (y - 2) + x + ((y - 2) >> 1); // число: (x, y − 2) — левый верх окна (как base в placeError)
  for (let r = 0; r < WIN; r++) for (let c = 0; c < WIN; c++) {
    const i = base + r * t.w + c * (t.w + 1);
    if (i < 0 || i >= t.flags.length || t.flags[i] !== GRASS) return false;
  }
  return true;
}
/** Места фундамента у точки (x0, y0): окна травы, ближние первыми. Карты нет — сама точка (экономика без карты не проверяет). */
export function toySpots(t: ProvinceTerrain | null | undefined, x0: number, y0: number): [number, number][] {
  if (!t) return [[x0, y0]];
  const out: [number, number, number][] = [];
  for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) {
    const x = x0 + dx, y = y0 + dy;
    if (grassAt(t, x, y)) out.push([x, y, dx * dx + dy * dy]);
  }
  return out.sort((a, b) => a[2] - b[2]).slice(0, TRIES).map(([x, y]) => [x, y]);
}

const alive = (m: Man) => m.cur[0] > 0;
const isSchool = (b: Building) => !!b.school && !b.underConstruction && !b.unkB9;

/** Первая своя провинция (номер, провинция) или null. */
function home(s: GameState, tribe: number): { i: number; p: Province } | null {
  const items = s.save.game.realm.provinces.items;
  const i = items.findIndex(p => p.owner === tribe);
  return i >= 0 ? { i, p: items[i] } : null;
}

/** Решения игрушки за сутки (чистая функция наблюдения). */
export function toyThink(obs: AiObservation, ctx?: SimContext): Command[] {
  const s = obs.state, tribe = obs.tribe, h = home(s as GameState, tribe);
  if (!h) return [];
  const { i, p } = h, out: Command[] = [];
  const mine = p.buildings.filter(b => b.tribe === tribe);
  if (!mine.some(b => b.type === TOY_BUILDING && b.underConstruction)) {
    const at = mine.find(b => b.type === TOY_BUILDING) ?? mine.find(b => b.type === PALACE) ?? mine[0]; // у своего поля — трава
    if (at) {
      const spots = toySpots(ctx?.terrain?.(i), at.x, at.y);
      if (spots.length) {
        const [x, y] = spots[s.save.game.realm.day % spots.length];
        out.push({ type: 'build', tribe, province: i, building: TOY_BUILDING, x, y });
      }
    }
  }
  const men = p.men[tribe]?.singles ?? [];
  const free = men.filter(m => m.caste === SLAVE && alive(m) && m.workBuilding === 0).length;
  const site = mine.find(b => b.type === TOY_BUILDING && b.underConstruction);
  // свободные рабы — сперва на свой фундамент (строят его — экономика), остальных возьмёт школа
  if (site && free) out.push({ type: 'assignWorkers', tribe, province: i, building: site.index, caste: SLAVE, count: (site.assignedMen[SLAVE] ?? 0) + free });
  const school = mine.find(isSchool);
  if (school) {
    const now = school.assignedMen[SLAVE] ?? 0;
    // в сутки, когда ставит фундамент, рабов в школу не шлёт: завтра они нужны на стройку
    if (free && !out.some(c => c.type === 'build')) out.push({ type: 'assignWorkers', tribe, province: i, building: school.index, caste: SLAVE, count: now + free });
    const caste = school.school!.educatedCaste;
    out.push({ type: 'educate', tribe, province: i, building: school.index, caste, count: now + free });
    out.push({ type: 'train', tribe, province: i, caste, count: now + free });
  }
  return out;
}

/** Игрушечный ИИ: только think (армий-чисел, походов и входа в провинцию нет). */
export function toyAi(): AiModule {
  return { impl: 'toy', think: (obs, ctx) => toyThink(obs, ctx) };
}
