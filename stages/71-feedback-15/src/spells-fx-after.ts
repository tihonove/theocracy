// Этап 71, критерий 3, пачка «частицы и большие»: кадры порта «до / после» (port/src/app/magic-view.ts sun5Sprites…soul3Sprites)
// — без браузера.
//   cd stages/71-feedback-15/src && node --import ./register.mjs spells-fx-after.ts [id…]   (id — sun5, moon3, …; нет — все)
// Состояние каталога built/magic-fx-<id>, приказ cast как в port/tests/feedback-71-spells-fx-lab.test.ts. Кадр — экран
// провинции (вид 0, без панели), камера — между жрецом и врагами.
//   after-tNNN.png  — как рисует порт теперь (спрайты класса по vslot9);
//   before-tNNN.png — правка выключена здесь: один spellSprite в posX/posY во всех фазах ≠ 0 (как до этапа).
// Выход — work/71-feedback-15/spells-fx/<id>/ (+ frames.json: фазы, кадры, число спрайтов).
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

export const FX_CASES: Record<string, { no: number; aim: 'man' | 'point' | 'none' }> = {
  sun5: { no: 5, aim: 'point' }, moon3: { no: 9, aim: 'point' }, stars2: { no: 14, aim: 'none' }, nature6: { no: 24, aim: 'none' }, // число: номера классов
  nature3: { no: 21, aim: 'point' }, soul1: { no: 25, aim: 'man' }, soul3: { no: 27, aim: 'point' }, // число: номера классов
};
const PROV = 25, FOE = { x: 126, y: 241 }, LAST = 700, SHOTS = [0, 2, 6, 12, 20, 30, 40, 60, 80, 120, 160, 240, 300]; // число: провинция, клетка врага, тактов, такты от начала действия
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

for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(FX_CASES)) {
  const c = FX_CASES[id]!;
  const OUT = join(W, '71-feedback-15/spells-fx', id);
  mkdirSync(OUT, { recursive: true });
  const s = await openSession(cat, src, parseAddress(`view=magic&state=built/magic-fx-${id}&modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}&t=0`));
  const p = s.state.save.game.realm.provinces.items[PROV];
  const all = (): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
  const me = all().find(m => m.tribe === 0 && m.x === 118 && m.y === 240)!, foe = all().find(m => m.tribe === 1 && m.x === FOE.x && m.y === FOE.y); // число: клетка заклинателя
  s.step(); // enterProvince
  await s.send({ type: 'cast', tribe: 0, province: PROV, caster: me.index, spell: c.no, ...(c.aim === 'man' ? { target: foe!.index } : c.aim === 'point' ? FOE : {}) });
  const cam = { x: 122 * 32 - 400, y: 240 * 10 - 270 }; // число: середина жрец — враги → пиксель (x·32, y·10) в середине окна карты
  let t0 = -1, n = 0;
  const log: unknown[] = [];
  for (let t = 1; t <= LAST; t++) {
    s.step();
    const sp = (p.magic?.spells ?? []).filter(x => x.no === c.no && x.phase >= 2); // число: фаза 2 — действие
    if (t0 < 0 && sp.length) t0 = t;
    if (t0 < 0 || !SHOTS.includes(t - t0)) continue;
    const base = await provinceLabScreen(app, s.state, { prov: PROV, v: 0, panel: 0, x: cam.x, y: cam.y });
    const after = createFrame(); paintProvinceScreen(after, app.res, base, app.params);
    const mine = new Set(sp.flatMap(x => spellSprites(x, undefined, app.params)).map(m => m.file));
    const old = [...base.missiles.filter(m => !mine.has(m.file)), ...sp.map(x => spellSprite(x)).filter(x => x !== null)];
    const before = createFrame(); paintProvinceScreen(before, app.res, { ...base, missiles: old }, app.params);
    const tag = `t${String(t).padStart(3, '0')}`;
    writeFileSync(join(OUT, `after-${tag}.png`), framePng(after));
    writeFileSync(join(OUT, `before-${tag}.png`), framePng(before));
    log.push({ t, spells: sp.map(x => ({ phase: x.phase, frame: x.frame, sprites: spellSprites(x, undefined, app.params).length })) });
    n++;
  }
  writeFileSync(join(OUT, 'frames.json'), JSON.stringify(log));
  console.log(`${id}: начало действия t${t0}, кадров ${n} → ${OUT}`);
}
