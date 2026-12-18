// Заклинания на кадре провинции (этап 9): живое состояние магии (Province.magic — объекты cSpell, в ufoList боя — их номера)
// → спрайты, которые рисует вид провинции (view/province/missiles.ts; вид правил не знает).
//   Что рисуется: кадр .sp0 анимации класса (SpellClass.sprite, data/spell/<имя>.sp0; палитра — data/spell/<имя>.raw 1×1,
//     у light и stars2po её нет ❓ — палитра экрана) в точке posX/posY (+0x3b1) объекта, номер кадра — frame (+0x3d0) по
//     модулю числа кадров. Рисование cSpell (vslot3/vslot9 классов) не разобрано (mechanics.md §1.2: «на симуляцию не
//     влияют») — точка и номер кадра — ❓ out/assumptions.md этапа 9; режим вывода — по классу (spellBlit, ниже);
//   заклинание в фазе 0 (жрец ещё колдует) не рисуется 📖: cSpell::vslot3 0x8158790 в фазе 0 рисует только искры StartConc
//     (в Prophecy их нет), жрец — doing 7 слоем людей; память эталона = порту (tests/anim-priest.test.ts этапа 25,
//     stages/25-animations/out/anim-ufo.md §3); без анимации (Moon5, Soul5, ChPriest) — ничего.
// Снаряды — как у этапа 8 (combat-view.ts missileSprite), порядок — ufoList (снаряды и заклинания в одном списке).

import { menOf, type Man, type Params, type Province } from '../core/index.ts';
import { isDragonUfo, isLightningUfo, isSpellUfo } from '../combat/index.ts';
import { dragonSprite } from './dragon-view.ts';
import { lightningSprite } from './lightning-view.ts';
import { puntSprites } from './punt-view.ts';
import { wallSprites } from './wall-view.ts';
import { PHASE, SPELL_CLASSES, cellPix, spriteFrames, type ActiveSpell, type SpellClasses } from '../magic/index.ts';
import { animUfoSprites, type FogEye, type ManSpellFx, type ManSpellLook, type MissileSprite } from '../view/province/index.ts';
import type { BlitMode } from '../view/index.ts';
import { missileSprite } from './combat-view.ts';

const SPELL_DIR = 'data/spell/';
/** Режим вывода кадра заклинания по классу (номер cSpell +0x3cc) — вызов cGD в vslot9 класса (этап 24, доработка; таблица —
 *  stages/25-animations/out/anim-ufo.md §3, проверено по декомпиляту): +0x34 PutAnimBitmap — ключ 📖 у Moon1 (vslot9 0x8262120,
 *  moon1.sp0), Nature1 (0x826c8e0, nature1.sp0), Nature3 (0x826de90, nature3g/nature3s — один вызов), Stars3 (0x8268cc0:
 *  stars3b.sp0 — +0x34; второй спрайт stars3s.sp0 — +0x40 Add: spellSprites, этап 40). Только +0x40 Add 📖 — Sun1, Sun3, Sun5, Sun6, Moon3,
 *  Nature4, Nature6, Soul1, Soul3, Soul6, Stars1, Stars2, Stars5, Vampire1/2. Sun4, Moon2, Moon4, Stars4, Nature2, Nature5, Soul2,
 *  Soul4 — vslot9 пуст, кадр на людях рисуют vslot13/14 сложением (+0x40) — этап 71, manSpellLook ниже; spellSprite этих классов
 *  (режим 'add') остался для сравнения «до». Без вызовов cGD ❓ — сложение (stages/24-ui-tails/out/assumptions.md). */
const SPELL_BLIT_KEY: ReadonlySet<number> = new Set([7, 15, 19, 21]); // число: номера классов Moon1, Stars3, Nature1, Nature3
const spellBlit = (no: number): BlitMode => (SPELL_BLIT_KEY.has(no) ? 'key' : 'add');
/** .sp0 без своей палитры .raw в data/spell (по списку файлов игры ✅). */
const NO_RAW: ReadonlySet<string> = new Set(['light', 'stars2po']);

/** Имя файла анимации класса заклинания `no`; нет — null. */
export function spellSpriteName(no: number, classes: SpellClasses = SPELL_CLASSES): string | null {
  return classes[no]?.sprite ?? null;
}

/** Спрайт объекта заклинания (null — не рисуется). */
export function spellSprite(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite | null {
  const name = spellSpriteName(sp.no, classes);
  if (!name || sp.phase === PHASE.wait) return null;
  const n = spriteFrames(name).length;
  if (!n) return null;
  const file = `${SPELL_DIR}${name}.${name === 'veres' ? 'spn' : 'sp0'}`; // число: veres — единственная .spn в data/spell
  return { file, frame: sp.frame % n, x: sp.posX, y: sp.posY, pal: NO_RAW.has(name) || name === 'veres' ? undefined : `${SPELL_DIR}${name}.raw`, mode: spellBlit(sp.no) };
}

const STARS3 = 15; // число: номер класса cSpell_Stars3 (+0x3cc = 0xf, конструктор 0x8268c40)
const STARS3_SECOND = 'stars3s'; // data/spell/stars3s.sp0 / .raw (DAT_0867075c / DAT_086706cc, статик 0x826a0b0)

/** Stars3 — cSpell_Stars3::vslot9 0x8268cc0 (этап 40, кусок Б): только в фазе 2 (+0x3c4 = 2, иначе выход) два вызова cGD:
 *  stars3b.sp0 кадр +0x3d0 % +0x3d4, +0x34 PutAnimBitmap (ключ) с палитрой stars3b.raw; затем stars3s.sp0 кадр +0x3d0 % число
 *  кадров stars3s (DAT_08670794), +0x40 Add с палитрой stars3s.raw — в той же точке (+0x3b1/+0x3b5). Проверка клетки карты под
 *  вихрем ((клетка+4) & 0x1fff ≠ 0, иначе выход) — с этапа 71 `onCell` у обоих спрайтов 📖 (до — не было). */
function stars3Sprites(sp: ActiveSpell, classes: SpellClasses): MissileSprite[] {
  if (sp.phase !== PHASE.act) return [];
  const first = spellSprite(sp, classes);
  const n = spriteFrames(STARS3_SECOND).length;
  return [...(first ? [{ ...first, onCell: true }] : []), { file: `${SPELL_DIR}${STARS3_SECOND}.sp0`, frame: sp.frame % n, x: sp.posX, y: sp.posY, pal: `${SPELL_DIR}${STARS3_SECOND}.raw`, mode: 'add', onCell: true }];
}

const STARS1 = 13; // число: номер класса cSpell_Stars1 (+0x3cc = 0xd, конструктор 0x8266ea0)

/**
 * Stars1 Charge of the Stars — cSpell_Stars1::vslot9 0x8266fa0 (этап 71, замечание 40): объект в posX/posY (пиксель жреца) не
 * рисуется; при 1 < фаза < 4 для каждой из 50 звёзд i: delay[i] (+0x6f8 + 4i) < 0 — не видна (вспыхивает в пути); иначе
 * sun5.sp0 (класса, DAT_08670460) кадр (unsigned)delay[i] % animFrames (+0x3d4) в точке звезды px[i], py[i] (+0x3d8 + 8i),
 * +0x40 Add, палитра sun5.raw (DAT_086703fc), отсечение окном; клетка карты под звездой вне карты или без глаз
 * ((клетка+4) & 0x1fff = 0) — не рисуется (`onCell`, view/province/missiles.ts) 📖 ✅ кадры эталона stars1x3/stars1r.
 * Фаза 2 у оригинала — один кадр с px/py = 0 и delay — мусор памяти (конструктор его не обнуляет): вспышки в углу мира (0, 0)
 * ❓ — не повторяем, рисуем только фазу 3 (решено без человека: stages/71-feedback-15/out/research-40.md §1).
 */
export function stars1Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const name = spellSpriteName(sp.no, classes);
  if (!name || sp.phase !== PHASE.act2 || !sp.animFrames) return [];
  const px = (sp.data.px as number[] | undefined) ?? [], py = (sp.data.py as number[] | undefined) ?? [], d = (sp.data.delay as number[] | undefined) ?? [];
  const file = `${SPELL_DIR}${name}.sp0`, pal = `${SPELL_DIR}${name}.raw`;
  const out: MissileSprite[] = [];
  for (let i = 0; i < px.length; i++) {
    if (!(d[i] >= 0)) continue;
    out.push({ file, frame: (d[i] >>> 0) % sp.animFrames, x: px[i], y: py[i], pal, mode: 'add', onCell: true });
  }
  return out;
}

// ---------------------------------------------------------------- этап 71, пачка S (stages/71-feedback-15/out/spells.md)
// vslot9 классов с одним вызовом cGD 📖: фазы, точка, кадр и проверка клетки карты под точкой ((клетка+4) & 0x1fff ≠ 0, вне
// карты — выход; `onCell`, view/province/missiles.ts) — по декомпиляту каждого класса. Кадр «+0x3d0 как есть» у оригинала —
// без остатка (вне диапазона кадров не бывает по vslot8); у порта — по модулю числа кадров (safety, как spellSprite).
const SUN1 = 1, SUN2 = 2, SUN3 = 3, SUN6 = 6, MOON1 = 7, MOON6 = 12, STARS5 = 17, STARS6 = 18, NATURE1 = 19; // число: номера классов +0x3cc
const VAMPIRE1 = 31, VAMPIRE2 = 32; // число: номера классов cSpell_Vampire1/2 (+0x3cc)

/** Один спрайт класса: точка (x, y), кадр `frame` (по модулю числа кадров), проверка клетки — под `cell` (нет — под точкой;
 *  false — без проверки). */
function oneAt(sp: ActiveSpell, classes: SpellClasses, x: number, y: number, frame: number, cell?: { x: number; y: number } | false): MissileSprite[] {
  const s = spellSprite(sp, classes);
  if (!s) return [];
  const n = spriteFrames(spellSpriteName(sp.no, classes)!).length;
  const f = ((frame % n) + n) % n;
  if (cell === false) return [{ ...s, x, y, frame: f }];
  return [{ ...s, x, y, frame: f, onCell: true, ...(cell ? { cellAt: cell } : {}) }];
}
const inPhases = (sp: ActiveSpell, ...ph: number[]): boolean => ph.includes(sp.phase);

/** Sun1 Sacred Fire — cSpell_Sun1::vslot9 0x825c5b0: фазы 2–3, sun1.sp0 кадр +0x3d0 в posX/posY, +0x40 Add, клетка под точкой 📖. */
export function sun1Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  return inPhases(sp, PHASE.act, PHASE.act2) ? oneAt(sp, classes, sp.posX, sp.posY, sp.frame) : [];
}
/** Sun3 Daemon Ball — cSpell_Sun3::vslot9 0x825e780: только фаза 2, sun3.sp0 кадр +0x3d0 в posX/posY, Add, клетка под точкой 📖. */
export function sun3Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  return sp.phase === PHASE.act ? oneAt(sp, classes, sp.posX, sp.posY, sp.frame) : [];
}

const SUN2_IN = 0x10, SUN2_LOOP = 0xf, SUN2_OUT = 0x3d; // число: cSpell_Sun2::vslot9 — кадр фазы 2 +16, фазы 3 % 15, фазы 4 +61
/** Sun2 Arms of the Father — cSpell_Sun2::vslot9 0x825d490 (жрец виден и не в постройке — CASTER_SEEN, ниже): sun2.sp0 (83
 *  кадра: цикл 0…14, вход 16…60, выход 61…82) в posX/posY, Add; фаза 2 — кадр frame + 16, фаза 3 — frame % 15, фаза 4 —
 *  frame + 61; прочие — ничего. Проверки клетки карты нет 📖. */
export function sun2Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const f = sp.phase === PHASE.act ? sp.frame + SUN2_IN : sp.phase === PHASE.act2 ? (sp.frame >>> 0) % SUN2_LOOP : sp.phase === PHASE.end ? sp.frame + SUN2_OUT : -1;
  if (f < 0) return [];
  return oneAt(sp, classes, sp.posX, sp.posY, f, false);
}

const SUN6_DOWN = 0xf; // число: cSpell_Sun6::vslot9 — точка цели +15 px по y
/** Sun6 Ring of Flame — cSpell_Sun6::vslot9 0x8261280: только фаза 3, sun6.sp0 кадр +0x3d0 в ЦЕЛИ (+0x361, +0x365 + 15), Add,
 *  клетка под той же точкой 📖 (до этапа 71 — в posX/posY = пиксель жреца). */
export function sun6Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  return sp.phase === PHASE.act2 ? oneAt(sp, classes, sp.targetX, sp.targetY + SUN6_DOWN, sp.frame) : [];
}

const MOON1_UP = 0xf; // число: cSpell_Moon1::vslot9 — точка −15 px по y (0xfffffff1)
/** Moon1 Anger of the Moon — cSpell_Moon1::vslot9 0x8262120: фазы 2–3, moon1.sp0 кадр +0x3d0 в (posX, posY − 15), +0x34 ключ;
 *  клетка проверяется под ЦЕЛЬЮ (+0x361, +0x365 − 15), не под картинкой 📖. */
export function moon1Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  return inPhases(sp, PHASE.act, PHASE.act2) ? oneAt(sp, classes, sp.posX, sp.posY - MOON1_UP, sp.frame, { x: sp.targetX, y: sp.targetY - MOON1_UP }) : [];
}

/** Stars5 Eyes of the Snake — cSpell_Stars5::vslot9 0x826b580: фазы 2–3, stars5.sp0 кадр +0x3d0 % +0x3d4 в ЦЕЛИ (+0x361/+0x365),
 *  Add, клетка под целью 📖 (до этапа 71 — у жреца). */
export function stars5Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  return inPhases(sp, PHASE.act, PHASE.act2) && sp.animFrames ? oneAt(sp, classes, sp.targetX, sp.targetY, (sp.frame >>> 0) % sp.animFrames) : [];
}

const NATURE1_DIRS = 8; // число: cSpell_Nature1::vslot9 — кадр = направление + (frame & 3)·8 (4 взмаха × 8 направлений)
const NATURE1_FLAP = 3; // число: & 3
/** Nature1 Winged Eye — cSpell_Nature1::vslot9 0x826c8e0: фазы 2–3, nature1.sp0 в точке ГЛАЗА (+0x3d9/+0x3dd = data.ex/ey),
 *  кадр byte +0x3d8 (направление, data.dir) + (frame & 3)·8, +0x34 ключ, клетка под глазом 📖 (до этапа 71 — неподвижно в
 *  начальной точке, кадр frame % 32). */
export function nature1Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  if (!inPhases(sp, PHASE.act, PHASE.act2)) return [];
  const ex = sp.data.ex as number | undefined, ey = sp.data.ey as number | undefined, dir = sp.data.dir as number | undefined;
  if (ex === undefined || ey === undefined || dir === undefined) return [];
  return oneAt(sp, classes, ex, ey, (dir & 0xff) + (sp.frame & NATURE1_FLAP) * NATURE1_DIRS); // число: byte +0x3d8
}

/** Vampire1/2 Daemon Touch — cSpell_Vampire1::vslot9 0x825abd0, cSpell_Vampire2::vslot9 0x825b8b0: только фаза 3, veres.spn
 *  кадр +0x3d0 в posX/posY, Add, клетка под точкой 📖 (до этапа 71 — ещё кадр фазы 2 у жреца). */
export function vampireSprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  return sp.phase === PHASE.act2 ? oneAt(sp, classes, sp.posX, sp.posY, sp.frame) : [];
}

/** Moon6 Grey Death (cSpell_Moon6::vslot9 0x82668c0) и Stars6 Black Death (cSpell_Stars6::vslot9 0x826c320) — vslot9 пуст:
 *  объект не рисует ничего (каменные воины и тени — люди, doing 9) 📖. До этапа 71 — анимация у жреца (у Stars6 вечно). */
const nothing = (): MissileSprite[] => [];

// ---------------------------------------------------------------- этап 71, пачка «эффект на людях» (out/spells.md)
// Sun4, Moon2, Moon4, Stars4, Nature2, Nature5, Soul2, Soul4, Soul5: vslot9 пуст (объект в ufoList ничего не рисует) 📖;
// рисует человек с заклинанием в cMan +0x1b0 — cMan::Paint 0x8099c00 зовёт vslot14 (+0x40, ближний вид) / vslot13 (+0x3c, флажок
// в лесу) заклинания вместо своего рисования (view/province/people.ts ManSpellLook). У всех классов, кроме Soul5, vslot13/14
// одинаковы (0x825f9f0/0x825fbf0 у Sun4 и т. д.): человек — cGD +0x34 (ключ; палитра GetPalette(.spn, племя +0xb2)), флажок —
// +0x3c (Alfa), затем функция эффекта класса.
const SUN4 = 4, MOON2 = 8, MOON4 = 10, STARS4 = 16, NATURE2 = 20, NATURE5 = 23, SOUL2 = 26, SOUL4 = 28, SOUL5 = 29; // число: номера классов +0x3cc
/** Заклинания «на себя»: +0x1b0 жреца := объект в vslot8 фазы 1 (cSpell_Moon2::vslot8 0x8262de0, Nature2 0x826d300, Soul2
 *  0x8273f80), снимает деструктор (Soul2 — ещё фаза 4) 📖. */
const ON_CASTER: ReadonlySet<number> = new Set([MOON2, NATURE2, SOUL2]);
/** Групповые: +0x1b0 := объект в vslot11 (ApplyToTarget — список +0x388, ActiveSpell.men), снимает vslot12 📖. */
const ON_GROUP: ReadonlySet<number> = new Set([SUN4, MOON4, STARS4, NATURE5, SOUL4, SOUL5]);
const FX_DX = 2, FX_DY = -10; // число: функции эффекта — точка человека + (2, −10) (local_34 = x + 2, local_30 = y − 10)
const MOON2_LOOP = 0x11, MOON2_LOOP_N = 6; // число: FUN_082632e0 фаза 3 — кадр (frame − 0x11) % 6 + 0x11
const SOUL4_ADD = 10, SOUL4_DIV = 120, SOUL4_SQ = 0.0625; // число: FUN_082774c0 — ((t + 10)² · 0.0625) / 120.0
const SOUL5_MODE: readonly (BlitMode | null)[] = ['key', 'alfa', null, 'alfa']; // число: FUN_082784a0 — frame & 3: 0 +0x34, 1 +0x3c, 2 —, 3 +0x3c

/** Сдвиг кадра эффекта по человеку: у оригинала — адрес объекта cMan (param_9), у порта — номер человека ❓
 *  (out/assumptions.md этапа 71). */
const manShiftOf = (m: Man): number => m.index;

/** Кадр эффекта по классу (функция эффекта vslot13/14) или null — не рисуется. */
function fxOf(sp: ActiveSpell, m: Man, classes: SpellClasses, P?: Pick<Params, 'Soul4_EndTime'>): ManSpellFx | null {
  const name = spellSpriteName(sp.no, classes);
  if (!name) return null; // Soul5 — анимации нет
  const n = spriteFrames(name).length, f = sp.frame >>> 0;
  if (!n) return null;
  const base = { file: `${SPELL_DIR}${name}.sp0`, pal: `${SPELL_DIR}${name}.raw`, dx: FX_DX, dy: FX_DY, mode: 'add' as const };
  if (sp.no === MOON2) { // FUN_082632e0: фаза 2 — кадр +0x3d0, фаза 3 — петля 17…22, фаза 4 — +0x3d0; без сдвига по человеку
    const k = sp.phase === PHASE.act || sp.phase === PHASE.end ? f : sp.phase === PHASE.act2 ? ((f - MOON2_LOOP) >>> 0) % MOON2_LOOP_N + MOON2_LOOP : -1;
    return k >= 0 && k < n ? { ...base, frame: k } : null;
  }
  const k = ((manShiftOf(m) + f) >>> 0) % n; // (param_9 + +0x3d0) % кадров (u32)
  if (sp.no === SOUL4) { // FUN_082774c0: фазы 2–3, палитра soul4.raw · ((t + 10)² · 0.0625 / 120), t — frame / EndTime − frame
    if (sp.phase !== PHASE.act && sp.phase !== PHASE.act2) return null;
    const t = sp.phase === PHASE.act ? f : (P?.Soul4_EndTime ?? 0) - f;
    return { ...base, frame: k, scale: ((t + SOUL4_ADD) * (t + SOUL4_ADD) * SOUL4_SQ) / SOUL4_DIV };
  }
  return sp.phase === PHASE.act2 ? { ...base, frame: k } : null; // FUN_0825fe20 (Sun4) и копии: только фаза 3
}

/** Вид человека под заклинанием `sp` (vslot13/14 класса). */
export function manSpellLook(sp: ActiveSpell, m: Man, classes: SpellClasses = SPELL_CLASSES, P?: Pick<Params, 'Soul4_EndTime'>, casterTribe?: number): ManSpellLook {
  if (sp.no === SOUL5) { // vslot13/14 0x8278410/0x8278450 → FUN_082784a0: фазы 2–3, режим по frame & 3, палитра племени жреца; иначе — не рисуется
    const on = sp.phase === PHASE.act || sp.phase === PHASE.act2, mode = on ? SOUL5_MODE[sp.frame & 3] : null; // число: & 3
    return { man: mode, flag: mode, ...(casterTribe !== undefined ? { tribe: casterTribe } : {}) };
  }
  const fx = fxOf(sp, m, classes, P);
  return { man: 'key', flag: 'alfa', ...(fx ? { fx } : {}) };
}

/** Кто под каким заклинанием (+0x1b0) — по живому состоянию магии: групповые — список ActiveSpell.men, «на себя» — жрец с фазы
 *  2 (vslot8 фазы 1 ставит +0x1b0 и фазу 2/3). Под несколькими сразу — у оригинала последний наложивший (ApplyToTarget пишет
 *  поверх, снятие — только своего); в порте — позднее в списке заклинаний провинции ❓. */
export function manSpellLooks(p: Province, P?: Pick<Params, 'Soul4_EndTime'>, classes: SpellClasses = SPELL_CLASSES): ((m: Man) => ManSpellLook | undefined) | undefined {
  const on = new Map<number, ActiveSpell>();
  for (const sp of p.magic?.spells ?? []) {
    if (ON_GROUP.has(sp.no)) for (const i of sp.men) { if (i) on.set(i, sp); }
    else if (ON_CASTER.has(sp.no) && sp.caster && (sp.phase === PHASE.act || sp.phase === PHASE.act2 || sp.phase === PHASE.end)) on.set(sp.caster, sp);
  }
  if (!on.size) return undefined;
  const tribe = new Map<number, number>();
  for (const l of p.men) for (const m of menOf(l)) tribe.set(m.index, m.tribe);
  return m => {
    if (!((m.cur[0] ?? 0) > 0)) return undefined; // смерть FUN_080974d0 (Man_Die): +0x1b0 := 0 📖 ✅ moon2/stars4 этапа 27 — дальше своё рисование
    const sp = on.get(m.index);
    return sp ? manSpellLook(sp, m, classes, P, tribe.get(sp.caster)) : undefined;
  };
}

// ---------------------------------------------------------------- этап 71, пачка «частицы и большие» (out/spells.md)
// vslot9 по декомпиляту каждого класса 📖; поля объекта — data симуляции (spells/<класс>.ts; поля «только для вида» — отмечены
// там же: ход и ГСЧ не меняют, в .tsg не пишутся). Палитра и режим — по вызову cGD (+0x40 Add, +0x34 ключ) и статику класса.
const SUN5 = 5, MOON3 = 9, STARS2 = 14, NATURE3 = 21, NATURE6 = 24, SOUL1 = 25, SOUL3 = 27; // число: номера классов +0x3cc (Stars2 = 0xe)
const sprOf = (name: string, mode: BlitMode = 'add', pal: string = name) => ({ file: `${SPELL_DIR}${name}.sp0`, pal: `${SPELL_DIR}${pal}.raw`, mode });

/** Sun5 Flash of Sun — cSpell_Sun5::vslot9 0x8260560: только фаза 3; вспышки i < Sun5_StarCount с кадром short +0x3dc[i] ≥ 0 —
 *  sun5.sp0 кадр +0x3dc[i] в ЦЕЛИ (+0x361/+0x365) + смещение +0x3d8[i] (data.delay, ox, oy), Add, палитра sun5.raw, клетка под
 *  вспышкой 📖 (до этапа 71 — один спрайт в posX/posY = у жреца). */
export function sun5Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const name = spellSpriteName(sp.no, classes);
  if (!name || sp.phase !== PHASE.act2) return [];
  const d = (sp.data.delay as number[] | undefined) ?? [], ox = (sp.data.ox as number[] | undefined) ?? [], oy = (sp.data.oy as number[] | undefined) ?? [];
  const s = sprOf(name), out: MissileSprite[] = [];
  for (let i = 0; i < d.length; i++) if (d[i] >= 0) out.push({ ...s, frame: d[i], x: sp.targetX + (ox[i] ?? 0), y: sp.targetY + (oy[i] ?? 0), onCell: true });
  return out;
}

const MOON3_AGE = 0x1f; // число: cSpell_Moon3::vslot9 — частица видна при возрасте < 0x1f
/** Moon3 White Wind — cSpell_Moon3::vslot9 0x8263bb0: только фаза 2; частицы i < +0x3d8 (data.count) с возрастом int +0x508[i]
 *  (data.d) < 31 — moon3.sp0 кадр = возраст в точке частицы +0x56c[i] (data.px/py), Add, палитра moon3.raw, клетка под
 *  точкой 📖 (до этапа 71 — один спрайт в posX/posY: «середина» удара). */
export function moon3Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const name = spellSpriteName(sp.no, classes);
  if (!name || sp.phase !== PHASE.act) return [];
  const n = (sp.data.count as number | undefined) ?? 0, d = (sp.data.d as number[] | undefined) ?? [];
  const px = (sp.data.px as number[] | undefined) ?? [], py = (sp.data.py as number[] | undefined) ?? [];
  const s = sprOf(name), out: MissileSprite[] = [];
  for (let i = 0; i < n; i++) if (d[i] < MOON3_AGE) out.push({ ...s, frame: d[i], x: px[i], y: py[i], onCell: true });
  return out;
}

const STARS2_SPARK = 'stars2po', STARS2_DIV = 6, STARS2_UP = 10; // число: искра — c/6 пути, y − 10 (cSpell_Stars2::vslot9)
/** Stars2 Cloud of Sparks — cSpell_Stars2::vslot9 0x8267fb0 (жрец виден и не в постройке — CASTER_SEEN, ниже): только фаза 3;
 *  stars2.sp0 кадр +0x3d0 % (кадров − 1) + 1 в ПИКСЕЛЕ ЖРЕЦА +0x359/+0x35d (startX/Y — каждый кадр: едет за жрецом), Add,
 *  палитра stars2.raw, без проверки клетки; затем искра stars2po.sp0 кадр 0 (палитра — тоже stars2.raw, статик 0x8268ad0) в
 *  жрец + (P[i] − жрец)·c[i]/6, y − 10, где c[i] — счётчик клетки кольца (data.cnt) ≠ 0, P[i] — пиксель чужого в ней на
 *  последнем счёте (+0x3ec, data.px/py). Цикл по кольцу у оригинала проходит ТОЛЬКО i = 0: `incb; je` (0x8268638) — выход,
 *  если байт счётчика не обнулился 📖 (asm; Ghidra: `if (local_89 != 0) return`). До этапа 71 — stars2 в posX/posY (жрец на
 *  конец каста, не ехал), кадр % 29, искр не было. */
export function stars2Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const name = spellSpriteName(sp.no, classes);
  if (!name || sp.phase !== PHASE.act2) return [];
  const n = spriteFrames(name).length;
  if (n < 2) return []; // число: % (кадров − 1)
  const out: MissileSprite[] = [{ ...sprOf(name), frame: ((sp.frame >>> 0) % (n - 1)) + 1, x: sp.startX, y: sp.startY }];
  const c = ((sp.data.cnt as number[] | undefined) ?? [])[0] ?? 0, px = (sp.data.px as number[] | undefined)?.[0], py = (sp.data.py as number[] | undefined)?.[0];
  if (c !== 0 && px !== undefined && py !== undefined) {
    out.push({ ...sprOf(STARS2_SPARK, 'add', name), frame: 0, x: sp.startX + Math.trunc((c * (px - sp.startX)) / STARS2_DIV), y: sp.startY - STARS2_UP + Math.trunc((c * (py - sp.startY)) / STARS2_DIV) });
  }
  return out;
}

/** Nature6 Yellow Death — cSpell_Nature6::vslot9 0x8271250: только фаза 2 (облако до появления ягуаров); частицы i < +0x730
 *  (data.count) — nature6.sp0 кадр (u32 +0x4d8[i] % +0x3d4) = возраст % кадров в точке +0x5a0[i] (data.px/py — pos + разброс
 *  + дрожь, vslot8 0x8271750), Add, палитра nature6.raw, клетка под точкой 📖 (до этапа 71 — один спрайт у жреца). */
export function nature6Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const name = spellSpriteName(sp.no, classes);
  if (!name || sp.phase !== PHASE.act || !sp.animFrames) return [];
  const n = (sp.data.count as number | undefined) ?? 0, age = (sp.data.age as number[] | undefined) ?? [];
  const px = (sp.data.px as number[] | undefined) ?? [], py = (sp.data.py as number[] | undefined) ?? [];
  const s = sprOf(name), out: MissileSprite[] = [];
  for (let i = 0; i < n && i < px.length; i++) out.push({ ...s, frame: ((age[i] ?? 0) >>> 0) % sp.animFrames, x: px[i], y: py[i], onCell: true });
  return out;
}

const NATURE3_SECOND = 'nature3s', NATURE3_DOWN = 10, NATURE3_SPRITE_BIT = 1; // число: y + 10; спрайт по биту 0 состояния корня
/** Nature3 Sprouting of Roots — cSpell_Nature3::vslot9 0x826de90: только фаза 3; корни i < 30: клетка людей (+0x3e4 + dx[i],
 *  +0x3e8 + dy[i]) (data.cx/cy, dx/dy) — в карте, «можно встать» (DAT_084c9320[байт клетки] ≠ 0), видна, кадр short +0x3dc[i]
 *  (data.cnt) ≥ 0 — кадр cnt в пикселе клетки (+0, +10), спрайт по биту 0 состояния +0x3e0[i] (data.st: 0 растёт / 2 ждёт —
 *  nature3g, 1 бьёт — nature3s), +0x34 ключ, палитра nature3g.raw у обоих (DAT_08670c50, статик 0x826ec70) 📖 (до этапа 71 —
 *  один nature3g у жреца). */
export function nature3Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const name = spellSpriteName(sp.no, classes);
  if (!name || sp.phase !== PHASE.act2) return [];
  const cx = (sp.data.cx as number | undefined) ?? 0, cy = (sp.data.cy as number | undefined) ?? 0;
  const cnt = (sp.data.cnt as number[] | undefined) ?? [], dx = (sp.data.dx as number[] | undefined) ?? [], dy = (sp.data.dy as number[] | undefined) ?? [];
  const st = (sp.data.st as number[] | undefined) ?? [], out: MissileSprite[] = [];
  for (let i = 0; i < cnt.length; i++) {
    if (!(cnt[i] >= 0)) continue;
    const c = cellPix(cx + (dx[i] ?? 0), cy + (dy[i] ?? 0));
    const s = sprOf((st[i] ?? 0) & NATURE3_SPRITE_BIT ? NATURE3_SECOND : name, 'key', name);
    out.push({ ...s, frame: cnt[i], x: c.x, y: c.y + NATURE3_DOWN, onCell: true, cellAt: c, ground: true });
  }
  return out;
}

const SOUL1_FRAMES = [6, 8, 7, 5, 3, 1]; // число: кадры спрайтов short +0x408…+0x412 (конструктор 0x8271fe0)
const SOUL1_TAIL = 0x24; // число: фаза 4 — кадр min((Soul1_EndTime + 0x24 + delay − frame) >> 1, кадр[i])
/** Soul1 Daemon of Blood — cSpell_Soul1::vslot9 0x8272340: 6 спрайтов soul1.sp0 в posX/posY + смещение +0x3d8[i] (data.ox/oy —
 *  волна vslot8 0x8273530), Add, палитра soul1.raw, клетка под каждым; кадр: фаза 2 — min(frame >> 1, кадр[i]) (рождение),
 *  фаза 3 — кадр[i], фаза 4 — min((EndTime + 36 + delay − frame) >> 1 (u32), кадр[i]) (угасание) 📖. Без Params в фазе 4 — кадр[i] ❓.
 *  До этапа 71 — один спрайт в pos, кадр frame % 10. */
export function soul1Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES, P?: Pick<Params, 'Soul1_EndTime'>): MissileSprite[] {
  const name = spellSpriteName(sp.no, classes);
  if (!name || (sp.phase !== PHASE.act && sp.phase !== PHASE.act2 && sp.phase !== PHASE.end)) return [];
  const ox = (sp.data.ox as number[] | undefined) ?? [], oy = (sp.data.oy as number[] | undefined) ?? [], delay = (sp.data.delay as number | undefined) ?? 0;
  const s = sprOf(name), out: MissileSprite[] = [];
  for (let i = 0; i < SOUL1_FRAMES.length; i++) {
    const k = SOUL1_FRAMES[i];
    const lim = sp.phase === PHASE.act ? (sp.frame >>> 0) >>> 1 : sp.phase === PHASE.end && P ? ((P.Soul1_EndTime + SOUL1_TAIL + delay - sp.frame) >>> 0) >>> 1 : k;
    out.push({ ...s, frame: Math.min(lim, k), x: sp.posX + (ox[i] ?? 0), y: sp.posY + (oy[i] ?? 0), onCell: true });
  }
  return out;
}

const SOUL3_B = 'soul3b', SOUL3_B0 = -5; // число: душа B рождается с кадром −5 (0xfffb, vslot8 0x8275630)
/** Soul3 Charge of Souls — cSpell_Soul3::vslot9 0x8274ad0: фазы 2–3; души A i < +0x36a4 (data.total) с 0 ≤ кадр short
 *  +0x1cd8[i] (data.life) < кадров soul3a — soul3a.sp0 кадр life в точке +0x3d8[i] (data.sx/sy), Add, палитра soul3a.raw,
 *  клетка под точкой; затем души B i < +0x36a6 — soul3b.sp0 (палитра soul3b.raw) в пикселе убитого ударом души (data.bx/by)
 *  кадр short +0x32b8[i], 0 ≤ кадр < кадров soul3b, клетка под точкой. Кадр B растёт на 1 при каждом рисовании (vslot9
 *  пишет его сам, с −5 при рождении); у порта — по кадрам игры: −5 + (frame − кадр рождения) ❓ (рисование каждого кадра). До
 *  этапа 71 — один soul3a у жреца. */
export function soul3Sprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const name = spellSpriteName(sp.no, classes);
  if (!name || (sp.phase !== PHASE.act && sp.phase !== PHASE.act2)) return [];
  const n = (sp.data.total as number | undefined) ?? 0, life = (sp.data.life as number[] | undefined) ?? [];
  const sx = (sp.data.sx as number[] | undefined) ?? [], sy = (sp.data.sy as number[] | undefined) ?? [];
  const na = spriteFrames(name).length, nb = spriteFrames(SOUL3_B).length;
  const a = sprOf(name), out: MissileSprite[] = [];
  for (let i = 0; i < n; i++) if (life[i] >= 0 && life[i] < na) out.push({ ...a, frame: life[i], x: sx[i] ?? 0, y: sy[i] ?? 0, onCell: true });
  const bx = (sp.data.bx as number[] | undefined) ?? [], by = (sp.data.by as number[] | undefined) ?? [], bf = (sp.data.bf as number[] | undefined) ?? [];
  const b = sprOf(SOUL3_B);
  for (let i = 0; i < bx.length; i++) {
    const k = SOUL3_B0 + (sp.frame - (bf[i] ?? sp.frame));
    if (k >= 0 && k < nb) out.push({ ...b, frame: k, x: bx[i], y: by[i] ?? 0, onCell: true });
  }
  return out;
}

/** Классы, у которых vslot9 рисует не один спрайт в posX/posY, — свои спрайты (порядок — как вызовы cGD в vslot9). */
const MULTI: Readonly<Record<number, (sp: ActiveSpell, classes: SpellClasses, P?: SpellViewParams) => MissileSprite[]>> = {
  [STARS1]: stars1Sprites, // этап 71: 50 звёзд
  [STARS3]: stars3Sprites, // этап 40: вихрь — два спрайта
  [SUN1]: sun1Sprites, [SUN2]: sun2Sprites, [SUN3]: sun3Sprites, [SUN6]: sun6Sprites, [MOON1]: moon1Sprites, [MOON6]: nothing, // этап 71, пачка S
  [STARS5]: stars5Sprites, [STARS6]: nothing, [NATURE1]: nature1Sprites, [VAMPIRE1]: vampireSprites, [VAMPIRE2]: vampireSprites,
  // этап 71, «эффект на людях»: vslot9 пуст — рисует человек (manSpellLooks); до — один спрайт в posX/posY (центр отряда / жрец)
  [SUN4]: nothing, [MOON2]: nothing, [MOON4]: nothing, [STARS4]: nothing, [NATURE2]: nothing, [NATURE5]: nothing, [SOUL2]: nothing,
  [SOUL4]: nothing, [SOUL5]: nothing,
  // этап 71, «частицы и большие»
  [SUN5]: sun5Sprites, [MOON3]: moon3Sprites, [STARS2]: stars2Sprites, [NATURE6]: nature6Sprites, [NATURE3]: nature3Sprites,
  [SOUL1]: soul1Sprites, [SOUL3]: soul3Sprites,
};

/** Параметры, нужные виду заклинаний (selap.txt): Soul1 — длина фазы 3 для угасания. */
export type SpellViewParams = Pick<Params, 'Soul1_EndTime'>;

/** Спрайты объекта заклинания в порядке рисования: классы MULTI — свои, прочие — один спрайт (spellSprite). */
export function spellSprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES, P?: SpellViewParams): MissileSprite[] {
  const multi = MULTI[sp.no];
  if (multi) return multi(sp, classes, P);
  const s = spellSprite(sp, classes);
  return s ? [s] : [];
}

/** Классы, чей vslot9 рисует только при видимом заклинателе (этап 51, кусок Т): cSpell_Stars2::vslot9 / cSpell_Sun2::vslot9 —
 *  первым делом `Man_IsVisibleToPlayer(жрец) ≠ 0 → выход` (не только туман: свой в засаде — 1, тоже выход) и
 *  `FUN_080bb2f0(жрец +0xe9) ≠ 0` (в постройке) → выход 📖 ✅ сцены t-stars2-forest / t-sun2-forest. */
const CASTER_SEEN: ReadonlySet<number> = new Set([SUN2, STARS2]);
const SIGHT_SEEN = 0; // число: Man_IsVisibleToPlayer — 0 «виден»

/** Заклинатель `sp` виден для рисования (vslot9 Stars2/Sun2): на виду (sight 0) и не в постройке. Нет жреца — как раньше. */
function casterShown(p: Province, sp: ActiveSpell, sight?: (m: Man) => number): boolean {
  let c: Man | undefined;
  for (const l of p.men) for (const m of menOf(l)) if (m.index === sp.caster) c = m;
  if (!c) return true;
  return c.building === 0 && (sight?.(c) ?? SIGHT_SEEN) === SIGHT_SEEN;
}

const NATURE4 = 22, SOUL6 = 30; // число: номера классов cSpell_Nature4 (0x16), cSpell_Soul6 (0x1e)
const NODE_GONE = -1; // число: кадр узла −1 — не рисуется (cSpell_Nature4::vslot9)
const UNSEEN = 2; // число: Man_IsVisibleToPlayer = 2 — не виден

/**
 * Nature4 / Soul6 (этап 51, кусок Т, критерий 13): у оригинала нет «спрайта заклинания» — vslot9 (cSpell_Nature4 0x826ee50,
 * cSpell_Soul6 0x8279050) в фазах 2–3 рисует по узлу списка жертв (betray.ts nodes*): soul6.sp0 кадр узла, +0x40 Add, в
 * пикселе узла — только если жертва жива (HP > 0, действие ≠ 2, ≠ 10), Man_IsVisibleToPlayer(жертва) ≠ 2, а у Nature4
 * ещё узел не погашен (кадр ≠ −1) и жертва не в постройке (FUN_080bb2f0(+0xe9) = 0) 📖. До этапа порт рисовал один спрайт в
 * точке заклинания (у жреца) во всех фазах.
 */
function nodeSprites(p: Province, sp: ActiveSpell, sight?: (m: Man) => number): MissileSprite[] {
  if (sp.phase !== PHASE.act && sp.phase !== PHASE.act2) return [];
  const v = (sp.data.victims as number[] | undefined) ?? [], nx = (sp.data.nx as number[] | undefined) ?? [];
  const ny = (sp.data.ny as number[] | undefined) ?? [], nf = (sp.data.nf as number[] | undefined) ?? [];
  const byIdx = new Map<number, Man>();
  for (const l of p.men) for (const m of menOf(l)) byIdx.set(m.index, m);
  const out: MissileSprite[] = [];
  for (let i = 0; i < v.length && i < nx.length; i++) {
    const m = byIdx.get(v[i]);
    if (!m || (m.cur[0] ?? 0) <= 0 || m.doing === DOING_DYING || m.doing === DOING_GHOST) continue;
    if (sp.no === NATURE4 && (nf[i] === NODE_GONE || m.building !== 0)) continue;
    if ((sight?.(m) ?? 0) === UNSEEN) continue;
    out.push({ file: `${SPELL_DIR}soul6.sp0`, frame: nf[i], x: nx[i], y: ny[i], pal: `${SPELL_DIR}soul6.raw`, mode: 'add' });
  }
  return out;
}
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan.doing — умирает, призрак

/** Снаряды и заклинания провинции в порядке ufoList. `sight` — Man_IsVisibleToPlayer вида (fog.ts manSight; нет — все видны). */
export function ufoSprites(p: Province, classes: SpellClasses = SPELL_CLASSES, sight?: (m: Man) => number, P?: SpellViewParams): MissileSprite[] {
  const spells = new Map((p.magic?.spells ?? []).map(sp => [sp.id, sp] as const));
  const out: MissileSprite[] = puntSprites(p); // этап 23: лодка испанцев (встаёт в ufoList в конце входа — первой)
  out.push(...wallSprites(p)); // этап 51: обрушение стены М11 (cWallDestruct — в хвост ufoList при ключе у стены; после лодки ❓ порядок со снарядами)
  for (const u of p.combat?.ufos ?? []) {
    if (isDragonUfo(u)) { const d = dragonSprite(u); if (d) out.push(d); continue; } // этап 23: дракон М6
    if (isLightningUfo(u)) { out.push(lightningSprite(u)); continue; } // этап 23: молния Spears of Lightning, телепорт
    if (!isSpellUfo(u)) { out.push(missileSprite(u)); continue; }
    const sp = spells.get(u.spell);
    if (sp && CASTER_SEEN.has(sp.no) && !casterShown(p, sp, sight)) continue; // этап 51: жрец не виден — vslot9 выходит
    if (sp && (sp.no === NATURE4 || sp.no === SOUL6)) { out.push(...nodeSprites(p, sp, sight)); continue; } // этап 51: узлы по жертвам
    if (sp) out.push(...spellSprites(sp, classes, P)); // этап 40: Stars3 — два спрайта (vslot9 0x8268cc0); этап 71: Stars1 — 50 звёзд
  }
  out.push(...animUfoSprites(p.combat?.anims)); // этап 25: cAnimUFO (у оригинала — в ufoList по порядку вставки; здесь — после всех ❓)
  return out;
}

/** Файлы анимаций всех заклинаний (загрузить с экраном провинции). */
export function spellFiles(classes: SpellClasses = SPELL_CLASSES): string[] {
  const out = new Set<string>();
  for (const cls of Object.values(classes)) {
    const name = cls?.sprite;
    if (!name) continue;
    out.add(`${SPELL_DIR}${name}.${name === 'veres' ? 'spn' : 'sp0'}`);
    if (!NO_RAW.has(name) && name !== 'veres') out.add(`${SPELL_DIR}${name}.raw`);
  }
  if (classes[STARS3]) { out.add(`${SPELL_DIR}${STARS3_SECOND}.sp0`); out.add(`${SPELL_DIR}${STARS3_SECOND}.raw`); } // этап 40: второй спрайт Stars3
  if (classes[STARS2]) { out.add(`${SPELL_DIR}${STARS2_SPARK}.sp0`); out.add(`${SPELL_DIR}stars2.raw`); } // этап 71: искра Stars2 (палитра stars2.raw)
  if (classes[NATURE3]) out.add(`${SPELL_DIR}${NATURE3_SECOND}.sp0`); // этап 71: корень бьёт (палитра nature3g.raw)
  if (classes[SOUL3]) { out.add(`${SPELL_DIR}${SOUL3_B}.sp0`); out.add(`${SPELL_DIR}${SOUL3_B}.raw`); } // этап 71: души B
  return [...out];
}

/** Круги тумана Nature1 (живое состояние магии ProvinceMagic.fog: клетка людей глаза, радиус, сколько раз открыт) — виду
 *  (screen.ts FogContext.eyes → fog.ts computeVisibility). Этап 33: до этапа вид их не читал ❓ — шапка nature1.ts говорила
 *  «вид читает его». */
export const fogEyes = (p: Province): FogEye[] | undefined => p.magic?.fog?.length ? p.magic.fog : undefined;
