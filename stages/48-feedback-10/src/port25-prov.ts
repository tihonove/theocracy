// Этап 48, замечание 25: порт на фазе «провинция» записи эталона (oracle25.py) — сохранение фазы (01-prov.tsg) → Load на
// странице игры (AppSession, PLAY_MODULES) → правый щелчок по провинции 25 (вход) → в кадре приказа эталона — то, что шлёт
// рамка + правый щелчок по складу (manSelect, manToBuilding всем в рамке) → столько же кадров → снимок по кадрам в формате
// эталона (ламы и погонщик: здание, груз, картинка; склад 468) → port-01-prov.jsonl.
//   cd port && node --import ../stages/48-feedback-10/src/register.mjs ../stages/48-feedback-10/src/port25-prov.ts <каталог записи>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../../../port/src/app/session.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { click, OWN_PROVINCE_AT } from '../../../port/tests/lib/port-saves.ts';
import type { Man, Province } from '../../../port/src/core/index.ts';

const dir = process.argv[2]!;
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as {
  home: number; watch: number[]; notes: unknown[];
  phases: { kind: string; save: string; day: number; enterFrame?: number; lastFrame?: number; cmds?: object[] }[];
};
const HOME = meta.home, STORE = 468; // число: склад приказа (oracle25.py STORE)
const FRAME_US = 83_334; // число: кадр провинции, мкс (core/time.ts PROVINCE_FRAME_US)
const KEEP = new Set([28, 30]); // число: касты лама, погонщик
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause
const US_PER_MS = 1000; // число: мкс в мс

function snap(p: Province): unknown {
  const men: Record<number, unknown> = {};
  p.men.forEach((l, tribe) => {
    if (!l) return;
    const put = (m: Man, leader: number) => {
      if (KEEP.has(m.caste)) men[m.index] = { caste: m.caste, tribe, building: m.building, leader, cargo: m.cargo.slice(), shape: m.unkB1, x: m.x, y: m.y };
    };
    for (const m of l.singles) put(m, 0);
    for (const g of l.groups) { put(g.leader, 0); for (const m of g.members) put(m, g.leader.index); }
  });
  const b = p.buildings.find(x => x.index === STORE)!;
  return { men, store: { stock: b.stock.slice(), inside: b.menInside } };
}

const order = (meta.notes.find(n => typeof n === 'object' && n && 'storeOrder' in n) as { storeOrder?: { frame: number } } | undefined)?.storeOrder;
const ph = meta.phases.find(x => x.kind === 'prov')!, rp = meta.phases.find(x => x.kind === 'realm')!;
// с начала записи (00-realm.tsg) — приказ отряду и сутки Realm до входа: окно сохранения у эталона снимает паузу, и вход
// случился на сутки позже сохранения 01-prov.tsg (ph.day)
const saves = memoryStore();
await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(join(dir, rp.save)))]]);
const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
for (const c of rp.cmds ?? []) app.game!.runner.send(c as never);
app.tick(0);
{
  const g = () => app.game!.state.save.game.realm;
  click(app, PAUSE); // пуск времени
  while (g().day < ph.day) app.tick(g().msPerDay * US_PER_MS);
  click(app, PAUSE);
  if (g().day !== ph.day) throw new Error(`сутки ${g().day} ≠ ${ph.day}`);
}
click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход
const st = app.game!.state, P = () => st.save.game.realm.provinces.items[HOME]!;
const out: string[] = [];
const f0 = 1, f1 = ph.lastFrame ?? f0; // число: кадр 1 — первый кадр провинции (счётчик эталона с 0 до входа)
for (let f = f0; f <= f1; f++) {
  if (order && f === order.frame - Number(process.env.SHIFT ?? 0)) {
    const men = P().men[0]!.groups.filter(g => g.leader.caste === 30).flatMap(g => [g.leader, ...g.members]).filter(m => !m.building).map(m => m.index); // число: погонщик
    app.game!.runner.send({ type: 'manSelect', tribe: 0, province: HOME, men } as never);
    app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men, building: STORE, flag: true } as never);
  }
  out.push(JSON.stringify({ f, ...(snap(P()) as object) }));
  app.tick(FRAME_US);
}
writeFileSync(join(dir, 'port-01-prov.jsonl'), out.join('\n') + '\n');
console.log(`провинция: кадры ${f0}…${f1} → port-01-prov.jsonl`);
