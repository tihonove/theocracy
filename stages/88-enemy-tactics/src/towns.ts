// Города провинций на карте Realm (клетка экрана классического Realm: x, y + 23): node … towns.ts <сохранение> <провинции>
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const r = d.game.realm, c = (r.crosses?.items ?? r.crosses) as any[];
const o: Record<string, number[]> = {};
for (const p of process.argv.slice(3).map(Number)) { const t = c[r.provinces.items[p].town]; const [x, y] = t.fields; o[p] = [x, y + 23]; }
console.log(JSON.stringify(o));
