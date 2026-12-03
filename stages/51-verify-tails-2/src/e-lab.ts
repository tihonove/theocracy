// Этап 51, кусок Э: состояния воспроизведения сцен e-win / e-lose для каталога и лаборатории.
//   cd stages/51-verify-tails-2/src && node --import ./register.mjs e-lab.ts [<сцена> …]
// X — pre.tsg: before.tsg сцены (K0 этапа 10) + люди кадра эталона перед Emulate в провинции 25 (без места; характеристики —
// из кадра; то же, что строит тест — port/tests/lib/e51.ts preState); after — after.tsg эталона.
// Выход: work/51-verify-tails-2/e/scenarios/<сцена>/pre.tsg, port/states/battles/e51-<сцена>.json; манифест — e_oracle.py manifest.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeSave } from '../../../port/src/core/save/index.ts';
import { eDir, eRecord, preState } from '../../../port/tests/lib/e51.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
const DESCR: Record<string, string> = {
  'e-win': '15 мечников игрока против 4 мечников племени 1 и 10 его не-бойцов (3 фермера, 2 раба, 2 погонщика, торговец, лама, наместник) в провинции 25 → Escape → окно выхода → Emulate → Yes: победа, выжившие не-бойцы — игроку рабами (лама — ламой)',
  'e-lose': '1 мечник и 8 не-бойцов игрока (3 фермера, 2 раба, погонщик, торговец, лама) против 10 мечников племени 1 в провинции 25 → Escape → Emulate → Yes: поражение, 25 — племени 1, не-бойцы игрока — ему рабами (лама — ламой)',
};
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(DESCR)) {
  const pre = join(eDir(id), 'pre.tsg');
  writeFileSync(pre, writeSave(preState(id, eRecord(id)).save));
  const rel = (f: string) => `51-verify-tails-2/e/scenarios/${id}/${f}`;
  const d = {
    name: `e51/${id}`,
    description: `Этап 51 (кусок Э, кр. 11): автобой Emulate с выжившими не-бойцами побеждённого. ${DESCR[id]}. X — сохранение K0 этапа 10 + люди кадра эталона перед Emulate (консолью \`man\` в провинции 25), after — сохранение эталона после.`,
    origin: 'oracle',
    recreate: `~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/e_oracle.py run ${id} && python3 -I stages/51-verify-tails-2/src/e_oracle.py slice ${id} && (cd stages/51-verify-tails-2/src && node --import ./register.mjs e-lab.ts ${id})`,
    files: {
      X: { file: rel('pre.tsg'), sha256: sha(pre) },
      after: { file: rel('after.tsg'), sha256: sha(join(eDir(id), 'after.tsg')) },
    },
  };
  writeFileSync(join(REPO, `port/states/battles/e51-${id}.json`), JSON.stringify(d, null, 1) + '\n');
  console.log(id, d.files.X.sha256);
}
