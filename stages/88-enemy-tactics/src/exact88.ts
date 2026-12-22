// Порт против записи эталона (oracle88.py) кадр в кадр + мера плотности обеих сторон.
//   node --import ./register.mjs exact88.ts <сцена>… [--ctx=N — после расхождения печатать N кадров подробно]
import { runScene88 } from '../../../port/tests/lib/enemy-88.ts';
import { brief } from '../../../port/tests/lib/enemy-88.ts';
for (const n of process.argv.slice(2)) {
  const t0 = Date.now();
  const r = await runScene88(n);
  console.log(`== ${n} (${Date.now() - t0} мс): ГСЧ входа порт/эталон ${r.enterPort}/${r.enterOracle}; кадров ${r.last}, сверено ${r.compared}; ГСЧ до ${r.rng}, люди до ${r.men}, сервер до ${r.srv}\n  ${r.why.join('\n  ')}\n  эталон: ${brief(r.oracle)}\n  порт:   ${brief(r.port)}`);
}
