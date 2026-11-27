// Автопрогон (этап 13, критерий 9): генератор случайных ДОПУСТИМЫХ команд по состоянию партии — те же команды ядра, что
// отдают ввод игрока (панели, приказы мышью, окна Realm) и ИИ: стройка, снос, работники, обучение, наместник, работы,
// приказы людям, строй, заклинания, жертвы пирамиды, вход/выход провинции, время, поход, приказы отрядам, караван,
// лимиты склада, дипломатия; плюс действие прогона «сохранить → загрузить» (байты .tsg, как слот).
// «Допустимая» — команда игрока над тем, что у него есть (свои провинция, постройка, люди, отряд; цель — существующая),
// с полями в пределах, которые даёт интерфейс. Этап 30: setJob (cJobHandler::SetJob) убран — интерфейс игрока его не шлёт
// (только ползунок SetJobKeepSum); с замком работ он давал недостижимое игроком Σзапертых > 10000 (вес за 15 бит .tsg). Исполнитель вправе отказать (unhandled, buildRefused) — как серой кнопке
// или занятому месту в оригинале; прогон считает такие отказы, но не падает.
// Свой генератор случайных чисел (mulberry32) — у партии свой ГСЧ (RandomServer), прогон его не трогает.
import {
  BUILDING_TYPES, CASTES, manExtraOf, menOf, PROVINCE_FRAME_US, type Building, type Command, type GameState, type Man, type Province,
} from '../../../src/core/index.ts';
import { sizeOf } from '../../../src/economy/buildings.ts';
import { unitTribe } from '../../../src/realm/model.ts';

/** Генератор прогона: [0, 1). */
export type Rand = () => number;

/** mulberry32 — короткий ГСЧ с зерном (свой у прогона; к правилам игры не относится). */
export function soakRand(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0; // число: константа mulberry32
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); // число: сдвиг mulberry32
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); // число: сдвиг и множитель mulberry32
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000; // число: сдвиг mulberry32; 2^32
  };
}

const int = (r: Rand, n: number): number => Math.floor(r() * n);
const pick = <T>(r: Rand, a: readonly T[]): T | undefined => (a.length ? a[int(r, a.length)] : undefined);

/** Действие прогона: команда ядра или «сохранить → загрузить» (байты .tsg). */
export type SoakAction = { kind: 'command'; command: Command } | { kind: 'saveLoad' };

/** Что генератору нужно знать о мире (размер карты открытой провинции — клетки людей). */
export interface GenWorld {
  mapSize(province: number): { w: number; h: number } | null;
  /** Место свободно для постройки (проверка экономики placeError — так сетка построек не даёт поставить на занятое). */
  canPlace?(s: GameState, province: number, type: number, x: number, y: number): boolean;
}
const PLACE_TRIES = 40; // число: попыток найти место (своё)

/** Типы команд, которые генератор умеет давать (для отчёта и исключений). */
export const GEN_KINDS = [
  // провинция
  'build', 'demolish', 'assignWorkers', 'educate', 'educationCount', 'jobSlider', 'jobLock', 'governor', 'buyGovernor',
  'upgradePalace', 'provinceInfo', 'trashResource', 'leaveBuilding', 'manMove', 'manToBuilding', 'manLeave', 'manStop', 'manGuard',
  'manAttack', 'manPatrol', 'menGroup', 'leaveSquad', 'formation', 'menOrder', 'cast', 'sacrifice', 'ceremony', 'dropItem',
  'manPickUp', 'provinceEmulate', 'provinceEscape', 'leaveProvince',
  // этап 30, К5: команды спринта 4 — окно построений TeamHandler (этап 32), наборы Ctrl+цифра, Ctrl+d, выделение,
  // кнопка дворца (этапы 14–16); setEducation и setGovernor — команды окон панелей, исполнитель ядра их не берёт (unhandled)
  'teamAdd', 'teamPlace', 'teamLayout', 'teamCopy', 'teamSetGrid', 'teamGridCustom', 'teamAssemble', 'manSetStore', 'menKill',
  'manSelect', 'assignMen',
  // Realm
  'enterProvince', 'resume', 'pause', 'timeScale', 'speedKey', 'march', 'unitGo', 'unitTent', 'unitEnter', 'caravanTrade',
  'caravanCargo', 'setStoreLimit', 'diplomacy', 'diplomacyOffer', 'caravanDump',
  // прогон
  'saveLoad',
] as const;
export type GenKind = typeof GEN_KINDS[number];

const PLAYER = 0; // число: племя игрока в Prophecy (newgame.ts SINGLE_PLAYER_TRIBE)
const AI_TRIBES = 8; // число: племена 0…7 (step.ts AI_TRIBES)
const DIP_TRIBES = 6; // число: Tribe_CheckValidTribe — 0…5 (realm/diplomacy.ts DIP_TRIBES)
const SPELLS = 33; // число: заклинания 1…33 (magic spellInfo)
const RESOURCES_CARGO = 6; // число: ресурсы 0…5 Storage Limit и каравана (realm/commands.ts CARGO)
const RES_TRASH = 6; // число: Province_SubResource — ресурсы 0…5 (economy trashResource: < R.jewel)
const JOB_MAX = 10000; // число: вес работы в сотых процента, предел ползунка (governor.ts JOB_WEIGHT_MAX)
const SCALE_MAX = 100; // число: шкала времени 1…100 (time.ts clampTimeScale)
const SCALE_SLOW = 10; // число: «обычная» шкала прогона — до 10 (своё)
const FORMATIONS = 4; // число: строй 0…3 (панель строя, труба 0x2f)
const STORE_LIMIT_MAX = 1000; // число: предел значения в окне Storage Limit для прогона (своё, не баланс)
const SQUAD_MAX = 12; // число: сколько людей брать в приказ (своё)
const NEAR = 6; // число: разброс клетки приказа вокруг человека (своё)
const DIP_NO_CONSENT = ['declareWar', 'breakAlliance', 'terminateTradeTreaty', 'closeBorders'] as const; // realm/diplomacy.ts NO_CONSENT
const DIP_OFFERS = ['requestPeace', 'offerAlliance', 'offerTradeTreaty', 'openBorders', 'requestAid'] as const; // realm/diplomacy.ts OFFERS
const GRIDS = 4; // число: сеток строя командира (combat/team.ts GRIDS: SetActFormation «bad formation index» при > 3)
const GRID_SIZE = 11; // число: сетка строя 11×11 (combat/squad.ts SIZE, cFormationLeader +0x1e0/+0x1e4)
const TEMPLATES = 6; // число: шаблоны раскладки 0…5, −1 — «свой» (combat/team.ts teamLayout)
const MAN_SETS = 10; // число: наборов Ctrl+цифра (combat/team.ts MAN_SETS)
const ORDERS = [['stop', 0x14], ['holdpos', 0x16], ['promote', 0x23], ['demote', 0x24]] as const; // число: коды трубы команд провинции (panels/province/man.ts)

const alive = (m: Man): boolean => m.cur[0] > 0;
const onMap = (m: Man): boolean => alive(m) && m.x !== 0xffff && !m.building; // число: 0xffff — «без места»
/** Типы построек, у которых есть размер (строятся: economy sizeOf). */
export const BUILDABLE: readonly number[] = BUILDING_TYPES.map((_, t) => t).filter(t => sizeOf(t) !== null);

function ownMen(p: Province): Man[] { return p.men[PLAYER] ? menOf(p.men[PLAYER]).filter(alive) : []; }
function someMen(r: Rand, men: Man[]): number[] {
  const n = 1 + int(r, Math.min(SQUAD_MAX, men.length));
  const out = new Set<number>();
  for (let k = 0; k < n; k++) out.add(men[int(r, men.length)].index);
  return [...out];
}

/** Веса категорий по экрану: какие действия чаще. Исключённые (exclude) не даются. */
function choose(r: Rand, kinds: readonly (readonly [GenKind, number])[], exclude: ReadonlySet<string>): GenKind | null {
  const ok = kinds.filter(([k]) => !exclude.has(k));
  const sum = ok.reduce((a, [, w]) => a + w, 0);
  let x = r() * sum;
  for (const [k, w] of ok) { if ((x -= w) < 0) return k; }
  return ok.length ? ok[ok.length - 1][0] : null;
}

// число: веса — своё распределение прогона (не баланс): приказы людям и стройка чаще, выход и сохранение реже
const PROV_KINDS: readonly (readonly [GenKind, number])[] = [
  ['build', 8], ['demolish', 1], ['assignWorkers', 4], ['educate', 3], ['educationCount', 1], ['jobSlider', 4], // число: веса
  ['jobLock', 1], ['governor', 1], ['buyGovernor', 1], ['upgradePalace', 1], ['provinceInfo', 1], ['trashResource', 1], // число: веса
  ['leaveBuilding', 1], ['manMove', 8], ['manToBuilding', 3], ['manLeave', 2], ['manStop', 1], ['manGuard', 1], ['manAttack', 4], // число: веса
  ['manPatrol', 1], ['menGroup', 2], ['leaveSquad', 1], ['formation', 1], ['menOrder', 2], ['cast', 4], ['sacrifice', 1], // число: веса
  ['ceremony', 1], ['dropItem', 1], ['manPickUp', 1], ['provinceEmulate', 1], ['provinceEscape', 1], ['leaveProvince', 3], // число: веса
  ['teamAdd', 1], ['teamPlace', 1], ['teamLayout', 1], ['teamCopy', 1], ['teamSetGrid', 1], ['teamGridCustom', 1], ['teamAssemble', 1], // число: веса
  ['manSetStore', 1], ['menKill', 1], ['manSelect', 2], ['assignMen', 1], // число: веса
];
const REALM_KINDS: readonly (readonly [GenKind, number])[] = [
  ['enterProvince', 10], ['resume', 6], ['pause', 1], ['timeScale', 2], ['speedKey', 2], ['march', 2], ['unitGo', 3], ['unitTent', 3], // число: веса
  ['unitEnter', 3], ['caravanTrade', 2], ['caravanCargo', 1], ['setStoreLimit', 1], ['diplomacy', 2], ['diplomacyOffer', 2], ['saveLoad', 2], ['caravanDump', 1], // число: веса
];

/** Одно случайное действие игрока по состоянию (null — подходящего нет: например, нет людей). */
export function genAction(s: GameState, r: Rand, w: GenWorld, exclude: ReadonlySet<string> = new Set()): SoakAction | null {
  for (let k = 0; k < GEN_TRIES; k++) { // этап 30: неподходящий тип (нет отрядов, жрецов) — ещё попытка, как игрок выбрал бы другое
    const kind = choose(r, s.screen.kind === 'province' ? PROV_KINDS : REALM_KINDS, exclude);
    if (!kind) return null;
    if (kind === 'saveLoad') return { kind: 'saveLoad' };
    const c = s.screen.kind === 'province' ? provinceCommand(s, s.screen.province, kind, r, w) : realmCommand(s, kind, r);
    if (c) return { kind: 'command', command: c };
  }
  return null;
}
const GEN_TRIES = 3; // число: попыток выбрать подходящее действие (своё, этап 30)

function provinceCommand(s: GameState, province: number, kind: GenKind, r: Rand, w: GenWorld): Command | null {
  const g = s.save.game, p = g.realm.provinces.items[province], tribe = PLAYER;
  const own = p.owner === tribe;
  const men = ownMen(p), placed = men.filter(onMap);
  const blds = p.buildings.filter(b => b.tribe === tribe);
  const bld = (f: (b: Building) => boolean = () => true) => pick(r, blds.filter(f));
  const base = { tribe, province };
  const size = w.mapSize(province);
  const cell = (m?: Man) => {
    if (m && r() < 0.7) return { x: Math.max(0, m.x + int(r, 2 * NEAR + 1) - NEAR), y: Math.max(0, m.y + int(r, 4 * NEAR + 1) - 2 * NEAR) }; // число: доля «рядом с человеком»; y — шаг 2
    return size ? { x: int(r, size.w), y: int(r, size.h) } : { x: m?.x ?? 0, y: m?.y ?? 0 };
  };
  switch (kind) {
    case 'build': {
      if (!own) return null;
      const t = pick(r, BUILDABLE)!;
      let at = { x: 0, y: 0 };
      for (let k = 0; k < PLACE_TRIES; k++) { // как игрок: водит фундамент, пока сетка не позволит (иначе — щелчок на занятом)
        const near = pick(r, blds);
        at = near && r() < 0.8 ? { x: Math.max(0, near.x + int(r, 21) - 10), y: Math.max(0, near.y + int(r, 41) - 20) } : cell(); // число: доля «у постройки»; разброс клеток (своё)
        if (!w.canPlace || w.canPlace(s, province, t, at.x, at.y)) break;
      }
      return { type: 'build', ...base, building: t, ...at };
    }
    case 'demolish': { const b = bld(); return b && own ? { type: 'demolish', ...base, building: b.index } : null; }
    case 'assignWorkers': {
      const b = bld(x => !x.underConstruction); if (!b || !own) return null;
      const caste = r() < 0.6 ? CASTES.indexOf('Slave') : pick(r, [...new Set(men.map(m => m.caste))]) ?? 0; // число: доля рабов
      return { type: 'assignWorkers', ...base, building: b.index, caste, count: int(r, 8) }; // число: до 7 работников (своё)
    }
    case 'educate': {
      const b = bld(x => !!x.school); if (!b || !own) return null;
      return { type: 'educate', ...base, building: b.index, caste: int(r, CASTES.length), count: int(r, 10) }; // число: до 9 (своё)
    }
    case 'educationCount': { const b = bld(x => !!x.pyramid); return b && own ? { type: 'educationCount', ...base, building: b.index, delta: r() < 0.5 ? 1 : -1 } : null; } // число: доля
    case 'jobSlider': { const j = pick(r, p.jobs); return j && own ? { type: 'jobSlider', ...base, job: j.type, value: int(r, JOB_MAX + 1) } : null; }
    case 'jobLock': { const j = pick(r, p.jobs); return j && own ? { type: 'jobLock', ...base, jobs: [j.type] } : null; }
    case 'governor': return own ? { type: 'governor', ...base, on: r() < 0.5 } : null; // число: доля
    case 'buyGovernor': { const b = bld(x => BUILDING_TYPES[x.type] === 'Bossbld'); return b && own ? { type: 'buyGovernor', ...base, building: b.index } : null; }
    case 'upgradePalace': { const b = bld(x => BUILDING_TYPES[x.type] === 'Bossbld'); return b && own ? { type: 'upgradePalace', ...base, building: b.index } : null; }
    case 'provinceInfo': return own ? { type: 'provinceInfo', ...base } : null;
    case 'trashResource': return own ? { type: 'trashResource', ...base, resource: int(r, RES_TRASH), amount: int(r, 20) } : null; // число: до 19 (своё)
    case 'leaveBuilding': { const b = bld(x => x.menInside > 0); return b ? { type: 'leaveBuilding', ...base, building: b.index } : null; }
    case 'manMove': {
      if (!placed.length) return null;
      const ids = someMen(r, placed), m = placed.find(x => x.index === ids[0]);
      return { type: 'manMove', ...base, men: ids, ...cell(m) };
    }
    case 'manToBuilding': { const b = pick(r, p.buildings); return b && placed.length ? { type: 'manToBuilding', ...base, men: someMen(r, placed), building: b.index } : null; }
    case 'manLeave': { const inside = men.filter(m => m.building); return inside.length ? { type: 'manLeave', ...base, men: someMen(r, inside) } : null; }
    case 'manStop': return placed.length ? { type: 'manStop', ...base, men: someMen(r, placed) } : null;
    case 'manGuard': return placed.length ? { type: 'manGuard', ...base, men: someMen(r, placed), strict: r() < 0.5 } : null; // число: доля
    case 'manAttack': {
      const foes = p.men.flatMap((l, t) => (t === tribe || !l ? [] : menOf(l).filter(onMap)));
      const t = pick(r, foes.length && r() < 0.8 ? foes : placed); // число: доля «враг» (иначе — свой: приказ допустим)
      return t && placed.length ? { type: 'manAttack', ...base, men: someMen(r, placed), target: t.index } : null;
    }
    case 'manPatrol': {
      if (!placed.length) return null;
      const ids = someMen(r, placed);
      return { type: 'manPatrol', ...base, men: ids, ...cell(placed.find(x => x.index === ids[0])) };
    }
    case 'menGroup': return placed.length ? { type: 'menGroup', ...base, men: someMen(r, placed), group: r() < 0.6 } : null; // число: доля
    case 'leaveSquad': {
      const l = p.men[tribe]; const inSquad = l ? l.groups.flatMap(gr => gr.members).filter(alive) : [];
      return inSquad.length ? { type: 'leaveSquad', ...base, men: someMen(r, inSquad) } : null;
    }
    case 'formation': {
      const l = p.men[tribe]; const lead = l ? pick(r, l.groups.map(gr => gr.leader).filter(alive)) : undefined;
      if (!lead) return null;
      return r() < 0.5 // число: доля
        ? { type: 'formation', ...base, man: lead.index, formation: int(r, FORMATIONS), code: 0x2f } // число: труба 0x2f (man-extra.ts)
        : r() < 0.5 ? { type: 'formation', ...base, man: lead.index, turn: 'j', code: 0x31 } : { type: 'formation', ...base, man: lead.index, turn: 'b', code: 0x32 }; // число: доля; трубы 0x31 / 0x32 (man-extra.ts)
    }
    case 'menOrder': {
      if (!men.length) return null;
      const [order, code] = pick(r, ORDERS)!;
      return { type: 'menOrder', ...base, men: someMen(r, men), order, code };
    }
    case 'cast': {
      const priests = placed.filter(m => manExtraOf(m.caste) === 'priest');
      const caster = pick(r, priests); if (!caster) return null;
      const all = p.men.flatMap(l => (l ? menOf(l).filter(onMap) : []));
      const t = pick(r, all);
      return { type: 'cast', ...base, spell: 1 + int(r, SPELLS), caster: caster.index, target: t?.index, ...cell(caster) };
    }
    case 'sacrifice': { const b = bld(x => !!x.pyramid && !x.underConstruction); return b && own ? { type: 'sacrifice', ...base, building: b.index } : null; }
    case 'ceremony': { const b = bld(x => !!x.pyramid && !x.underConstruction); return b && own ? { type: 'ceremony', ...base, building: b.index } : null; }
    case 'dropItem': { const m = pick(r, men.filter(x => x.items.length)); return m ? { type: 'dropItem', ...base, man: m.index, slot: int(r, m.items.length) } : null; }
    case 'manPickUp': {
      const items = p.men.flatMap((l, t) => (t === 9 && l ? menOf(l) : [])); // число: племя 9 — предметы на карте (cMitemObj)
      const it = pick(r, items);
      return it && placed.length ? { type: 'manPickUp', ...base, men: someMen(r, placed), item: it.index } : null;
    }
    case 'teamAdd': case 'teamPlace': case 'teamLayout': case 'teamCopy': case 'teamSetGrid': case 'teamGridCustom': case 'teamAssemble': {
      const l = p.men[tribe], grs = l ? l.groups.filter(gr => alive(gr.leader)) : [];
      const gr = pick(r, grs);
      if (!gr) return null;
      const leader = gr.leader.index, grid = int(r, GRIDS);
      switch (kind) {
        case 'teamAdd': { const m = pick(r, placed.filter(x => x !== gr.leader)); return m ? { type: 'teamAdd', ...base, leader, man: m.index } : null; }
        case 'teamPlace': { const m = pick(r, gr.members.filter(alive)); return m ? { type: 'teamPlace', ...base, man: m.index, x: int(r, GRID_SIZE), y: int(r, GRID_SIZE) } : null; }
        case 'teamLayout': return { type: 'teamLayout', ...base, leader, grid, template: int(r, TEMPLATES + 1) - 1 };
        case 'teamCopy': return { type: 'teamCopy', ...base, leader, from: grid, to: int(r, GRIDS) };
        case 'teamSetGrid': return { type: 'teamSetGrid', ...base, leader, grid };
        case 'teamGridCustom': return { type: 'teamGridCustom', ...base, leader };
        default: return { type: 'teamAssemble', ...base, leader };
      }
    }
    case 'manSetStore': return placed.length ? { type: 'manSetStore', ...base, set: int(r, MAN_SETS), men: someMen(r, placed) } : null;
    case 'menKill': return placed.length ? { type: 'menKill', ...base, men: [pick(r, placed)!.index] } : null; // Ctrl+d — по одному (иначе партия кончается сразу)
    case 'manSelect': return placed.length ? { type: 'manSelect', ...base, men: someMen(r, placed) } : null;
    case 'assignMen': {
      const b = bld(x => !x.underConstruction); if (!b || !own) return null;
      return { type: 'assignMen', ...base, building: b.index, caste: pick(r, [...new Set(men.map(m => m.caste))]) ?? 0, add: r() < 0.6 }; // число: доля
    }
    case 'provinceEmulate': return { type: 'provinceEmulate', ...base };
    case 'provinceEscape': return { type: 'provinceEscape', ...base };
    case 'leaveProvince': return { type: 'leaveProvince' };
    default: return null;
  }
}

function realmCommand(s: GameState, kind: GenKind, r: Rand): Command | null {
  const g = s.save.game, provs = g.realm.provinces.items, tribe = PLAYER;
  const ownIdx = provs.map((p, i) => (p.owner === tribe ? i : -1)).filter(i => i >= 0);
  const withMen = provs.map((p, i) => (p.owner === tribe && ownMen(p).length ? i : -1)).filter(i => i >= 0);
  const atEntry = provs.map((p, i) => (p.enterPositions.some(e => menOf(e.men).some(m => m.tribe === tribe && alive(m))) ? i : -1)).filter(i => i >= 0);
  const units = g.realm.realmUnits.items.map((u, i) => (unitTribe(u) === tribe ? i : -1)).filter(i => i >= 0);
  const anyProv = () => int(r, provs.length);
  switch (kind) {
    case 'enterProvince': { const i = pick(r, [...ownIdx, ...atEntry, ...atEntry]); return i === undefined ? null : { type: 'enterProvince', province: i }; }
    case 'resume': return { type: 'resume' };
    case 'pause': return { type: 'pause' };
    // обычная скорость чаще: шкала 1…10 в 4 случаях из 5 (иначе — до 100), клавиша b (1) — в половине
    case 'timeScale': return { type: 'timeScale', value: 1 + int(r, r() < 0.8 ? SCALE_SLOW : SCALE_MAX) }; // число: доля
    case 'speedKey': return { type: 'speedKey', value: r() < 0.5 ? 1 : pick(r, [0, 50, 100])! }; // число: доля; клавиши b / n / m (FUN_081f9390) и пауза
    case 'march': {
      const from = pick(r, withMen); if (from === undefined) return null;
      const men = ownMen(provs[from]);
      return { type: 'march', tribe, from, to: anyProv(), count: 1 + int(r, Math.min(SQUAD_MAX, men.length >> 2)) }; // число: сдвиг 2 — не больше четверти людей
    }
    case 'unitGo': case 'unitTent': case 'unitEnter': {
      const u = pick(r, units); if (u === undefined) return null;
      return { type: kind, tribe, unit: u, province: anyProv() };
    }
    case 'caravanTrade': {
      const u = pick(r, units); if (u === undefined) return null;
      const flags = () => Array.from({ length: RESOURCES_CARGO }, () => r() < 0.3); // число: доля
      return { type: 'caravanTrade', tribe, unit: u, from: pick(r, ownIdx) ?? 0, to: anyProv(), loadHere: flags(), loadThere: flags(), feedHere: r() < 0.5, feedThere: r() < 0.5 }; // число: доля
    }
    case 'caravanCargo': {
      const u = pick(r, units); if (u === undefined) return null;
      return { type: 'caravanCargo', tribe, unit: u, resource: int(r, RESOURCES_CARGO), delta: r() < 0.6 ? 1 : -1 }; // число: доля
    }
    case 'caravanDump': {
      const u = pick(r, units); if (u === undefined) return null;
      return { type: 'caravanDump', tribe, unit: u, resource: int(r, RESOURCES_CARGO) };
    }
    case 'setStoreLimit': {
      const i = pick(r, ownIdx); if (i === undefined) return null;
      return { type: 'setStoreLimit', tribe, province: i, limits: Array.from({ length: RESOURCES_CARGO }, () => int(r, STORE_LIMIT_MAX)) };
    }
    case 'diplomacy': return { type: 'diplomacy', tribe, other: 1 + int(r, DIP_TRIBES - 1), action: pick(r, DIP_NO_CONSENT)! };
    case 'diplomacyOffer': return { type: 'diplomacyOffer', tribe, other: 1 + int(r, DIP_TRIBES - 1), action: pick(r, DIP_OFFERS)!, jewels: int(r, 200) }; // число: до 199 драгоценностей (своё)
    default: return null;
  }
}

/** Такт прогона = кадр провинции (time.ts PROVINCE_FRAME_US = 83 333 мкс). */
export const SOAK_DT_US = PROVINCE_FRAME_US;
export { AI_TRIBES };
