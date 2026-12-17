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

import { menOf, type Man, type Province } from '../core/index.ts';
import { isDragonUfo, isLightningUfo, isSpellUfo } from '../combat/index.ts';
import { dragonSprite } from './dragon-view.ts';
import { lightningSprite } from './lightning-view.ts';
import { puntSprites } from './punt-view.ts';
import { wallSprites } from './wall-view.ts';
import { PHASE, SPELL_CLASSES, spriteFrames, type ActiveSpell, type SpellClasses } from '../magic/index.ts';
import { animUfoSprites, type FogEye, type MissileSprite } from '../view/province/index.ts';
import type { BlitMode } from '../view/index.ts';
import { missileSprite } from './combat-view.ts';

const SPELL_DIR = 'data/spell/';
/** Режим вывода кадра заклинания по классу (номер cSpell +0x3cc) — вызов cGD в vslot9 класса (этап 24, доработка; таблица —
 *  stages/25-animations/out/anim-ufo.md §3, проверено по декомпиляту): +0x34 PutAnimBitmap — ключ 📖 у Moon1 (vslot9 0x8262120,
 *  moon1.sp0), Nature1 (0x826c8e0, nature1.sp0), Nature3 (0x826de90, nature3g/nature3s — один вызов), Stars3 (0x8268cc0:
 *  stars3b.sp0 — +0x34; второй спрайт stars3s.sp0 — +0x40 Add: spellSprites, этап 40). Только +0x40 Add 📖 — Sun1, Sun3, Sun5, Sun6, Moon3,
 *  Nature4, Nature6, Soul1, Soul3, Soul6, Stars1, Stars2, Stars5, Vampire1/2. Выбор Alfa/ключ/Add по полю ❓ (Sun4, Moon4, Nature2,
 *  Nature5, Soul2, Stars4; Moon2 и Soul4 — vslot9 пуст, рисуют vslot13/14/15 +0x3c/+0x34/+0x40) и без вызовов cGD ❓ — сложение
 *  (stages/24-ui-tails/out/assumptions.md). */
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
 *  вихрем ((клетка+4) & 0x1fff ≠ 0, иначе выход) — у порта нет ❓ (вихрь не уходит с карты: шаг за край запрещён, stars3.ts). */
function stars3Sprites(sp: ActiveSpell, classes: SpellClasses): MissileSprite[] {
  if (sp.phase !== PHASE.act) return [];
  const first = spellSprite(sp, classes);
  const n = spriteFrames(STARS3_SECOND).length;
  return [...(first ? [first] : []), { file: `${SPELL_DIR}${STARS3_SECOND}.sp0`, frame: sp.frame % n, x: sp.posX, y: sp.posY, pal: `${SPELL_DIR}${STARS3_SECOND}.raw`, mode: 'add' }];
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

/** Классы, у которых vslot9 рисует не один спрайт в posX/posY, — свои спрайты (порядок — как вызовы cGD в vslot9). */
const MULTI: Readonly<Record<number, (sp: ActiveSpell, classes: SpellClasses) => MissileSprite[]>> = {
  [STARS1]: stars1Sprites, // этап 71: 50 звёзд
  [STARS3]: stars3Sprites, // этап 40: вихрь — два спрайта
};

/** Спрайты объекта заклинания в порядке рисования: классы MULTI — свои, прочие — один спрайт (spellSprite). */
export function spellSprites(sp: ActiveSpell, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const multi = MULTI[sp.no];
  if (multi) return multi(sp, classes);
  const s = spellSprite(sp, classes);
  return s ? [s] : [];
}

const SUN2 = 2, STARS2 = 14; // число: номера классов cSpell_Sun2 (+0x3cc = 2), cSpell_Stars2 (0xe)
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
export function ufoSprites(p: Province, classes: SpellClasses = SPELL_CLASSES, sight?: (m: Man) => number): MissileSprite[] {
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
    if (sp) out.push(...spellSprites(sp, classes)); // этап 40: Stars3 — два спрайта (vslot9 0x8268cc0); этап 71: Stars1 — 50 звёзд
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
  return [...out];
}

/** Круги тумана Nature1 (живое состояние магии ProvinceMagic.fog: клетка людей глаза, радиус, сколько раз открыт) — виду
 *  (screen.ts FogContext.eyes → fog.ts computeVisibility). Этап 33: до этапа вид их не читал ❓ — шапка nature1.ts говорила
 *  «вид читает его». */
export const fogEyes = (p: Province): FogEye[] | undefined => p.magic?.fog?.length ? p.magic.fog : undefined;
