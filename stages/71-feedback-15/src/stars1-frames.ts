// Этап 71, замечание 40: кадры порта «несколько жрецов звёзд и враг» (Stars1 Charge of the Stars) — без браузера.
//   cd stages/71-feedback-15/src && node --import ./register.mjs stars1-frames.ts [выходной каталог] [метка]
// Состояние: built/magic-stars (этап 9: жрец Stars на (118,240), 3 мечника врага (126,241),(126,243),(127,243), мана 2000)
// + ещё 2 жреца Stars — копии первого (новые номера) на (118,242) и (119,238) — клетки AT.priest2/priest3 states/built/magic.ts.
// Каждый жрец получает приказ cast spell 13 (Stars1) по врагу (126,241) в такт 0; затем кадры вида combat (camera — на жрецах)
// каждые STEP тактов. Пишет PNG и spells.json (объекты заклинаний: фаза, кадр, posX/Y, звёзды px/py/delay).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeProvince, menOf, type Man } from '../../../port/src/core/index.ts';
import { buildCatalog, type StateSource } from '../../../port/src/lab/catalog.ts';
import { parseAddress } from '../../../port/src/lab/address.ts';
import { openSession } from '../../../port/src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { combatLabFrame } from '../../../port/src/app/combat-lab.ts';
import { framePng } from '../../../port/src/view/node/png.ts';

const OUT = process.argv[2] ?? join(process.env.HOME!, 'workspace/theocracy/work/71-feedback-15/port-before');
const PROV = 25, STARS1 = 13, STEP = 4, LAST = 140;
mkdirSync(OUT, { recursive: true });

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const s = await openSession(cat, src, parseAddress(`view=magic&state=built/magic-stars&modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}&t=0`));
const p = homeProvince(s.state.save);
const all = (): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const pr0 = all().find(m => m.tribe === 0 && m.sphere === 2)!;
let maxIdx = Math.max(...s.state.save.game.realm.provinces.items.flatMap(q => q.men.flatMap(l => (l ? menOf(l) : []))).map(m => m.index));
for (const [x, y] of [[118, 242], [119, 238]]) {
  const m: Man = { ...structuredClone(pr0), index: ++maxIdx, x, y };
  p.men[0].singles.push(m);
}
const priests = all().filter(m => m.tribe === 0 && m.sphere === 2);
const foe = all().find(m => m.tribe === 1 && m.x === 126 && m.y === 241)!;
console.log('жрецы', priests.map(m => [m.index, m.x, m.y]), 'враг', foe.index);
s.step(); // enterProvince
for (const pr of priests) await s.send({ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: STARS1, target: foe.index });
const sel = priests.map(m => m.index);
const dump: unknown[] = [];
for (let t = 1; t <= LAST; t++) {
  s.step();
  const sp = p.magic?.spells ?? [];
  dump.push({ t, spells: sp.map(x => ({ id: x.id, no: x.no, caster: x.caster, phase: x.phase, frame: x.frame, posX: x.posX, posY: x.posY, startX: x.startX, startY: x.startY, targetX: x.targetX, targetY: x.targetY,
    px: [...((x.data.px as number[]) ?? [])], py: [...((x.data.py as number[]) ?? [])], delay: [...((x.data.delay as number[]) ?? [])] })) });
  if (t % STEP === 0 && sp.some(x => x.no === STARS1 && x.phase >= 1)) {
    const f = await combatLabFrame(s.files, s.state, PROV, sel);
    writeFileSync(join(OUT, `t${String(t).padStart(3, '0')}.png`), framePng(f));
  }
}
writeFileSync(join(OUT, 'spells.json'), JSON.stringify(dump));
console.log('готово', OUT);
