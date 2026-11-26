// Этап 32, кусок Б, критерий 7: окно построений TeamHandler против кадров эталона этапа 31 (27 кадров, 3 состояния:
// none — t без выделения, hero — Alt+h, t (лидер окна — герой №768), comm — Alt+l (три командира), t; курсор в 9 точках —
// полоса cVOTHHelpBar; hero-formN — щелчки по кнопкам строев). Манифест: stages/31-ui-tails-2/out/manifest-teamhandler.sha256,
// пересъёмка — stages/31-ui-tails-2/out/scenarios.md (Г3). Состояние порта — новая партия (init.dat), провинция 25.
// Сравнение — весь кадр 800×600; маска — только курсор (move.spn, TH_CURSOR от точки). Мигание выделения лидера
// (select.raw / select2.raw на каждый Paint) — кадр должен совпасть с одной из двух фаз.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame, menOf, type GameState } from '../src/core/index.ts';
import { createFrame, type Rect } from '../src/view/index.ts';
import { paintPanel, type PanelCtx } from '../src/view/panels/index.ts';
import { teamFiles, teamPanel, teamPressed } from '../src/view/panels/windows/index.ts';
import { teamHelpText, teamOpen, teamViewOf, type TeamWin } from '../src/app/teamhandler.ts';
import { gameFile, workDir } from './lib/data.ts';
import { diffArea, dump, panelCtx } from './lib/panel-frames.ts';

const DIR = join(workDir(), '31-ui-tails-2/teamhandler');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/teamhandler_oracle.py shoot';
const png = (p: string) => { const b = readFileSync(p); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const HERO = 768; // число: герой Spearman_Hero №768 (Alt+h, teamhandler_oracle.py)
const CURSOR = { dx: 0, dy: 0, w: 29, h: 26 }; // число: маска курсора move.spn (29×26 от точки: всё отличие кадров none-h*/hero-h* без маски — ровно этот прямоугольник)
const SCREEN: Rect = { x: 0, y: 0, w: 800, h: 600 }; // число: экран

interface Shot { png: string; at: [number, number] }
const index = (): Shot[] => existsSync(join(DIR, 'index.json')) ? JSON.parse(readFileSync(join(DIR, 'index.json'), 'utf8')) as Shot[] : [];

/** Сцена кадра: выделение перед t и активная сетка героя после щелчков по радио строев (FORM в teamhandler_oracle.py:
 *  x = 0x5b + 14 + 28·i — кнопки по 24 пикс.: i = 0…2 — кнопки 0…2, i = 3 (x = 189) — мимо радио (91…186)). */
function scene(png: string): { sel: number[]; grid?: number } | null {
  if (png.endsWith('-closed.png')) return null; // после Exit — провинция, не окно
  if (png.startsWith('none') || png.startsWith('comm')) return { sel: png.startsWith('comm') ? [-1] : [] };
  const m = /^hero-form(\d)/.exec(png);
  if (m) return { sel: [HERO], grid: [0, 1, 2, 2][Number(m[1])] }; // число: сетка после щелчка i
  return { sel: [HERO] };
}

let ctx: Promise<{ s: GameState; c: PanelCtx }> | null = null;
function base() {
  return ctx ??= (async () => {
    const s = loadGame(gameFile('data/campaign/init.dat'));
    const c = await panelCtx(s);
    await c.res.load(teamFiles());
    return { s, c };
  })();
}

describe('окно построений: кадры эталона (статичные области 100 %)', () => {
  const shots = index();
  it('кадры есть: 27, состояний не меньше 2', () => {
    if (!shots.length) { console.warn(`нет кадров ${DIR} — снять: ${RECREATE}`); return; }
    expect(shots.length).toBe(27); // число: кадров этапа 31
  });
  for (const sh of shots) {
    const sc = scene(sh.png);
    if (!sc) continue;
    it(`${sh.png} (${sh.at.join(',')})`, async () => {
      const { s, c } = await base();
      const p = s.save.game.realm.provinces.items[c.province]!;
      // comm: три командира племени (Alt+l)
      const sel = sc.sel[0] === -1 ? p.men[0]!.groups.map(g => g.leader.index).filter(i => i !== HERO).slice(0, 3) : sc.sel; // число: три командира
      const leader = sc.grid !== undefined ? menOf(p.men[0]!).find(m => m.index === HERO)! : null;
      const old = leader?.unk1bc;
      if (leader) leader.unk1bc = sc.grid!;
      try {
        const w0 = teamOpen(p, sel);
        const ref = png(join(DIR, sh.png));
        const masks = [{ x: sh.at[0] + CURSOR.dx, y: sh.at[1] + CURSOR.dy, w: CURSOR.w, h: CURSOR.h }];
        const res: number[] = [];
        for (const blink of [true, false]) {
          const w: TeamWin = { ...w0, blink };
          const v0 = teamViewOf(s, c.province, 0, w);
          const v = { ...v0, help: teamHelpText(c, v0, sh.at[0], sh.at[1]) };
          const f = createFrame();
          paintPanel(f, teamPanel(v), { ...c, ui: { ...c.ui, pressed: teamPressed(v) } });
          const d = diffArea(f, ref, SCREEN, masks);
          const u = diffArea(f, ref, SCREEN); if (process.env.TH_DEBUG) console.log(sh.png, blink, d.residual, u.residual, JSON.stringify(u.box), sh.at);
          res.push(d.residual);
          if (d.residual) dump(`team-${sh.png.replace('.png', '')}-${blink}`, f);
        }
        expect(Math.min(...res), `расхождение (фазы мигания ${res.join(' / ')})`).toBe(0);
      } finally { if (leader) leader.unk1bc = old!; }
    });
  }
});
