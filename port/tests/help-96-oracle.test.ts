// Этап 96, критерий 1: экран справки против кадров эталона (stages/96-help-screen/src/oracle96.py; кадры — work/96-help-screen/oracle, не
// в git, хеши — stages/96-help-screen/out/manifest-oracle.sha256). Нет записи или файлов игры — пропуск. Тот же ввод, что в сеансе
// эталона, — через app/help.ts; сверяется КАЖДЫЙ кадр, весь экран 800×600 до пикселя, кроме прямоугольника курсора move.spn.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { encodePng } from '@loaders/node/png.ts';
import { helpInput, helpLoaded, helpStart, helpView, type Help } from '../src/app/help.ts';
import { pointerFiles, POINTER_FILE } from '../src/app/panels/cursors.ts';
import type { InputEvent } from '../src/input/index.ts';
import { createFrame, frameToRgba, type Resources } from '../src/view/index.ts';
import { loadHelpConfig, paintHelp } from '../src/view/help/index.ts';
import { workDir } from './lib/data.ts';
import { HAS_HELP, helpRes } from './lib/help96.ts';

const DIR = join(workDir(), '96-help-screen/oracle'), OUT = join(workDir(), '96-help-screen/port-frames');
const has = HAS_HELP && existsSync(join(DIR, 'B04-movement-province.png'));
type Pt = readonly [number, number];
const PARK: Pt = [400, 590]; // число: oracle96.py
const MENU: Record<string, Pt> = { gameplay: [197, 95], units: [326, 95], movement: [459, 95], warfare: [609, 95], magic: [176, 120], buildings: [304, 120], economy: [449, 120], diplomacy: [600, 120] }; // число: oracle96.py
const SUB = (i: number): Pt => [135, 170 + 25 * i]; // число: oracle96.py
const BACK: Pt = [225, 500], FWD: Pt = [361, 500], KNOB: Pt = [690, 155]; // число: oracle96.py
const KEYS = { Down: 0x34, Up: 0x32, Prior: 0x5f, Next: 0x60, Left: 0x35, Right: 0x33, Return: 0x48, F3: 0x28 }; // число: eKeyCode

type Step = { shot: string; at?: Pt } | { click: Pt } | { key: keyof typeof KEYS; n?: number } | { move: Pt } | { down: true } | { up: true };
const shot = (s: string): Step => ({ shot: s, at: PARK }), here = (s: string): Step => ({ shot: s });
const click = (p: Pt): Step => ({ click: p }), key = (k: keyof typeof KEYS, n = 1): Step => ({ key: k, n });
const A: Step[] = [
  shot('A02-open'), shot('A03-open-3s'), click(MENU.gameplay!), shot('A04-gameplay'), click(SUB(5)), shot('A05-hotkeys'),
  key('Down'), shot('A06-hotkeys-down1'), key('Down', 3), shot('A07-hotkeys-down4'), key('Up'), shot('A08-hotkeys-up1'),
  key('Next'), shot('A09-hotkeys-pgdn1'), key('Next', 5), shot('A10-hotkeys-end'), key('Prior'), shot('A11-hotkeys-pgup1'), key('Prior', 5), shot('A12-hotkeys-top'),
  { move: KNOB }, { down: true }, { move: [KNOB[0], KNOB[1] + 60] }, { move: [KNOB[0], KNOB[1] + 100] }, here('A13-hotkeys-drag'), { up: true }, shot('A14-hotkeys-dragged'),
  click([690, 440]), shot('A15-hotkeys-track'), click([450, 300]), shot('A16-hotkeys-click-text'),
  click(MENU.buildings!), shot('A17-buildings'), click(SUB(1)), shot('A18-buildings-page'), key('Next', 2), shot('A19-buildings-pgdn2'),
  click(MENU.economy!), click(SUB(0)), shot('A20-resources'), key('Next'), shot('A21-resources-pgdn1'),
  { move: BACK }, { down: true }, here('A22-back-down'), { up: true }, shot('A23-back1'), click(BACK), shot('A24-back2'), key('Left'), shot('A25-back3-key'),
  key('Right'), shot('A26-fwd-key'), click(FWD), shot('A27-fwd'), key('Left', 12), shot('A28-back-all'), key('Right', 12), shot('A29-fwd-all'),
  click(SUB(0)), shot('A30-sub-off'), click(MENU.economy!), shot('A31-menu-off'), click(MENU.units!), click(SUB(2)), shot('A32-villagers'),
  click(MENU.diplomacy!), click(SUB(1)), shot('A33-relationships'), click(MENU.magic!), click(SUB(1)), shot('A34-spheres'), key('Next', 4), shot('A35-spheres-pgdn4'),
  key('Return'), key('F3'), shot('A36-other-keys'),
];
const B: Step[] = [shot('B02-open'), click(MENU.gameplay!), click(SUB(5)), shot('B03-hotkeys'), click(MENU.movement!), click(SUB(0)), shot('B04-movement-province')];

function cursorRect(res: Resources, [x, y]: Pt) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const fr of res.sprite(POINTER_FILE.move).sprite.frames) if (fr.width) { x0 = Math.min(x0, x + fr.x); y0 = Math.min(y0, y + fr.y); x1 = Math.max(x1, x + fr.x + fr.width); y1 = Math.max(y1, y + fr.y + fr.height); }
  return { x0, y0, x1, y1 };
}

describe.skipIf(!has).each([['провинция', A], ['Realm', B]] as const)('справка против эталона: %s', (_, steps) => {
  it('тот же ввод — те же кадры, до пикселя', async () => {
    const res = await helpRes();
    await res.load(pointerFiles());
    mkdirSync(OUT, { recursive: true });
    let h: Help = helpStart(), at: Pt = PARK;
    const send = async (e: InputEvent) => {
      const n = helpInput(h, e, res);
      expect(n).not.toBeNull();
      h = n!;
      if (h.sub) await loadHelpConfig(res, h.sub, false);
      if (h.page) await loadHelpConfig(res, h.page, true);
      h = helpLoaded(h, res);
    };
    const mouse = (kind: 'move' | 'down' | 'up', p: Pt) => { at = p; return send(kind === 'move' ? { kind, x: p[0], y: p[1] } : { kind, x: p[0], y: p[1], button: 0 }); };
    const report: string[] = [];
    for (const s of steps) {
      if ('click' in s) { await mouse('move', s.click); await mouse('down', s.click); await mouse('up', s.click); }
      else if ('move' in s) await mouse('move', s.move);
      else if ('down' in s) await mouse('down', at);
      else if ('up' in s) await mouse('up', at);
      else if ('key' in s) for (let i = 0; i < (s.n ?? 1); i++) await send({ kind: 'key', code: KEYS[s.key], qualifier: 0 });
      else {
        if (s.at) await mouse('move', s.at);
        const f = createFrame();
        paintHelp(f, res, helpView(h, res));
        const q = frameToRgba(f), r = decodePng(new Uint8Array(readFileSync(join(DIR, `${s.shot}.png`)))), c = cursorRect(res, at);
        let bad = 0, first = '', box = [800, 600, 0, 0];
        for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) { // число: кадр 800×600
          if (x >= c.x0 && x < c.x1 && y >= c.y0 && y < c.y1) continue;
          const i = (y * 800 + x) * 4; // число: ширина кадра
          if (q[i] !== r.rgba[i] || q[i + 1] !== r.rgba[i + 1] || q[i + 2] !== r.rgba[i + 2]) { if (!bad++) first = `${x},${y}`; box = [Math.min(box[0]!, x), Math.min(box[1]!, y), Math.max(box[2]!, x), Math.max(box[3]!, y)]; }
        }
        if (bad) { report.push(`${s.shot}: ${bad} (первый ${first}; рамка ${box.join(',')})`); writeFileSync(join(OUT, `${s.shot}.png`), encodePng({ width: 800, height: 600, rgba: new Uint8Array(q.buffer) })); }
      }
    }
    expect(report).toEqual([]);
  }, 120_000);
});
