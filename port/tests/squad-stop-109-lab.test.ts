// Этап 109: состояния каталога s109-* (states/built/squad-stop-109.ts) — в лаборатории: вход и марш командами адреса из описания, затем
// Stop / Hold. Проверяется то, что записано у эталона (stages/109-squad-stop/out/research.md): после Stop посреди шага командира часть
// отряда идёт к местам у цели марша; Hold рядом с врагом — тоже бой. Кадр в кадр — tests/squad-stop-109-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { liveOf } from '../src/combat/index.ts';
import { S109_DEST, S109_LEADER, S109_MEN, S109_STATES } from '../states/built/squad-stop-109.ts';

const src: StateSource = { files: diskFiles(), work: async () => null, human: () => null };
const cat = buildCatalog([]);
const MOVE = 0, MARCH = 54, LATER = 13, WATCH = 200; // число: mode «идти»; кадров марша (командир посреди шага); «через > 12 кадров»; кадров наблюдения

async function scene(id: string, order: 'stop' | 'holdpos') {
  const e = cat.find(x => x.id === `built/${id}`)!;
  const q = /view=play\S*/.exec(e.description)![0].replace('order=stop,code=20', order === 'stop' ? 'order=stop,code=20' : 'order=holdpos,code=22'); // адрес — из описания состояния
  const s = await openSession(cat, src, parseAddress(q));
  const p = s.state.save.game.realm.provinces.items[25], g = p.men[0].groups[0]; // число: своя провинция
  for (let k = 0; k < MARCH; k++) s.step();
  const at = { mode: liveOf(g.leader).rt.mode, dest: [liveOf(g.leader).mv.destX, liveOf(g.leader).mv.destY], doing: g.leader.doing };
  const men = [...g.members], away = new Set<number>(); // away — к цели марша уже после остановки командира
  let swing = 0;
  for (let k = 1; k <= WATCH; k++) {
    s.step();
    for (const m of men) { if (k >= LATER && m.combat && liveOf(m).rt.mode === MOVE) away.add(m.index); if (!swing && (m.doing === 4 || m.doing === 5)) swing = k; } // число: doing удара и выстрела
  }
  return { s, leader: g.leader, men, at, away: away.size, swing };
}

it('в каталоге: три состояния, отряд 1 + 17, номер командира в адресе верен', async () => {
  expect(S109_STATES.map(b => b.id)).toEqual(['s109-march', 's109-foe-far', 's109-foe-near']);
  for (const b of S109_STATES) {
    const st = await cat.find(x => x.id === `built/${b.id}`)!.load(src), l = st.save.game.realm.provinces.items[25].men[0]; // число: своя провинция
    expect([l.groups.length, l.singles.length, l.groups[0].leader.index, l.groups[0].members.length], b.id).toEqual([1, 0, S109_LEADER, S109_MEN]);
  }
});

describe('Stop / Hold на марше в лаборатории', () => {
  it('s109-march, Stop: командир встал, часть отряда ушла к местам у цели марша, никто не бьётся', async () => {
    const r = await scene('s109-march', 'stop');
    expect(r.at).toEqual({ mode: MOVE, dest: [S109_DEST.x, S109_DEST.y], doing: 1 }); // число: doing 1 — посреди шага
    expect(liveOf(r.leader).rt.mode).not.toBe(MOVE);
    expect(r.away).toBeGreaterThan(0);
    expect(r.away).toBeLessThan(S109_MEN);
    expect(r.swing).toBe(0);
  }, 60_000);
  it.each([['s109-foe-far', 'stop'], ['s109-foe-near', 'stop'], ['s109-foe-near', 'holdpos']] as const)('%s, %s: командир встал, отряд вступает в бой', async (id, order) => {
    const r = await scene(id, order);
    expect(r.at.mode).toBe(MOVE);
    expect(r.swing).toBeGreaterThan(0);
  }, 60_000);
});
