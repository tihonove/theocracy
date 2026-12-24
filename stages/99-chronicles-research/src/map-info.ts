// Размеры и сигнатура карт провинций сценария (только чтение). Запуск: node map-info.ts <файл.map>...
import { readFileSync } from 'node:fs';
import { parseMap } from '../../2-resources/out/loaders/src/formats/map.ts';
for (const f of process.argv.slice(2)) {
  const b = new Uint8Array(readFileSync(f));
  try { const m: any = parseMap(b); console.log(f.replace(/.*scenario\//, ''), 'sig', String.fromCharCode(...b.slice(0, 4)), 'w', m.width, 'h', m.height, 'objects', m.objects?.length, 'chains', m.chains?.length, 'keys', Object.keys(m).join(',')); }
  catch (e: any) { console.log(f, 'ERR', e.message); }
}
