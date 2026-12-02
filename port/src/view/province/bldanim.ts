// Анимации построек (data/bldanims) — проход 2 построек (этап 25). Источник — код theocracy.real 📖, разбор —
// stages/25-animations/out/anim.md §3; сверка с памятью и кадрами эталона — out/scenarios.md.
//
//   FUN_081b20f0 (на каждую постройку провинции после прохода 1, ближний вид): постройка видна (+0x15) и нет врагов
//   (vslot43); по каждому слою k (+0x74[k], k < +0x78): включён ли — vtable +0x20 (cBuilding::vslot6 0x81b2f20 или
//   переопределение класса); кадр = (счётчик слоя +3 + (адрес постройки >> 4)) % кадров; место = прямоугольник постройки
//   (FUN_081b0a10) − камера + место слоя (+0xb, +0xf) + сдвиг маски (+0x85, +0x89) + окно + {x, y} кадра; ключ (+0x34),
//   палитра GetPalette(картинка, племя +0x3c). Счётчик +3 растёт после рисования, если прямоугольник «слой + размер
//   постройки» задевает окно и не открыта панель паузы; дойдя до числа кадров — 0.
//   Ветка +0x84 ≠ 0 (u8 класса — не «лодочная»: шахты, пирамиды, Goldsmith1, Boathouse, Scroll, Ring, Vampire; anim.md §3) —
//   перенесена: режим по байту слоя +0 (0 — ключ палитрой племени, ≠ 0 — сложение своей палитрой, layerMode) ✅ m22;
//   пауза +5/+7 (только Vampire, слой 1) — замкнутая формула «цикл кадров + пауза» ❓ (out/assumptions.md).
//
// Порт (решено без человека, out/assumptions.md ❓): у вида своего состояния нет, поэтому фаза — функция кадров провинции:
//   счётчик слоя = кадров провинции с входа (у оригинала — рисований слоя в окне с загрузки, зависит от камеры), а сдвиг
//   «адрес >> 4» (куча — не воспроизводится) заменён номером постройки (+0x17, Building.index). Сверка с эталоном
//   подставляет оба числа из памяти (anim-oracle.test.ts) — тогда кадр точный.

import type { Building, Man, Params, Province } from '../../core/index.ts';
import { defaultParams, menOf, provinceStock } from '../../core/index.ts';
import { blit, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { buildingImagePos, buildingRect } from './buildings.ts';
import type { Pt, Rect } from './geometry.ts';
import { BLD_ANIM_CLASSES, MASTER_BY_RESOURCE, type BldAnimClass } from './anim-tables.gen.ts';
import { insideCountOf } from '../../core/index.ts';

/** Функции слотов vtable (адреса — anim-tables.gen.ts BLD_ANIM_CLASSES). */
const F = {
  vslot6: '081b2f20', // cBuilding::vslot6 — общий (41 класс)
  noRes: '081be8f0', prodRes: '081bde60', mineRes: '081bd860', // +0x18: 7 (нет ресурса) / ресурс Prod / Mine
  casteNone: '081be600', casteMaster: '081be0e0', casteMine: '081bdd60', // +0x58: 0x2a / мастер / 0x14
  role42: '081be2a0', roleSchool: '081bd2c0', // +0xd8: 0x2a / обучаемая каста школы (educatedCaste +0x224)
  s62no: '081be160', s62prod: '081bdeb0', s62mine: '081bd8a0', s62yes: ['081bcfc0', '081bd110', '082dc700'], // +0x100
  s62school: '081bd300', s62pyramid: '081bc5e0', s62animal: '081b9a30', s62armoury: '081bccf0',
} as const;
/** Свои vslot6 (vtable +0x20) — out/anim.md §3. */
const V6 = {
  bossbld: '082900e0', // cBld_Bossbld: как общий, но на стадиях 0/1 считает и мастеров; на стадии 2 — upgraded && k = 15
  mines: ['0827d4b0', '08285370', '08286090'], // cBld_Quarry / JadeMine / GoldMine: стадии 0/1, слои +0x190 — всегда
  scroll: '082e7b60', // cBld_Scroll: внутри хоть кто-то
  always: ['08296090', '082e8390'], // cBld_Ring, cBld_Vampire: return 1
  never: ['0827b0e0', '0827bb80'], // cBld_Tent, cBld_RoadStone: return 0 (и слоёв нет)
  noLayers: ['082e7df0', '082e7f50', '082e80b0', '082e8210'], // cBld_Mhut1…4: animLayerCount = 0 — vslot6 не зовётся
} as const;
/** Казармы и школы со своим vslot6: на стадии 2 после групп 2, 3 — группа extraAnimGroupLen (+0x230) по обучаемой касте
 *  (vslot52); `sub` — какие extra вычитаются из номера слоя (у School2/3 для касты 0xe — e0+e1+e2+e4, а не e3: так в коде,
 *  при extra = 1 разницы нет). Касты — сравнения в vslot6 по адресам. */
const ROLES_BARRACK = [{ role: 6, group: 0, sub: [] }, { role: 0x1a, group: 1, sub: [0] }, { role: 1, group: 2, sub: [0, 1] }]; // число: касты vslot6 0x82dc9a0 / 0x82e3130 / 0x82e4040 (Archer, Swordsman, Spearman)
const ROLES_SCHOOL1 = [{ role: 0xf, group: 0, sub: [] }, { role: 0x14, group: 1, sub: [0] }, { role: 0x13, group: 2, sub: [0, 1] }]; // число: касты vslot6 0x82de580 (Farmer, Miner, Woodc)
const ROLES_SCHOOL23 = [...ROLES_SCHOOL1, { role: 8, group: 3, sub: [0, 1, 2] }, { role: 0xe, group: 4, sub: [0, 1, 2, 4] }]; // число: касты vslot6 0x82dfc80 / 0x82e0f80 (+ Builder, Kezmuves)
const SCHOOL_V6: Readonly<Record<string, readonly { role: number; group: number; sub: readonly number[] }[]>> = {
  '082dc9a0': ROLES_BARRACK, '082e3130': ROLES_BARRACK, '082e4040': ROLES_BARRACK,
  '082de580': ROLES_SCHOOL1, '082dfc80': ROLES_SCHOOL23, '082e0f80': ROLES_SCHOOL23,
};
const NO_RES = 7; // число: cBuilding::vslot4 0x81be8f0 — 7 «ресурса нет» (сравнение в vslot6)
const NO_CASTE = 0x2a; // число: cBuilding::vslot20/vslot52 — 0x2a (каста, которой нет)
const MINE_CASTE = 0x14; // число: cMineBuilding::vslot20 0x81bdd60 и vslot6 шахт — 0x14 (Miner)
const SLAVE = 0x19, BUILDER = 8; // число: касты в vslot6/vslot61 — раб 0x19 (Slave), строитель 8 (Builder)
const STAGE_BUILD = 0, STAGE_FRAME = 1, STAGE_DONE = 2; // число: стадия +0xa8 — группы 0, 1 и 2…4
const T_GOLDSMITH = 4, T_JAGUAR = 8, T_LAMAL = 0xc; // число: vslot6 — ветки группы 4 по типу (vtable +0x14 = vslot3)
const SLOT_CASTE = 0xff; // число: cProdBuilding/cAnimalBuilding::vslot62 — assignedMen[каста & 0xff]
const BOSS_UPGRADED_LAYER = 15; // число: cBld_Bossbld::vslot6 0x82900e0 — upgraded && k = 15 (слоёв у класса 15 — не бывает)
const WOOD = 2; // число: cArmouryBuilding::vslot62 0x81bccf0 — Province vslot +0x118 (ресурс 2 = дерево)
const ARM_WOOD_USED = 1; // число: Building.armoury[1] — woodUsed +0x188 (economy/armoury.ts ARM)

/** Каста по номеру человека (+0xb3), для людей внутри постройки (Building.workers). */
export type CasteOf = (man: number) => number | undefined;
export function casteMap(p: Province): CasteOf {
  const m = new Map<number, number>();
  for (const x of p.men.flatMap(menOf) as Man[]) m.set(x.index, x.caste);
  return i => m.get(i);
}

/** Что нужно vslot62 логов и оружейной сверх постройки: запас провинции (Province vslot +0x118 = resTotal) и дерево на
 *  изделие оружейной (H_ARMOURER_WoodToCatapult, +0x178). Нет — эти классы не решаются (null). */
export interface BldEnv { stock: readonly number[]; woodPerItem: number }

const inside = (b: Building, casteOf: CasteOf, c: number): number => b.workers.reduce((n, i) => n + (casteOf(i) === c ? 1 : 0), 0);
const assigned = (b: Building, c: number): boolean => (b.assignedMen[c & SLOT_CASTE] ?? 0) !== 0;

/** vtable +0x18 (vslot4): ресурс постройки или 7; null — не известно. */
function vslot4(C: BldAnimClass): number | null {
  if (C.s4 === F.noRes) return NO_RES;
  return (C.s4 === F.prodRes || C.s4 === F.mineRes) && C.resource !== null ? C.resource : null;
}

/** vtable +0xd8 (vslot52): обучаемая каста школы / логова или 0x2a; null — не известно. */
function vslot52(C: BldAnimClass, b: Building): number | null {
  return C.s52 === F.role42 ? NO_CASTE : C.s52 === F.roleSchool ? b.school?.educatedCaste ?? NO_CASTE : null;
}

/** vtable +0x100 (vslot62) — «работает»; null — не решается (нет данных). */
function vslot62(C: BldAnimClass, b: Building, env?: BldEnv): boolean | null {
  if (C.s62 === F.s62no) return false;
  if ((F.s62yes as readonly string[]).includes(C.s62)) return true;
  if (C.s62 === F.s62prod || C.s62 === F.s62mine) {
    const c = C.s20 === F.casteMaster ? C.master : C.s20 === F.casteMine ? MINE_CASTE : C.s20 === F.casteNone ? NO_CASTE : null;
    if (c === null) return null;
    return assigned(b, SLAVE) || assigned(b, c);
  }
  // FUN_081bd290: (educateForever +0x22c || educateCount +0x228) && assignedMen[раб]
  if (C.s62 === F.s62school) return (C.forever !== 0 || (b.school?.educateCount ?? 0) !== 0) && assigned(b, SLAVE);
  if (C.s62 === F.s62pyramid) return (b.pyramid?.unk230 ?? 0) !== 0; // FUN_081bc5c0: sacrificing +0x230 (у ядра unk230)
  if (C.s62 === F.s62animal) { // cAnimalBuilding::vslot62: assignedMen[vslot52] && запас корма (vslot67) в провинции
    const role = vslot52(C, b);
    if (C.food === null || C.food === NO_RES || role === null || !env) return null;
    return assigned(b, role) && (env.stock[C.food] ?? 0) !== 0;
  }
  if (C.s62 === F.s62armoury) { // дерево на изделие − истрачено ≠ 0 && дерево в провинции && assignedMen[раб]
    if (!env) return null;
    return env.woodPerItem !== (b.armoury?.[ARM_WOOD_USED] ?? 0) && (env.stock[WOOD] ?? 0) !== 0 && assigned(b, SLAVE);
  }
  return null;
}

/** cBuilding::vslot61 0x81b5b50: строится — назначены рабы (0x19) или строители (8); снесена (+0xb9, unkB9) — нет;
 *  иначе vslot62. */
function vslot61(C: BldAnimClass, b: Building, env?: BldEnv): boolean | null {
  if (b.underConstruction) return assigned(b, SLAVE) || assigned(b, BUILDER);
  if (b.unkB9) return false;
  return vslot62(C, b, env);
}

/** Стадии 0 и 1 (общий vslot6 и свои у казарм, школ, дворца): слой группы 0 (1) включён, если 2·(номер в группе) <
 *  рабов + строителей внутри (+ мастеров — у своих vslot6). */
function stageBuild(b: Building, k: number, g: readonly number[], n: () => number): boolean {
  if (b.stage === STAGE_FRAME) return !!g[1] && k >= g[0] && k < g[0] + g[1] && (k - g[0]) * 2 < n(); // число: vslot6 — (k − g0)·2
  return !!g[0] && k < g[0] && k * 2 < n(); // число: vslot6 — k·2
}

/** Слой k включён (vtable +0x20: cBuilding::vslot6 0x81b2f20 или свой vslot6 класса, out/anim.md §3); null — не решается
 *  (нет данных: запас провинции для логов/оружейной) — в порте не рисуется. */
export function layerEnabled(b: Building, k: number, casteOf: CasteOf, env?: BldEnv): boolean | null {
  const C = BLD_ANIM_CLASSES[b.type];
  if (!C) return false;
  const g = C.groups, res = vslot4(C);
  if (res === null) return null;
  const master = res === NO_RES ? 0 : inside(b, casteOf, MASTER_BY_RESOURCE[res]);
  const slaves = (): number => inside(b, casteOf, SLAVE);
  const builders = (): number => slaves() + inside(b, casteOf, BUILDER);
  const b2 = g[0] + g[1], b3 = b2 + g[2], b4 = b3 + g[3];
  const doneFixed = (): boolean => (!!g[2] && k >= b2 && k < b3) || (!!g[3] && k >= b3 && k < b4); // группы 2, 3 — всегда

  if (C.s6 === V6.scroll) return insideCountOf(b) > 0; // 0x82e7b60: хоть кто-то внутри
  if ((V6.always as readonly string[]).includes(C.s6)) return true;
  if ((V6.never as readonly string[]).includes(C.s6) || (V6.noLayers as readonly string[]).includes(C.s6)) return false;
  if ((V6.mines as readonly string[]).includes(C.s6)) { // 0x827d4b0 / 0x8285370 / 0x8286090
    if (b.stage !== STAGE_BUILD && b.stage !== STAGE_FRAME) return false;
    const x = C.mineFirst;
    if (k < x) return true;
    // номер слоя (не номер в группе) против рабов + рудокопов (0x14) + мастеров (DAT_084c8f62[ресурс] — тоже 0x14) внутри
    return !!g[0] && k >= x && k < x + g[0] && k < slaves() + inside(b, casteOf, MINE_CASTE) + master;
  }
  const roles = SCHOOL_V6[C.s6];
  if (roles) { // казармы, школы
    if (b.stage === STAGE_BUILD || b.stage === STAGE_FRAME) return stageBuild(b, k, g, () => builders() + master);
    if (b.stage !== STAGE_DONE) return false;
    if (doneFixed()) return true;
    const role = vslot52(C, b), e = C.extra;
    const r = roles.find(x => x.role === role);
    if (!r || !e[r.group]) return false;
    const start = b4 + e.slice(0, r.group).reduce((a, v) => a + v, 0);
    if (k < start || k >= start + e[r.group]) return false;
    const on = vslot61(C, b, env);
    if (on === null) return null;
    const j = k - (b4 + r.sub.reduce((a, i) => a + e[i], 0)); // uint: отрицательное — не меньше
    return on && j >= 0 && j < master + slaves();
  }
  const boss = C.s6 === V6.bossbld;
  if (C.s6 !== F.vslot6 && !boss) return null; // нет в таблице — не разобран
  if (b.stage === STAGE_BUILD || b.stage === STAGE_FRAME) return stageBuild(b, k, g, () => builders() + (boss ? master : 0));
  if (b.stage !== STAGE_DONE) return false;
  if (boss && b.upgraded && k === BOSS_UPGRADED_LAYER) return true;
  if (doneFixed()) return true;
  if (!g[4] || k < b4 || k >= b4 + g[4]) return false;
  const on = vslot61(C, b, env);
  if (on === null) return null;
  if (!on) return false;
  const j = k - b4;
  if (b.type === T_GOLDSMITH) return j < master;
  if (!boss && (b.type === T_LAMAL || b.type === T_JAGUAR)) {
    const role = vslot52(C, b);
    if (role === null) return null;
    return j < inside(b, casteOf, role);
  }
  if (j < master + slaves()) return true;
  if (C.v44 === null) return null;
  return C.v44 !== 0; // vslot44 (+0xb8): пирамиды — 1
}

/** Фаза слоя (счётчик +3 и сдвиг «адрес >> 4»); в игре — кадров провинции и номер постройки ❓, в сверке — из памяти
 *  (`raw`: кадр = (счётчик + сдвиг) % кадров как есть, `hold` — слой в паузе +5 и не рисуется). */
export interface LayerPhase { counter: number; shift: number; raw?: boolean; hold?: boolean }
export type PhaseOf = (b: Building, bi: number, k: number) => LayerPhase;
export const portPhase = (frames: number): PhaseOf => b => ({ counter: frames, shift: b.index });

/** Включённость слоя: из кода (layerEnabled) или подстановка (сверка с эталоном). */
export type EnabledOf = (b: Building, bi: number, k: number) => boolean;

const PAUSE_LEN = 3, MODE_BYTE = 0, PAUSE_BYTE = 1; // число: lay84 — [+0 режим, +1 пауза после круга, +2, u16 +7 длина паузы]

/** Ветка +0x84 FUN_081b20f0 для слоя: режим (байт +0 ≠ 0 — cGD +0x40 сложение своей палитрой 0, иначе ключ палитрой
 *  племени) и пауза после круга (+1 ≠ 0: +5 := +7, слой не рисуется +7 кадров). Без +0x84 — ключ, паузы нет. */
export function layerMode(C: BldAnimClass, k: number): { add: boolean; pause: number } {
  const l = C.u84 ? C.lay84[k] : undefined;
  return { add: !!l?.[MODE_BYTE], pause: l?.[PAUSE_BYTE] ? l[PAUSE_LEN] : 0 };
}

/** FUN_081b20f0 по всем постройкам (проход 2). `lit` — видимость построек (+0x15, fog.ts); нет — все видны. В порте пауза
 *  слоя — замкнутая формула: цикл «кадров + пауза» по кадрам провинции, в паузе слой не рисуется ❓. */
export function paintBuildingAnims(f: Frame, res: Resources, bs: readonly Building[], view: Pt, win: Rect, enabled: EnabledOf, phase: PhaseOf, lit?: Uint8Array): void {
  for (const [bi, b] of bs.entries()) {
    if (lit && !lit[bi]) continue;
    const C = BLD_ANIM_CLASSES[b.type];
    if (!C) continue;
    const p = buildingImagePos(b);
    C.layers.forEach(([file, x, y], k) => {
      if (x === null || y === null || !res.has(file) || !enabled(b, bi, k)) return;
      const sp = res.sprite(file), n = sp.sprite.frames.length;
      if (!n) return;
      const ph = phase(b, bi, k), m = layerMode(C, k);
      if (ph.hold) return;
      let fi = (ph.counter + ph.shift) % n;
      if (!ph.raw && m.pause) { const t = (ph.counter + ph.shift) % (n + m.pause); if (t >= n) return; fi = t; }
      const fr = sp.sprite.frames[fi];
      if (!fr || !fr.width) return;
      // прямоугольник постройки − камера + место слоя + сдвиг маски (p − r) + окно
      const ox = win.x + p.x - view.x + x, oy = win.y + p.y - view.y + y;
      if (m.add) blit(f, fr, ox + fr.x, oy + fr.y, sp.pal[0], 'add', win);
      else blit(f, fr, ox + fr.x, oy + fr.y, sp.pal[b.tribe] ?? sp.pal[0], 'key', win);
    });
  }
}

/** Включённость по коду для провинции (null → не рисуется). Запас провинции считается один раз на кадр. */
export function codeEnabled(p: Province, params: Pick<Params, 'H_ARMOURER_WoodToCatapult'> = defaultParams()): EnabledOf {
  const casteOf = casteMap(p);
  let env: BldEnv | undefined;
  return (b, _bi, k) => layerEnabled(b, k, casteOf, env ??= { stock: provinceStock(p), woodPerItem: params.H_ARMOURER_WoodToCatapult }) === true;
}

/** FUN_081b20f0: счётчик слоя растёт (и слой рисуется) только если прямоугольник «место слоя + размер постройки» задевает
 *  окно: x + w > −1, y + h > −1, x < ширины, y < высоты окна (x, y — относительно окна). */
export function layerInWindow(b: Building, k: number, view: Pt, win: Rect): boolean {
  const l = BLD_ANIM_CLASSES[b.type]?.layers[k];
  if (!l || l[1] === null || l[2] === null) return false;
  const r = buildingRect(b), p = buildingImagePos(b);
  const x = p.x - view.x + l[1], y = p.y - view.y + l[2];
  return x + r.w > -1 && y + r.h > -1 && x < win.w && y < win.h;
}
