// Этап 48 (4.0, вторая запись): порт на записи orders (oracle25.py orders) — Load 00-prov.tsg на странице игры → вход в 25 →
// в кадрах приказов эталона (минус LAG — задержка ввода, как digest25.py ORDER_LAG) рамка + правый щелчок по постройке
// (manSelect, manToBuilding всем в рамке: ламы и погонщик на карте) → снимок по кадрам → port-01-prov.jsonl.
//   cd port && node --import ../stages/48-feedback-10/src/register.mjs ../stages/48-feedback-10/src/port25-orders.ts <каталог> [LAG]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../../../port/src/app/session.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { click, OWN_PROVINCE_AT } from '../../../port/tests/lib/port-saves.ts';
import type { Man } from '../../../port/src/core/index.ts';
import { liveOf } from '../../../port/src/combat/live.ts';

const dir = process.argv[2]!, LAG = Number(process.argv[3] ?? 10); // число: кадров (digest25.py ORDER_LAG)
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { home: number; phases: { save: string; lastFrame: number }[]; notes: Record<string, { frame: number; target: number }>[] };
const TARGETS = JSON.parse(process.env.TARGETS ?? '{}') as Record<string, number>; // поправка цели: щелчок эталона попал в соседнюю постройку
const orders = meta.notes.flatMap(n => Object.entries(n)).filter(([, v]) => v && typeof v === 'object' && 'frame' in v)
  .map(([k, v]) => ({ frame: v.frame - LAG, target: TARGETS[k] ?? v.target }));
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
  for (const o of orders) if (o.frame === f) {
    const men = P().men[0]!.groups.filter(g => g.leader.caste === 30).flatMap(g => [g.leader, ...g.members]).filter(m => !m.building).map(m => m.index); // число: погонщик
    app.game!.runner.send({ type: 'manSelect', tribe: 0, province: meta.home, men } as never);
    app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: meta.home, men, building: o.target, flag: true } as never);
  }
  const p = P(), men: Record<number, unknown> = {};
  const put = (m: Man) => { if (m.caste === 28 || m.caste === 30) men[m.index] = { caste: m.caste, building: m.building, cargo: m.cargo.slice(), shape: m.unkB1, x: m.x, y: m.y, ...(process.env.LIVE ? (() => { const l = liveOf(m); return { mode: l.rt.mode, status: l.rt.status, uc: l.mv.userCmd?.cmd ?? 0, frc: l.mv.findRouteCounter, dest: l.mv.destBuilding }; })() : {}) }; };
  for (const l of p.men) if (l) { for (const m of l.singles) put(m); for (const g of l.groups) { put(g.leader); g.members.forEach(put); } }
  const blds = Object.fromEntries(p.buildings.filter(b => [629, 462, 464].includes(b.index)).map(b => [b.index, { stock: b.stock.slice(), need: b.needLeft.slice() }])); // число: стройка, хижины
  out.push(JSON.stringify({ f, men, blds, rng: [st.rng.main.count, st.rng.main.x] }));
  app.tick(83_334); // число: кадр провинции, мкс
}
writeFileSync(join(dir, 'port-01-prov.jsonl'), out.join('\n') + '\n');
console.log(`приказы ${JSON.stringify(orders)}; кадры 1…${ph.lastFrame} → port-01-prov.jsonl`);
