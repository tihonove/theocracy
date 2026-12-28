// Порт без браузера: сохранение с союзом → N суток; исход (передачи, войны) при данном зерне и нарезке суток по кадрам.
//   node --import ./register.mjs port-sim.ts <сохранение> <суток> <союзник> <зёрна|42> [нарезка: 1 | rand:<k> | at:<сутки>:<k>,…] [-v | visit:<провинция>:<кадров>]
// Зерно — слово x ГСЧ сразу после загрузки (у оригинала и порта — 42). -v — границы союзника на каждую его дипломатию.
import { readFileSync } from 'node:fs';
import { loadGame, PROVINCE_FRAME_US, stepInPlace } from '../../../port/src/core/index.ts';
import { neighbours, isMissionLocked, ANY_TRIBE } from '../../../port/src/ai/provinces.ts';
import { selap } from '../../../port/tests/lib/realm.ts';
import { playMods, playWorld, realmWorld } from '../../../port/tests/playthrough/lib/play.ts';

const [file, nDays, allyS, seedsS = '42', chunk = '1', v] = process.argv.slice(2);
const ally = +allyS, bytes = new Uint8Array(readFileSync(file)), P = selap(), world = realmWorld();
const modules = playMods();

export function borders(s: any, t: number): string {
  const r = s.save.game.realm, nb = neighbours(r), out = new Map<number, string[]>();
  r.provinces.items.forEach((p: any, i: number) => { if (p.owner === t) for (const n of nb[i]) {
    const o = r.provinces.items[n].owner; if (o === t || isMissionLocked(s, n, ANY_TRIBE)) continue;
    out.set(o, [...(out.get(o) ?? []), `${i}-${n}`]);
  } });
  return [...out].sort((a, b) => a[0] - b[0]).map(([o, l]) => `${o}[отн.${s.save.game.tribes[t].relation[o]}]: ${l.join(' ')}`).join('; ') || 'нет';
}
let lcg = 7;
const rnd = (n: number) => (lcg = (Math.imul(lcg, 1103515245) + 12345) >>> 0, (lcg >>> 16) % n);
for (const seed of seedsS.split(',').map(Number)) {
  const s: any = loadGame(bytes);
  s.rng.main.x = seed >>> 0;
  const d0 = s.save.game.realm.day, g = s.save.game, ann: string[] = [], war: string[] = [], other: string[] = [];
  if (v?.startsWith('visit')) { // до пуска времени: зайти в провинцию, постоять N кадров, выйти
    const [, p, n] = v.split(':').map(Number), w = await playWorld(s, [p]);
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: p }] }, modules, P, w);
    const c1 = s.rng.main.count;
    for (let i = 0; i < n; i++) stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, modules, P, w);
    const c2 = s.rng.main.count;
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, modules, P, w);
    console.log(`провинция ${p}, ${n} кадров: ГСЧ вход ${c1}, кадры +${c2 - c1}, выход ${s.rng.main.count}`);
  } else if (v) console.log('старт: провинции', g.realm.provinces.items.flatMap((p: any, i: number) => p.owner === ally ? [i] : []).join(','), '| границы', borders(s, ally), '| шаг ИИ', g.empireAI[ally].state);
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, modules, P, world);
  for (let i = 0; i < +nDays * 4 && g.realm.day - d0 < +nDays; i++) {
    if (s.timer.locks) stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, modules, P, world);
    const at = chunk.startsWith('at:') ? chunk.slice(3).split(',').map(x => x.split(':').map(Number)).find(x => x[0] === g.realm.day - d0) : undefined;
    const n = chunk.startsWith('at:') ? at?.[1] ?? 1 : chunk.startsWith('rand') ? 1 + (rnd(+chunk.split(':')[1]) === 0 ? 1 : 0) : +chunk;
    const st = g.empireAI[ally].state, b = v === '-v' && st === 3 ? borders(s, ally) : '';
    if (b) console.log(' ', g.realm.day - d0, 'дипломатия союзника; границы', b);
    for (const e of stepInPlace(s, { dtUs: g.realm.msPerDay * 1000 * n }, modules, P, world) as any[]) {
      const d = g.realm.day - d0;
      if (e.type === 'provinceOwner') (e.from === ally && e.to === 0 ? ann : other).push(e.from === ally && e.to === 0 ? `${d}:${e.province}` : `${d}:${e.province}(${e.from}>${e.to})`);
      if (e.type === 'diplomacyLetter') war.push(`${d}:${e.tribe}`);
    }
    if (s.flow !== 'playing' || s.screen.kind !== 'realm') { console.log('стоп', s.flow, s.screen.kind); break; }
    if (!g.realm.provinces.items.some((p: any) => p.owner === ally)) break;
  }
  console.log(`зерно ${seed} нарезка ${chunk}: сутки ${g.realm.day - d0}, ГСЧ ${s.rng.main.count}\n  передачи: ${ann.join(' ')}\n  прочие: ${other.join(' ')}\n  письма о войне: ${war.join(' ')}`);
}
