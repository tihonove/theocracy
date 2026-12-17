// Сцены этапа 70 (пища) для съёмки эталона: сохранение эталона start/t01 этапа 12 (новая партия) + сцена из каталога порта
// (port/states/built/food-70.ts: FOOD70_SCENES, buildFood70 — назначения командой assignWorkers, ламы, запас складов).
//   node --import ./register.mjs scene.ts --list                — сцены (JSON)
//   node --import ./register.mjs scene.ts <сцена> <out.tsg>     — собрать «до»
//   node --import ./register.mjs scene.ts <сцена> - <сутки>     — прогнать в порте и напечатать по суткам
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { CASTES, loadGame, menOf, paramsFromSelap, resolveModules, SELAP_PATH, stepInPlace, writeSave, type GameState } from '../../../port/src/core/index.ts';
import { foodBalance } from '../../../port/src/economy/index.ts';
import { REGISTRY } from '../../../port/src/registry.ts';
import { requireGameDir } from '../../../port/src/platform/node/gamedir.ts';
import { buildFood70, FOOD70_PROV as PROV, FOOD70_SCENES } from '../../../port/states/built/food-70.ts';

const WORK = process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work');
export const BASE = join(WORK, '12-missions/scenarios/start/t01.tsg');
const LAMA = CASTES.indexOf('Lama');
const bytes = (p: string) => { const b = readFileSync(p); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };

export function summary(s: GameState) {
  const p = s.save.game.realm.provinces.items[PROV];
  const men = p.men.flatMap(l => menOf(l)).filter(m => m.cur[0] > 0 && m.doing !== 10 && m.doing !== 2 && m.casteField !== 5);
  const lam = men.filter(m => m.casteField === LAMA), ppl = men.filter(m => m.casteField !== LAMA);
  const tot = [0, 0]; for (const b of p.buildings) { tot[0] += b.stock[0]; tot[1] += b.stock[1]; }
  const avg = (a: typeof men) => a.length ? Math.round(a.reduce((x, m) => x + m.food, 0) / a.length) : -1;
  return { day: s.save.game.realm.day, corn: tot[0], meat: tot[1], people: ppl.length, lamas: lam.length,
    hungryP: ppl.filter(m => m.food < 100).length, hungryL: lam.filter(m => m.food < 100).length, foodP: avg(ppl), foodL: avg(lam) };
}

if (process.argv[1]?.endsWith('scene.ts')) {
  const [id, out, days] = process.argv.slice(2);
  if (id === '--list') { console.log(JSON.stringify(FOOD70_SCENES)); process.exit(0); }
  const params = paramsFromSelap(bytes(join(requireGameDir(), SELAP_PATH)));
  const mods = resolveModules({ economy: 'original' }, REGISTRY);
  const s = buildFood70(loadGame(bytes(BASE)), FOOD70_SCENES[id], mods, params);
  if (out !== '-') writeFileSync(out, writeSave(s.save));
  else {
    console.log('окно еды [люди, ламы, ягуары]:', foodBalance(s.save.game.realm.provinces.items[PROV], params));
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, mods, params);
    const end = s.save.game.realm.day + +days;
    let k = 0;
    while (s.save.game.realm.day < end) {
      const ev = stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, mods, params); // число: мс → мкс
      const msgs = ev.filter(e => e.type === 'economyMessage').map(e => (e as { code: number }).code);
      if (k++ % 10 === 0 || msgs.length) console.log(JSON.stringify({ ...summary(s), msgs }));
    }
  }
}
