// Этап 71, критерий 3, пачка S: кадры порта «до / после» правки вида заклинаний с одним спрайтом (port/src/app/magic-view.ts
// sun1Sprites … vampireSprites) — без браузера.
//   cd stages/71-feedback-15/src && node --import ./register.mjs spells-s-after.ts [id…]   (id — sun6, stars5, …; нет — все)
// Состояние каталога built/magic-s-<id> (жрец/вампир игрока на (118, 240), враги — мечники племени 1), приказ cast как в
// port/tests/feedback-71-spells-s-lab.test.ts. Кадр — экран провинции (вид 0, без панели), камера — середина «заклинатель → враг».
//   after-tNNN.png  — как рисует порт теперь;
//   before-tNNN.png — правка выключена здесь: спрайты класса заменены прежним одним spellSprite в posX/posY во всех фазах ≠ 0.
// Выход — work/71-feedback-15/spells-s/<id>/ (+ frames.json: фазы, кадры, точки).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { menOf, type Man } from '../../../port/src/core/index.ts';
import { buildCatalog, type StateSource } from '../../../port/src/lab/catalog.ts';
import { parseAddress } from '../../../port/src/lab/address.ts';
import { openSession } from '../../../port/src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { provinceLabScreen } from '../../../port/src/app/lab-views.ts';
import { spellFiles, spellSprite, spellSprites } from '../../../port/src/app/magic-view.ts';
import { paintProvinceScreen } from '../../../port/src/view/province/index.ts';
import { createFrame } from '../../../port/src/view/index.ts';
import { framePng } from '../../../port/src/view/node/png.ts';

const CASES: Record<string, { no: number; aim: 'man' | 'point' | 'none' }> = {
  sun1: { no: 1, aim: 'man' }, sun2: { no: 2, aim: 'none' }, sun3: { no: 3, aim: 'point' }, sun6: { no: 6, aim: 'point' }, // число: номера классов
  moon1: { no: 7, aim: 'man' }, moon6: { no: 12, aim: 'none' }, stars3: { no: 15, aim: 'point' }, stars5: { no: 17, aim: 'point' }, // число: номера классов
  stars6: { no: 18, aim: 'none' }, nature1: { no: 19, aim: 'point' }, vampire1: { no: 31, aim: 'man' }, vampire2: { no: 32, aim: 'man' }, // число: номера классов
};
const PROV = 25, FOE = { x: 126, y: 241 }, LAST = 260, SHOTS = [0, 2, 6, 12, 20, 40, 80]; // число: провинция, клетка врага, тактов, такты от начала действия
const W = join(homedir(), 'workspace/theocracy/work');
const files = diskFiles();
const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs(), []);
const app = await AppSession.open(files);
await app.res.load(spellFiles());

for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASES)) {
  const c = CASES[id]!;
  const OUT = join(W, '71-feedback-15/spells-s', id);
  mkdirSync(OUT, { recursive: true });
  const s = await openSession(cat, src, parseAddress(`view=magic&state=built/magic-s-${id}&modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}&t=0`));
  const p = s.state.save.game.realm.provinces.items[PROV];
  const all = (): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
  const me = all().find(m => m.tribe === 0 && m.x === 118 && m.y === 240)!, foe = all().find(m => m.tribe === 1 && m.x === FOE.x && m.y === FOE.y)!; // число: клетка заклинателя
  s.step(); // enterProvince
  await s.send({ type: 'cast', tribe: 0, province: PROV, caster: me.index, spell: c.no, ...(c.aim === 'man' ? { target: foe.index } : c.aim === 'point' ? FOE : {}) });
  let cam: { x: number; y: number } | null = null;
  let t0 = -1, n = 0;
  const log: unknown[] = [];
  for (let t = 1; t <= LAST; t++) {
    s.step();
    const sp = (p.magic?.spells ?? []).filter(x => x.no === c.no && x.phase >= 2); // число: фаза 2 — действие
    if (t0 < 0 && sp.length) {
      t0 = t;
      const x = sp[0]!, tx = c.aim === 'none' ? x.startX : x.targetX, ty = c.aim === 'none' ? x.startY : x.targetY;
      cam = { x: ((x.startX + tx) >> 1) - 300, y: ((x.startY + ty) >> 1) - 250 }; // число: середина «заклинатель → цель» в середине окна карты
    }
    if (t0 < 0 || !cam || !SHOTS.includes(t - t0)) continue;
    const base = await provinceLabScreen(app, s.state, { prov: PROV, v: 0, panel: 0, x: cam.x, y: cam.y });
    const after = createFrame(); paintProvinceScreen(after, app.res, base, app.params);
    const mine = new Set(sp.flatMap(x => spellSprites(x)).map(m => m.file));
    const old = [...base.missiles.filter(m => !mine.has(m.file)), ...sp.map(x => spellSprite(x)).filter(x => x !== null)];
    const before = createFrame(); paintProvinceScreen(before, app.res, { ...base, missiles: old }, app.params);
    const tag = `t${String(t).padStart(3, '0')}`;
    writeFileSync(join(OUT, `after-${tag}.png`), framePng(after));
    writeFileSync(join(OUT, `before-${tag}.png`), framePng(before));
    log.push({ t, spells: sp.map(x => ({ phase: x.phase, frame: x.frame, pos: [x.posX, x.posY], target: [x.targetX, x.targetY], sprites: spellSprites(x).map(m => [m.file, m.frame, m.x, m.y]) })) });
    n++;
  }
  writeFileSync(join(OUT, 'frames.json'), JSON.stringify(log));
  console.log(`${id}: начало действия t${t0}, кадров ${n} → ${OUT}`);
}
