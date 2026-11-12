// Разница двух сохранений по полям модели порта: node --import ./register.mjs save-diff.ts A.tsg B.tsg [--all]
// Печатает: путь-шаблон (индексы → []) — число отличий — примеры (путь, A, B).
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/index.ts';

const [a, b] = process.argv.slice(2, 4).map(p => readSave(new Uint8Array(readFileSync(p))));
const all = process.argv.includes('--all');
const groups = new Map<string, { n: number; ex: string[] }>();
function walk(x: unknown, y: unknown, path: string) {
  if (typeof x !== 'object' || x === null || typeof y !== 'object' || y === null) {
    if (x !== y) {
      const key = path.replace(/\[\d+\]/g, '[]');
      const g = groups.get(key) ?? { n: 0, ex: [] };
      g.n++; if (all || g.ex.length < 4) g.ex.push(`${path}: ${JSON.stringify(x)} → ${JSON.stringify(y)}`);
      groups.set(key, g);
    }
    return;
  }
  if (Array.isArray(x) && Array.isArray(y) && x.length !== y.length) { walk(`len ${x.length}`, `len ${y.length}`, path + '.length'); }
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of keys) walk((x as any)[k], (y as any)[k], Array.isArray(x) ? `${path}[${k}]` : `${path}.${k}`);
}
walk(a, b, '');
for (const [k, g] of [...groups].sort((p, q) => q[1].n - p[1].n)) console.log(`${g.n}\t${k}\n    ${g.ex.join('\n    ')}`);
