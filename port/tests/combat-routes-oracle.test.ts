// Критерий 7 этапа 8: путь человека из A в B в порте против эталона по времени прибытия и клеткам маршрута.
// Записи эталона — stages/8-combat/src/routes.py (кусок В): work/8-combat/routes/<R>/rep<k>/{meta.json, trace.jsonl},
// старт — routes/start.tsg (новая партия + 8 человек консолью, провинция 25). Трасса — поля cMan из памяти игры по кадрам
// провинции (счётчик 0x84ca135); прибытие — первый кадр после приказа с mode 6 (Rest) или в здании.
// Порт: start.tsg → вход в провинцию 25 (карта — шов World из файлов игры) → человек получает направление (dir) из трассы на
// кадр приказа → приказ manMove в ту же клетку (meta.dest) → кадры до Rest.
//
// Допуск — из метода съёмки: трасса читает память живой игры опросом (period 0.001 с), кадр провинции — 83 мс; прочитанный
// кадр может быть «в середине» (поля пишутся, пока идёт cProvince::Do) и отдельные кадры пропадают (meta.missing ≤ 2):
// момент приказа и момент прибытия известны с точностью ±1 кадр каждый ⇒ длительность ±2 кадра. Плюс до 1 кадра на
// очередь пути (оригинал обслуживает очередь по настенным часам — 30 мс, mechanics.md §3.4: под нагрузкой путь может
// прийти кадром позже) ⇒ ДОПУСК = 3 кадра. Клетки маршрута сравниваются точно (последовательность смен клетки).
//
// Длинные записи (R1, R6, R9, R10 — до ~4500 кадров) — только при THEO_FULL: в обычном прогоне они занимают минуты, а
// критерий 7 закрывают короткие (R2–R5, R7, R8, R11) — решение менеджера этапа (журнал STAGE.md, кусок Г).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, menOf, type Command, resolveModules, stepInPlace, PROVINCE_FRAME_US, type GameState, type Man, type World } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { provRes } from './lib/province-frames.ts';
import { workDir } from './lib/data.ts';

const ROUTES = join(workDir(), '8-combat/routes');
const HOME = 25; // число: провинция 25 (Halls of Freedom) — routes.py
export const TOLERANCE = 3; // число: допуск, кадров (шапка: ±1 приказ, ±1 прибытие, +1 очередь пути)
const MAX_FRAMES = 3000; // число: предел ожидания прибытия в порте (≈ 4 мин игры)
const REST = 6, WALK = 1; // число: mode 6 — Rest, doing 1 — идёт

interface Row { f: number; men: Record<string, { x: number; y: number; dir: number; mode: number; building: number; doing: number; appeared: number }> }
interface Meta { route: string; rep: number; ok: boolean; man: { index: number }; frameOrder: number | null; frameArrive: number | null; frames: number | null; dest: [number, number]; desc: string; missing: number }

function records(): { meta: Meta; trace: Row[] }[] {
  if (!existsSync(join(ROUTES, 'start.tsg'))) return [];
  const out: { meta: Meta; trace: Row[] }[] = [];
  for (const r of readdirSync(ROUTES).filter(d => /^R\d+$/.test(d)).sort())
    for (const rep of readdirSync(join(ROUTES, r)).filter(d => /^rep\d+$/.test(d)).sort()) {
      const d = join(ROUTES, r, rep);
      if (!existsSync(join(d, 'meta.json')) || !existsSync(join(d, 'trace.jsonl'))) continue;
      const meta = JSON.parse(readFileSync(join(d, 'meta.json'), 'utf8')) as Meta;
      if (!meta.ok || meta.frameOrder == null) continue;
      out.push({ meta, trace: readFileSync(join(d, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row) });
    }
  return out;
}

const cells = (path: [number, number][]) => path.filter((c, i) => i === 0 || c[0] !== path[i - 1][0] || c[1] !== path[i - 1][1]);

/** Порт: кадры после приказа до прибытия (или ровно `limit` кадров — у недостижимой цели), клетки по кадрам. */
async function port(meta: Meta, trace: Row[], limit = MAX_FRAMES): Promise<{ frames: number; path: [number, number][]; start: [number, number]; lastMove: number }> {
  const s: GameState = loadGame(new Uint8Array(readFileSync(join(ROUTES, 'start.tsg'))));
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
  const mods = resolveModules({ economy: 'original', combat: 'original' }, REGISTRY);
  const P = selapParams();
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world);
  stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, P, world); // кадр входа (живое состояние заново)
  const idx = String(meta.man.index);
  const man = s.save.game.realm.provinces.items[HOME].men.flatMap(l => [...menOf(l)]).find(m => m.index === meta.man.index) as Man;
  const before = trace.filter(r => r.f < meta.frameOrder! && r.men[idx]).at(-1)!.men[idx];
  man.dir = before.dir; // поворот перед первым шагом — от направления на кадр приказа (переминание оригинала крутит его)
  const start: [number, number] = [man.x, man.y];
  const path: [number, number][] = [[man.x, man.y]];
  const bld = trace.find(r => r.f === meta.frameArrive)?.men[idx]?.building ?? 0;
  const order: Command = bld
    ? { type: 'manToBuilding', tribe: man.tribe, province: HOME, men: [man.index], building: bld }
    : { type: 'manMove', tribe: man.tribe, province: HOME, men: [man.index], x: meta.dest[0], y: meta.dest[1] };
  stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: [order] }, mods, P, world);
  let lastMove = 0;
  for (let f = 1; f <= limit; f++) {
    const prev = path[path.length - 1];
    if (prev[0] !== man.x || prev[1] !== man.y) lastMove = f - 1;
    path.push([man.x, man.y]);
    if (limit === MAX_FRAMES && ((man.combat!.rt.mode === REST && man.doing !== WALK) || man.building)) return { frames: f - 1, path: cells(path), start, lastMove }; // f = 1 — состояние после кадра приказа (= frameOrder эталона)
    stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, P, world);
  }
  return { frames: limit, path: cells(path), start, lastMove };
}

const LONG = new Set(['R1', 'R6', 'R9', 'R10']);
const recs = records().filter(r => process.env.THEO_FULL || !LONG.has(r.meta.route));
describe.skipIf(!recs.length)('маршруты против эталона (критерий 7): время прибытия ± допуск, клетки', () => {
  it.each(recs.filter(r => r.meta.frames != null).map(r => [`${r.meta.route}/rep${r.meta.rep}`, r] as const))('%s', async (_n, { meta, trace }) => {
    const idx = String(meta.man.index);
    const ref = cells(trace.filter(r => r.f >= meta.frameOrder! - 1 && r.f <= meta.frameArrive! && r.men[idx]).map(r => [r.men[idx].x, r.men[idx].y] as [number, number]));
    const p = await port(meta, trace);
    const same = p.path.length === ref.length && p.path.every((c, i) => c[0] === ref[i][0] && c[1] === ref[i][1]);
    console.log(`${meta.route}/rep${meta.rep} ${meta.desc}: эталон ${meta.frames} кадров, ${ref.length - 1} шагов; порт ${p.frames} кадров, ${p.path.length - 1} шагов; клетки ${same ? 'совпали' : 'разные'}` +
      (same ? '' : `\n  эталон ${JSON.stringify(ref)}\n  порт   ${JSON.stringify(p.path)}`));
    expect(p.start).toEqual(ref[0]);
    expect(Math.abs(p.frames - meta.frames!)).toBeLessThanOrEqual(TOLERANCE);
    expect(p.path).toEqual(ref);
  }, 120_000);
});

/** Цель недостижима или занята (прибытия нет): клетки за то же число кадров, что записано у эталона. */
const stuck = recs.filter(r => r.meta.frames == null);
describe.skipIf(!stuck.length)('маршруты без прибытия (цель в воде/на скалах/занята): клетки за время записи', () => {
  it.each(stuck.map(r => [`${r.meta.route}/rep${r.meta.rep}`, r] as const))('%s', async (_n, { meta, trace }) => {
    const idx = String(meta.man.index);
    const rows = trace.filter(r => r.f >= meta.frameOrder! - 1 && r.men[idx]);
    const ref = cells(rows.map(r => [r.men[idx].x, r.men[idx].y] as [number, number]));
    const p = await port(meta, trace, rows.at(-1)!.f - meta.frameOrder!);
    const n = Math.min(ref.length, p.path.length);
    let same = 0;
    while (same < n && p.path[same][0] === ref[same][0] && p.path[same][1] === ref[same][1]) same++;
    console.log(`${meta.route}/rep${meta.rep} ${meta.desc}: ${rows.at(-1)!.f - meta.frameOrder!} кадров; эталон ${ref.length - 1} шагов, порт ${p.path.length - 1}; совпали первые ${same - 1}` +
      (same === ref.length && same === p.path.length ? '' : `\n  эталон ${JSON.stringify(ref.slice(0, 40))}\n  порт   ${JSON.stringify(p.path.slice(0, 40))}`));
    expect(p.path).toEqual(ref);
    // кадр последней смены клетки (после приказа) — в допуске
    let refLast = 0;
    for (let i = 1; i < rows.length; i++) { const a = rows[i - 1].men[idx], b = rows[i].men[idx]; if (a.x !== b.x || a.y !== b.y) refLast = rows[i].f - meta.frameOrder!; }
    expect(Math.abs(p.lastMove - refLast)).toBeLessThanOrEqual(TOLERANCE);
  }, 300_000);
});
