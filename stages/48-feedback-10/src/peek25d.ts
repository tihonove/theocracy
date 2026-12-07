// Разведка этапа 48 (4.0): порт — Load <сохранение Realm> → вход в 25 → N кадров: груз лам, стройка 629, рабы на ней.
//   cd port && node --import ../stages/48-feedback-10/src/register.mjs ../stages/48-feedback-10/src/peek25d.ts <tsg> [кадров]
import { readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../../../port/src/app/session.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { click, OWN_PROVINCE_AT } from '../../../port/tests/lib/port-saves.ts';
import { recount } from '../../../port/src/economy/stock.ts';

const saves = memoryStore();
await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(process.argv[2]!))]]);
const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled();
click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0);
click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0);
const st = app.game!.state, P = () => st.save.game.realm.provinces.items[25]!;
let prev = '';
for (let f = 1; f <= Number(process.argv[3] ?? 1440); f++) {
  const p = P(), b = p.buildings.find(x => x.index === 629)!;
  let cargo = 0; const sl: string[] = [];
  for (const l of p.men) if (l) for (const m of [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])]) {
    if (m.caste === 28) cargo += m.cargo.reduce((a, x) => a + x, 0);
    if (m.caste === 25 && m.workBuilding === 629) sl.push(`${m.index}:${m.building}:${m.cargo.join('')}`);
  }
  const v = JSON.stringify([cargo, b.stock, b.needLeft[2], b.constructTicksLeft, recount(st.save.game, p, app.params).total.slice(0, 4)]);
  if (v !== prev) console.log(f, v, sl.join(' '));
  prev = v;
  app.tick(83_334);
}
