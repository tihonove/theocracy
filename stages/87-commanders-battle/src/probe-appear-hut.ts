// Этап 87 (Б): в порте — сцена c/hut-wait (этап 39/50: новая партия, рамка march — 41 воин, «в хижину 462», 45 с) и выходы
// из хижины: клетка выхода, байт карты (лес = 3), «в лесу» +0xe8 (rt.inForest) и hideTime сразу после выхода, до первого шага.
//   node --import ./stages/87-commanders-battle/src/alias-b.ts stages/87-commanders-battle/src/probe-appear-hut.ts
// Ввод — как port/tests/feedback-50-hutwait.test.ts (копия run() оттуда).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../../../port/src/app/session.ts';
import { menOf, type Man, type Province } from '../../../port/src/core/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import type { TextButton } from '../../../port/src/view/index.ts';
import { liveOf } from '../../../port/src/combat/live.ts';
import { mapByteAt } from '../../../port/src/combat/grid.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334, HOME = 25, HUT = 462, KEY_ENTER = 0x48;
const MARCH: [Pt, Pt] = [{ x: 25, y: 185 }, { x: 310, y: 375 }];
const F_ORDER = 2004, F_EXIT = 3370;
const OUT50 = join(import.meta.dirname, '../../50-province-enter-2/out');
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt, button = 0) { app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button }); app.tick(0); app.input({ kind: 'up', ...p, button }); app.tick(0); }
function drag(app: AppSession, a: Pt, b: Pt) { app.input({ kind: 'move', ...a }); app.tick(0); app.input({ kind: 'down', ...a, button: 0 }); app.tick(0); app.input({ kind: 'move', ...b }); app.tick(0); app.input({ kind: 'up', ...b, button: 0 }); app.tick(0); }
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));

const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
app.input({ kind: 'key', code: KEY_ENTER, qualifier: 0 }); app.tick(0);
await app.settled(); app.tick(0);
const dirs = (JSON.parse(readFileSync(join(OUT50, 'hut-wait-dirs.json'), 'utf8')) as { dirs: Record<string, number> }).dirs;
for (const m of allMen(prov(app))) if (dirs[m.index] !== undefined) m.dir = dirs[m.index];
drag(app, MARCH[0], MARCH[1]);
const sel = [...app.shell.prov!.selectedMen];
app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: sel, building: HUT });
const t = (app as unknown as { world(s: unknown): { terrain(i: number): { w: number; h: number; flags: Uint8Array } | null } })
  .world(app.game!.state).terrain(HOME);
const was = new Map(allMen(prov(app)).map(m => [m.index, m.building]));
const rows: string[] = [];
for (let f = F_ORDER; f < F_EXIT; f++) {
  app.tick(FRAME);
  for (const m of allMen(prov(app))) {
    const b = was.get(m.index) ?? 0;
    if (b === m.building) continue;
    if (b === HUT && m.building === 0) {
      const rt = liveOf(m).rt;
      const cell = t ? mapByteAt({ W: t.w, H: t.h, map: t.flags }, m.x, m.y) : -1;
      const prev = rt.inForest;
      rows.push(`${f} out ${m.index} (${m.x},${m.y}) cell ${cell} inForest ${prev} hide ${rt.hideTime}`);
    }
    was.set(m.index, m.building);
  }
}
console.log(rows.join('\n'));
console.log(`выходов ${rows.length}, на лесной клетке ${rows.filter(r => / cell 3 /.test(r)).length}`);
