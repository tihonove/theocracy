// Этап 71, критерий 3, пачка «эффект на людях»: кадры порта «до / после» (port/src/app/magic-view.ts manSpellLooks) — без браузера.
//   cd stages/71-feedback-15/src && node --import ./register.mjs spells-men-after.ts [id…]   (id — sun4, moon2, …; нет — все)
// Состояние каталога built/magic-men-<id>, приказ cast как в port/tests/feedback-71-spells-men-lab.test.ts. Кадр — экран
// провинции (вид 0, без панели), камера — у жреца.
//   after-tNNN.png  — как рисует порт теперь (кадр заклинания на каждом человеке, vslot13/14);
//   before-tNNN.png — правка выключена здесь: без people.spell, а один spellSprite в posX/posY во всех фазах ≠ 0 (как до этапа).
// Выход — work/71-feedback-15/spells-men/<id>/ (+ frames.json: фазы, кадры, люди под заклинанием).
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
import { spellFiles, spellSprite } from '../../../port/src/app/magic-view.ts';
import { paintProvinceScreen } from '../../../port/src/view/province/index.ts';
import { createFrame } from '../../../port/src/view/index.ts';
import { framePng } from '../../../port/src/view/node/png.ts';

export const MEN_CASES: Record<string, { no: number; aim: 'man' | 'point' | 'none' }> = {
  sun4: { no: 4, aim: 'man' }, moon2: { no: 8, aim: 'none' }, moon4: { no: 10, aim: 'man' }, stars4: { no: 16, aim: 'man' }, // число: номера классов
  nature2: { no: 20, aim: 'none' }, nature5: { no: 23, aim: 'man' }, soul2: { no: 26, aim: 'none' }, soul4: { no: 28, aim: 'man' }, // число: номера классов
  soul5: { no: 29, aim: 'point' }, // число: номер класса
};
const PROV = 25, LEAD = { x: 119, y: 238 }, CELL = { x: 126, y: 230 }, LAST = 700, SHOTS = [0, 2, 6, 12, 20, 40, 80, 160, 240, 300]; // число: провинция, клетки командира и переноса, тактов, такты от начала действия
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

for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(MEN_CASES)) {
  const c = MEN_CASES[id]!;
  const OUT = join(W, '71-feedback-15/spells-men', id);
  mkdirSync(OUT, { recursive: true });
  const s = await openSession(cat, src, parseAddress(`view=magic&state=built/magic-men-${id}&modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}&t=0`));
  const p = s.state.save.game.realm.provinces.items[PROV];
  const all = (): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
  const me = all().find(m => m.tribe === 0 && m.x === 118 && m.y === 240)!, lead = all().find(m => m.tribe === 0 && m.x === LEAD.x && m.y === LEAD.y)!; // число: клетка заклинателя
  s.step(); // enterProvince
  await s.send({ type: 'cast', tribe: 0, province: PROV, caster: me.index, spell: c.no, ...(c.aim === 'man' ? { target: lead.index } : c.aim === 'point' ? CELL : {}) });
  const cam = { x: 118 * 32 - 300, y: 240 * 10 - 250 }; // число: клетка жреца → пиксель (x·32, y·10) в середине окна карты
  let t0 = -1, n = 0;
  const log: unknown[] = [];
  for (let t = 1; t <= LAST; t++) {
    s.step();
    const sp = (p.magic?.spells ?? []).filter(x => x.no === c.no && x.phase >= 2); // число: фаза 2 — действие
    if (t0 < 0 && sp.length) t0 = t;
    if (t0 < 0 || !SHOTS.includes(t - t0)) continue;
    const base = await provinceLabScreen(app, s.state, { prov: PROV, v: 0, panel: 0, x: cam.x, y: cam.y });
    const after = createFrame(); paintProvinceScreen(after, app.res, base, app.params);
    const old = [...base.missiles, ...sp.map(x => spellSprite(x)).filter(x => x !== null)];
    const before = createFrame(); paintProvinceScreen(before, app.res, { ...base, people: { ...base.people, spell: undefined }, missiles: old }, app.params);
    const tag = `t${String(t).padStart(3, '0')}`;
    writeFileSync(join(OUT, `after-${tag}.png`), framePng(after));
    writeFileSync(join(OUT, `before-${tag}.png`), framePng(before));
    log.push({ t, spells: sp.map(x => ({ phase: x.phase, frame: x.frame, men: [...x.men], caster: x.caster, target: x.target })) });
    n++;
  }
  writeFileSync(join(OUT, 'frames.json'), JSON.stringify(log));
  console.log(`${id}: начало действия t${t0}, кадров ${n} → ${OUT}`);
}
