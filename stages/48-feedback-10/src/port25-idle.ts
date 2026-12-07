// Этап 48 (4.0): порт на записи idle (oracle25.py idle) — Load 00-prov.tsg на странице игры → вход в 25 → кадры 1…lastFrame без
// приказов → снимок по кадрам (рабы стройки 629, ламы, погонщик: здание, место, груз, режим; стройка 629) → port-01-prov.jsonl.
//   cd port && node --import ../stages/48-feedback-10/src/register.mjs ../stages/48-feedback-10/src/port25-idle.ts <каталог записи>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../../../port/src/app/session.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { click, OWN_PROVINCE_AT } from '../../../port/tests/lib/port-saves.ts';
import { recount } from '../../../port/src/economy/stock.ts';
import type { Man } from '../../../port/src/core/index.ts';

const dir = process.argv[2]!;
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { home: number; phases: { save: string; lastFrame: number }[] };
const HUT = 629; // число: стройка (oracle25.py HUT)
const ph = meta.phases[0]!;
const saves = memoryStore();
await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(join(dir, ph.save)))]]);
const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход
const st = app.game!.state, P = () => st.save.game.realm.provinces.items[meta.home]!;
const out: string[] = [];
for (let f = 1; f <= ph.lastFrame; f++) {
  const p = P(), men: Record<number, unknown> = {};
  const put = (m: Man) => {
    if (m.caste === 28 || m.caste === 30 || (m.caste === 25 && m.workBuilding === HUT))
      men[m.index] = { caste: m.caste, building: m.building, work: m.workBuilding ?? 0, x: m.x, y: m.y, cargo: m.cargo.slice() };
  };
  for (const l of p.men) if (l) { for (const m of l.singles) put(m); for (const g of l.groups) { put(g.leader); g.members.forEach(put); } }
  const b = p.buildings.find(x => x.index === HUT)!;
  out.push(JSON.stringify({ f, men, hut: { stock: b.stock, need: b.needLeft, ticks: b.constructTicksLeft }, res: recount(st.save.game, p, app.params).total.slice(0, 7) }));
  app.tick(83_334); // число: кадр провинции, мкс
}
writeFileSync(join(dir, 'port-01-prov.jsonl'), out.join('\n') + '\n');
console.log(`кадры 1…${ph.lastFrame} → port-01-prov.jsonl`);
