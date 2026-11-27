// Этап 30, К1: длина боя в 32 и цена кадра (node) от work/29-feedback-2/repro/arrived.tsg: Load → правый клик по 32 → такты по 83 333 мкс.
// Запуск: cp stages/30-playthrough-2/src/battle-len.test.ts port/tests/zz-battle-len.test.ts && cd port && npx vitest run tests/zz-battle-len.test.ts --silent=false --disableConsoleIntercept; затем удалить копию
// (не в общем наборе тестов: 40 с). Итог на s4-29, s4-28, s4-32: 2958 кадров, tick ≈ 8,5 мс, render ≈ 3,7 мс.
// Бой в 32 от arrived.tsg (этап 29, repro): Load → правый клик по 32 → такты по 83 333 мкс до конца боя.
//   node battle-len.ts <port-dir> [arrived.tsg] [render=1]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';
const PORT = process.cwd();
const SRC = process.env.SRC ?? join(process.env.HOME!, 'workspace/theocracy/work/29-feedback-2/repro/arrived.tsg');
const RENDER = (process.env.RENDER ?? '1') === '1';
it('battle-len', async () => {
const { AppSession, slotPath } = await import(join(PORT, 'src/app/session.ts'));
const { diskFiles } = await import(join(PORT, 'src/platform/node/disk.ts'));
const { memoryStore } = await import(join(PORT, 'src/platform/store.ts'));
const { PLAY_MODULES, REGISTRY } = await import(join(PORT, 'src/registry.ts'));
const { menOf } = await import(join(PORT, 'src/core/query.ts'));
const { click } = await import(join(PORT, 'tests/lib/port-saves.ts'));
process.chdir(PORT);
const files = diskFiles();
const saves = memoryStore();
await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(SRC))]]);
const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
const b = app.lay.menu.buttons.find((x: { id: string }) => x.id === 'load')!.rect;
click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled();
click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0);
const f = app.game.state.save.game.realm.crosses.items.find((c: { province: number }) => c.province === 32).fields;
click(app, { x: f[0], y: f[1] + 23 }, 2); await app.settled(); app.tick(0);
console.log('screen', app.shell.screen, app.shell.province);
const FRAME = 83333;
let n = 0, tTick = 0, tRender = 0, maxTick = 0;
const t0 = performance.now();
while (n < 6000) {
  const a = performance.now();
  app.tick(FRAME);
  const m = performance.now(); tTick += m - a; maxTick = Math.max(maxTick, m - a);
  if (RENDER) { app.render(); tRender += performance.now() - m; }
  n++;
  if (app.shell.screen === 'realm' || app.shell.windows?.battleStat) break;
  if (n % 100 === 0) { const pv = app.game.state.save.game.realm.provinces.items[32];
    const al = pv.men.map((l: any) => menOf(l).filter((m: any) => m.cur[0] > 0).length);
    const own = menOf(pv.men[0]).filter((m: any) => m.cur[0] > 0);
    const cx = own.length ? Math.round(own.reduce((a: number, m: any) => a + m.x, 0) / own.length) : -1, cy = own.length ? Math.round(own.reduce((a: number, m: any) => a + m.y, 0) / own.length) : -1;
    console.log('tick', n, (tTick / n).toFixed(2), 'ms/tick', (tRender / n).toFixed(2), 'ms/render alive', JSON.stringify(al), 'own@', cx, cy); }
}
const prov = app.game.state.save.game.realm.provinces.items[32];
console.log(JSON.stringify({ ticks: n, frames: app.game.state.frames ?? null, screen: app.shell.screen, stat: !!app.shell.windows?.battleStat,
  msTick: +(tTick / n).toFixed(2), msRender: +(tRender / n).toFixed(2), maxTick: +maxTick.toFixed(1), wall: +((performance.now() - t0) / 1000).toFixed(1),
  owner: prov.owner }));

}, 1_800_000);
