// Этап 71, замечание 40: кадры порта (before/after из stars1-proto.ts) против скриншотов эталона: для каждого скриншота — кадр
// окна f1…f2 с наименьшим расхождением; печать — доля различающихся пикселей окна карты (y 30…569) для before и after.
//   cd stages/71-feedback-15/src && node --import ./register.mjs stars1-compare.ts [сцена=stars1x3]
// Пиксель «различается» — сумма |ΔR|+|ΔG|+|ΔB| > TOL (кадр порта — 565, скриншот — 24 бит: каналы расширены одинаково, frameToRgba).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { decodePng } from '@loaders/node/pngread.ts';

const name = process.argv[2] ?? 'stars1x3';
const W = join(homedir(), 'workspace/theocracy/work/71-feedback-15');
const P = join(W, 'proto', name), S = join(W, 'spells', name, 'shots');
const TOL = 24, Y0 = 30, Y1 = 570; // число: допуск (своё), окно карты без верхней и нижней полос (своё)
const img = (f: string) => decodePng(new Uint8Array(readFileSync(f)));
function diff(a: ReturnType<typeof img>, b: ReturnType<typeof img>): number {
  let n = 0, t = 0;
  for (let y = Y0; y < Y1; y++) for (let x = 0; x < a.width; x++) {
    const i = (y * a.width + x) * 4;
    const d = Math.abs(a.rgba[i] - b.rgba[i]) + Math.abs(a.rgba[i + 1] - b.rgba[i + 1]) + Math.abs(a.rgba[i + 2] - b.rgba[i + 2]);
    t++; if (d > TOL) n++;
  }
  return n / t;
}
const files = readdirSync(P);
const shots = [...new Set(files.map(f => f.split('-')[1]))].sort();
for (const v of shots) {
  const o = img(join(S, `${v}.png`));
  const best = (kind: string) => files.filter(f => f.startsWith(`${kind}-${v}-`)).map(f => ({ f, d: diff(o, img(join(P, f))) })).sort((a, b) => a.d - b.d)[0];
  const b = best('before'), a = best('after');
  console.log(`${v}: before ${(b.d * 100).toFixed(2)} % (${b.f}), after ${(a.d * 100).toFixed(2)} % (${a.f})`);
}
