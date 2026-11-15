// Сохранение с другой армией ИИ в провинции: empireAI[племя].provinces[пров].army := n (остальное — как было), кодеком порта
// (writeSave — побайтно как эталон, этап 5). Для записей боя с ИИ (rnd.py battle): армия-число → люди при входе игрока.
//   node --import ./register.mjs army_save.ts <вход.tsg> <выход.tsg> <племя> <провинция> <n>
import { readFileSync, writeFileSync } from 'node:fs';
import { readSave, writeSave } from '../../../port/src/core/save/index.ts';

const [, , src, dst, tribe, prov, n] = process.argv;
const d: any = readSave(new Uint8Array(readFileSync(src)));
const p = d.game.empireAI[+tribe].provinces[+prov];
const before = p.army;
p.army = +n;
writeFileSync(dst, writeSave(d));
console.log(JSON.stringify({ tribe: +tribe, prov: +prov, before, after: p.army }));
