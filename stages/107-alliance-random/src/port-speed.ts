// Порт, шаг времени страницы (app/realm-pace.ts paceRealm, как AppSession.stepGame, кадр монитора 60 Гц): загрузка → скорость
// k0 до суток D и ещё E мс → скорость k1. Исход и сколько суток взял кадр после смены.
//   node --import ./register.mjs port-speed.ts <сохранение> <суток> <союзник> <k0:D:E:k1 | k1> …   (k — шкала 1…100, D:E — момент)
import { readFileSync } from 'node:fs';
import { loadGame, stepInPlace, timerLocked } from '../../../port/src/core/index.ts';
import { paceRealm } from '../../../port/src/app/realm-pace.ts';
import { selap } from '../../../port/tests/lib/realm.ts';
import { playMods, realmWorld } from '../../../port/tests/playthrough/lib/play.ts';

const [file, nDays, allyS, ...cases] = process.argv.slice(2);
const bytes = new Uint8Array(readFileSync(file)), P = selap(), world = realmWorld(), mods = playMods(), ally = +allyS;
const HZ = 1e6 / 60;
for (const c of cases) {
  const a = c.split(':').map(Number), sw = a.length > 1 ? a : null, s: any = loadGame(bytes), g = s.save.game, d0 = g.realm.day;
  const ann: string[] = [], war: string[] = [], multi: string[] = [];
  let queue: any[] = [{ type: 'speedKey', value: sw ? a[0] : a[0] }], t = 0, at = -1, done = !sw;
  const step = (dt: number) => {
    const commands = queue; queue = [];
    const before = g.realm.day, ev = stepInPlace(s, { dtUs: dt, commands }, mods, P, world) as any[], d = g.realm.day - d0;
    if (g.realm.day - before > 1) multi.push(`${before - d0}×${g.realm.day - before}`);
    for (const e of ev) {
      if (e.type === 'provinceOwner' && e.from === ally && e.to === 0) ann.push(`${d}:${e.province}`);
      if (e.type === 'diplomacyLetter') { war.push(`${d}:${e.tribe}`); queue.push({ type: 'resume' }); }
    }
    return ev;
  };
  const going = () => s.screen.kind === 'realm' && s.flow === 'playing' && !timerLocked(s.timer);
  for (let f = 0; f < 60 * 400 && g.realm.day - d0 < +nDays; f++, t += HZ) {
    if (!done && g.realm.day - d0 >= a[1]) { if (at < 0) at = t; if (t - at >= a[2] * 1000) { queue.push({ type: 'speedKey', value: a[3] }); done = true; } }
    const dt = Math.round(t + HZ) - Math.round(t);
    if (!going()) { step(dt); if (timerLocked(s.timer) && !queue.length) queue.push({ type: 'resume' }); continue; }
    paceRealm(dt, { step, going, timer: () => ({ elapsedUs: s.timer.elapsedUs, msPerDay: g.realm.msPerDay }), now: () => 0 });
  }
  console.log(`${c}: ГСЧ ${s.rng.main.count}; >1 суток за такт: ${multi.join(' ') || 'нет'}\n  передачи: ${ann.join(' ')}\n  письма о войне: ${war.join(' ')}`);
}
