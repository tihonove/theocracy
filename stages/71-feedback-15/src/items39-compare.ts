// Этап 71, замечание 39: попиксельная сверка предметов на земле (cMitemObj, каста 5) в столице 25 сохранения человека save02
// с кадрами эталона oracle39.py items save02 (work/71-feedback-15/oracle39/items-save02: meta.json, items-0…3.png).
//   cd stages/71-feedback-15/src && node --import ./register.mjs items39-compare.ts [тактов=40] [метка=after]
// Порт: Load save02 (каталог human/save02.tsg, модули игры) → вход в 25 → такты 0…N; на каждом — кадр экрана провинции камерой
// эталона (meta.view, вид 0, панель открыта). Для каждого кадра эталона — такт порта, где фаза счётчика +0x210 трёх записанных
// предметов (506, 508, 509) та же (mod 20), а из таких — с наименьшим расхождением в прямоугольниках предметов. Печать: по
// каждому видимому предмету — доля различающихся пикселей (|ΔRGB| > 24) в его прямоугольнике (подставка ∪ все кадры
// предмета), число предметов «сошлось» (≤ 10 %) и всё окно карты. Выход — work/71-feedback-15/oracle39/items-save02/
// compare-<метка>.json и port-<метка>-<кадр>.png.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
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
import { paintProvinceScreen } from '../../../port/src/view/province/index.ts';
import { peopleOnScreen } from '../../../port/src/view/province/people.ts';
import { createFrame, frameToRgba } from '../../../port/src/view/index.ts';
import { framePng } from '../../../port/src/view/node/png.ts';

const T = Number(process.argv[2] ?? 40), TAG = process.argv[3] ?? 'after';
const HUMAN = join(homedir(), 'workspace/theocracy/work/human-saves');
const DIR = join(homedir(), 'workspace/theocracy/work/71-feedback-15/oracle39/items-save02');
const PROV = 25, CASTE_MITEM = 5, FRAMES = 20; // число: столица; каста cMitemObj; кадров предмета (vslot53)
const TOL = 24, OK = 0.10; // число: допуск пикселя (как stars1-compare.ts) и порог «предмет сошёлся» (своё)
const WIN = { x: 0, y: 30, w: 640, h: 546 }; // число: окно карты при открытой панели (scene.ts MAP_WINDOW, ширина 640)
const meta = JSON.parse(readFileSync(join(DIR, 'meta.json'), 'utf8')) as {
  view: [number, number]; shots: { name: string; frame: number; items: Record<string, { c210: number }> }[];
};
if (!existsSync(join(HUMAN, 'save02.tsg'))) { console.log('нет save02.tsg человека — пропуск'); process.exit(0); }
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (n === 'save02.tsg' ? new Uint8Array(readFileSync(join(HUMAN, n))) : null),
};
const app = await AppSession.open(files);
const s = await openSession(buildCatalog(readOracleDescs(), ['save02.tsg']), src,
  parseAddress(`view=play&state=human/save02.tsg&modules=${PLAY_MODULES}&cmd=enterProvince:province=${PROV}&t=0`));
const prov = () => s.state.save.game.realm.provinces.items[PROV]!;
const view = { x: meta.view[0], y: meta.view[1] };

// прямоугольник предмета относительно точки рисования: подставка mipic.sp0 кадр 0 ∪ все кадры mitem.sp0
const box = { x0: 0, y0: 0, x1: 0, y1: 0 };
await provinceLabScreen(app, s.state, { prov: PROV }); // загрузит файлы предмета
{
  const fr = [app.res.sprite('data/8/mipic.sp0').sprite.frames[0]!, ...app.res.sprite('data/8/mitem.sp0').sprite.frames];
  box.x0 = Math.min(...fr.map(f => f.x)); box.y0 = Math.min(...fr.map(f => f.y));
  box.x1 = Math.max(...fr.map(f => f.x + f.width)); box.y1 = Math.max(...fr.map(f => f.y + f.height));
}
const shots = meta.shots.map(sh => ({ ...sh, img: decodePng(new Uint8Array(readFileSync(join(DIR, `${sh.name}.png`)))) }));
type Row = { man: number; cell: [number, number]; at: [number, number]; diff: number };
type Best = { t: number; dph: number; sum: number; rows: Row[]; win: number; png: Uint8Array };
const best = new Map<string, Best>(); // лучший такт вообще
const same = new Map<string, Best>(); // лучший такт с той же фазой (сдвиг 0)

for (let t = 0; t <= T; t++) {
  if (t > 0) s.step();
  const p = prov();
  const items = p.men.flatMap(menOf).filter(m => m.caste === CASTE_MITEM);
  const phase = new Map(items.map(m => [m.index, (m.mitem?.unk ?? 0) % FRAMES]));
  const sc = await provinceLabScreen(app, s.state, { prov: PROV, v: 0, panel: 1, x: view.x, y: view.y });
  const f = createFrame(); paintProvinceScreen(f, app.res, sc, app.params);
  const a = frameToRgba(f);
  const vis = peopleOnScreen(p, view, WIN, sc.people).filter(({ man, c }) => man.caste === CASTE_MITEM
    && c.x + box.x1 > WIN.x && c.x + box.x0 < WIN.x + WIN.w && c.y + box.y1 > WIN.y && c.y + box.y0 < WIN.y + WIN.h);
  for (const sh of shots) {
    // сдвиг фазы +0x210 порта от записанной эталоном (одинаков у трёх записанных предметов — иначе такт не берём)
    const ds = Object.entries(sh.items).map(([i, v]) => ((phase.get(Number(i)) ?? 0) - v.c210 % FRAMES + FRAMES) % FRAMES);
    if (new Set(ds).size !== 1) continue;
    const o = sh.img;
    const px = (x: number, y: number) => { const i = (y * 800 + x) * 4; return Math.abs(o.rgba[i]! - a[i]!) + Math.abs(o.rgba[i + 1]! - a[i + 1]!) + Math.abs(o.rgba[i + 2]! - a[i + 2]!) > TOL; };
    const rows: Row[] = vis.map(({ man, c }) => {
      let n = 0, k = 0;
      for (let y = Math.max(WIN.y, c.y + box.y0); y < Math.min(WIN.y + WIN.h, c.y + box.y1); y++)
        for (let x = Math.max(WIN.x, c.x + box.x0); x < Math.min(WIN.x + WIN.w, c.x + box.x1); x++) { k++; if (px(x, y)) n++; }
      return { man: man.index, cell: [man.x, man.y], at: [c.x, c.y], diff: k ? n / k : 0 };
    });
    let wn = 0, wk = 0;
    for (let y = WIN.y; y < WIN.y + WIN.h; y++) for (let x = WIN.x; x < WIN.x + WIN.w; x++) { wk++; if (px(x, y)) wn++; }
    const sum = rows.reduce((q, r) => q + r.diff, 0), cur: Best = { t, dph: ds[0]!, sum, rows, win: wn / wk, png: framePng(f) };
    const b = best.get(sh.name), z = same.get(sh.name);
    if (!b || sum < b.sum) best.set(sh.name, cur);
    if (cur.dph === 0 && (!z || sum < z.sum)) same.set(sh.name, cur);
  }
}
const out: unknown[] = [];
for (const sh of shots) for (const [kind, m] of [['лучший', best], ['та же фаза', same]] as const) {
  const b = m.get(sh.name);
  if (!b) { console.log(`${sh.name} ${kind}: нет такта за ${T}`); continue; }
  const ok = b.rows.filter(r => r.diff <= OK).length;
  console.log(`${sh.name} (кадр эталона ${sh.frame}) ${kind} ↔ такт порта ${b.t}, сдвиг фазы +0x210 ${b.dph}: предметов в окне ${b.rows.length}, `
    + `сошлись (≤ ${OK * 100} %) ${ok}; окно карты ${(b.win * 100).toFixed(2)} %`);
  console.log('  ' + b.rows.map(r => `#${r.man}(${r.cell}) ${(r.diff * 100).toFixed(1)} %`).join(', '));
  if (kind === 'лучший') writeFileSync(join(DIR, `port-${TAG}-${sh.name}.png`), b.png);
  out.push({ shot: sh.name, kind, frame: sh.frame, t: b.t, dph: b.dph, items: b.rows.length, ok, win: +(b.win * 100).toFixed(2), rows: b.rows.map(r => ({ ...r, diff: +(r.diff * 100).toFixed(2) })) });
}
writeFileSync(join(DIR, `compare-${TAG}.json`), JSON.stringify(out, null, 1));
