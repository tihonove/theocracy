// Команды экономики — те же действия, что у игрока в оригинале (и у ИИ через шов): поставить фундамент, снести, назначить
// рабов и мастеров (стрелки панели здания), выбрать обучение школы, купить наместника, веса работ и квоты обучения
// наместника. Команды ядра build/demolish/setJob/train (core/command.ts) + свои (слияние CommandMap, ниже).

import { BUILDING_TYPES, IS_LEADER_CASTE, isCommand, CASTE_COUNT, type Building, type Command, type GameState, type Params, type Province, type SimContext } from '../core/index.ts';
import { canDemolish, capacityOf, costOf, sizeOf, specOf, isDemolished, learnTimeOf } from './buildings.ts';
import { C, R } from './ids.ts';
import { alive, assign, assignedTo, isWorker, unassign } from './men.ts';
import { animalPeriod, setEducatedType, stepEducationCount, teachesForever } from './school.ts';
import { buyGovernor, upgradeToECenter, governorDisable, governorEnable, governorRun, hasGovernor, setJobKeepSum, setJobWeight } from './governor.ts';
import { SECONDS_PER_DAY } from '../core/index.ts';
import { emulateProvince } from './pass.ts';
import { recount, subResource } from './stock.ts';
import { eatHealBirth } from './food.ts';
import { isCamp, newCamp } from './camp.ts';
import { armouryOf } from './armoury.ts';
import { stopOrder } from './work.ts';
import { freeBuildingIndex, leaveOrder, mapFlags, mixLeaveOrder, placeError, PLACE_WARNING } from './place.ts';

declare module '../core/command.ts' {
  interface CommandMap {
    /** Стрелки панели работников здания: довести число назначенных касты `caste` до `count` (cVOBldMIB → vslot60/61). */
    assignWorkers: { tribe: number; province: number; building: number; caste: number; count: number;
      /** «+» панели (cVOBldMIB, труба 0x1d): назначенному ещё и Man_CmdStop(1) — приказ открывает ворота cMan::Process, и простой
       *  (vslot52) выдаёт путь к постройке в том же кадре (этап 50, п. 16 ✅ plus3t). */
      stop?: boolean };
    /** Панель школы: что учить и сколько (School_SetEducatedType 0x81b9230, educateCount +0x228). */
    educate: { tribe: number; province: number; building: number; caste: number; count: number };
    /** Кнопка дворца «Governor» (Palace_BuyGovernor 0x828f7a0). */
    buyGovernor: { tribe: number; province: number; building: number };
    /** Кнопка дворца «Education Centre» (Palace_UpgradeToECenter 0x8290900): JEWEL_TO_ECENTER из казны. */
    upgradePalace: { tribe: number; province: number; building: number };
    /** Province Info «Enable/Disable governor» (Governor_Enable 0x80ba300 / +0x1c = 0, UnlockAll 0x80b9060). */
    governor: { tribe: number; province: number; on: boolean };
    /** Ползунок работы Province Info (cJobHandler::SetJobKeepSum 0x80b8e50, затем Governor_Run): вес в сотых долях процента.
     *  Перетаскивание ручки — две команды: нажатие (текущий вес), ведение (новый) ✅ e7-govslide. */
    jobSlider: { tribe: number; province: number; job: number; value: number };
    /** Замок работы окна наместника (правая кнопка по ползунку, cVOJobWindow::Notify 0x8084370, параметр 0xffff):
     *  каждой работе из `jobs` — переключить Job.flag (+0x11, FUN_080b9020). Какие работы — решает окно (этап 16, В1). */
    jobLock: { tribe: number; province: number; jobs: number[] };
    /** Province Info открыт (построитель FUN_0807b7e0, стр. 299–300 декомпиляции): «догон» провинции — cProvince::Emulate
     *  (vtable+0xec) и Province_EatHealBirth 0x81db7e0 за сегодня, затем Province_UpdateBirthRate (число панели) 📖. */
    provinceInfo: { tribe: number; province: number };
    /** Province Info закрыт (FUN_0807b7e0, стр. 4207–4231): после Trash и квот обучения — Governor_Run, если есть наместник 📖
     *  (этап 78, замечание 48). Квоты обучения порт пишет сразу командой train. */
    provinceInfoClose: { tribe: number; province: number };
  }
}

const NO_CONSTRUCTION = R.none;

/** Провинция команды, если она племени `tribe`. */
function provinceOf(s: GameState, tribe: number, province: number): Province | null {
  const p = s.save.game.realm.provinces.items[province];
  return p && p.owner === tribe ? p : null;
}

const bld = (p: Province, index: number): Building | undefined => p.buildings.find(b => b.index === index);

/** Изучаемая каста новой школы: школы — земледелец, казармы — мечник (cBldReg_School1/Barrack1: SetEducatedType(0xf / 0x1a)),
 *  дворец — торговец (cBld_Bossbld: SetEducatedType(0x20)) 📖; логова и пирамиды — их единственная каста ❓. */
function defaultCaste(type: number, params: Params): number {
  const learn = specOf(type).learn ?? {};
  for (const c of [C.Farmer, C.Swordsman, C.Trader]) if (learnTimeOf(type, c, params, SECONDS_PER_DAY)) return c;
  const keys = Object.keys(learn).map(Number);
  return keys.length ? keys[0] : C.none;
}

/** Новый фундамент (cBldReg_<тип>::CreateAt + cBuilding::vslot10 0x81b5be0): хэндл — первый свободный (place.ts), needLeft =
 *  цена (ничего не списывается), стройка, стадия 0, мест/вместимость из selap. Место проверяет команда build (place.ts).
 *  null — тип не строится или хэндлов нет («Out of Building Array»). */
export function newBuilding(s: GameState, type: number, tribe: number, x: number, y: number, params: Params): Building | null {
  const size = sizeOf(type);
  const index = freeBuildingIndex(s);
  if (!size || !index) return null;
  const spec = specOf(type);
  const cost = costOf(type, params);
  const b: Building = {
    type, index, tribe, x, y, w: size[0], h: size[1], stage: 0, unkC: 0, unk19: 0,
    stock: new Array<number>(R.count).fill(0), needLeft: cost.slice(), assignedMen: new Array<number>(CASTE_COUNT).fill(0),
    capacity: capacityOf(type, params), constructTicksLeft: 0, constructResource: NO_CONSTRUCTION, menInside: 0, workers: [],
    underConstruction: 1, unkB9: 0,
  };
  if (spec.kind === 'prod' || spec.kind === 'jewelry') b.progress = 0;
  if (spec.kind === 'mine') { b.progress = 0; b.deposit = spec.deposit ? params[spec.deposit] : 0; }
  if (spec.kind === 'armoury') armouryOf(b); // [0, 0, 1, 0]: +0x18c = 1 (cBld_Armourer 0x827e790) 📖 ✅ a4-s3
  if (spec.learn) {
    const caste = defaultCaste(type, params);
    b.school = { learnTimer: learnTimeOf(type, caste, params, SECONDS_PER_DAY), educatedCaste: caste, educateCount: 0 };
  }
  if (BUILDING_TYPES[type] === 'Bossbld') b.upgraded = 0;
  if (spec.kind === 'animal') b.birthTimer = animalPeriod(b, params);
  if (spec.kind === 'pyramid')
    b.pyramid = { unk230: 0, victimsLeft: new Array<number>(CASTE_COUNT).fill(0), manaPerVictim: new Array<number>(CASTE_COUNT).fill(0), tail: [0, 0, 0] }; // поля пирамиды — модуль магии ❓
  return b;
}

/** Building_Demolish 0x81b8800 📖 repair.md: готовое → стадия 3 (развалины); стройка снята; «снесено»; запас обнуляется без
 *  возврата; назначенные снимаются, люди выходят. */
export function demolish(p: Province, b: Building): void {
  if (!b.underConstruction && !isDemolished(b)) b.stage = RUINS;
  b.underConstruction = 0;
  b.unkB9 = 1;
  b.stock.fill(0);
  for (const m of p.men[b.tribe]?.singles ?? []) {
    if (m.building === b.index) m.building = 0;
    if (isWorker(m) && m.workBuilding === b.index) unassign(p, m);
  }
  b.workers = [];
  b.menInside = 0;
}
const RUINS = 3; // число: стадия «развалины» (Building_Demolish: stage = 3)

/** Довести число назначенных касты до count: снять последних назначенных или назначить свободных (workBuilding = 0) по
 *  порядку списка одиночек ❓ (кого берёт стрелка панели — не разбирали). Мастер вытесняет раба (AssignMan) 📖 ✅ L9, L10. */
export function assignWorkers(p: Province, b: Building, caste: number, count: number, params: Params): number {
  const now = assignedTo(p, b, caste);
  for (let i = now.length - 1; i >= count && i >= 0; i--) unassign(p, now[i]);
  // кандидаты — как cVOBldMIB::Notify 0x80e1f70: сперва список командиров племени (+0x40b98: погонщик, хозяин ягуаров —
  // касты-командиры), затем не-командиров (+0x40bb0) 📖; этап 47 (замечание 21): готовый погонщик «+» логова
  const l = p.men[b.tribe];
  if (now.length < count)
    for (const m of [...(l?.groups.map(g => g.leader) ?? []), ...(l?.singles ?? [])]) {
      if (b.assignedMen[caste] >= count) break;
      if (m.caste !== caste || !alive(m) || !isWorker(m) || m.workBuilding !== 0) continue;
      if (!assign(p, m, b, params)) break;
    }
  return b.assignedMen[caste];
}

/** Приказ выделенным «в здание» (труба 0x1a → FUN_081c0d60 📖): каждому выделенному по порядку набора сначала
 *  cProvince::vslot60 0x81d4140 — то же племя, работник, `workBuilding` ≠ здание → UnassignMan, AssignMan, `workBuilding` :=
 *  здание (`assign`), — затем Man_CmdToBuilding (модуль боя, та же команда). Подчинённый (не командирская каста) при
 *  командире в наборе пропускается (у оригинала ещё условие vtable+0x98 командира ❓ — здесь его нет). Только в открытой
 *  провинции (иначе команду отвергнет модуль боя). Этап 24, кусок Е2. */
function toBuildingAssign(s: GameState, c: Extract<Command, { type: 'manToBuilding' }>, params: Params): void {
  if (s.screen.kind !== 'province' || s.screen.province !== c.province) return;
  const p = s.save.game.realm.provinces.items[c.province], b = p && bld(p, c.building);
  const l = p?.men[c.tribe];
  if (!p || !b || !l) return;
  const all = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];
  const sel = new Set(c.men);
  for (const i of c.men) {
    const m = all.find(x => x.index === i);
    if (!m || !alive(m)) continue;
    const g = l.groups.find(x => x.members.includes(m));
    if (g && !IS_LEADER_CASTE[m.caste] && sel.has(g.leader.index)) continue;
    assign(p, m, b, params);
  }
}

/** Исполнить команду экономики; не своя — false. */
export function economyCommand(s: GameState, c: Command, ctx: SimContext): boolean {
  const params = ctx.params;
  const reject = (why: string) => { ctx.emit({ type: 'unhandled', command: c, reason: `economy: ${why}` }); return true; };
  if (isCommand(c, 'manToBuilding')) { toBuildingAssign(s, c, params); return false; } // ведёт людей модуль боя (combat/orders.ts)
  if (isCommand(c, 'build')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p) return reject('not your province');
    const camp = isCamp(c.building); // лагерь (клавиша L / кнопка sator, этап 20): тот же путь постановки, что у стройки
    if (!camp && !sizeOf(c.building)) return reject(`type ${c.building} cannot be built`);
    // проверка места (cBuilding::vslot5 и Hut/Boathouse) — по карте провинции; карты нет — без проверки ❓
    const t = ctx.terrain?.(c.province);
    if (t) {
      const code = placeError(s, p, { type: c.building, x: c.x, y: c.y, tribe: c.tribe }, t, mapFlags(t, p), params);
      if (code) {
        ctx.emit({ type: 'buildRefused', province: c.province, building: c.building, x: c.x, y: c.y, code, warning: PLACE_WARNING[code].key });
        return true;
      }
    }
    const b = camp ? newCamp(s, c.building, c.tribe, c.x, c.y) : newBuilding(s, c.building, c.tribe, c.x, c.y, params);
    if (!b) return reject('Out of Building Array');
    p.buildings.push(b); // FUN_0813bbf0: в конец списка построек провинции
    mixLeaveOrder(leaveOrder(s, b.type), ctx.rng); // Place FUN_081b3850 → FUN_081b0410 (RandomServer)
    ctx.emit({ type: 'buildingPlaced', province: c.province, building: b.index, btype: b.type, tribe: c.tribe, x: c.x, y: c.y }); // этап 21: звук
    return true;
  }
  if (isCommand(c, 'demolish')) {
    const p = provinceOf(s, c.tribe, c.province), b = p && bld(p, c.building);
    if (!p || !b || b.tribe !== c.tribe) return reject('no such building');
    if (!canDemolish(b)) return reject('this building cannot be demolished');
    demolish(p, b);
    ctx.emit({ type: 'buildingDemolished', province: c.province, building: b.index, tribe: c.tribe }); // этап 21: звук
    return true;
  }
  if (isCommand(c, 'assignWorkers')) {
    const p = provinceOf(s, c.tribe, c.province), b = p && bld(p, c.building);
    if (!p || !b || b.tribe !== c.tribe || isDemolished(b)) return reject('no such building');
    const was = new Set(assignedTo(p, b, c.caste));
    assignWorkers(p, b, c.caste, Math.max(0, Math.trunc(c.count)), params);
    if (c.stop) for (const m of assignedTo(p, b, c.caste)) if (!was.has(m)) stopOrder(m); // Man_CmdStop(1) — труба 0x1d
    return true;
  }
  if (isCommand(c, 'educate')) {
    const p = provinceOf(s, c.tribe, c.province), b = p && bld(p, c.building);
    if (!p || !b || !b.school) return reject('no school');
    if (!setEducatedType(b, c.caste, params)) return reject(`caste ${c.caste} is not trained here`);
    // счётчик — только у пирамид (у школ «без конца»); не больше назначенных рабов (FUN_081b9290 SetEducationCount) 📖
    if (!teachesForever(b)) b.school.educateCount = Math.min(Math.max(0, Math.trunc(c.count)), b.assignedMen[C.Slave]);
    return true;
  }
  if (isCommand(c, 'educationCount')) { // стрелки числа рабов пирамиды (cVOAdjustableNumber; команду шлёт панель, этап 16)
    const p = provinceOf(s, c.tribe, c.province), b = p && bld(p, c.building);
    if (!p || !b?.school || teachesForever(b)) return reject('no pyramid');
    // FUN_081b92d0 IncEducationCount: рабов не больше числа — в открытой провинции (vslot54 realMode) cWarningMsg
    // warning_noslaveedu в полосу сообщений (этап 24, кусок Б: событие → app/warnings.ts); команду шлёт панель открытой провинции
    if (!stepEducationCount(b, c.delta) && c.delta > 0) ctx.emit({ type: 'warning', text: 'warning_noslaveedu' });
    return true;
  }
  if (isCommand(c, 'buyGovernor')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p) return reject('not your province');
    if (!buyGovernor(s, c.province, c.building, ctx)) return reject('a governor cannot be bought');
    return true;
  }
  if (isCommand(c, 'upgradePalace')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p) return reject('not your province');
    if (!upgradeToECenter(s, c.province, c.building, ctx)) return reject('the palace cannot be upgraded (already an Education Centre, or not enough jewels)');
    return true;
  }
  if (isCommand(c, 'setJob')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p || !setJobWeight(p, c.job, c.value)) return reject('no such job, or weight > 10000');
    return true;
  }
  if (isCommand(c, 'governor')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p) return reject('not your province');
    if (c.on) governorEnable(s, c.province, ctx); else governorDisable(p);
    return true;
  }
  if (isCommand(c, 'trashResource')) { // Trash Province Info при закрытии (этап 16, В2): FUN_080853f0 → vtable+0x128 = Province_SubResource
    const p = provinceOf(s, c.tribe, c.province);
    if (!p) return reject('not your province');
    if (c.resource < 0 || c.resource >= R.jewel) return reject(`resource ${c.resource}`);
    subResource(s.save.game, p, recount(s.save.game, p, params), c.resource, Math.max(0, Math.trunc(c.amount)));
    return true;
  }
  if (isCommand(c, 'jobSlider')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p || !setJobKeepSum(p, c.job, c.value)) return reject('the slider cannot be moved');
    // окно работ шлёт Province Info 0x1000 → FUN_08085480: Governor_Run (если есть наместник) и пересчёт таблицы 📖 ✅ e7-govslide
    if (hasGovernor(p)) governorRun(s, c.province, ctx);
    return true;
  }
  if (isCommand(c, 'jobLock')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p) return reject('not your province');
    for (const k of c.jobs) { const j = p.jobs.find(x => x.type === k); if (j) j.flag = !j.flag; } // FUN_080b9020: ^= 1; нет работы — ничего
    return true;
  }
  if (isCommand(c, 'provinceInfo')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p) return reject('not your province');
    const day = s.save.game.realm.day;
    emulateProvince(s, c.province, day, ctx);
    eatHealBirth({ st: s, p, index: c.province, params, ctx }, day);
    // этап 78, замечание 48: Governor_Run — дважды, как у оригинала: построитель (стр. 2995–2998: Province_HasGovernor →
    // Governor_Run) и таблица работ FUN_08085480 (то же в начале; она же подключает ползунки включённых работ, сообщение
    // 0x803 по cJob +0x10). Без этого ползунок новой стройки (работа 7) появлялся только после выхода из провинции 📖
    if (hasGovernor(p)) governorRun(s, c.province, ctx);
    if (hasGovernor(p)) governorRun(s, c.province, ctx);
    return true;
  }
  if (isCommand(c, 'provinceInfoClose')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p) return reject('not your province');
    if (hasGovernor(p)) governorRun(s, c.province, ctx); // FUN_0807b7e0 стр. 4227–4231 📖
    return true;
  }
  if (isCommand(c, 'train')) {
    const p = provinceOf(s, c.tribe, c.province);
    if (!p || !(c.caste >= 0 && c.caste < CASTE_COUNT)) return reject('no such caste');
    p.eduQuota[c.caste] = Math.max(0, Math.trunc(c.count)); // cJobHandler::SetEducatedAmount (квота наместника) 📖
    return true;
  }
  return false;
}

