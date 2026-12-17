// Этап 69, замечание 37: тусклые кружки членов отряда против кадров эталона (записи x69-circles и x69-extra,
// stages/69-hotkeys/src/circles_oracle.py и x69_oracle.py; кадры — work/69-hotkeys/circles/*.png, манифест stages/69-hotkeys/out/manifest-circles.sha256;
// клетки, отряды и выделение каждого кадра — из памяти эталона, tests/data/feedback-69-circles.json).
// Состояние: новая партия → вход в 25 (как province-new этапа 6), затем клетки, действие, отряды племени 0 и камера — как в
// памяти эталона в момент кадра; выделены — у кого +0xf8 бит 0x80. Сверка — tests/lib/province-frames.ts verdict (позы
// подбором, маски анимаций построек и бегущей строки). Два прогона: как сейчас и без ветки отряда (leaderOf → нет, как было
// до этапа 69): с веткой остаток меньше там, где выделен командир с отрядом, и тот же там, где нет; в рамках кружков членов
// пиксели порта = эталону.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame, placeVoidMen, type Man } from '../src/core/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { mapWindow, peopleOnScreen, screenFiles, screenFromState, VIEW_FAR, VIEW_NEAR, type ProvinceScreen } from '../src/view/province/index.ts';
import { provRes, verdict } from './lib/province-frames.ts';
import { gameFile, workDir } from './lib/data.ts';

type Digest = { columns: string[]; shots: Record<string, { view: [number, number]; men: number[][]; sha256: string }> };
const D = JSON.parse(readFileSync(new URL('./data/feedback-69-circles.json', import.meta.url), 'utf8')) as Digest;
const HOME = 25, TRIBE = 0; // число: провинция и племя игрока
const DIR = join(workDir(), '69-hotkeys/circles');
const png = (n: string) => join(DIR, `${n}.png`);
/** Остаток окна карты (без боковой панели). Прогон 2026-12-17 04:13 (g-after, none, lead-a, member-a): без ветки отряда — lead-a
 *  223, g-after 238 (тусклые кольца 11 членов не нарисованы); с веткой — 56…58: lead-a и member-a — птица cBird у (310, 105),
 *  g-after — НЛО у (40, 545) (склейка verdict их не рисует, как province-new/near-a этапа 6); в рамках кружков отличий нет.
 *  Прогон 2026-12-17 06:14 (x69_oracle.py: two, alone, lead-far): two — 0 (без ветки на 332 больше: кольца 22 членов двух
 *  отрядов); alone — 80, птица cBird у (360, 240) (у командира без отряда кружок только свой, без ветки — то же); lead-far — 69:
 *  командир 756 и член 759 шли во время снимка (x69_oracle.py: «двигались во время кадра [756, 759]»), дальний вид веткой не
 *  меняется. */
const MAP_RESIDUAL: Record<string, number> = { 'g-after': 58, none: 0, 'lead-a': 56, 'member-a': 56, two: 0, alone: 80, 'lead-far': 69 }; // число: записанные остатки кадров
const SEL_OFF = { x: 12, y: 24 }, SEL_W = 24, SEL_H = 32; // число: select.raw 24×32 в центр − (0xc, 0x18) (cMan::Paint)

/** Состояние кадра `name`: init → вход → клетки/действие/направление/отряды/камера из памяти эталона. */
async function screenOf(name: string, squadBranch = true): Promise<{ sc: ProvinceScreen; selected: Set<number>; leaderOf: Map<number, number> }> {
  const shot = D.shots[name], col = (k: string) => D.columns.indexOf(k);
  const s = loadGame(gameFile('data/campaign/init.dat'));
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  placeVoidMen(s.save, HOME, provinceTerrain(res, s.save.game.realm.provinces.items[HOME]));
  const p = s.save.game.realm.provinces.items[HOME];
  const byIndex = new Map<number, Man>();
  for (const l of p.men) for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]) byIndex.set(m.index, m);
  const selected = new Set<number>(), leaderOf = new Map<number, number>();
  for (const r of shot.men) {
    const m = byIndex.get(r[col('index')]);
    if (!m) continue;
    m.x = r[col('x')]; m.y = r[col('y')]; m.building = r[col('building')]; m.doing = r[col('doing')]; m.dir = r[col('dir')];
    if (r[col('selected')]) selected.add(m.index);
    if (r[col('leader')] > 0) leaderOf.set(m.index, r[col('leader')]);
  }
  // отряды племени 0 — по полю +0xc эталона
  const l = p.men[TRIBE], all = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];
  for (const g of l.groups) g.members = all.filter(m => leaderOf.get(m.index) === g.leader.index);
  const inSquad = new Set(l.groups.flatMap(g => g.members));
  l.singles = all.filter(m => !l.groups.some(g => g.leader === m) && !inSquad.has(m));
  const far = name.endsWith('-far');
  let sc = screenFromState(s, HOME);
  sc = { ...sc, panel: true, viewId: far ? VIEW_FAR : VIEW_NEAR, view: { x: shot.view[0], y: shot.view[1] }, top: { ...sc.top, view: far ? VIEW_FAR : VIEW_NEAR },
    people: { ...sc.people, selected, ...(squadBranch ? {} : { leaderOf: () => undefined }) } };
  return { sc, selected, leaderOf };
}


describe('кружки отряда против кадров эталона x69-circles', () => {
  for (const name of Object.keys(D.shots)) {
    it(name, async () => {
      const a = await screenOf(name), b = await screenOf(name, false);
      const now = (await verdict(a.sc, 'x69', name, png(name))).v, was = (await verdict(b.sc, 'x69', name, png(name))).v;
      const squadSel = [...a.leaderOf].filter(([, l]) => a.selected.has(l)).map(([m]) => m);
      console.log(`x69/${name}: выделены ${[...a.selected]}; членов выделенных командиров ${squadSel.length}; остаток ${now.residual} (без ветки отряда ${was.residual}), интерфейс ${now.ui}`);
      // боковая панель у эталона открыта и заполнена (выделенная постройка / человек) — её пиксели в остатке (ui) с веткой и без одинаковы
      expect(now.ui).toBe(was.ui);
      expect(now.residual - now.ui, 'остаток карты (без панели) — записанный').toBe(MAP_RESIDUAL[name]);
      if (squadSel.length && a.sc.viewId === VIEW_NEAR) expect(now.residual).toBeLessThan(was.residual);
      else expect(now.residual).toBe(was.residual); // нет членов выделенного командира или дальний вид — кадр тот же
    }, 300_000); // число: подбор поз людей
  }

  it('lead-a, g-after, two: в рамках select.raw членов отряда кадр порта = кадру эталона (кроме фигур соседей и НЛО)', async () => {
    for (const name of ['lead-a', 'g-after', 'two']) {
      const a = await screenOf(name);
      const { frame } = await verdict(a.sc, 'x69', name, png(name));
      const ref = decodePng(new Uint8Array(readFileSync(png(name))));
      const win = mapWindow(true), on = peopleOnScreen(a.sc.province, a.sc.view, win);
      const members = on.filter(o => a.selected.has(a.leaderOf.get(o.man.index) ?? -1));
      expect(members.length).toBeGreaterThan(3); // число: отряд на экране
      let n = 0, same = 0;
      for (const { c } of members) for (let y = c.y - SEL_OFF.y; y < c.y - SEL_OFF.y + SEL_H; y++) for (let x = c.x - SEL_OFF.x; x < c.x - SEL_OFF.x + SEL_W; x++) {
        if (y < win.y || y >= win.y + win.h || x < win.x || x >= win.x + win.w) continue;
        const i = y * 800 + x, r = ref.rgba[i * 4], g = ref.rgba[i * 4 + 1], bl = ref.rgba[i * 4 + 2]; // число: ширина кадра, RGBA
        const px = frame.px[i], pr = ((px >> 11) * 255 / 31) | 0, pg = (((px >> 5) & 63) * 255 / 63) | 0, pb = ((px & 31) * 255 / 31) | 0; // число: 565 → 888
        n++; if (Math.abs(pr - r) <= 8 && Math.abs(pg - g) <= 8 && Math.abs(pb - bl) <= 8) same++; // число: допуск округления 565
      }
      console.log(`x69/${name}: рамки кружков ${members.length} членов — ${same}/${n} пикс. как у эталона`);
      expect(same / n).toBeGreaterThan(0.97); // число: остаток — позы соседей, перекрытия
    }
  }, 600_000);
});

it('запись x69-circles: кадры на месте и те же (sha256; иначе — stages/69-hotkeys/src/circles_oracle.py run)', () => {
  expect(Object.keys(D.shots).sort()).toEqual(['alone', 'g-after', 'lead-a', 'lead-far', 'member-a', 'none', 'two']); // two, alone, lead-far — x69_oracle.py
  for (const n of Object.keys(D.shots)) {
    expect(existsSync(png(n)), `нет ${png(n)}`).toBe(true);
    expect(createHash('sha256').update(readFileSync(png(n))).digest('hex'), `${n}.png — не тот кадр`).toBe(D.shots[n].sha256);
  }
});
