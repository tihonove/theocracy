// Порт: один кадр в n суток в момент D — меняется ли порядок передач. n — сколько даёт смена скорости: накоплено < мс_на_сутки старой,
// делим на новую: 1 → 100 — 10; 22 (шкала save09) → 100 — до 4; 50 → 100 — 1…2.
//   node --import ./register.mjs port-jump.ts <сохранение> <союзник> [моментов 36] [n…]
import { readFileSync } from 'node:fs';
import { loadGame, stepInPlace } from '../../../port/src/core/index.ts';
import { selap } from '../../../port/tests/lib/realm.ts';
import { playMods, realmWorld } from '../../../port/tests/playthrough/lib/play.ts';
const [file, allyS, momS = '36', ...ns] = process.argv.slice(2), bytes = new Uint8Array(readFileSync(file)), P = selap(), world = realmWorld(), mods = playMods(), ally = +allyS;
function run(at: number, n: number): string {
  const s: any = loadGame(bytes), g = s.save.game, d0 = g.realm.day, out: string[] = [];
  for (let i = 0; i < 300 && g.realm.day - d0 < 70; i++) {
    if (s.timer.locks) stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, mods, P, world);
    for (const e of stepInPlace(s, { dtUs: g.realm.msPerDay * 1000 * (g.realm.day - d0 === at ? n : 1) }, mods, P, world) as any[]) {
      if (e.type === 'provinceOwner' && e.from === ally && e.to === 0) out.push(String(e.province));
      if (e.type === 'diplomacyLetter' && e.tribe === ally) return out.join(' ') + ' война';
    }
  }
  return out.join(' ') + ' мир';
}
const base = run(-1, 1);
console.log('без скачка:', base);
for (const n of ns.length ? ns.map(Number) : [2, 3, 4, 5, 10]) {
  const r = Array.from({ length: +momS }, (_, d) => run(d + 1, n));
  console.log(`n = ${n}: другой порядок в ${r.filter(x => x !== base).length} из ${r.length} моментов; без войны — ${r.filter(x => x.endsWith('мир')).length}`);
}
