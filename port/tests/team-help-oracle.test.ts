// Этап 32, кусок Б, критерий 8: строка полосы cVOTHHelpBar окна построений из памяти эталона по сетке точек
// (stages/32-teamhandler/src/teamhelp_oracle.py → work/32-teamhandler/teamhelp/{none,hero}.json, манифест
// stages/32-teamhandler/out/manifest-teamhelp.sha256): объект полосы на стеке FUN_08180230 (vptr 0x836a880), строка +0x78 в
// каждой точке сетки 8…792 × 8…584 шаг 16 (50 × 37) — против teamHelpText порта в той же точке (то же состояние: init.dat,
// лидер окна — нет / герой №768).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame } from '../src/core/index.ts';
import { teamHelpText, teamViewOf } from '../src/app/teamhandler.ts';
import { teamFiles } from '../src/view/panels/windows/index.ts';
import { gameFile, workDir } from './lib/data.ts';
import { panelCtx } from './lib/panel-frames.ts';

const DIR = join(workDir(), '32-teamhandler/teamhelp');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/32-teamhandler/src/teamhelp_oracle.py shoot';
const HERO = 768; // число: герой №768 (Alt+h)
const POINTS = 50 * 37; // число: сетка 8…792 × 8…584, шаг 16

describe('окно построений: строка полосы в памяти эталона по сетке точек', () => {
  it('записи есть (иначе — команда пересъёмки)', () => {
    if (!existsSync(join(DIR, 'none.json'))) console.warn(`нет записей ${DIR} — снять: ${RECREATE}`);
  });
  for (const [scene, leader] of [['none', 0], ['hero', HERO]] as const) {
    const file = join(DIR, `${scene}.json`);
    it.runIf(existsSync(file))(`${scene}: строка +0x78 = строке порта во всех точках`, async () => {
      const s = loadGame(gameFile('data/campaign/init.dat'));
      const c = await panelCtx(s);
      await c.res.load(teamFiles());
      const v = teamViewOf(s, c.province, 0, { leader, drag: 0, blink: false, ldrScroll: 0, lonelyScroll: 0 });
      const pts = JSON.parse(readFileSync(file, 'utf8')).points as [number, number, string | null][];
      expect(pts.length).toBe(POINTS);
      const bad: string[] = [];
      for (const [x, y, str] of pts) {
        const h = teamHelpText(c, v, x, y);
        if (h !== str) bad.push(`${x},${y}: эталон ${JSON.stringify(str)}, порт ${JSON.stringify(h)}`);
      }
      console.log(`${scene}: ${pts.length - bad.length}/${pts.length}, строк ${new Set(pts.map(p => p[2])).size}`);
      expect(bad.slice(0, 40)).toEqual([]);
    }, 120_000);
  }
});
