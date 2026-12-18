// Этап 71, критерий 3, пачка S: кадры порта «до / после» правки вида заклинания против скриншотов эталона (как stars1-proto.ts
// --port + stars1-compare.ts для Stars1).
//   cd stages/71-feedback-15/src && node --import ./register.mjs spells-s-compare.ts <сцена> <номер класса>
// Сцена — запись stars_oracle.py (work/71-feedback-15/spells/<сцена>: start.tsg, trace.jsonl, shots.jsonl + shots/v*.png).
// Порт ведёт сцену кадр в кадр (loadScene/portEnter, как feedback-71-stars1-oracle.test.ts) и на кадрах f1…f2 каждого скриншота
// рисует экран провинции с камерой эталона (вид 0, без панели):
//   after  — как рисует порт теперь (ufoSprites → обработчики пачки S в magic-view.ts);
//   before — правка выключена здесь: спрайты объектов класса заменены прежним одним spellSprite в posX/posY во всех фазах ≠ 0;
//            пачка «эффект на людях» — и без кадров заклинания на людях (people.spell).
// Для каждого скриншота — кадр окна с наименьшей долей различающихся пикселей окна карты (y 30…569, |ΔRGB| > 24), для before
// и after; печать и work/71-feedback-15/after/<сцена>/compare.json; лучшие кадры — before-/after-<v>-f<f>.png там же.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { decodePng } from '@loaders/node/pngread.ts';
import { fitCasts, loadScene, magicRun, SCENES } from '../../../port/tests/lib/magic-exact.ts';
import { PROVINCE_FRAME_US, stepInPlace } from '../../../port/src/core/index.ts';
import { portEnter, portFrame, portFrameNo } from '../../../port/tests/lib/rng-battles.ts';
import { applySpawn } from '../../../port/src/lab/magic-exact.ts';
import { ctxOf } from '../../../port/tests/lib/economy.ts';
import { selapParams } from '../../../port/tests/lib/economy-oracle.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { provinceLabScreen } from '../../../port/src/app/lab-views.ts';
import { paintProvinceScreen } from '../../../port/src/view/province/index.ts';
import { createFrame as newFrame, frameToRgba, type Frame } from '../../../port/src/view/index.ts';
import { framePng } from '../../../port/src/view/node/png.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { spellFiles, spellSprite, spellSprites } from '../../../port/src/app/magic-view.ts';

const name = process.argv[2]!, no = Number(process.argv[3]);
const W = join(homedir(), 'workspace/theocracy/work/71-feedback-15');
const dir = join(W, 'spells', name), OUT = join(W, 'after', name);
mkdirSync(OUT, { recursive: true });
const TOL = 24, Y0 = 30, Y1 = 570; // число: допуск и окно карты — как stars1-compare.ts (своё)

const shotImg = (f: string) => decodePng(new Uint8Array(readFileSync(join(dir, f))));
function diff(o: { width: number; rgba: Uint8Array | Uint8ClampedArray }, fr: Frame): number {
  const a = frameToRgba(fr);
  let n = 0, t = 0;
  for (let y = Y0; y < Y1; y++) for (let x = 0; x < o.width; x++) {
    const i = (y * o.width + x) * 4;
    const d = Math.abs(o.rgba[i]! - a[i]!) + Math.abs(o.rgba[i + 1]! - a[i + 1]!) + Math.abs(o.rgba[i + 2]! - a[i + 2]!);
    t++; if (d > TOL) n++;
  }
  return n / t;
}

const sc = loadScene(name, SCENES[name.replace(/r$/, '')]?.buttons ?? {}, dir); // кнопки → номера — сцены этапа 27 (<сцена>r — её повтор)
// приказы каста — кадр из окна сверкой (как сценарии этапа 27, magic-exact.ts fitCasts); сверка сцены — ГСЧ, люди, заклинания
console.log(...(await fitCasts(sc)));
const ex = await magicRun(sc);
console.log(`сверка ${name}: кадров ${ex.frames}, расхождения: ${ex.why.join(' | ') || 'нет'}`);
const shots = readFileSync(join(dir, 'shots.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l) as { f1: number; f2: number; file?: string });
const want = new Map<number, string[]>();
for (const s of shots) if (s.file && s.f1 <= s.f2) for (let f = s.f1; f <= s.f2; f++) want.set(f, [...(want.get(f) ?? []), s.file]);
const cams = new Map(sc.trace.map(r => [r.f, (r as unknown as { prov: { viewX: number; viewY: number } }).prov]));
const app = await AppSession.open(diskFiles());
await app.res.load(spellFiles());
const p = await portEnter({ dir: sc.dir, prov: sc.prov, calls: sc.calls, trace: [], start: sc.start });
const last = sc.trace.at(-1)!.f - 1;
type Best = { d: number; f: number; png: Uint8Array };
const best = new Map<string, { before?: Best; after?: Best; phases: number[] }>();
const imgs = new Map<string, ReturnType<typeof shotImg>>();
for (;;) {
  const f = portFrameNo(p.s);
  if (f < 0 || f > last) break;
  for (const sp of sc.spawns) if (sp.frame === f) applySpawn(p.s, sc.prov, sp, ctxOf(p.s, selapParams()));
  const vs = want.get(f), cam = cams.get(f) ?? [...cams.values()].at(-1)!;
  const spells = (p.s.save.game.realm.provinces.items[sc.prov]!.magic?.spells ?? []).filter(x => x.no === no && x.phase > 0);
  if (vs && spells.length) {
    const base = await provinceLabScreen(app, p.s, { prov: sc.prov, v: 0, panel: 0, x: cam.viewX, y: cam.viewY });
    const mine = new Set(spells.flatMap(x => spellSprites(x, undefined, app.params)).map(m => m.file));
    const old = [...(base.missiles ?? []).filter(m => !mine.has(m.file)), ...spells.map(x => spellSprite(x)).filter(x => x !== null)];
    const after = newFrame(), before = newFrame();
    paintProvinceScreen(after, app.res, base, app.params);
    paintProvinceScreen(before, app.res, { ...base, missiles: old, people: { ...base.people, spell: undefined } }, app.params); // пачка «на людях»: до — без кадров на людях
    for (const v of vs) {
      if (!imgs.has(v)) imgs.set(v, shotImg(v));
      const o = imgs.get(v)!, b = best.get(v) ?? { phases: [] };
      b.phases.push(...spells.map(x => x.phase));
      const db = diff(o, before), da = diff(o, after);
      if (!b.before || db < b.before.d) b.before = { d: db, f, png: framePng(before) };
      if (!b.after || da < b.after.d) b.after = { d: da, f, png: framePng(after) };
      best.set(v, b);
    }
  }
  if (f === last) break;
  const cmds = sc.casts.filter(c => c.frame === f).map(c => c.cmd); // приказ — между кадрами f и f + 1 (как magicRun)
  if (cmds.length) p.events.push(...stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: cmds }, p.mods, selapParams(), p.world));
  else portFrame(p);
}
const rows: unknown[] = [];
for (const [v, b] of [...best].sort()) {
  const tag = v.replace(/^shots\/|\.png$/g, '');
  writeFileSync(join(OUT, `before-${tag}-f${b.before!.f}.png`), b.before!.png);
  writeFileSync(join(OUT, `after-${tag}-f${b.after!.f}.png`), b.after!.png);
  const ph = [...new Set(b.phases)].sort().join('');
  rows.push({ shot: tag, phases: ph, before: +(b.before!.d * 100).toFixed(2), fb: b.before!.f, after: +(b.after!.d * 100).toFixed(2), fa: b.after!.f });
  console.log(`${tag} (фазы ${ph}): before ${(b.before!.d * 100).toFixed(2)} % f${b.before!.f}, after ${(b.after!.d * 100).toFixed(2)} % f${b.after!.f}`);
}
writeFileSync(join(OUT, 'compare.json'), JSON.stringify(rows, null, 1));
