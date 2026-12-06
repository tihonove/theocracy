// Этап 47, замечание 21: порт на фазах «провинция» записи эталона (oracle21.py) — как играет человек: сохранение эталона в начале
// фазы (NN-prov.tsg) → Load на странице игры (AppSession, PLAY_MODULES — все модули настоящие) → правый щелчок по провинции 25
// (вход) → действие фазы командами панели (assignMen — то, что шлёт «+» блока cVOBldMIB) → столько же кадров провинции, сколько
// у эталона → снимок логова и его людей по кадрам → port-NN-prov.jsonl; затем Escape (Realm) и снимок после выхода.
//   cd port && node --import ../stages/47-feedback-9/src/register.mjs ../stages/47-feedback-9/src/port21-prov.ts <каталог записи>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../../../port/src/app/session.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { createMan } from '../../../port/src/economy/men.ts';
import { click, key, OWN_PROVINCE_AT } from '../../../port/tests/lib/port-saves.ts';
import type { Building, Man, Province } from '../../../port/src/core/index.ts';
import type { GameFiles } from '../../../port/src/platform/files.ts';
import { patchedSelap } from '../../../port/tests/lib/economy.ts';

const dir = process.argv[2]!;
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as {
  selap?: Record<string, number>; province: number; lair: number; phases: { kind: string; save: string; day: number; from?: number; act?: string | null; enterFrame?: number; lastFrame?: number; enterDay?: number }[];
};
const HOME = meta.province, LAIR = meta.lair;
const FRAME_US = 83_334; // число: кадр провинции, мкс (core/time.ts PROVINCE_FRAME_US)
const ESC = 1; // число: eKeyCode Escape
const KEEP = new Set([28, 30]); // число: касты лама, погонщик
const SLAVE = 25, DRIVER = 30; // число: касты
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause
const US_PER_MS = 1000; // число: мкс в мс

function snap(p: Province): unknown {
  const b = p.buildings.find(x => x.index === LAIR) as Building;
  const as: Record<number, number> = {};
  b.assignedMen.forEach((v, c) => { if (v) as[c] = v; });
  const men: Record<number, unknown> = {};
  p.men.forEach((l, tribe) => {
    if (!l) return;
    const put = (m: Man, leader: number) => {
      if (!KEEP.has(m.caste) && m.building !== LAIR && m.workBuilding !== LAIR) return;
      men[m.index] = { caste: m.caste, tribe, building: m.building, leader, work: m.workBuilding ?? 0, reason: m.voidPosReason,
        u100: m.unk100, hp: m.cur[0], x: m.x, y: m.y };
    };
    for (const m of l.singles) put(m, 0);
    for (const g of l.groups) { put(g.leader, 0); for (const m of g.members) put(m, g.leader.index); }
  });
  return { lair: { index: b.index, inside: b.menInside, slots: b.workers, as, learnTimer: b.school?.learnTimer,
    edu: b.school?.educatedCaste, birthTimer: b.birthTimer }, men };
}

// подмена selap.txt у эталона (б-сценарии) — те же байты у порта
const disk = diskFiles();
const SELAP = 'data/selap.txt';
const patched = meta.selap && Object.keys(meta.selap).length ? patchedSelap(meta.selap as never) : null;
const files: GameFiles = patched ? { origin: disk.origin, list: () => disk.list(), has: p => disk.has(p),
  read: async p => (p.toLowerCase() === SELAP ? patched : disk.read(p)) } : disk;
for (const [k, ph] of meta.phases.entries()) {
  if (ph.kind !== 'prov' || ph.enterFrame === undefined || ph.lastFrame === undefined) continue;
  // перед фазой Realm — с её сохранения и тех же суток на странице: приказ «выйти», отданный в Realm полному погонщику
  // (userCmd 5), в .tsg не пишется — у эталона он в памяти (сеанс не перезагружался)
  const prev = k > 0 && meta.phases[k - 1].kind === 'realm' ? meta.phases[k - 1] : null;
  const f = join(dir, prev ? prev.save : ph.save);
  if (!existsSync(f)) continue;
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(f))]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
  click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  // сутки входа: записаны или (ранние записи) — начало следующей фазы Realm / сутки после сохранения (как digest21.py)
  const enterDay = ph.enterDay ?? meta.phases[k + 1]?.from ?? ph.day;
  if (prev) {
    const g = () => app.game!.state.save.game.realm;
    click(app, PAUSE); // пуск времени
    while (g().day < enterDay) app.tick(g().msPerDay * US_PER_MS);
    click(app, PAUSE);
    if (g().day !== enterDay) throw new Error(`сутки ${g().day} ≠ ${enterDay}`);
  }
  click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход
  const st = app.game!.state, P = () => st.save.game.realm.provinces.items[HOME]!;
  const send = (c: object) => app.game!.runner.send({ tribe: 0, province: HOME, building: LAIR, ...c } as never);
  // действие фазы — то, что у эталона сделали мышью (oracle21.py act_*)
  const act = ph.act ?? '';
  const n = /^slaves(\d+)$/.exec(act);
  // «+» cVOBldMIB → panelCommand → assignWorkers {count: назначено + 1, stop} (app/economy-panels.ts)
  const plus = (caste: number) => send({ type: 'assignWorkers', caste, count: P().buildings.find(b => b.index === LAIR)!.assignedMen[caste] + 1, stop: true });
  if (n) for (let i = 0; i < Number(n[1]); i++) { plus(SLAVE); app.tick(0); }
  if (act === 'act_driver') {
    // консоль эталона `man lamadriver 0 1` — номер и место берём из записи (подмостки, не логика порта)
    const o = JSON.parse(readFileSync(join(dir, `${String(k).padStart(2, '0')}-prov.jsonl`), 'utf8').split('\n').filter(Boolean).at(-1)!);
    const drv = Object.entries(o.men as Record<string, { caste: number; x: number; y: number }>).find(([, v]) => v.caste === DRIVER);
    if (drv) {
      const m = createMan(st, P(), DRIVER, 0, 3, { rng: st.rng.main, params: app.params } as never); // ГСЧ игры; +0xfc = 3 — консоль ставит на карту (Man_SetPos)
      m.index = Number(drv[0]); m.x = drv[1].x; m.y = drv[1].y;
    }
    plus(DRIVER); app.tick(0);
  }
  const out: string[] = [];
  const frames = ph.lastFrame - ph.enterFrame;
  for (let i = 0; i <= frames; i++) {
    out.push(JSON.stringify({ f: ph.enterFrame + i, ...(snap(P()) as object) }));
    app.tick(FRAME_US);
  }
  key(app, ESC); await app.settled(); app.tick(0);
  out.push(JSON.stringify({ f: 'exit', ...(snap(P()) as object) }));
  const o = join(dir, `port-${String(k).padStart(2, '0')}-prov.jsonl`);
  writeFileSync(o, out.join('\n') + '\n');
  console.log(`фаза ${k}: ${frames} кадров → ${o}`);
}
