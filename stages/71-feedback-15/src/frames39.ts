// Этап 71, замечание 39, второй заход: кадры порта сцен сохранений человека (ближний вид, камера задана) — для сверки
// с кадрами эталона (oracle39.py human). Вход в провинцию всеми модулями игры, N тактов, кадр экрана провинции.
//   cd stages/71-feedback-15/src && node --import ./register.mjs frames39.ts <save>:<prov>:<такты>:<viewX>:<viewY>[:panel] …
// Выход — work/71-feedback-15/scan39/frames/<save>-<prov>-t<такты>-<x>-<y>.png (+ .json: ювелиры, их клетки и постройки).
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { menOf } from '../../../port/src/core/index.ts';
import { buildCatalog, type StateSource } from '../../../port/src/lab/catalog.ts';
import { parseAddress } from '../../../port/src/lab/address.ts';
import { openSession } from '../../../port/src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES } from '../../../port/src/registry.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { provinceLabScreen } from '../../../port/src/app/lab-views.ts';
import { paintProvinceScreen } from '../../../port/src/view/province/index.ts';
import { createFrame } from '../../../port/src/view/index.ts';
import { framePng } from '../../../port/src/view/node/png.ts';

const HUMAN = join(homedir(), 'workspace/theocracy/work/human-saves');
const OUT = join(homedir(), 'workspace/theocracy/work/71-feedback-15/scan39/frames');
mkdirSync(OUT, { recursive: true });
const SAVES = Array.from({ length: 10 }, (_, k) => `save0${k}.tsg`).filter(n => existsSync(join(HUMAN, n)));
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (SAVES.includes(n) ? new Uint8Array(readFileSync(join(HUMAN, n))) : null),
};
const cat = buildCatalog(readOracleDescs(), SAVES);
const app = await AppSession.open(files);
for (const arg of process.argv.slice(2)) {
  const [sv, pv, tv, xv, yv, pn] = arg.split(':');
  const P = Number(pv), T = Number(tv);
  const s = await openSession(cat, src, parseAddress(`view=play&state=${sv.includes("/") ? sv : `human/${sv}.tsg`}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${P}&t=${T}`));
  const p = s.state.save.game.realm.provinces.items[P];
  const sc = await provinceLabScreen(app, s.state, { prov: P, v: 0, panel: Number(pn ?? 0), x: Number(xv), y: Number(yv) });
  const f = createFrame(); paintProvinceScreen(f, app.res, sc, app.params);
  const name = `${sv.replace(/[\/@]/g, "_")}-${P}-t${T}-${xv}-${yv}`;
  writeFileSync(join(OUT, `${name}.png`), framePng(f));
  const js = menOf(p.men[0]).filter(m => m.caste === 14).map(m => ({ i: m.index, x: m.x, y: m.y, b: m.building, wb: m.workBuilding, doing: m.doing }));
  const gs = p.buildings.filter(b => b.type === p.buildings.find(x => js.some(j => j.wb === x.index || j.b === x.index))?.type).map(b => ({ i: b.index, x: b.x, y: b.y, inside: b.workers.length, stage: b.stage }));
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify({ js, gs }, null, 1));
  console.log(name, 'ювелиров:', js.length, 'на земле:', js.filter(j => !j.b).length, 'ювелирные:', JSON.stringify(gs));
}
