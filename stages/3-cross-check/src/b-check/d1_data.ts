// D1: выгрузка данных игры, прочитанных ЗАГРУЗЧИКАМИ ЭТАПА 2 (копия пакета — work/3-cross-check/b, см. setup.sh), в JSON.
//   node d1_data.ts <файл.json>
// selap.txt — parseIni (ini.ts), descr/tribe/tribeN.dsc — parseDsc (dsc.ts).
import { writeFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const L = process.env.THEO_LOADERS ?? join(homedir(), 'workspace/theocracy/work/3-cross-check/b/stages/2-resources/out/loaders');
const { readGameFile, gameDir } = await import(join(L, 'src/node/gamedata.ts'));
const { parseIni } = await import(join(L, 'src/formats/ini.ts'));
const { parseDsc } = await import(join(L, 'src/formats/dsc.ts'));

const ini = parseIni(readGameFile('data/selap.txt'));
const selap: Record<string, Record<string, string>> = {};
for (const g of ini.groups) { selap[g.name] = {}; for (const v of g.vars) selap[g.name][v.name] = v.value; }
const tribes: Record<string, Record<string, number>> = {};
for (const f of readdirSync(join(gameDir(), 'data/descr/tribe')).sort()) {
  const d = parseDsc(readGameFile(`data/descr/tribe/${f}`));
  if (d.kind === 'tribe') tribes[f] = d.values;
}
writeFileSync(process.argv[2], JSON.stringify({ loaders: L, selap, tribes }, null, 1));
console.log(`selap: ${Object.values(selap).reduce((s, g) => s + Object.keys(g).length, 0)} ключей; tribe: ${Object.keys(tribes).length} файлов`);
