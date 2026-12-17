// Этап 71, замечание человека 39 «юнитов „ювелир“ невозможно выделить» (stages/71-feedback-15/out/research-39.md). Вход в 25
// состояний каталога (states/built/feedback-71.ts) всеми модулями игры, затем ввод провинции тем же кодом страницы игры
// (provMouseDown / provMouseUpHit — FUN_081e0510: щелчок — человек под курсором FUN_081dd510 → SelectedMen.Add FUN_081c03f0;
// рамка — FUN_081dde10). У оригинала ✅ (запись x39-jeweler, stages/71-feedback-15/src/oracle39.py): каждая каста рабочих и
// мастеров вне постройки выделяется щелчком и рамкой; ювелир за работой — внутри ювелирной (+0xe9), его не выделить ни
// щелчком, ни рамкой (фигурки у ювелирной — анимация постройки, щелчок по ним выбирает постройку; ✅ запись x39-human на
// save02 человека).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { provInputIdle, provMouseDown, provMouseUpHit, type ProvCamLike, type ProvinceCtx } from '../src/app/province-input.ts';
import { menOf, type GameState, type Man, type Province } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { Resources } from '../src/view/index.ts';
import { cellCenter, MAN_H, MAN_W, manAtNear, manRect, mapWindow, sceneMap, screenFiles } from '../src/view/province/index.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB71_JEWELER, FB71_JEWELERS, FB71_STATES, FB71_WORKERS } from '../states/built/feedback-71.ts';

const HOME = 25, PLAYER = 0; // число: провинция 25, племя игрока
const files = diskFiles();
/** Сохранения человека, на которых он видел «ювелиров не выделить» (суммы — stages/71-feedback-15/out/manifest-39.sha256;
 *  в git их нет — без них тесты пропускаются). */
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
const HUMAN_SAVES = Array.from({ length: 10 }, (_, k) => `save0${k}.tsg`).filter(n => existsSync(`${HUMAN}/${n}`)); // число: слоты 0–9
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (HUMAN_SAVES.includes(n) ? new Uint8Array(readFileSync(`${HUMAN}/${n}`)) : null),
};
const cat = buildCatalog(readOracleDescs(), HUMAN_SAVES);

/** Состояние после входа в 25 (расстановка FUN_081ca040, работники — в постройки) и нескольких кадров. */
async function entered(state: string, prov = HOME): Promise<GameState> {
  return (await openSession(cat, src, parseAddress(`view=play&state=${state}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${prov}&t=3`))).state;
}
const own = (p: Province): Man[] => menOf(p.men[PLAYER]);

async function ctxOf(p: Province): Promise<ProvinceCtx> {
  const res = new Resources(files);
  await res.load(screenFiles(p));
  return { res, province: p, grid: sceneMap(res, p).grid, playerTribe: PLAYER, speed: 0 };
}
/** Камера: точка мира w — в середине окна карты. */
const camAt = (w: { x: number; y: number }): ProvCamLike => ({
  view: { x: w.x - 300, y: w.y - 250 }, viewId: 0, panel: false, selectedMen: [], selectedBuilding: null, input: provInputIdle(), // число: середина окна
});
const toScreen = (c: ProvCamLike, w: { x: number; y: number }) => { const win = mapWindow(false); return { x: w.x - c.view.x + win.x, y: w.y - c.view.y + win.y }; };
/** Левый щелчок в точку мира (провинция, ближний вид). */
function click(ctx: ProvinceCtx, w: { x: number; y: number }) {
  let c = camAt(w);
  const p = toScreen(c, w);
  c = provMouseDown(c, p, 0, ctx);
  return provMouseUpHit(c, p, 0, 0, ctx).cam;
}
/** Рамка (мир a → b) левой кнопкой. */
function box(ctx: ProvinceCtx, a: { x: number; y: number }, b: { x: number; y: number }) {
  let c = camAt(a);
  c = provMouseDown(c, toScreen(c, a), 0, ctx);
  return provMouseUpHit(c, toScreen(c, b), 0, 0, ctx).cam;
}
/** Рамка касты человека (FUN_080991d0) в мире — от центра его клетки. */
const rectOf = (m: Man) => manRect(m, cellCenter(m.x, m.y, MAN_W, MAN_H));
/** Точка рамки человека, где щелчок находит его (не закрыт рамками людей, обходимых позже) — или null. */
function pointOn(p: Province, m: Man): { x: number; y: number } | null {
  const r = rectOf(m);
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (manAtNear({ x, y }, p, { pose: combatPose }) === m) return { x, y };
  return null;
}

describe('замечание 39: ювелир и все касты рабочих и мастеров выделяются щелчком и рамкой', () => {
  it('состояния этапа — в каталоге и открываются в лаборатории (вход в 25)', async () => {
    for (const b of FB71_STATES) {
      expect(BUILT_STATES).toContain(b);
      const s = await entered(`built/${b.id}`);
      expect(s.save.game.realm.provinces.items[HOME].men[PLAYER]).toBeTruthy();
    }
  }, 300_000);

  it('fb71-castes: каждый (16 каст) — щелчком по своей рамке выделен он один; рамкой вокруг — он в наборе', async () => {
    const s = await entered('built/fb71-castes'), p = s.save.game.realm.provinces.items[HOME], ctx = await ctxOf(p);
    const men = own(p).filter(m => FB71_WORKERS.includes(m.caste) && m.building === 0 && m.x !== 0xffff); // число: «нет места»
    expect(new Set(men.map(m => m.caste))).toEqual(new Set(FB71_WORKERS));
    for (const c of FB71_WORKERS) {
      const m = men.filter(x => x.caste === c).find(x => pointOn(p, x))!;
      expect.soft(m, `каста ${c}: есть точка рамки`).toBeTruthy();
      if (!m) continue;
      expect.soft(click(ctx, pointOn(p, m)!).selectedMen, `каста ${c}: щелчок`).toEqual([m.index]);
      const r = rectOf(m);
      expect.soft(box(ctx, { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y + r.h }).selectedMen, `каста ${c}: рамка`).toContain(m.index);
    }
  }, 300_000);

  it('fb71-jeweler-out: ювелир без места работы — щелчок и рамка выделяют его', async () => {
    const s = await entered('built/fb71-jeweler-out'), p = s.save.game.realm.provinces.items[HOME], ctx = await ctxOf(p);
    const j = own(p).find(m => m.caste === FB71_JEWELER)!;
    expect(j.building).toBe(0);
    expect(click(ctx, pointOn(p, j)!).selectedMen).toEqual([j.index]);
    const r = rectOf(j);
    expect(box(ctx, { x: r.x - 4, y: r.y - 4 }, { x: r.x + r.w + 4, y: r.y + r.h + 4 }).selectedMen).toContain(j.index); // число: запас 4 пикс.
  }, 300_000);

  it('fb71-jeweler-work / -walk: ювелир с местом работы — при входе в ювелирной (+0xe9), ни щелчком, ни рамкой не выделить ✅ x39-human', async () => {
    for (const [id, n] of [['fb71-jeweler-work', FB71_JEWELERS], ['fb71-jeweler-walk', 1]] as const) {
      const s = await entered(`built/${id}`), p = s.save.game.realm.provinces.items[HOME], ctx = await ctxOf(p);
      const gs = p.buildings.at(-1)!, js = own(p).filter(m => m.caste === FB71_JEWELER);
      expect(js.length).toBe(n);
      for (const j of js) expect(j.building, id).toBe(gs.index);
      // щелчки по сетке точек ювелирной и вокруг — ювелир не выделяется, на ювелирной выбирается она
      const c = cellCenter(gs.x, gs.y); // клетка карты постройки; сетка ±120 пикс. покрывает её
      let onBld = 0;
      for (let dy = -120; dy <= 120; dy += 8) for (let dx = -120; dx <= 120; dx += 8) { // число: сетка щелчков
        const cam = click(ctx, { x: c.x + dx, y: c.y + dy });
        for (const j of js) expect(cam.selectedMen).not.toContain(j.index);
        if (cam.selectedBuilding === gs.index) onBld++;
      }
      expect(onBld, `${id}: щелчки по ювелирной выбирают её`).toBeGreaterThan(0);
      expect(box(ctx, { x: c.x - 200, y: c.y - 200 }, { x: c.x + 200, y: c.y + 200 }).selectedMen.filter(i => js.some(j => j.index === i))).toEqual([]); // число: рамка ±200 пикс.
    }
  }, 300_000);

  // Сохранения человека (work/human-saves): ювелиры — в save00/03/04/05/08/09 (пр. 22, 20 шт., без работы), save01/02/06/07
  // (пр. 0, 6, 43). В save02 в пр. 43 все 15 — в трёх ювелирных (за работой), в save01 те же 15 стоят у ювелирных без работы.
  const HAS = (n: string) => HUMAN_SAVES.includes(n);
  const H43 = 43; // число: провинция 43 сохранений человека (три ювелирные 802, 1089, 1090)

  it.skipIf(!HAS('save01.tsg'))('сохранение человека save01, пр. 43: 15 ювелиров у ювелирных без работы — каждый выделяется щелчком и рамкой', async () => {
    const s = await entered('human/save01.tsg', H43), p = s.save.game.realm.provinces.items[H43], ctx = await ctxOf(p);
    const js = own(p).filter(m => m.caste === FB71_JEWELER);
    expect(js.length).toBe(15); // число: 15 ювелиров в сохранении
    for (const j of js) {
      expect(j.building).toBe(0);
      const at = pointOn(p, j);
      expect.soft(at, `№${j.index}: точка рамки`).toBeTruthy();
      if (!at) continue;
      expect.soft(click(ctx, at).selectedMen, `№${j.index}: щелчок`).toEqual([j.index]);
      const r = rectOf(j);
      expect.soft(box(ctx, { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y + r.h }).selectedMen, `№${j.index}: рамка`).toContain(j.index);
    }
  }, 300_000);

  it.skipIf(!HAS('save02.tsg'))('сохранение человека save02, пр. 43: 15 ювелиров внутри ювелирных — щелчок по фигуркам выбирает ювелирную, ювелира — нет', async () => {
    const s = await entered('human/save02.tsg', H43), p = s.save.game.realm.provinces.items[H43], ctx = await ctxOf(p);
    const js = own(p).filter(m => m.caste === FB71_JEWELER);
    expect(js.length).toBe(15); // число: то же
    const gss = p.buildings.filter(b => js.some(j => j.building === b.index));
    expect(gss.length).toBe(3); // число: три ювелирные
    for (const gs of gss) {
      const c = cellCenter(gs.x, gs.y);
      let onBld = 0;
      for (let dy = -120; dy <= 120; dy += 12) for (let dx = -120; dx <= 120; dx += 12) { // число: сетка щелчков
        const cam = click(ctx, { x: c.x + dx, y: c.y + dy });
        expect(cam.selectedMen.filter(i => js.some(j => j.index === i))).toEqual([]);
        if (cam.selectedBuilding === gs.index) onBld++;
      }
      expect(onBld, `ювелирная ${gs.index}`).toBeGreaterThan(0);
    }
  }, 300_000);

  it.skipIf(!HAS('save02.tsg'))('save02, пр. 43: стрелка «−» панели ювелирной (assignWorkers 0) — ювелиры выходят и выделяются щелчком (как в save01)', async () => {
    const G = 802; // число: ювелирная 802 сохранения (5 ювелиров внутри)
    const ses = await openSession(cat, src, parseAddress(`view=play&state=human/save02.tsg&modules=${PLAY_MODULES}&cmd=enterProvince:province=${H43}` +
      `&cmd=2@assignWorkers:tribe=0,province=${H43},building=${G},caste=${FB71_JEWELER},count=0&t=60`)); // число: такты до выхода
    const p = ses.state.save.game.realm.provinces.items[H43], ctx = await ctxOf(p);
    const js = own(p).filter(m => m.caste === FB71_JEWELER && m.workBuilding === 0);
    expect(js.length).toBe(5); // число: вышли все пятеро
    for (const j of js) {
      expect(j.building).toBe(0);
      const at = pointOn(p, j);
      if (!at) continue; // стоят толпой у двери — закрытого проверит соседний
      expect.soft(click(ctx, at).selectedMen, `№${j.index}`).toEqual([j.index]);
    }
    expect(js.filter(j => pointOn(p, j)).length).toBeGreaterThan(0);
  }, 300_000);

  it.skipIf(!HUMAN_SAVES.length)('все сохранения человека: в провинциях с ювелирами каждый свой человек вне постройки выделяется щелчком', async () => {
    for (const n of HUMAN_SAVES) {
      const s0 = await entered(`human/${n}`, HOME);
      const provs = s0.save.game.realm.provinces.items.flatMap((p, i) => (own(p).some(m => m.caste === FB71_JEWELER) ? [i] : []));
      for (const P of provs) {
        const s = await entered(`human/${n}`, P), p = s.save.game.realm.provinces.items[P], ctx = await ctxOf(p);
        const out = own(p).filter(m => m.building === 0 && m.x !== 0xffff); // число: «нет места»
        expect(out.length, `${n} пр. ${P}`).toBeGreaterThan(0);
        const bad: string[] = [];
        const seen = new Set<number>();
        for (const m of out) {
          if (seen.has(m.caste) && m.caste !== FB71_JEWELER) continue; // щелчок — по одному каждой касты, ювелиры — все
          const at = pointOn(p, m);
          if (!at) continue; // закрыт рамками других (толпа) — его проверит рамка ниже
          seen.add(m.caste);
          const sel = click(ctx, at).selectedMen;
          if (!(sel.length === 1 && sel[0] === m.index)) bad.push(`№${m.index} каста ${m.caste}: ${sel}`);
        }
        expect(bad, `${n} пр. ${P}`).toEqual([]);
        for (const j of out.filter(m => m.caste === FB71_JEWELER)) {
          const r = rectOf(j);
          expect.soft(box(ctx, { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y + r.h }).selectedMen, `${n} пр. ${P} №${j.index}: рамка`).toContain(j.index);
        }
      }
    }
  }, 900_000);
});
