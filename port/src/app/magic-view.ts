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

import type { Province } from '../core/index.ts';
import { isDragonUfo, isLightningUfo, isSpellUfo } from '../combat/index.ts';
import { dragonSprite } from './dragon-view.ts';
import { lightningSprite } from './lightning-view.ts';
import { puntSprites } from './punt-view.ts';
import { PHASE, SPELL_CLASSES, spriteFrames, type ActiveSpell, type SpellClasses } from '../magic/index.ts';
import { animUfoSprites, type FogEye, type MissileSprite } from '../view/province/index.ts';
import type { BlitMode } from '../view/index.ts';
import { missileSprite } from './combat-view.ts';

const SPELL_DIR = 'data/spell/';
/** Режим вывода кадра заклинания по классу (номер cSpell +0x3cc) — вызов cGD в vslot9 класса (этап 24, доработка; таблица —
 *  stages/25-animations/out/anim-ufo.md §3, проверено по декомпиляту): +0x34 PutAnimBitmap — ключ 📖 у Moon1 (vslot9 0x8262120,
 *  moon1.sp0), Nature1 (0x826c8e0, nature1.sp0), Nature3 (0x826de90, nature3g/nature3s — один вызов), Stars3 (0x8268cc0:
 *  stars3b.sp0 — +0x34; stars3s.sp0 — +0x40 Add, порт его не рисует ❓). Только +0x40 Add 📖 — Sun1, Sun3, Sun5, Sun6, Moon3,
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

/** Снаряды и заклинания провинции в порядке ufoList. */
export function ufoSprites(p: Province, classes: SpellClasses = SPELL_CLASSES): MissileSprite[] {
  const spells = new Map((p.magic?.spells ?? []).map(sp => [sp.id, sp] as const));
  const out: MissileSprite[] = puntSprites(p); // этап 23: лодка испанцев (встаёт в ufoList в конце входа — первой)
  for (const u of p.combat?.ufos ?? []) {
    if (isDragonUfo(u)) { const d = dragonSprite(u); if (d) out.push(d); continue; } // этап 23: дракон М6
    if (isLightningUfo(u)) { out.push(lightningSprite(u)); continue; } // этап 23: молния Spears of Lightning, телепорт
    if (!isSpellUfo(u)) { out.push(missileSprite(u)); continue; }
    const sp = spells.get(u.spell), s = sp ? spellSprite(sp, classes) : null;
    if (s) out.push(s);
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
  return [...out];
}

/** Круги тумана Nature1 (живое состояние магии ProvinceMagic.fog: клетка людей глаза, радиус, сколько раз открыт) — виду
 *  (screen.ts FogContext.eyes → fog.ts computeVisibility). Этап 33: до этапа вид их не читал ❓ — шапка nature1.ts говорила
 *  «вид читает его». */
export const fogEyes = (p: Province): FogEye[] | undefined => p.magic?.fog?.length ? p.magic.fog : undefined;
