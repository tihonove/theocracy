// Этап 51, кусок Т, критерий 12: засветка чужих построек вплотную по событиям шага — эталон против порта кадр в кадр.
// Сцены t-fogwalk* (stages/51-verify-tails-2/src/t_oracle.py): провинция 25 «чужая» (постройки и люди — племени 3), две новые
// Mstore вплотную, жрец (единственный глаз игрока) идёт мимо приказом эталона. Запись: по кадрам +0x11 (видимых клеток следа),
// +0x15 (засвечена) построек и счётчики глаз клеток окна. Порт: живой туман симуляции (core/fog.ts fogSync, шов
// CombatModule.fogFrame) — по кадрам те же числа; счёт с нуля (сумма кругов по местам — вид до этапа) расходится.
// Записи — work/51-verify-tails-2/t/spells (нет — пропуск); разбор — stages/51-verify-tails-2/out/part-t-fog.md.
import { describe, expect, it } from 'vitest';
import { fogCell } from '../src/core/index.ts';
import { fitMoves, freshLit, hasT51, loadT51, manOf, provOf, runT51 } from './lib/t51.ts';

const SCENES = ['t-fogwalk', 't-fogwalk2', 't-fogwalk3'];
const A = 1000, B = 1001; // число: номера новых построек сцены (t_oracle.py foe25_js)

describe('этап 51, кр. 12: засветка построек вплотную по событиям шага = эталон', () => {
  for (const name of SCENES) {
    it.skipIf(!hasT51(name))(`${name}: +0x15 и +0x11 обеих построек и счётчики окна — каждый кадр`, async () => {
      const sc = loadT51(name);
      await fitMoves(sc);
      const meta = sc.steps.find(s => s.kind === 'win') as { win?: number[]; f: number } | undefined;
      const bad: string[] = [];
      let frames = 0, freshDiff = 0, walked = 0, cells = 0;
      let ia = -1, ib = -1;
      await runT51(sc, (p, f, r) => {
        if (!r?.blds) return;
        const pr = provOf(p.s, sc.prov), lf = pr.fogLive;
        if (ia < 0) { ia = pr.buildings.findIndex(b => b.index === A); ib = pr.buildings.findIndex(b => b.index === B); }
        if (!lf) { bad.push(`@${f}: нет живого тумана`); return; }
        frames++;
        const o = [r.blds[A], r.blds[B]], port = [[lf.bCount[ia], lf.lit[ia]], [lf.bCount[ib], lf.lit[ib]]];
        const want = o.map(x => [x[0], x[1]]);
        if (JSON.stringify(port) !== JSON.stringify(want)) bad.push(`@${f}: порт ${JSON.stringify(port)} эталон ${JSON.stringify(want)}`);
        const fr = freshLit(p, sc.prov);
        if (fr[ia] !== o[0][1] || fr[ib] !== o[1][1]) freshDiff++;
        const pm = manOf(p.s, sc.prov, sc.priest), om = r.men[String(sc.priest)];
        if (pm && om && (pm.x !== om.x || pm.y !== om.y)) bad.push(`@${f}: жрец порт (${pm.x},${pm.y}) эталон (${om.x},${om.y})`);
        if (om && f > 0) walked++;
        if (r.cells && meta?.win && f > meta.f) { // окно сцены — с шага win (до него трасса держит окно прошлой сцены)
          const [x0, y0] = meta.win, g = { w: p.world.terrain(sc.prov, true)!.w, h: 0 };
          r.cells.forEach((row, dy) => row.forEach((c, dx) => {
            const k = lf.count[fogCell(g, x0 + dx, y0 + dy)];
            cells++;
            if (k !== c) bad.push(`@${f}: клетка (${x0 + dx},${y0 + dy}) порт ${k} эталон ${c}`);
          }));
        }
      });
      expect(bad.slice(0, 12)).toEqual([]);
      expect(frames).toBeGreaterThan(100);
      expect(walked).toBeGreaterThan(0);
      expect(cells).toBeGreaterThan(frames * 100); // число: окно ≥ 10×10 клеток каждый кадр
      console.log(`${name}: кадров ${frames}, счёт с нуля расходится с эталоном в ${freshDiff}`);
      if (name === 't-fogwalk') expect(freshDiff).toBeGreaterThan(0); // счёт с нуля (вид до этапа) — не то, что у эталона
    }, 300_000);
  }
});
