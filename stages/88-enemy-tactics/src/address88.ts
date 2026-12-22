// Этап 88: адреса лаборатории для out/how-to-run.md — такт пика врага в контакте и камера на этой куче (вид combat — всегда ближний).
//   node --import ./register.mjs address88.ts [сцена…]
import { join } from 'node:path';
import { enter88, giveOrder, loadScene88 } from '../../../port/tests/lib/enemy-88.ts';
import { portFrame, portFrameNo } from '../../../port/tests/lib/rng-battles.ts';
import { menOf } from '../../../port/src/core/index.ts';
import { cellCenter, MAN_H, MAN_W } from '../../../port/src/view/province/geometry.ts';
import { SCREEN_W, SCREEN_H } from '../../../port/src/view/index.ts';
import { PLAY_MODULES } from '../../../port/src/registry.ts';
// число (160): боковая панель открыта
const NEAR = 20; // число: окрестность в рядах (ряд = полклетки) — показ, не правило игры
for (const n of process.argv.slice(2)) {
  const rec = loadScene88(n), p = await enter88(join(rec.dir, 'start.tsg'), rec.prov, rec.auto);
  let best = { k: 0, at: 0, x: 0, y: 0 };
  while (portFrameNo(p.s) < rec.last) {
    if (rec.order?.frame === portFrameNo(p.s)) giveOrder(p, rec.prov, rec.order);
    const was = portFrameNo(p.s);
    portFrame(p);
    if (portFrameNo(p.s) === was || p.s.screen.kind !== 'province') break; // бой кончился
    if (best.k && was > best.at + 500) break; // число: дальше пик не растёт — показ
    if (portFrameNo(p.s) % 100) continue; // число: шаг перебора
    const men = p.s.save.game.realm.provinces.items[rec.prov].men, live = (t: number) => menOf(men[t]).filter(m => m.cur[0] > 0 && m.x >= 0);
    const own = live(0), foe = men.flatMap((_, t) => (t && t < 8 ? live(t) : [])).filter(f => own.some(o => Math.abs(o.x - f.x) < NEAR / 2 && Math.abs(o.y - f.y) < NEAR)); // число: племена 1…7
    if (foe.length > best.k) best = { k: foe.length, at: portFrameNo(p.s), x: foe.reduce((a, m) => a + m.x, 0) / foe.length, y: foe.reduce((a, m) => a + m.y, 0) / foe.length };
  }
  const c = cellCenter(Math.round(best.x), Math.round(best.y), MAN_W, MAN_H);
  const x = Math.max(0, Math.round(c.x - (SCREEN_W - 160) / 2)), y = Math.max(0, Math.round(c.y - SCREEN_H / 2));
  console.log(`${n}: врагов рядом ${best.k}\n/?view=combat&state=e88/${n}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${rec.prov}&t=${best.at}&x=${x}&y=${y}`);
}
