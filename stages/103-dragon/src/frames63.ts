// Этап 103 (замечание 63): кадры порта «до» (ключ) и «после» (сложение) из состояния стоп-кадров эталона (oracle103.py), те же pf.
//   node --import stages/103-dragon/src/register.mjs stages/103-dragon/src/frames63.ts 126 146
// → ~/workspace/theocracy/work/103-dragon/port-63/fNNN-{key,add}.png; печать — сколько пикселей окна карты не сошлось с эталоном.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createRunner, loadGame, paramsFromSelap, PROVINCE_FRAME_US, resolveModules, SELAP_PATH } from '../../../port/src/core/index.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { provinceLabScreen } from '../../../port/src/app/lab-views.ts';
import { dragonFiles } from '../../../port/src/app/dragon-view.ts';
import { labWorld } from '../../../port/src/lab/world.ts';
import { createFrame } from '../../../port/src/view/frame.ts';
import { paintProvinceScreen, WIN_PANEL as W } from '../../../port/src/view/province/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { decodePng } from '../../2-resources/out/loaders/src/node/pngread.ts';
import { encodePng } from '../../2-resources/out/loaders/src/node/png.ts';

const D = `${homedir()}/workspace/theocracy/work/103-dragon`, files = diskFiles(), app = await AppSession.open(files);
mkdirSync(`${D}/port-63`, { recursive: true });
await app.res.load(dragonFiles());
const g = loadGame(new Uint8Array(readFileSync(`${D}/oracle/m6/before.tsg`))), world = labWorld(files, g);
await world.ready; await world.prepare(43);
const r = createRunner(g, resolveModules(PLAY_MODULES, REGISTRY), paramsFromSelap(await files.read(SELAP_PATH)), undefined, world);
r.send({ type: 'enterProvince', province: 43 }); r.stepBy(0);
for (const pf of process.argv.slice(2).map(Number).sort((a, b) => a - b)) {
  while (g.screen.kind === 'province' && g.screen.frames < pf) r.stepBy(PROVINCE_FRAME_US);
  const ref = decodePng(new Uint8Array(readFileSync(`${D}/oracle/m6/f${String(pf).padStart(3, '0')}.png`))).rgba, sc = await provinceLabScreen(app, g, { prov: 43 });
  for (const mode of ['key', 'add'] as const) {
    const f = createFrame(), rgba = new Uint8Array(f.px.length * 4);
    paintProvinceScreen(f, app.res, { ...sc, missiles: sc.missiles?.map(m => ({ ...m, mode })) }, app.params);
    f.px.forEach((c, i) => rgba.set([(c >> 11) * 255 / 31, ((c >> 5) & 63) * 255 / 63, (c & 31) * 255 / 31, 255], i * 4));
    let bad = 0;
    for (let y = W.y; y < W.y + W.h; y++) for (let x = W.x; x < W.x + W.w; x++) { const i = (y * f.width + x) * 4; if ([0, 1, 2].some(k => Math.abs(rgba[i + k]! - ref[i + k]!) > 3)) bad++; }
    console.log(`pf ${pf} ${mode}: не сошлось ${bad} из ${W.w * W.h}`);
    writeFileSync(`${D}/port-63/f${String(pf).padStart(3, '0')}-${mode}.png`, encodePng({ width: f.width, height: f.height, rgba }));
  }
}
