// Анимации построек (data/bldanims) — проход 2 построек (этап 25). Источник — код theocracy.real 📖, разбор —
// stages/25-animations/out/anim.md §3; сверка с памятью и кадрами эталона — out/scenarios.md.
//
//   FUN_081b20f0 (на каждую постройку провинции после прохода 1, ближний вид): постройка видна (+0x15) и нет врагов
//   (vslot43); по каждому слою k (+0x74[k], k < +0x78): включён ли — vtable +0x20 (cBuilding::vslot6 0x81b2f20 или
//   переопределение класса); кадр = (счётчик слоя +3 + (адрес постройки >> 4)) % кадров; место = прямоугольник постройки
//   (FUN_081b0a10) − камера + место слоя (+0xb, +0xf) + сдвиг маски (+0x85, +0x89) + окно + {x, y} кадра; ключ (+0x34),
//   палитра GetPalette(картинка, племя +0x3c). Счётчик +3 растёт после рисования, если прямоугольник «слой + размер
//   постройки» задевает окно и не открыта панель паузы; дойдя до числа кадров — 0.
//   Ветка +0x84 ≠ 0 (лодочная): у слоя пауза +5 (рисуется при +5 = 0), режим по +0/+2 — в порте ❓ (см. layerMode).
//
// Порт (решено без человека, out/assumptions.md ❓): у вида своего состояния нет, поэтому фаза — функция кадров провинции:
//   счётчик слоя = кадров провинции с входа (у оригинала — рисований слоя в окне с загрузки, зависит от камеры), а сдвиг
//   «адрес >> 4» (куча — не воспроизводится) заменён номером постройки (+0x17, Building.index). Сверка с эталоном
//   подставляет оба числа из памяти (anim-oracle.test.ts) — тогда кадр точный.

import type { Building, Man, Province } from '../../core/index.ts';
import { menOf } from '../../core/index.ts';
import { blit, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { buildingImagePos, buildingRect } from './buildings.ts';
import type { Pt, Rect } from './geometry.ts';
import { BLD_ANIM_CLASSES, MASTER_BY_RESOURCE, type BldAnimClass } from './anim-tables.gen.ts';

/** Функции слотов vtable (адреса — anim-tables.gen.ts BLD_ANIM_CLASSES). */
const F = {
  vslot6: '081b2f20', // cBuilding::vslot6 — общий; у 19 классов свой (казармы, школы, шахты, …) — не перенесён ❓
  noRes: '081be8f0', prodRes: '081bde60', mineRes: '081bd860', // +0x18: 7 (нет ресурса) / ресурс Prod / Mine
  casteNone: '081be600', casteMaster: '081be0e0', casteMine: '081bdd60', // +0x58: 0x2a / мастер / 0x14
  no44: '081be360', // +0xb8: 0 (у пирамид свой — ❓)
  role42: '081be2a0', roleSchool: '081bd2c0', // +0xd8: 0x2a / обучаемая каста школы
  s62no: '081be160', s62prod: '081bdeb0', s62mine: '081bd8a0', s62yes: ['081bcfc0', '081bd110', '082dc700'], // +0x100
} as const;
const NO_RES = 7; // число: cBuilding::vslot4 0x81be8f0 — 7 «ресурса нет» (сравнение в vslot6)
const NO_CASTE = 0x2a; // число: cBuilding::vslot20/vslot52 — 0x2a (каста, которой нет)
const MINE_CASTE = 0x14; // число: cMineBuilding::vslot20 0x81bdd60 — 0x14
const BUILDER = 25, SLAVE = 8; // число: касты в vslot6/vslot61 — строитель 0x19, раб 8
const STAGE_BUILD = 0, STAGE_FRAME = 1, STAGE_DONE = 2; // число: стадия +0xa8 — группы 0, 1 и 2…4
const T_GOLDSMITH = 4, T_JAGUAR = 8, T_LAMAL = 0xc; // число: vslot6 — ветки группы 4 по типу (vtable +0x14 = vslot3)
const SLOT_CASTE = 0xff; // число: cProdBuilding::vslot62 — assignedMen[vslot20 & 0xff]

/** Каста по номеру человека (+0xb3), для людей внутри постройки (Building.workers). */
export type CasteOf = (man: number) => number | undefined;
export function casteMap(p: Province): CasteOf {
  const m = new Map<number, number>();
  for (const x of p.men.flatMap(menOf) as Man[]) m.set(x.index, x.caste);
  return i => m.get(i);
}

const inside = (b: Building, casteOf: CasteOf, c: number): number => b.workers.reduce((n, i) => n + (casteOf(i) === c ? 1 : 0), 0);

/** vtable +0x18 (vslot4): ресурс постройки или 7; null — не известно. */
function vslot4(C: BldAnimClass): number | null {
  if (C.s4 === F.noRes) return NO_RES;
  return C.s4 === F.prodRes || C.s4 === F.mineRes ? C.resource : null;
}

/** vtable +0x100 (vslot62) — «работает»; null — класс не перенесён ❓. */
function vslot62(C: BldAnimClass, b: Building): boolean | null {
  if (C.s62 === F.s62no) return false;
  if ((F.s62yes as readonly string[]).includes(C.s62)) return true;
  if (C.s62 === F.s62prod || C.s62 === F.s62mine) {
    const c = C.s20 === F.casteMaster ? C.master : C.s20 === F.casteMine ? MINE_CASTE : C.s20 === F.casteNone ? NO_CASTE : null;
    if (c === null) return null;
    return (b.assignedMen[BUILDER] ?? 0) !== 0 || (b.assignedMen[c & SLOT_CASTE] ?? 0) !== 0;
  }
  return null;
}

/** cBuilding::vslot61 0x81b5b50: строится — назначены строители или рабы; иначе vslot62 (снос +0x? — в порте нет, 0 ❓). */
function vslot61(C: BldAnimClass, b: Building): boolean | null {
  if (b.underConstruction) return (b.assignedMen[BUILDER] ?? 0) !== 0 || (b.assignedMen[SLAVE] ?? 0) !== 0;
  return vslot62(C, b);
}

/** Слой k включён (vtable +0x20 cBuilding::vslot6 0x81b2f20); null — класс со своим vslot6 или не перенесённым
 *  виртуальным методом ❓ (в порте не рисуется). */
export function layerEnabled(b: Building, k: number, casteOf: CasteOf): boolean | null {
  const C = BLD_ANIM_CLASSES[b.type];
  if (!C) return false;
  if (C.s6 !== F.vslot6) return null;
  const g = C.groups, res = vslot4(C);
  const master = res === null ? null : res === NO_RES ? 0 : inside(b, casteOf, MASTER_BY_RESOURCE[res]);
  const builders = (): number => inside(b, casteOf, BUILDER) + inside(b, casteOf, SLAVE);
  if (b.stage === STAGE_FRAME) {
    if (g[1] && k >= g[0] && k < g[0] + g[1] && (k - g[0]) * 2 < builders()) return true; // число: vslot6 — (k − g0)·2 < строителей
  } else if (b.stage === STAGE_BUILD) {
    if (g[0] && k < g[0] && k * 2 < builders()) return true; // число: vslot6 — k·2 < строителей
  } else if (b.stage === STAGE_DONE) {
    const b2 = g[0] + g[1], b3 = b2 + g[2], b4 = b3 + g[3];
    if (g[2] && k >= b2 && k < b3) return true;
    if (g[3] && k >= b3 && k < b4) return true;
    if (g[4] && k >= b4 && k < b4 + g[4]) {
      const on = vslot61(C, b);
      if (on === null) return null;
      if (on) {
        const j = k - b4;
        if (b.type === T_GOLDSMITH) { if (master === null) return null; if (j < master) return true; }
        else if (b.type === T_LAMAL || b.type === T_JAGUAR) {
          const role = C.s52 === F.role42 ? NO_CASTE : C.s52 === F.roleSchool ? b.school?.educatedCaste ?? NO_CASTE : null;
          if (role === null) return null;
          if (j < inside(b, casteOf, role)) return true;
        } else {
          if (master === null) return null;
          if (j < master + inside(b, casteOf, BUILDER)) return true;
          if (C.s44 !== F.no44) return null; // vslot44 пирамид ❓
        }
      }
    }
  }
  return false;
}

/** Фаза слоя (счётчик +3 и сдвиг «адрес >> 4»); в игре — кадров провинции и номер постройки ❓, в сверке — из памяти. */
export interface LayerPhase { counter: number; shift: number }
export type PhaseOf = (b: Building, bi: number, k: number) => LayerPhase;
export const portPhase = (frames: number): PhaseOf => b => ({ counter: frames, shift: b.index });

/** Включённость слоя: из кода (layerEnabled) или подстановка (сверка с эталоном). */
export type EnabledOf = (b: Building, bi: number, k: number) => boolean;

/** FUN_081b20f0 по всем постройкам (проход 2). `lit` — видимость построек (+0x15, fog.ts); нет — все видны. */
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
      const ph = phase(b, bi, k), fi = (ph.counter + ph.shift) % n;
      const fr = sp.sprite.frames[fi];
      if (!fr || !fr.width) return;
      // прямоугольник постройки − камера + место слоя + сдвиг маски (p − r) + окно
      const ox = win.x + p.x - view.x + x, oy = win.y + p.y - view.y + y;
      blit(f, fr, ox + fr.x, oy + fr.y, sp.pal[b.tribe] ?? sp.pal[0], 'key', win);
    });
  }
}

/** Включённость по коду для провинции (null → не рисуется). */
export function codeEnabled(p: Province): EnabledOf {
  const casteOf = casteMap(p);
  return (b, _bi, k) => layerEnabled(b, k, casteOf) === true;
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
