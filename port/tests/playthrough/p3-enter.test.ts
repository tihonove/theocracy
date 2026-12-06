// Этап 49, критерий 3: вход в 25 и выход посреди партии — проверка правок этапов 39 и 50 (расстановка людей при входе,
// доигрывание приказов при выходе) на вехах сквозной партии, а не на подготовленных сценах. Эталон (play3_oracle.py e1, e2, e3):
// Load вехи (e1 — c1/t1: стройка лесопилки, рабы носят; e2 — c4/y1: год спустя; e3 — c6/end: 5 лет, вход в 32 — 25 к 1424 у
// племени 7) → правый клик по провинции → трасса всех людей провинции по кадрам (trace.jsonl: клетка, подклетка +0xf8, постройка, направление, doing, mode, status, realMode) →
// ≈ 6 с → Escape → Realm → exit.tsg. Порт (AppSession, как tests/feedback-50-n13): Load того же .tsg из меню → правый клик по ней →
// кадры 1…N (кадр порта N = кадр трассы N) → Escape после последнего кадра в провинции (все люди ещё realMode 1) → сверка
// всех людей провинции по кадрам и после выхода (клетка, подклетка, постройка) с exit.tsg, плюс control() вехи.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../../src/app/session.ts';
import { menOf, type Man, type Province } from '../../src/core/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { control, diffPaths } from './lib/control.ts';
import { hasPlay, playBytes, playDir, playSave, PLAY49, setPlaySource } from './lib/play.ts';

setPlaySource(PLAY49);
const files = diskFiles();
const FRAME = 83_334; // число: кадр провинции, мкс
const PROV: Record<string, number> = { e1: 25, e2: 25, e3: 32 }; // число: Halls of Freedom; Mirror of Kauni (play3_oracle.py e3)
const KEY_ESC = 1; // число: eKeyCode Escape
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: меню Load, слот 1
const REALM_Y0 = 23; // число: карта Realm с (0, 23) — город провинции на экране (play3_oracle.py towns, этап 10)

type TMan = { x: number; y: number; sub: number; building: number; dir: number; doing: number; mode: number; status: number; realMode: number };
type Row = { f: number; men: Record<string, TMan> };
function click(app: AppSession, p: { x: number; y: number }, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const prov = (app: AppSession, i: number): Province => app.game!.state.save.game.realm.provinces.items[i];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
/** Место человека: в постройке — постройка; иначе клетка, подклетка (младшие 4 бита +0xf8, как at() этапа 39). */
const at = (m: { x: number; y: number; building: number }, sub: number) => (m.building ? `b${m.building}` : `${m.x},${m.y},${sub & 0xf}`); // число: маска подклетки
const where = (m: { x: number; y: number; building: number; dir: number; doing: number }, sub: number) =>
  (m.building ? `b${m.building}` : `${at(m, sub)} d${m.dir} g${m.doing}`);
const trace = (chunk: string): Row[] =>
  readFileSync(join(playDir(chunk), 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row).filter(r => r.f > 0);
/** Последний кадр в провинции: все люди ещё в реальном режиме (cMan +0x94 = 1), как lastIn этапа 50. */
const lastIn = (rows: Row[]) => rows.filter(r => Object.values(r.men).every(m => m.realMode === 1)).pop()!.f;

async function loadAndEnter(save: Uint8Array, i: number): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  await app.importSave(save, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  const c = app.game!.state.save.game.realm.crosses.items.find(x => x.province === i)!;
  click(app, { x: c.fields[0], y: c.fields[1] + REALM_Y0 }, 2); await app.settled(); app.tick(0);
  expect(app.shell.province).toBe(i);
  return app;
}

/** Порт по трассе эталона: расхождения по кадрам («кадр номер: порт≠эталон»), после выхода — против exit.tsg. */
async function run(chunk: string) {
  const rows = trace(chunk), last = lastIn(rows);
  const byF = new Map(rows.map(r => [r.f, r.men]));
  const P = PROV[chunk];
  const app = await loadAndEnter(playBytes(chunk, 'before.tsg'), P);
  const frames: string[] = [];
  let compared = 0;
  for (let f = 1; f <= last; f++) {
    if (f > 1) app.tick(FRAME);
    expect(app.game!.state.screen).toMatchObject({ kind: 'province', frames: f });
    const o = byF.get(f);
    if (!o) continue; // кадр не снят
    compared++;
    const port = new Map(allMen(prov(app, P)).map(m => [String(m.index), m]));
    for (const [k, t] of Object.entries(o)) {
      const m = port.get(k);
      if (!m) { frames.push(`${f} ${k}: нет`); continue; }
      if (where(m, m.unkF8) !== where(t, t.sub)) frames.push(`${f} ${k}: ${where(m, m.unkF8)}≠${where(t, t.sub)}`);
    }
    for (const k of port.keys()) if (!(k in o)) frames.push(`${f} ${k}: лишний`);
  }
  app.input({ kind: 'key', code: KEY_ESC, qualifier: 0 }); app.tick(0); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  const o = playSave(chunk, 'exit.tsg');
  const om = new Map(allMen(o.game.realm.provinces.items[P]).map(m => [m.index, m]));
  const men = allMen(prov(app, P));
  const exit = men.filter(m => !om.has(m.index) || at(m, m.unkF8) !== at(om.get(m.index)!, om.get(m.index)!.unkF8))
    .map(m => `${m.index}:${at(m, m.unkF8)}≠${om.has(m.index) ? at(om.get(m.index)!, om.get(m.index)!.unkF8) : '-'}`);
  const ctl = diffPaths(control(app.game!.state.save), control(o));
  return { rows, last, compared, frames, exit, men: men.length, oracleMen: om.size, ctl };
}

/** Известные расхождения по кусок → кадры / выход / control (out/scenarios.md, «Вход и выход»). */
const KNOWN: Record<string, { frames: string[]; exit: string[]; ctl: string[] }> = {
  e1: { frames: [], exit: [], ctl: [] },
  e2: { frames: [], exit: [], ctl: [] },
  e3: { frames: [], exit: [], ctl: [] },
};

const chunks = Object.keys(KNOWN).filter(c => hasPlay(c, 'exit.tsg') && hasPlay(c, 'trace.jsonl'));
describe.skipIf(!chunks.length)('вход в провинцию и выход на вехах партии (этапы 39, 50): все люди по кадрам и после выхода', () => {
  it.each(chunks)('%s', async c => {
    const r = await run(c);
    console.log(`${c}: кадров ${r.last}, снято ${r.compared}, людей ${r.men}/${r.oracleMen}; расхождений по кадрам ${r.frames.length}, после выхода ${r.exit.length}, control ${r.ctl.length}\n  ${r.frames.slice(0, 12).join('\n  ')}\n  выход: ${r.exit.slice(0, 12).join(' ')}\n  control: ${r.ctl.slice(0, 8).join('; ')}`);
    expect(r.compared).toBeGreaterThan(50); // число: снятых кадров — не горстка
    expect(r.men).toBe(r.oracleMen);
    expect(r.frames).toEqual(KNOWN[c].frames);
    expect(r.exit).toEqual(KNOWN[c].exit);
    expect(r.ctl).toEqual(KNOWN[c].ctl);
  }, 600_000);
});
