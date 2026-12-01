// Этап 40, сборка (критерий 15): второй спрайт Stars3 против кадров живого эталона. Запись — stages/40-shell-tails-3/src/m_stars3.py
// → work/40-shell-tails-3/stars3/ (манифест stages/40-shell-tails-3/out/manifest-stars3.sha256): сохранение stars-start
// (work/9-magic/spells/setup/stars/start.tsg, жрец звёзд 280) → 25 → Home → правый щелчок по земле; в фазе 2 вихря процесс игры
// останавливается (SIGSTOP), снимается кадр, из памяти — точка +0x3b1/+0x3b5, кадр +0x3d0, фаза +0x3c4, камера +0x40dc0/+0x40dc4
// до и после снимка (одни и те же — кадр и память одного кадра провинции).
// Сверка без фона: поверх кадра эталона порт рисует свои спрайты вихря (spellSprites → paintMissiles). Там, где у stars3b.sp0
// непрозрачный пиксель (ключ), результат от фона не зависит: stars3b затирает фон, stars3s.sp0 сложением добавляет свой цвет —
// такой пиксель должен совпасть с эталоном. Без второго спрайта (как было до этапа 40) не совпадают пиксели, где stars3s ≠ 0.
// Где stars3b прозрачен, а stars3s нет, — у эталона каждый канал не меньше канала stars3s (сложение с насыщением поверх фона).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { spellSprites } from '../src/app/magic-view.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { createFrame, frameToRgba, type Frame } from '../src/view/frame.ts';
import { MAP_WINDOW, paintMissiles, type MissileSprite } from '../src/view/province/index.ts';
import { Resources } from '../src/view/resources.ts';
import { workDir } from './lib/data.ts';
import { png } from './lib/tails3-realm.ts';

const DIR = join(workDir(), '40-shell-tails-3/stars3');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock … m_stars3.py (см. шапку скрипта)';
const STARS3 = 15; // число: cSpell_Stars3 +0x3cc
interface Mark { pf: number; view: number; vx: number; vy: number; spells: { phase: number; frame: number; x: number; y: number }[] }
interface Shot { png: string; before: Mark; after: Mark; same: boolean }
/** Курсор (маска 40 × 40 от точки): первый каст — у точки щелчка (520, 420), кадры s000…s011; второй — уведён в (790, 140). */
const CURSOR = 40; // число: маска курсора (как tails3-realm-oracle)
const cursorOf = (png: string): [number, number] => (Number(png.slice(8, 11)) < 12 ? [520, 420] : [790, 140]); // число: кадры и точки m_stars3.py
const underCursor = (png: string, i: number): boolean => {
  const [cx, cy] = cursorOf(png), x = i % 800, y = Math.trunc(i / 800); // число: ширина кадра
  return x >= cx && y >= cy && x < cx + CURSOR && y < cy + CURSOR;
};
const shots = (): Shot[] => (existsSync(join(DIR, 'index.json')) ? JSON.parse(readFileSync(join(DIR, 'index.json'), 'utf8')) as Shot[] : []);

/** RGBA эталона → 565 (обратное к frameToRgba). */
function frameOf(ref: { width: number; height: number; rgba: Uint8Array }): Frame {
  const all = createFrame(256, 256); // число: 65536 кодов 565
  for (let i = 0; i < all.px.length; i++) all.px[i] = i;
  const rgba = frameToRgba(all), back = new Map<number, number>();
  for (let i = 0; i < all.px.length; i++) back.set(rgba[i * 4] << 16 | rgba[i * 4 + 1] << 8 | rgba[i * 4 + 2], i); // число: RGBA
  const f = createFrame(ref.width, ref.height);
  for (let i = 0; i < f.px.length; i++) {
    const c = back.get(ref.rgba[i * 4] << 16 | ref.rgba[i * 4 + 1] << 8 | ref.rgba[i * 4 + 2]); // число: RGBA
    if (c === undefined) throw new Error(`цвет не из 565 в пикселе ${i}`);
    f.px[i] = c;
  }
  return f;
}

/** Маска непрозрачных пикселей спрайта (ключ) на экране. */
function maskOf(res: Resources, s: MissileSprite, view: { x: number; y: number }): Set<number> {
  const sp = res.sprite(s.file), fr = sp.sprite.frames[s.frame], out = new Set<number>();
  const x0 = s.x - view.x + MAP_WINDOW.x + fr.x, y0 = s.y - view.y + MAP_WINDOW.y + fr.y;
  for (let y = 0; y < fr.height; y++) for (let x = 0; x < fr.width; x++) {
    const X = x0 + x, Y = y0 + y;
    if (fr.pixels[y * fr.width + x] !== 0 && X >= MAP_WINDOW.x && Y >= MAP_WINDOW.y && X < MAP_WINDOW.x + MAP_WINDOW.w && Y < MAP_WINDOW.y + MAP_WINDOW.h)
      out.add(Y * 800 + X); // число: ширина кадра
  }
  return out;
}

interface Score { mask: number; second: number; same: number; sameOne: number; addOk: number; addAll: number }
/** Сверка одного кадра: пиксели под stars3b (с двумя спрайтами порта и с одним stars3b) и пиксели только stars3s. */
function score(res: Resources, sh: Shot, sprites: (sp: ActiveSpell) => MissileSprite[]): Score {
  const m = sh.before, v = m.spells.find(s => s.phase === PHASE.act)!, view = { x: m.vx, y: m.vy };
  const spell = { no: STARS3, phase: v.phase, frame: v.frame, posX: v.x, posY: v.y } as ActiveSpell;
  const list = sprites(spell), ref = frameOf(png(join(DIR, sh.png)));
  const two = { ...ref, px: ref.px.slice() }, one = { ...ref, px: ref.px.slice() };
  paintMissiles(two, res, list, view, MAP_WINDOW);
  paintMissiles(one, res, list.filter(s => s.mode === 'key'), view, MAP_WINDOW);
  const free = (set: Set<number>) => new Set([...set].filter(i => !underCursor(sh.png, i)));
  const b = free(maskOf(res, list.find(s => s.mode === 'key')!, view));
  const addSprite = list.find(s => s.mode === 'add');
  const sMask = addSprite ? free(maskOf(res, addSprite, view)) : new Set<number>();
  let same = 0, sameOne = 0, second = 0, addOk = 0, addAll = 0;
  for (const i of b) { if (two.px[i] === ref.px[i]) same++; if (one.px[i] === ref.px[i]) sameOne++; if (sMask.has(i)) second++; }
  // stars3s поверх фона: канал эталона ≥ канала спрайта (сложение с насыщением)
  const bare = createFrame(); if (addSprite) paintMissiles(bare, res, [addSprite], view, MAP_WINDOW);
  for (const i of sMask) {
    if (b.has(i)) continue;
    addAll++;
    const c = bare.px[i], r = ref.px[i];
    if ((r >> 11) >= (c >> 11) && ((r >> 5) & 0x3f) >= ((c >> 5) & 0x3f) && (r & 0x1f) >= (c & 0x1f)) addOk++; // число: поля 565
  }
  return { mask: b.size, second, same, sameOne, addOk, addAll };
}

describe('Stars3: два спрайта против кадров эталона (e40-stars3)', () => {
  const list = shots();
  it('записи есть', () => { if (!list.length) console.warn(`нет записей ${DIR} — снять: ${RECREATE}`); });
  it.runIf(list.length > 0)('кадр и память одного кадра провинции; вихрь — ближний вид, фаза 2', () => {
    expect(list.length).toBeGreaterThanOrEqual(20); // число: снято 28 кадров двух кастов
    for (const s of list) {
      expect(s.same, s.png).toBe(true);
      expect(s.before.view, s.png).toBe(0);
      expect(s.before.spells.filter(x => x.phase === PHASE.act), s.png).toHaveLength(1);
    }
  });
  it.runIf(list.length > 0)('под stars3b: stars3b ключом + stars3s сложением = эталону во всех пикселях; без stars3s — нет', async () => {
    const res = new Resources(diskFiles());
    await res.load(['data/spell/stars3b.sp0', 'data/spell/stars3b.raw', 'data/spell/stars3s.sp0', 'data/spell/stars3s.raw']);
    let mask = 0, same = 0, sameOne = 0, second = 0, addOk = 0, addAll = 0;
    for (const sh of list) {
      const s = score(res, sh, spellSprites);
      console.log(`${sh.png}: pf ${sh.before.pf}, под stars3b ${s.same}/${s.mask} (только stars3b — ${s.sameOne}; из них под stars3s ${s.second}); только stars3s: канал ≥ ${s.addOk}/${s.addAll}`);
      expect(s.same, sh.png).toBe(s.mask);
      mask += s.mask; same += s.same; sameOne += s.sameOne; second += s.second; addOk += s.addOk; addAll += s.addAll;
    }
    console.log(`итого: под stars3b ${same}/${mask}; с одним stars3b ${sameOne}/${mask}; только stars3s: ${addOk}/${addAll}`);
    expect(second).toBeGreaterThan(0);
    expect(sameOne).toBeLessThan(mask); // без второго спрайта (как до этапа 40) кадр расходится
    expect(addOk).toBe(addAll);
  }, 120_000);
});
