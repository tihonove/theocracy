// Люди провинции (ближний вид). Источник — код theocracy.real 📖, места ✅ (кадры провинции, tests/province-view.test.ts).
//
// Обход (FUN_08148720, «--paintpeople» в cProvince::Paint 0x81d93b0): матрица людей cManMatrix (cMap+0x40098, клетка
// MAN_W×MAN_H, в клетке — номер одного человека) обходится строками сверху вниз, клетками слева направо: от клетки под левым
// верхним углом окна (строка −2, клетка −1) до клетки под правым нижним с запасом 3·MAN_H вниз (высокие спрайты стоящих
// ниже окна); клетки целиком за краем окна не отбрасываются — идущий, чья клетка за краем, сдвигом попадает в окно; для
// каждой клетки с человеком — cMan::Paint 0x8099c00 с центром клетки (manCells). Человек в матрице — клетка (Man.x, Man.y) (+0xeb/+0xed); в постройке (Man.building ≠ 0, +0xe9) — не на
// карте (так строит матрицу ❓ — проверено кадрами: люди в постройках не видны); призрак (doing = 10) — не рисуется.
//
// cMan::Paint 0x8099c00 (ближний вид, видимый человек, FUN_08099a30 = 0): точка рисования = центр клетки + сдвиг идущего
// FUN_080997e0 (core walkShift; ✅ спрайт — запись эталона stages/18-feedback/out/original.md, 313 кадров; выделение, знак
// и предмет — 📖 та же точка local_4c/local_48); от неё:
//   1. выделение — data/8/select.raw (cGD +0x30 PutBitmapAMask_I, ключ 0) в (центр − (12, 24)); у Dragonkiller —
//      selectdragonkiller.raw в (центр − (20, 6)). Признак выделения оригинал хранит в объекте человека (+0xf8 бит 7); в порте —
//      в состоянии оболочки (ShellState.prov.selectedMen → PeopleOptions.selected). Член отряда (каста не командирская,
//      IS_LEADER_CASTE[+0xb3] = 0; командир +0xc есть и выделен — его +0xf8 бит 7), свой (+0xb2 = племя игрока), живой
//      (+0x60 > 0, действие ≠ 2, ≠ 10) — тот же рисунок с тем же сдвигом, но cGD +0x20 PutBitmapAlfa_I ((экран + рисунок) >> 1,
//      ключ 0): «тусклый кружок» (этап 69, замечание 37; ветка 0x8099c00…0x809a177 📖, кадры эталона — stages/69-hotkeys/out/
//      research-circles.md). Эта ветка — вместо своей: член с выделенным командиром свой кружок не рисует. В дальнем виде
//      (FUN_0809b6e0) ветки отряда нет — только свой цвет выделенного;
//   2. знак верховного жреца (vslot 0x8c = cMan_JudasPriest*+0x210) — data/8/gl<сфера>.sp1 в (центр − (0, 20)),
//      кадр — общий счётчик кадров экрана 0x84c76e6 (настоящее время, Д-39), режим Add (vslot 0x40); только вне леса
//      (+0xe8 == 0, видимость ≠ 2) — в лесу один флажок (этап 74, п. 4);
//   3. сам человек (cMan::vslot46 0x809b340): картинка набора касты PTR_DAT_084c9ee0[каста +0xb3] → вариант +0xb1
//      (чем нагружен) → действие +0x11c (Man.doing; 0 стоит, 1 идёт, 2 умирает…) — .spn и .idx (CASTE_ANIMS);
//      кадр = idx[шаг +0x120]·8 + направление +0xf7 (FUN_08099990); палитра — племя +0xb2 (не больше 7);
//      сдвиг идущего между клетками (FUN_080997e0) — от шага +0x120/+0x121/+0x168 (поза: step, endFrame, stepAcc);
//      Человек под заклинанием (+0x1b0 ≠ 0) — вместо 3 рисует заклинание: vslot14 (в лесу vslot13) — сам человек и кадр
//      заклинания поверх (этап 71, PeopleOptions.spell / ManSpellLook; что именно — app/magic-view.ts manSpellLook);
//   4. магический предмет (+0xd8 ≠ 0) — data/8/jel.raw в (центр − (5, 45)), ключ 0.
// Предмет на земле (cMitemObj, каста 5, «племя» 9) — тоже cMan, но его vslot46/47 свои (cMitemObj::vslot46 0x8242240 /
//   vslot47 0x8242620 📖, замечание 39): не анимация касты (magicitem_stand.spn — фигурка человека в белом, у оригинала она
//   только загружается), а подставка data/8/mipic.sp0, кадр 0, палитра mipic.raw (cGD +0x34 ключ; скрытый — +0x3c Alfa), и
//   поверх — сам предмет data/8/mitem.sp0, кадр (+0x210 mod 20), палитра mitem.raw, сложением (cGD +0x40) — в точке рисования
//   (центр клетки + сдвиг), со смещением кадра. +0x210 — счётчик кадров предмета (cMitemObj::vslot53: +1, после 19 — 0).
// Видимость (этап 33, замечания 9 и 10; cMan::Paint 0x8099c00, uVar3 = Man_IsVisibleToPlayer, fog.ts manSight): 2 — человек
//   не рисуется вовсе (и знак, и предмет); 0 — картинка vslot46 (cGD +0x34, ключ); 1 — vslot47 (cGD +0x3c, Alfa:
//   (экран + источник) >> 1). Человек в лесу (+0xe8 — клетка карты под ним == 3, cProvince::Appear) рисуется не своей
//   анимацией, а флажком: data/mananim/flag.spn (командирские касты IS_LEADER_CASTE — flag_c.spn), палитра племени,
//   кадр — у умирающего (doing 2) шаг +0x120 + 6, иначе ((адрес объекта >> 4) + DAT_084c76e4) % 6; DAT_084c76e4 — счётчик
//   кадров провинции по модулю 6 (cProvince::Do, конец такта); адреса объекта у порта нет — фаза по номеру человека ❓.
//   ✅ кадр эталона f-near2 (stages/33-feedback-3/out/feedback-a.md): свои в леске — флажки племени с рамками выделения.
// Шаг анимации +0x120, длина +0x121 и прогресс шага +0x168 — состояние времени выполнения (в сохранении нет): в порте их
// даёт поза снаружи (по умолчанию шаг 0 и без сдвига, ❓ assumptions.md); тесты кадров ищут шаг перебором (Д-39).

import { IS_LEADER_CASTE, menOf, walkShift, type Man, type Province } from '../../core/index.ts';
import { blit, intersect, palette565, type BlitMode, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { cellCenter, FAR, MAN_H, MAN_W, type Pt, type Rect } from './geometry.ts';
import { CASTE_ANIMS } from './tables.gen.ts';

export const SELECT_RAW = 'data/8/select.raw';
export const SELECT_DK_RAW = 'data/8/selectdragonkiller.raw';
export const ITEM_RAW = 'data/8/jel.raw';
/** Знаки сфер верховных жрецов (cMan.c 0x85a22c0 + сфера·0x5c): Sun, Moon, Stars, Nature, Soul. */
export const SPHERE_GLYPHS = ['data/8/glsun.sp1', 'data/8/glmoon.sp1', 'data/8/glstar.sp1', 'data/8/glnature.sp1', 'data/8/glsoul.sp1'];
/** Палитра экрана — у спрайтов без своей палитры (SPR1), этап 2 refs.md ✅. */
export const SCREEN_PALETTE = 'data/8/pointer.raw';
/** Флажок человека в лесу (cMan.c: статическая инициализация 0x85a2560 / 0x85a2500 — командирские касты). */
export const FLAG_SPN = 'data/mananim/flag.spn';
export const FLAG_C_SPN = 'data/mananim/flag_c.spn';
const FLAG_FRAMES = 6; // число: cMan::Paint — кадр флажка % 6, у умирающего шаг + 6
const DOING_DYING = 2; // число: cMan.doing 2 — умирает (cMan::Paint: кадр флажка = шаг + 6)
const SIGHT_NONE = 2, SIGHT_HIDDEN = 1; // число: Man_IsVisibleToPlayer 0x8099a30 — 2 не виден, 1 «скрыт» (fog.ts manSight)

const DOING_GHOST = 10; // число: cMan.doing призрака (cMan::Paint: return)
const DIRS = 8; // число: направлений в наборе кадров (FUN_08099990: ·8)
const MAX_TRIBE_PAL = 7; // число: палитра племени — не больше 7 (cMan::vslot46)
const CASTE_DRAGONKILLER = 40; // число: каста '(' = 0x28 (cMan::Paint 0x8099c00)
const SELECT_OFF: Pt = { x: 12, y: 24 }; // число: cMan::Paint — select.raw в центр − (0xc, 0x18)
const SELECT_DK_OFF: Pt = { x: 20, y: 6 }; // число: cMan::Paint — selectdragonkiller.raw в центр − (0x14, 6)
const GLYPH_DY = 20; // число: cMan::Paint — знак жреца в центр − (0, 0x14)
const ITEM_OFF: Pt = { x: 5, y: 45 }; // число: cMan::Paint — jel.raw в центр − (5, 0x2d)
const EXTRA_ROWS = 3; // число: FUN_08148720 — запас обхода вниз 3·MAN_H
const FIRST_ROW = 2, FIRST_COL = 1; // число: FUN_08148720 — обход от строки −2 и клетки −1 угловой клетки окна
const FAR_SHIFT_DIV = 5; // число: FUN_0809b6e0 — сдвиг идущего дальнего вида: /5 (idiv)
/** Предмет на земле (cMitemObj): подставка и предмет со своими палитрами (FUN_08243150 — статическая инициализация cMitemObj.c). */
export const MITEM_FILES = { base: 'data/8/mipic.sp0', basePal: 'data/8/mipic.raw', item: 'data/8/mitem.sp0', itemPal: 'data/8/mitem.raw' } as const;
const CASTE_MITEM = 5; // число: каста cMitemObj
const MITEM_FRAMES = 20; // число: cMitemObj::vslot46 — кадр mitem.sp0 = +0x210 % 0x14
const PRIEST_CASTES = new Set([0, 21, 22, 23, 24]); // число: JudasPriest…JudasPriest5 — vslot33 = isHighPriest (+0x210)

/** Анимация человека: .spn и .idx для касты, варианта, действия (действия нет — стоит ❓). */
export function manAnim(m: Pick<Man, 'caste' | 'unkB1' | 'doing'>): { spn: string; idx: string } | null {
  const vs = CASTE_ANIMS[m.caste];
  if (!vs || !vs.length) return null;
  const v = vs[m.unkB1] ?? vs[0];
  const spn = v[m.doing] ?? v[0];
  return spn ? { spn, idx: spn.replace(/\.spn$/, '.idx') } : null;
}

/** Люди на карте провинции: все списки племён (отряды и одиночки), кроме тех, кто в постройке. */
export function menOnMap(p: Province): Man[] {
  return p.men.flatMap(menOf).filter(m => m.building === 0);
}

export function peopleFiles(p: Province): string[] {
  const s = new Set<string>([SELECT_RAW, SELECT_DK_RAW, ITEM_RAW, SCREEN_PALETTE, FLAG_SPN, FLAG_C_SPN, ...SPHERE_GLYPHS]);
  for (const m of menOnMap(p)) {
    if (m.caste === CASTE_MITEM) { for (const f of Object.values(MITEM_FILES)) s.add(f); continue; }
    const a = manAnim(m); if (a) { s.add(a.spn); s.add(a.idx); }
  }
  return [...s];
}

/** Матрица людей: клетка (x, y) → человек; в клетке один человек (последний из списков ❓ — совпадений в образцах нет).
 *  Призрака в матрице нет (Man_Vaporize 0x80989c0 снимает с карты, клетку x/y он хранит — ✅ c2: «мёртвые при появлении»
 *  №286/287 в клетках Comm1; этап 26). */
export function manMatrix(men: readonly Man[]): Map<number, Man> {
  const mm = new Map<number, Man>();
  for (const m of men) if (m.doing !== DOING_GHOST) mm.set(key(m.x, m.y), m);
  return mm;
}
const key = (x: number, y: number) => y * 0x10000 + x; // число: ключ клетки (x < 65536)

/** Центр людской клетки человека в мире. */
export const manCenter = (m: Pick<Man, 'x' | 'y'>): Pt => cellCenter(m.x, m.y, MAN_W, MAN_H);

/** Номер кадра .spn: idx[шаг]·8 + направление (FUN_08099990). */
export function manFrame(res: Resources, m: Man, step = 0, dir = m.dir): number | null {
  const a = manAnim(m);
  if (!a || !res.has(a.idx)) return null;
  const fr = res.idx(a.idx).frames;
  if (!fr.length) return null;
  return fr[((step % fr.length) + fr.length) % fr.length].frame * DIRS + (dir & (DIRS - 1));
}

/** Поза человека: шаг анимации +0x120, направление +0xf7; у идущего — длина анимации +0x121 и накопитель шага +0x168
 *  (для сдвига FUN_080997e0; нет endFrame — сдвига нет). */
export interface ManPose {
  step: number; dir: number; endFrame?: number; stepAcc?: number;
  /** Невидимость: hideTime +0xe0, revealTime +0xe4 (живое состояние боя); нет — как ставит Appear (fog.ts appearHide). */
  hide?: { hideTime: number; revealTime: number };
}

export interface PeopleOptions {
  /** Поза каждого человека: шаг анимации +0x120 (нет — 0) и направление +0xf7 (нет — из сохранения); у идущего — поля
   *  шага для сдвига между клетками. Стоящие люди оригинала по настоящему времени листают кадры и поворачиваются (Д-39) —
   *  тесты кадров подбирают позу. Живое состояние шага даёт приложение (модули боя и экономики). */
  pose?: (m: Man) => ManPose | undefined;
  /** Выделенные люди (по Man.index): в оригинале — бит 7 cMan+0xf8. */
  selected?: ReadonlySet<number>;
  /** Племя игрока (выделение рисуется только у своих, cMan::Paint). */
  playerTribe?: number;
  /** Командир члена отряда (+0xc): у кого командир выделен — тусклый кружок (этап 69). Нет — paintPeople берёт из отрядов
   *  провинции (squadLeaders). */
  leaderOf?: (m: Man) => Man | undefined;
  /** Рисовать только внутри этого прямоугольника (обход — по окну): для быстрой перерисовки части кадра. */
  clip?: Rect;
  /** Видит ли игрок человека — Man_IsVisibleToPlayer (fog.ts manSight): 0, 1 (полупрозрачно), 2 (не рисуется, не
   *  выбирается). Нет — 0 (всё видно). Даёт экран провинции (screen.ts) по туману. */
  sight?: (m: Man) => number;
  /** Человек в лесу (+0xe8) — рисуется флажком. Нет — не в лесу. */
  forest?: (m: Man) => boolean;
  /** Счётчик кадров провинции (для кадра флажка: DAT_084c76e4). */
  tick?: number;
  /** Человек под заклинанием (cMan +0x1b0 ≠ 0) — как его рисует заклинание (этап 71). Нет — своим рисованием. Даёт
   *  приложение (app/magic-view.ts manSpellLooks): вид правил не знает. */
  spell?: (m: Man) => ManSpellLook | undefined;
}

/**
 * Человек под заклинанием (этап 71, эффект на людях): cMan::Paint 0x8099c00 при +0x1b0 ≠ 0 (видимость 0 или 1) вместо своего
 * рисования зовёт заклинание — ближний вид vslot14 (+0x40), в лесу vslot13 (+0x3c); те возвращают 1 — своё рисование человека
 * пропускается. Выделение, знак жреца и предмет — как всегда (до и после) 📖.
 */
export interface ManSpellLook {
  /** Режим картинки самого человека (vslot14: cGD +0x34 — ключ, и у «скрытого» тоже; null — не рисуется). */
  man: BlitMode | null;
  /** Режим флажка в лесу (vslot13: cGD +0x3c — Alfa); кадр флажка — счётчик DAT_084c76e4 без сдвига по адресу. */
  flag: BlitMode | null;
  /** Палитра племени картинки (Soul5 — племя жреца). Нет — своё. */
  tribe?: number;
  /** Кадр анимации заклинания поверх человека. */
  fx?: ManSpellFx;
}
/** Кадр .sp0 заклинания в точке человека + (dx, dy), палитра `pal` (.raw), умноженная на `scale` (FUN_08157fd0; нет — как есть). */
export interface ManSpellFx { file: string; frame: number; dx: number; dy: number; pal?: string; mode: BlitMode; scale?: number }

/** FUN_08157fd0 0x8157fd0: палитра · k, каждый канал ROUND (x87 — к чётному) и не больше 0xff 📖. */
export function scalePalette(rgb: Uint8Array, k: number): Uint8Array {
  const out = new Uint8Array(rgb.length);
  for (let i = 0; i < rgb.length; i++) out[i] = Math.min(0xff, roundEven(k * rgb[i])); // число: 0xff — потолок канала
  return out;
}
/** Округление к ближайшему, половина — к чётному (FISTP в режиме по умолчанию). */
export function roundEven(v: number): number {
  const r = Math.round(v);
  return Math.abs(v % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r; // число: половина; чётность
}

function paintSpellFx(f: Frame, res: Resources, fx: ManSpellFx, c: Pt, win: Rect): void {
  if (!res.has(fx.file)) return;
  const s = res.sprite(fx.file), fr = s.sprite.frames[fx.frame];
  if (!fr) return;
  let pal = s.pal[0] ?? (res.has(SCREEN_PALETTE) ? res.image(SCREEN_PALETTE).pal : undefined);
  if (fx.pal && res.has(fx.pal)) { const img = res.image(fx.pal); pal = fx.scale === undefined ? img.pal : palette565(scalePalette(img.img.palette, fx.scale)); }
  if (pal) blit(f, fr, c.x + fx.dx + fr.x, c.y + fx.dy + fr.y, pal, fx.mode, win);
}

/** Сдвиг идущего между клетками (FUN_080997e0, core walkShift) по позе; без полей шага — (0, 0). */
export function manShift(m: Man, pose: ManPose | undefined): Pt {
  if (!pose || pose.endFrame === undefined) return { x: 0, y: 0 };
  return walkShift({ doing: m.doing, dir: pose.dir }, { frame: pose.step, endFrame: pose.endFrame, stepAcc: pose.stepAcc ?? 0 });
}

/** Кружок выделения под человеком (cMan::Paint 0x8099c00): 'own' — выделен сам (cGD +0x30, ключ), 'squad' — член отряда
 *  выделенного командира (cGD +0x20, полупрозрачно), null — нет. Обе ветки — только свой и живой (+0x60 > 0, действие ≠ 2, ≠ 10). */
export function selectRing(m: Man, o: Pick<PeopleOptions, 'selected' | 'playerTribe' | 'leaderOf'>): 'own' | 'squad' | null {
  if (!o.selected || m.tribe !== (o.playerTribe ?? m.tribe)) return null;
  if (!(m.cur[0] > 0) || m.doing === DOING_DYING || m.doing === DOING_GHOST) return null;
  if (!IS_LEADER_CASTE[m.casteField]) { // ветка отряда: IS_LEADER_CASTE[+0xb3] = 0, командир +0xc выделен
    const l = o.leaderOf?.(m);
    if (l && o.selected.has(l.index)) return 'squad';
  }
  return o.selected.has(m.index) ? 'own' : null;
}

/** Командир каждого члена отряда (+0xc): отряды списков всех племён провинции. */
export function squadLeaders(p: Province): (m: Man) => Man | undefined {
  const lead = new Map<Man, Man>();
  for (const l of p.men) for (const g of l.groups) for (const x of g.members) lead.set(x, g.leader);
  return m => lead.get(m);
}

/** Нарисовать одного человека: центр клетки на экране — `cell` (cMan::Paint 0x8099c00: точка = центр + сдвиг идущего). */
export function paintMan(f: Frame, res: Resources, m: Man, cell: Pt, win: Rect, o: PeopleOptions = {}): void {
  if (m.doing === DOING_GHOST) return;
  const sight = o.sight?.(m) ?? 0;
  if (sight >= SIGHT_NONE) return; // cMan::Paint: uVar3 = 2 — ничего (выделение — только у своих, они всегда видны)
  const look = o.spell?.(m); // этап 71: +0x1b0 — рисует заклинание (vslot13/14)
  const own: BlitMode = sight === SIGHT_HIDDEN ? 'alfa' : 'key'; // vslot47 (cGD +0x3c) / vslot46 (+0x34)
  const pal = (s: { pal: Uint16Array[] }) => s.pal[Math.min(look?.tribe ?? m.tribe, MAX_TRIBE_PAL)] ?? s.pal[0];
  const pose = o.pose?.(m), sh = manShift(m, pose), c = { x: cell.x + sh.x, y: cell.y + sh.y };
  const ring = selectRing(m, o);
  if (ring) {
    const dk = m.casteField === CASTE_DRAGONKILLER, file = dk ? SELECT_DK_RAW : SELECT_RAW, off = dk ? SELECT_DK_OFF : SELECT_OFF;
    if (res.has(file)) { const img = res.image(file); blit(f, img, c.x - off.x, c.y - off.y, img.pal, ring === 'squad' ? 'alfa' : 'key', win); }
  }
  const inForest = o.forest?.(m) ?? false;
  // знак — только вне леса: cMan::Paint 0x809a687 `cmpb $0, +0xe8; je 0x809aa66` — знак (vslot 0x8c 0x809aa77, рисование
  // 0x809ad33) стоит в ветке +0xe8 == 0; ветка леса (0x809a694…) рисует флажок и уходит к предмету 0x809b0db 📖 (этап 74)
  if (!inForest && PRIEST_CASTES.has(m.caste) && m.isHighPriest && res.has(SPHERE_GLYPHS[m.sphere] ?? '')) {
    const g = res.sprite(SPHERE_GLYPHS[m.sphere]), fr = g.sprite.frames[0];
    blit(f, fr, c.x + fr.x, c.y - GLYPH_DY + fr.y, g.pal[0] ?? res.image(SCREEN_PALETTE).pal, 'add', win); // палитра — своя у .sp1 ✅ кадр v1-hp/hp этапа 16 (палитрой экрана — 3 из 1209 пикс.)
  }
  if (m.caste === CASTE_MITEM) {
    // свои vslot46/47 у cMitemObj (0x8242240 / 0x8242620): cMan::Paint зовёт их и в лесу (+0xe8 ≠ 0, стр. «+0xc0/+0xc4» с
    // картинкой флажка и его кадром в параметрах 3–4) — предмет их не читает, рисует подставку и предмет в той же точке 📖
    // ✅ кадр эталона items-save02 (предмет в лесной клетке — предмет, не флажок). Заклинание на предмет не накладывается.
    paintMitem(f, res, m, c, own, win);
  } else if (inForest) { // +0xe8: флажок вместо человека (cMan::Paint, ветка unk_e8 ≠ 0)
    const file = IS_LEADER_CASTE[m.caste] ? FLAG_C_SPN : FLAG_SPN;
    // под заклинанием кадр — DAT_084c76e4 как есть (cMan::Paint передаёт его в vslot13 без (адрес >> 4))
    const k = m.doing === DOING_DYING ? (pose?.step ?? 0) + FLAG_FRAMES : ((look ? 0 : m.index) + (o.tick ?? 0)) % FLAG_FRAMES;
    const mode = look ? look.flag : own;
    if (mode && res.has(file)) {
      const s = res.sprite(file), fr = s.sprite.frames[k];
      if (fr) blit(f, fr, c.x + fr.x, c.y + fr.y, pal(s), mode, win);
    }
  } else {
    const a = manAnim(m), k = manFrame(res, m, pose?.step ?? 0, pose?.dir ?? m.dir), mode = look ? look.man : own;
    if (mode && a && k !== null && res.has(a.spn)) {
      const s = res.sprite(a.spn), fr = s.sprite.frames[k];
      if (fr) blit(f, fr, c.x + fr.x, c.y + fr.y, pal(s), mode, win);
    }
  }
  if (look?.fx) paintSpellFx(f, res, look.fx, c, win); // FUN_0825fe20 и др.: кадр заклинания в точке человека + (2, −10)
  if (m.items.length && res.has(ITEM_RAW)) { const img = res.image(ITEM_RAW); blit(f, img, c.x - ITEM_OFF.x, c.y - ITEM_OFF.y, img.pal, 'key', win); }
}

/** Предмет на земле — cMitemObj::vslot46 / vslot47 (см. шапку): подставка mipic.sp0 кадр 0 (ключ; скрытый — Alfa), затем
 *  предмет mitem.sp0 кадр (+0x210 mod 20) сложением; точка `c` — центр клетки со сдвигом, кадры — со своим смещением. */
function paintMitem(f: Frame, res: Resources, m: Man, c: Pt, mode: 'key' | 'alfa', win: Rect): void {
  const F = MITEM_FILES;
  if (res.has(F.base) && res.has(F.basePal)) {
    const fr = res.sprite(F.base).sprite.frames[0];
    if (fr) blit(f, fr, c.x + fr.x, c.y + fr.y, res.image(F.basePal).pal, mode, win);
  }
  if (res.has(F.item) && res.has(F.itemPal)) {
    const fr = res.sprite(F.item).sprite.frames[((m.mitem?.unk ?? 0) >>> 0) % MITEM_FRAMES];
    if (fr) blit(f, fr, c.x + fr.x, c.y + fr.y, res.image(F.itemPal).pal, 'add', win);
  }
}

/** Клетка матрицы людей под точкой мира, как её находит FUN_08148720: полуклетки по x и y (деление на MAN_W/2, MAN_H/2),
 *  затем выбор по диагонали ромба (сравнение MAN_H·остаток x с MAN_W·остаток y). */
export function manCornerCell(px: number, py: number): Pt {
  const hw = MAN_W >> 1, hh = MAN_H >> 1;
  const a = px + hw, b = py + hh, q = Math.floor(a / hw), r = Math.floor(b / hh), mx = a - q * hw, my = b - r * hh;
  const lo = MAN_H * mx < MAN_W * my, hi = MAN_H * (hw - mx) < MAN_W * my;
  let x = Math.floor(q / 2), y = r; // число: две полуклетки на клетку
  if (!(q & 1)) { if ((r & 1) ? hi : lo) y++; }
  else if (!(r & 1)) { if (hi) { x++; y++; } }
  else if (lo) y++;
  else x++;
  return { x, y };
}

/** FUN_08148720: клетки матрицы людей окна в порядке обхода (строки сверху вниз, клетки слева направо) и центр каждой на
 *  экране. Границы — клетки под углами окна (левый верхний: строка −2, клетка −1; правый нижний — с запасом 3·MAN_H
 *  вниз), клетки за краем окна не отбрасываются (сверено с дословным переводом обхода — tests/province-walk.test.ts). */
export function manCells(view: Pt, win: Rect, visit: (x: number, y: number, c: Pt) => void): void {
  const tl = manCornerCell(view.x, view.y), br = manCornerCell(view.x + win.w - 1, view.y + win.h - 1 + EXTRA_ROWS * MAN_H);
  for (let y = tl.y - FIRST_ROW; y <= br.y; y++) {
    for (let x = tl.x - FIRST_COL; x <= br.x; x++) {
      const c = cellCenter(x, y, MAN_W, MAN_H);
      visit(x, y, { x: win.x + c.x - view.x, y: win.y + c.y - view.y });
    }
  }
}

/** FUN_08148720: обход матрицы людей окна и cMan::Paint каждого. */
export function paintPeople(f: Frame, res: Resources, p: Province, view: Pt, win: Rect, o: PeopleOptions = {}): void {
  const mm = manMatrix(menOnMap(p));
  const clip = o.clip ? intersect(win, o.clip) : win;
  const po = o.selected?.size && !o.leaderOf ? { ...o, leaderOf: squadLeaders(p) } : o;
  manCells(view, win, (x, y, c) => {
    const m = mm.get(key(x, y));
    if (m) paintMan(f, res, m, c, clip, po);
  });
}

/** Где на экране каждый человек окна: точка рисования — центр клетки + сдвиг идущего по позе `o.pose` (для попадания —
 *  рамка FUN_080991d0 тоже от сдвинутой точки 📖; для тестов). */
export function peopleOnScreen(p: Province, view: Pt, win: Rect, o: PeopleOptions = {}): { man: Man; c: Pt }[] {
  const out: { man: Man; c: Pt }[] = [];
  const mm = manMatrix(menOnMap(p));
  manCells(view, win, (x, y, c) => {
    const m = mm.get(key(x, y));
    if (!m || m.doing === DOING_GHOST) return;
    const sh = manShift(m, o.pose?.(m));
    out.push({ man: m, c: { x: c.x + sh.x, y: c.y + sh.y } });
  });
  return out;
}

// ---------------------------------------------------------------- дальний вид
// FUN_08148d00 (вид 1): обход не матрицы, а списков людей провинции по племенам 0…10 (+0x40b98 + племя·0x30): отряд —
// сначала члены, потом командир; затем одиночки (+0x40bb0). Каждый — FUN_0809b6e0: квадрат 2×2 цвета племени
// (таблица 0x85a1fd8, выделенный свой — 0x85a1fc0; племя ≥ 8 — 0x85a1fd5) в (mx·6 − (my нечётная ? 3 : 0) + 2,
// 2·my − 2) − камера + окно, вокруг — кольцо 12 пикселей (рамка квадрата 4×4): серое 0x646464, с предметом
// (+0xd8 ≠ 0) — 0xc8c8c8. Цвета — статическая инициализация cMan.c (0x85a1fc0… = 0x3b, 0x6b, 0xeb, …).
/** RGB невыделенных людей по племени 0…7 (0x85a1fd8) и чужих ≥ 8 (0x85a1fd5). */
export const FAR_COLORS = [
  [0x00, 0x1f, 0x6f], [0x4b, 0x17, 0x53], [0x5b, 0x3b, 0x00], [0x1b, 0x3b, 0x07], // число: таблица 0x85a1fd8 (cMan.c)
  [0x4b, 0x00, 0x00], [0x13, 0x3f, 0x43], [0x00, 0x00, 0x00], [0x3b, 0x3b, 0x3b], // число: то же
];
export const FAR_COLOR_OTHER = [0x97, 0x97, 0x97]; // число: 0x85a1fd5 — племя ≥ 8
/** RGB выделенных своих (0x85a1fc0). */
export const FAR_COLORS_SELECTED = [
  [0x3b, 0x6b, 0xeb], [0x8b, 0x17, 0x9f], [0xd3, 0xa3, 0x00], [0x57, 0xab, 0x17], // число: таблица 0x85a1fc0 (cMan.c)
  [0xbb, 0x00, 0x00], [0x6f, 0xaf, 0xa3], [0x4f, 0x4f, 0x4f], [0x97, 0x97, 0x97], // число: то же (последняя — 0x85a1fd5)
];
const RING_PLAIN = [0x64, 0x64, 0x64]; // число: FUN_0809b6e0 — кольцо 0x646464
const RING_ITEM = [0xc8, 0xc8, 0xc8]; // число: FUN_0809b6e0 — кольцо 0xc8c8c8 (есть предмет)
const FAR_DX = 2, FAR_DY = 2; // число: FUN_08148d00 — сдвиг точки (+2, −2)
const MAX_TRIBE_COLOR = 7; // число: FUN_0809b6e0 — племя < 8 — своя таблица

const rgb = (c: readonly number[]) => ((c[0] >> 3) << 11) | ((c[1] >> 2) << 5) | (c[2] >> 3); // число: RGB → 565

/** Люди дальнего вида в порядке FUN_08148d00. */
export function menFarOrder(p: Province): Man[] {
  const out: Man[] = [];
  for (const l of p.men) {
    for (const g of l.groups) out.push(...g.members, g.leader);
    out.push(...l.singles);
  }
  return out.filter(m => m.doing !== DOING_GHOST && m.building === 0);
}

export function paintPeopleFar(f: Frame, p: Province, view: Pt, win: Rect, o: PeopleOptions = {}): void {
  const put = (x: number, y: number, c: number) => {
    if (x >= win.x && y >= win.y && x < win.x + win.w && y < win.y + win.h && x < f.width && y < f.height && x >= 0 && y >= 0) f.px[y * f.width + x] = c;
  };
  for (const m of menFarOrder(p)) {
    if ((o.sight?.(m) ?? 0) >= SIGHT_NONE) continue; // FUN_0809b6e0: Man_IsVisibleToPlayer > 1 — не рисуется
    const sh = manShift(m, o.pose?.(m)); // FUN_0809b6e0: сдвиг идущего FUN_080997e0 / 5 (к нулю) 📖
    const x = win.x + m.x * FAR.mw - (m.y & 1 ? FAR.mw >> 1 : 0) - view.x + FAR_DX + ((sh.x / FAR_SHIFT_DIV) | 0);
    const y = win.y + (FAR.mh >> 1) * m.y - view.y - FAR_DY + ((sh.y / FAR_SHIFT_DIV) | 0);
    const sel = o.selected?.has(m.index) && m.tribe === o.playerTribe && m.cur[0] > 0;
    const col = m.tribe > MAX_TRIBE_COLOR ? FAR_COLOR_OTHER : (sel ? FAR_COLORS_SELECTED : FAR_COLORS)[m.tribe];
    const c = rgb(col);
    put(x, y, c); put(x + 1, y, c); put(x, y + 1, c); put(x + 1, y + 1, c);
    const r = rgb(m.items.length ? RING_ITEM : RING_PLAIN);
    for (const [dx, dy] of RING) put(x + dx, y + dy, r);
  }
}
const RING: readonly (readonly [number, number])[] = [
  [-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [2, 0], [-1, 1], [2, 1], [-1, 2], [0, 2], [1, 2], [2, 2], // число: кольцо FUN_0809b6e0 — 12 пикселей вокруг 2×2
];
