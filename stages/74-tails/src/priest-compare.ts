// Этап 74, п. 4: сверка кадра порта с кадрами эталона oracle74.py priest (work/74-tails/oracle/save02-priest): верховный жрец
// звёзд №1200 save02 человека в пров. 32 — вне леса (109, 298) и в лесу (137, 300). Порт: Load save02 → вход в 32 → жрец
// ставится в клетку кадра эталона (и выделен, как у эталона) → кадр экрана камерой эталона (вид 0, панель открыта). В
// прямоугольнике знака сферы (glstar.sp1 над головой: центр + (fr.x, fr.y − 20), все кадры) — доля пикселей с |ΔRGB| > 24
// между эталоном и портом «как оригинал» (знак только вне леса) и портом «до правки» (знак и над флажком).
//   cd stages/74-tails/src && node --import ./register.mjs priest-compare.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { decodePng } from '@loaders/node/pngread.ts';
import { menOf } from '../../../port/src/core/index.ts';
import { buildCatalog, type StateSource } from '../../../port/src/lab/catalog.ts';
import { parseAddress } from '../../../port/src/lab/address.ts';
import { openSession } from '../../../port/src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES } from '../../../port/src/registry.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { provinceLabScreen } from '../../../port/src/app/lab-views.ts';
import { paintProvinceScreen, peopleFiles, SPHERE_GLYPHS } from '../../../port/src/view/province/index.ts';
import { blit, createFrame, frameToRgba } from '../../../port/src/view/index.ts';
import { framePng } from '../../../port/src/view/node/png.ts';

const DIR = join(homedir(), 'workspace/theocracy/work/74-tails/oracle/save02-priest');
const HUMAN = join(homedir(), 'workspace/theocracy/work/human-saves');
const PROV = 32, PRIEST = 1200, TOL = 24; // число: провинция, жрец, допуск пикселя (как items39-compare.ts этапа 71)
const WIN = { x: 0, y: 30 }; // число: окно карты при открытой панели (верх — 30)
const meta = JSON.parse(readFileSync(join(DIR, 'meta.json'), 'utf8'));
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (n === 'save02.tsg' ? new Uint8Array(readFileSync(join(HUMAN, n))) : null),
};
const app = await AppSession.open(files);
const s = await openSession(buildCatalog(readOracleDescs(), ['save02.tsg']), src,
  parseAddress(`view=play&state=human/save02.tsg&modules=${PLAY_MODULES}&cmd=enterProvince:province=${PROV}&t=1`));
const p = s.state.save.game.realm.provinces.items[PROV]!;
const pr = menOf(p.men[0]!).find(m => m.index === PRIEST)!;
const glyph = SPHERE_GLYPHS[pr.sphere]!;
const shots = [
  { name: 'priest-out-0', cell: [meta.priestOutShot.x, meta.priestOutShot.y], view: meta.viewOut, sel: false, dir: meta.priestOutShot.dir },
  ...meta.inShots.map((x: any) => ({ name: x.name, cell: [x.man.x, x.man.y], view: x.view, sel: true, dir: x.man.dir })),
];
const out: any[] = [];
for (const sh of shots) {
  Object.assign(pr, { x: sh.cell[0], y: sh.cell[1], dir: sh.dir });
  const sc0 = await provinceLabScreen(app, s.state, { prov: PROV, v: 0, panel: 1, x: sh.view[0], y: sh.view[1] });
  const sc = { ...sc0, people: { ...sc0.people, selected: new Set(sh.sel ? [PRIEST] : []) } };
  await app.res.load([...peopleFiles(p), glyph]);
  const f = createFrame(); paintProvinceScreen(f, app.res, sc, app.params);
  const c = { x: 32 * pr.x - (pr.y & 1 ? 16 : 0) + 16 - sh.view[0] + WIN.x, y: 10 * pr.y + 10 - sh.view[1] + WIN.y }; // число: центр клетки людей (cellCenter MAN_W, MAN_H)
  const g = app.res.sprite(glyph), frs = g.sprite.frames;
  const box = { x0: Math.min(...frs.map(q => q.x)), y0: Math.min(...frs.map(q => q.y)), x1: Math.max(...frs.map(q => q.x + q.width)), y1: Math.max(...frs.map(q => q.y + q.height)) };
  // «до правки»: знак поверх (как paintMan до этапа 74: кадр 0, сложение, своя палитра)
  const before = createFrame(); before.px.set(f.px);
  blit(before, frs[0]!, c.x + frs[0]!.x, c.y - 20 + frs[0]!.y, g.pal[0]!, 'add', { x: 0, y: 30, w: 640, h: 540 }); // число: знак − 20; окно карты
  const o = decodePng(new Uint8Array(readFileSync(join(DIR, `${sh.name}.png`))));
  const frac = (img: ArrayLike<number>) => {
    let n = 0, k = 0;
    for (let y = c.y - 20 + box.y0; y < c.y - 20 + box.y1; y++) for (let x = c.x + box.x0; x < c.x + box.x1; x++) {
      const i = (y * 800 + x) * 4; k++; // число: ширина кадра
      if (Math.abs(o.rgba[i]! - img[i]!) + Math.abs(o.rgba[i + 1]! - img[i + 1]!) + Math.abs(o.rgba[i + 2]! - img[i + 2]!) > TOL) n++;
    }
    return { pct: +(100 * n / k).toFixed(1), px: k };
  };
  const a = frameToRgba(f), b = frameToRgba(before);
  // контроль: тот же кадр без знака (isHighPriest = 0)
  pr.isHighPriest = 0; const nf = createFrame(); paintProvinceScreen(nf, app.res, sc, app.params); pr.isHighPriest = 1;
  const r = { shot: sh.name, cell: sh.cell, center: c, glyphBox: box,
    portNow: frac(a), portBefore: frac(b), portNoGlyph: frac(frameToRgba(nf)) };
  out.push(r);
  console.log(JSON.stringify(r));
  writeFileSync(join(DIR, `port-${sh.name}.png`), framePng(f));
  writeFileSync(join(DIR, `port-before-${sh.name}.png`), framePng(before));
}
writeFileSync(join(DIR, 'compare.json'), JSON.stringify(out, null, 1));
