// Этап 43: разобрать .tsg кодеком порта и напечатать коротко (размер, имя, день, память ИИ по племенам).
// Запуск: node stages/43-ai2-design/src/peek-tsg.ts <файл.tsg> [--tail N]  (--tail N — отрезать N байт хвоста перед разбором)
import { readFileSync } from 'node:fs';
import { readSave, saveTitle } from '../../../port/src/core/save/index.ts';

const [file, flag, n] = process.argv.slice(2);
let b = new Uint8Array(readFileSync(file));
if (flag === '--tail') b = b.subarray(0, b.length - Number(n));
const out: Record<string, unknown> = { file, bytes: b.length };
try {
  const s = readSave(b);
  out.title = saveTitle(s);
  out.day = s.game.realm.day;
  out.ai = s.game.empireAI.map((e, t) => e && {
    t, state: e.state, lastGrowthTime: e.lastGrowthTime,
    armySum: e.provinces.reduce((a, p, i) => a + (s.game.realm.provinces.items[i].owner === t ? p.army : 0), 0),
  }).filter(Boolean);
  out.ok = true;
} catch (e) {
  out.ok = false;
  out.error = String((e as Error).message);
}
console.log(JSON.stringify(out));
