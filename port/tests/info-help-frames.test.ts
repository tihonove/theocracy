// Этап 31, кусок Б, критерий 8: полоса подсказок экрана Province Info против эталона
// (stages/31-ui-tails-2/src/provinfo_help.py → work/31-ui-tails-2/provinfo-help, манифест out/manifest-provinfo-help.sha256).
// 1) Строка +0x78 полосы Info (DAT_084c9134 на время экрана) из памяти игры по сетке точек экрана (шаг 16, 50 × 37) в трёх
//    состояниях: новая партия (провинция 25, наместника нет), сохранение a5-new этапа 14 с наместником (включён / выключен) —
//    против строки infoHelpAt порта в той же точке (то же состояние: init.dat / то же сохранение).
// 2) Кадры: нижняя полоса (0, 0x240, 800×24) — 100 % при одном из значений +0x84 между метками памяти до и после снимка
//    (маска — только курсор, если он на самой полосе); строка из памяти = строке порта.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame, type GameState } from '../src/core/index.ts';
import { infoHelpAt } from '../src/app/info-help.ts';
import { msgBarEmpty, msgBarHover, msgBarTick, paintMsgBar, type MsgBar } from '../src/app/msgbar.ts';
import { withGovernor } from '../src/app/info-help-lab.ts';
import type { PanelCtx } from '../src/view/panels/index.ts';
import { msgBarFiles } from '../src/view/province/index.ts';
import type { Frame, Rect } from '../src/view/index.ts';
import { gameFile, workDir } from './lib/data.ts';
import { loadSave } from './lib/province-frames.ts';
import { diffArea, dump, infoFrame, panelCtx } from './lib/panel-frames.ts';

const DIR = join(workDir(), '31-ui-tails-2/provinfo-help');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/provinfo_help.py shoot new a5 scan';
const BAR: Rect = { x: 0, y: 0x240, w: 800, h: 24 }; // число: cVOProvMsgBar (0, 0x240), fopanel3.raw — сверяемая полоса
const CURSOR = 40; // число: маска курсора 40×40 от точки наведения — только если курсор на самой полосе
const PROV = 0x19; // число: провинция 25
const A5 = '14-panels/frames/a5-new/save.tsg';
const png = (p: string) => { const b = readFileSync(p); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };

/** Состояние порта сцены эталона: новая партия — init.dat; a5-* и realm — сохранение a5-new (governorOn по сцене). */
function stateOf(scene: string): GameState {
  if (scene === 'new') return loadGame(gameFile('data/campaign/init.dat'));
  return withGovernor(loadSave(A5), PROV, scene === 'a5-on' ? 1 : 0);
}
const ctxs = new Map<string, Promise<PanelCtx>>();
async function ctxOf(scene: string): Promise<PanelCtx> {
  if (!ctxs.has(scene)) ctxs.set(scene, (async () => { const c = await panelCtx(stateOf(scene)); await c.res.load(msgBarFiles()); return c; })());
  return ctxs.get(scene)!;
}

/** Расхождения строки по сетке (сцена → «x,y» → почему). Пусто — все точки сошлись. */
const SCAN_MISMATCH: Record<string, Record<string, string>> = {};

describe('Province Info: строка полосы в памяти эталона по сетке точек', () => {
  for (const scene of ['new', 'a5-on', 'a5-off']) {
    const file = join(DIR, `${scene}.json`);
    it.runIf(existsSync(file))(`${scene}: строка +0x78 = infoHelpAt порта во всех точках (кроме записанных)`, async () => {
      const c = await ctxOf(scene);
      const pts = JSON.parse(readFileSync(file, 'utf8')).points as [number, number, string | null][];
      expect(pts.length).toBe(50 * 37); // число: сетка 8…792 × 8…584 шаг 16
      const bad: Record<string, string> = {};
      for (const [x, y, s] of pts) {
        const h = infoHelpAt(c, { x, y })?.text ?? null;
        if (h !== s) bad[`${x},${y}`] = `эталон ${JSON.stringify(s)}, порт ${JSON.stringify(h)}`;
      }
      console.log(`${scene}: ${pts.length - Object.keys(bad).length}/${pts.length}, строк ${new Set(pts.map(p => p[2])).size}`);
      expect(Object.keys(bad).sort(), JSON.stringify(bad, null, 1)).toEqual(Object.keys(SCAN_MISMATCH[scene] ?? {}).sort());
    }, 120_000);
  }
});

interface Mark { help?: string | null; helpT?: number; same?: number; msgs?: unknown[] }
interface Shot { png: string; scene: string; tag: string; at: [number, number]; before: Mark; after: Mark }
const index = (): Shot[] => (existsSync(join(DIR, 'frames/index.json')) ? JSON.parse(readFileSync(join(DIR, 'frames/index.json'), 'utf8')) as Shot[] : []);

/** Полоса Info с подсказкой порта под курсором, показанной `same` Process подряд (сообщений нет). */
function barWith(c: PanelCtx, at: { x: number; y: number }, same: number): MsgBar {
  const b = msgBarTick(msgBarHover(msgBarEmpty(), infoHelpAt(c, at), true));
  return { ...b, same };
}

describe('Province Info: кадры полосы эталона (нижняя полоса 100 %)', () => {
  const shots = index();
  it('кадры есть: не меньше 2 состояний, не меньше 6 точек', () => {
    if (!shots.length) { console.warn(`нет кадров ${DIR} — снять: ${RECREATE}`); return; }
    expect(new Set(shots.map(s => s.scene)).size).toBeGreaterThanOrEqual(2); // число: состояний
    expect(shots.length).toBeGreaterThanOrEqual(6); // число: точек
  });
  for (const s of shots) {
    it(`${s.scene}/${s.tag} (${s.at.join(',')}): «${s.before.help}»`, async () => {
      const c = await ctxOf(s.scene), at = { x: s.at[0], y: s.at[1] };
      expect(s.before.msgs ?? [], 'сообщений в полосе Info нет').toEqual([]);
      expect(infoHelpAt(c, at)?.text ?? null, 'строка памяти = строка порта').toBe(s.before.help ?? null);
      const ref = png(join(DIR, 'frames', s.png));
      const base = infoFrame(c), f: Frame = { ...base, px: new Uint16Array(base.px) };
      const masks = at.y + CURSOR > BAR.y ? [{ x: at.x, y: at.y, w: CURSOR, h: CURSOR }] : [];
      const lo = Math.min(s.before.same ?? 0, s.after.same ?? 0), hi = Math.max(s.before.same ?? 0, s.after.same ?? 0);
      let hit: number | null = null;
      for (let k = lo; k <= hi && hit === null; k++) {
        f.px.set(base.px);
        paintMsgBar(f, c.res, barWith(c, at, k));
        if (diffArea(f, ref, BAR, masks).residual === 0) hit = k;
      }
      if (hit === null) dump(`info-help-${s.scene}-${s.tag}-miss`, f);
      expect(hit, `полоса 100 % при +0x84 ∈ [${lo}, ${hi}]`).not.toBeNull();
    }, 60_000);
  }
});
