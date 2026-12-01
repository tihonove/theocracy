// Живая карта против эталона (этап 25, stages/25-animations/out/scenarios.md). Записи — work/25-animations/oracle/<сцена>/
// (stages/25-animations/src/anim_oracle.py): «до» (.tsg), серия стоп-кадров (игра остановлена, пока спит между кадрами):
// кадр экрана sNN.png и память — pf (кадров провинции), счётчик воды cMap+0x10, объекты cMapAnim (+0x40b64: кадр, пауза).
// Порт: то же «до» → вход в провинцию (настоящие модули) → pf кадров → сверка:
//   1) часы: счётчик воды в памяти = pf (кадр рисуется значением pf − 1 — до ++) и кадр каждого cMapAnim = mapAnimFrame(старт порта, pf);
//   2) птицы cBird (+0x40da8): вид, направление, кадр, место из памяти = порт (birds.ts: ГСЧ входа + pf шагов);
//   3) кадр: пиксели воды (клетки с тайлами из таблиц tablejo), анимаций карты и всё окно карты (с птицами) — точно.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createRunner, insideOf, loadGame, PROVINCE_FRAME_US, provinceStock, resolveModules, type GameState } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';
import { createFrame as newFrame, type Frame } from '../src/view/frame.ts';
import {
  buildingImagePos, casteMap, layerEnabled, layerInWindow, type EnabledOf, type PhaseOf,
  birdAt, birdBounds, cellIndex, inGrid, mapAnimCell, mapAnimFrame, paintProvinceScreen, sceneLive, sceneMap, sceneMapAnims, walkCells, waterTables, WIN_FULL, NEAR,
} from '../src/view/province/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { BLD_ANIM_CLASSES } from '../src/view/province/anim-tables.gen.ts';
import { workDir } from './lib/data.ts';
import { selap } from './lib/missions.ts';

const DIR = join(workDir(), '25-animations/oracle');
const have = (id: string) => existsSync(join(DIR, id, 'snaps.jsonl'));
interface MemAnim { name: string; x: number; y: number; frame: number; wait: number; frames: number }
/** Птица из памяти: [вид, направление, кадров петли, кадр, x, y, начало петли] (stand: cBird +0x18 +0x14 +0xd +0xe +0x10 +0x12 +0xc). */
type MemBird = [number, number, number, number, number, number, number];
interface Snap { k: number; pf: number; water: number; same: boolean; png: string; view: [number, number]; anims: MemAnim[]; birds?: MemBird[]; edge?: [number, number] }
const snaps = (id: string): Snap[] => readFileSync(join(DIR, id, 'snaps.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const P = selap();

const to565 = (rgba: Uint8Array, i: number) => // RGB888 кадра эталона → RGB565 (как tests/lib/province-frames.ts)
  (Math.round(rgba[i * 4] * 31 / 255) << 11) | (Math.round(rgba[i * 4 + 1] * 63 / 255) << 5) | Math.round(rgba[i * 4 + 2] * 31 / 255); // число: каналы RGBA

/** Порт: «до» → вход в провинцию → `pf` кадров провинции. */
function portAt(id: string, prov: number, pf: number): GameState {
  const s = loadGame(new Uint8Array(readFileSync(join(DIR, id, 'before.tsg'))));
  const r = createRunner(s, resolveModules(PLAY_MODULES, REGISTRY), P);
  r.send({ type: 'enterProvince', province: prov });
  r.stepBy(0);
  while (s.screen.kind === 'province' && s.screen.frames < pf) r.stepBy(PROVINCE_FRAME_US);
  return s;
}

let appP: Promise<AppSession> | undefined;
async function frameOf(s: GameState, prov: number, bldAnims?: { enabled: EnabledOf; phase: PhaseOf }): Promise<{ f: Frame; app: AppSession; sc: Awaited<ReturnType<typeof provinceLabScreen>> }> {
  appP ??= AppSession.open(diskFiles());
  const app = await appP;
  const sc = { ...await provinceLabScreen(app, s, { prov }), bldAnims };
  const f = newFrame();
  paintProvinceScreen(f, app.res, sc, app.params);
  return { f, app, sc };
}

describe.skipIf(!have('w25'))('w25: вода, анимации карты и птицы провинции 25 (камера на воде)', () => {
  const ss = have('w25') ? snaps('w25') : [];

  it('стоп-кадры целы: память до и после кадра одна и та же, серия — разные фазы', () => {
    expect(ss.length).toBeGreaterThanOrEqual(10);
    for (const x of ss) expect(x.same, `s${x.k}`).toBe(true);
    expect(new Set(ss.map(x => x.water & 0xf)).size).toBeGreaterThan(4); // число: фаз воды в серии — больше 4 из 16
  });

  it('часы: счётчик воды = pf; кадр каждой анимации карты = порт по старту из ГСЧ входа ✅', async () => {
    const s = portAt('w25', 25, 0);
    const { app } = await frameOf(s, 25);
    const objs = sceneMapAnims(app.res, s.save.game.realm.provinces.items[25], { frames: 0, water: 0, prepRng: (s.screen as { prepRng?: never }).prepRng });
    for (const x of ss) {
      expect(x.water, `s${x.k}: вода`).toBe(x.pf);
      expect(x.anims.length, `s${x.k}: объектов`).toBe(objs.length);
      x.anims.forEach((m, i) => {
        const o = objs[i];
        expect([m.x, m.y, m.frames], `s${x.k}#${i}`).toEqual([o.x, o.y, o.n]);
        expect(m.wait === 0 ? m.frame : -1, `s${x.k}#${i} ${m.name}`).toBe(mapAnimFrame(o, x.pf));
      });
    }
  }, 120_000); // число: загрузка файлов провинции

  it('птицы: память эталона (вид, направление, кадров, кадр, x, y) = порт по ГСЧ входа и pf ✅', async () => {
    const s = portAt('w25', 25, 0);
    const { app } = await frameOf(s, 25);
    const p = s.save.game.realm.provinces.items[25];
    const birds = sceneLive(app.res, p, { frames: 0, water: 0, prepRng: (s.screen as { prepRng?: never }).prepRng }).birds;
    const edge = birdBounds(sceneMap(app.res, p).grid);
    for (const x of ss) {
      expect(x.edge, `s${x.k}: края`).toEqual([edge.x, edge.y]);
      expect(x.birds!.length, `s${x.k}: птиц`).toBe(birds.length);
      x.birds!.forEach((m, i) => {
        const b = birds[i], at = birdAt(b, x.pf, edge);
        expect(m, `s${x.k} птица ${i}`).toEqual([b.kind, b.dir, b.count, at.frame, at.x, at.y, 0]);
      });
    }
  }, 120_000); // число: загрузка файлов провинции

  for (const x of ss) {
    it(`кадр s${String(x.k).padStart(2, '0')} (pf ${x.pf}): вода, анимации карты, птицы — всё окно карты пиксель в пиксель`, async () => {
      const s = portAt('w25', 25, x.pf);
      const { f, app, sc } = await frameOf(s, 25);
      expect([sc.view.x, sc.view.y]).toEqual(x.view);
      const ref = decodePng(new Uint8Array(readFileSync(join(DIR, 'w25', x.png))));
      const win = WIN_FULL, map = sceneMap(app.res, sc.province), wt = waterTables(app.res)!;
      // пиксели клеток воды: ромб клетки — кадр тайла; берём рамки кадров тайлов воды (как paintTerrain)
      const water = new Uint8Array(f.width * f.height), anim = new Uint8Array(f.width * f.height);
      const atlas = app.res.sprite('data/8/terrainb.spn');
      walkCells(sc.view, win, NEAR.cw, NEAR.ch, (cx, cy, sx, sy) => {
        if (!inGrid(map.grid, cx, cy)) return;
        const t = map.tiles[cellIndex(map.grid, cx, cy)];
        if (wt.group[t] === 0xff) return; // число: не вода
        const fr = atlas.sprite.frames[t];
        for (let j = 0; j < fr.height; j++) for (let i = 0; i < fr.width; i++) {
          const px = sx + fr.x + i, py = sy + fr.y + j;
          if (fr.pixels[j * fr.width + i] && px >= win.x && px < win.x + win.w && py >= win.y && py < win.y + win.h) water[py * f.width + px] = 1;
        }
      });
      for (const o of sceneMapAnims(app.res, sc.province, sc.anim)) {
        const fi = mapAnimFrame(o, x.pf), c = mapAnimCell(o.x, o.y);
        if (fi < 0 || !inGrid(map.grid, c.x, c.y)) continue;
        const fr = app.res.sprite(o.file).sprite.frames[fi];
        for (let j = 0; j < fr.height; j++) for (let i = 0; i < fr.width; i++) {
          const px = o.x - sc.view.x + win.x + fr.x + i, py = o.y - sc.view.y + win.y + fr.y + j;
          if (fr.pixels[j * fr.width + i] && px >= win.x && px < win.x + win.w && py >= win.y && py < win.y + win.h) anim[py * f.width + px] = 1;
        }
      }
      const cnt = { water: [0, 0], anim: [0, 0], map: [0, 0] };
      for (let y = win.y; y < win.y + win.h; y++) for (let px = win.x; px < win.x + win.w; px++) {
        const i = y * f.width + px, bad = f.px[i] !== to565(ref.rgba, i) ? 1 : 0;
        cnt.map[0] += bad; cnt.map[1]++;
        if (anim[i]) { cnt.anim[0] += bad; cnt.anim[1]++; } else if (water[i]) { cnt.water[0] += bad; cnt.water[1]++; }
      }
      console.log(`w25/s${x.k} pf ${x.pf} вода ${x.water & 0xf}: вода ${cnt.water[0]}/${cnt.water[1]}, анимации карты ${cnt.anim[0]}/${cnt.anim[1]}, окно ${cnt.map[0]}/${cnt.map[1]}`);
      expect(cnt.water[1]).toBeGreaterThan(0);
      expect(cnt.anim[0], 'анимации карты — точно').toBe(0);
      expect(cnt.anim[1] + cnt.water[1]).toBeGreaterThan(0);
      expect([cnt.water[0], cnt.map[0]], 'вода и всё окно карты (с птицами) — точно').toEqual([0, 0]);
    }, 120_000); // число: шаги кадров провинции и загрузка
  }
});

// ---------------------------------------------------------------- анимации построек (h25, k25)
// Запись: постройки провинции из памяти — номер (+0x17), адрес объекта (сдвиг фазы «адрес >> 4»), слои: счётчик +3 (после
// рисования кадра — уже +1), кадров картинки. Слой «включён» в серии — счётчик менялся между стоп-кадрами (рисуется в окне).
interface MemLayer { counter: number; frames: number | null; wait?: number; reload?: number }
interface MemBld { index: number; ptr: number; groups: number[]; layers: (MemLayer | null)[]; inside?: number[] }
type BSnap = Snap & { blds: MemBld[] };
const bsnaps = (id: string) => snaps(id) as BSnap[];

/** Слои, у которых счётчик менялся в серии: «бн:k». */
function liveLayers(ss: BSnap[]): Set<string> {
  const seen = new Map<string, Set<number>>();
  for (const x of ss) for (const b of x.blds) b.layers.forEach((l, k) => { if (l) { const key = `${b.index}:${k}`; (seen.get(key) ?? seen.set(key, new Set()).get(key)!).add(l.counter); } });
  return new Set([...seen].filter(([, v]) => v.size > 1).map(([k]) => k));
}

// h25, k25 — e7-govjobs/t3, провинция 25 (фермы, стройка); кусок D — свои vslot6 классов: r25 — то же t3, казарма Barrack1
// №475 (раб внутри, учит мечников) и дворец; m22 — after-enter этапа 10, провинция 22: золотая шахта №408 (слой 0 — всегда).
const BLD_SCENES: [string, number, string][] = [['h25', 25, 'e7-govjobs/t3'], ['k25', 25, 'e7-govjobs/t3'], ['r25', 25, 'e7-govjobs/t3, казарма'], ['m22', 22, 'after-enter, золотая шахта']];
for (const [id, prov, what] of BLD_SCENES) describe.skipIf(!have(id))(`${id}: анимации построек провинции ${prov} (${what}, ближний вид)`, () => {
  const ss = have(id) ? bsnaps(id) : [];
  const live = liveLayers(ss);

  it('группы слоёв animGroupLen (+0x7a) из памяти = BLD_ANIM_CLASSES (конструкторы) ✅', async () => {
    const s = portAt(id, prov, 0), p = s.save.game.realm.provinces.items[prov];
    for (const b of ss[0].blds) {
      const pb = p.buildings.find(x => x.index === b.index)!;
      expect(b.groups, `постройка ${b.index} (тип ${pb.type})`).toEqual(BLD_ANIM_CLASSES[pb.type]!.groups);
    }
  });

  it('включённые слои: порт (cBuilding::vslot6 и свои vslot6 классов) = слои, что рисуются у эталона', () => {
    expect(live.size).toBeGreaterThan(0);
    const x = ss[ss.length - 1], s = portAt(id, prov, x.pf), p = s.save.game.realm.provinces.items[prov];
    const cOf = casteMap(p), on = new Set<string>(), unknown: string[] = [];
    const env = { stock: provinceStock(p), woodPerItem: P.H_ARMOURER_WoodToCatapult };
    for (const b of p.buildings) (BLD_ANIM_CLASSES[b.type]?.layers ?? []).forEach((_, k) => {
      const e = layerEnabled(b, k, cOf, env);
      if (e === null) unknown.push(`${b.index}:${k}`); else if (e && layerInWindow(b, k, { x: x.view[0], y: x.view[1] }, WIN_FULL)) on.add(`${b.index}:${k}`);
    });
    console.log(`${id}: эталон ${[...live].join(' ')}; порт ${[...on].join(' ')}; не решается ${unknown.length}`);
    expect(unknown, 'все классы перенесены').toEqual([]);
    // расхождение — не в анимациях, а в людях внутри построек (следующий тест): слой без мастера в порте не включается
    expect([...on].sort()).toEqual([...live].filter(k => !(LAYER_DIFF[id] ?? []).includes(k)).sort());
  }, 120_000); // число: шаги кадров

  it('люди внутри построек (касты): порт против памяти — известное расхождение экономики входа', () => {
    const x = ss[ss.length - 1], s = portAt(id, prov, x.pf), p = s.save.game.realm.provinces.items[prov], cOf = casteMap(p);
    const port = p.buildings.filter(b => insideOf(b).length).map(b => `${b.index}:${insideOf(b).map(cOf).join(',')}`); // этап 50: слоты с дырами — занятые по порядку
    const mem = x.blds.filter(b => b.inside?.length).map(b => `${b.index}:${b.inside!.join(',')}`);
    expect(mem.filter(k => !port.includes(k)).sort(), 'внутри у эталона, нет у порта').toEqual(INSIDE_ONLY_ORACLE[id] ?? []);
    expect(port.filter(k => !mem.includes(k)), 'внутри у порта, нет у эталона').toEqual(PORT_ONLY_INSIDE[id] ?? []);
  }, 120_000); // число: шаги кадров

  for (const x of ss) {
    it(`кадр s${String(x.k).padStart(2, '0')} (pf ${x.pf}): анимации построек с фазой из памяти — пиксель в пиксель`, async () => {
      const s = portAt(id, prov, x.pf), p = s.save.game.realm.provinces.items[prov];
      const mem = new Map(x.blds.map(b => [b.index, b]));
      // счётчик в памяти — после рисования этого кадра (+1 по модулю кадров): рисовался counter − 1
      const phase: PhaseOf = (b, _bi, k) => {
        const m = mem.get(b.index)!, l = m.layers[k]!, n = l.frames ?? 1;
        // пауза +5 (ветка +0x84): ≠ 0 и не только что взведена (+5 = +7 после последнего кадра круга) — слой не рисовался
        return { counter: (l.counter + n - 1) % n, shift: m.ptr >> 4, raw: true, hold: !!l.wait && l.wait !== l.reload };
      };
      const enabled: EnabledOf = (b, _bi, k) => live.has(`${b.index}:${k}`);
      const { f, app, sc } = await frameOf(s, prov, { enabled, phase });
      expect([sc.view.x, sc.view.y]).toEqual(x.view);
      const ref = decodePng(new Uint8Array(readFileSync(join(DIR, id, x.png))));
      const win = WIN_FULL, mask = new Uint8Array(f.width * f.height);
      for (const b of p.buildings) {
        BLD_ANIM_CLASSES[b.type]?.layers.forEach(([file, lx, ly], k) => {
          if (!live.has(`${b.index}:${k}`) || phase(b, 0, k).hold) return;
          const sp = app.res.sprite(file), fr = sp.sprite.frames[(phase(b, 0, k).counter + phase(b, 0, k).shift) % sp.sprite.frames.length];
          const pos = buildingImagePos(b), ox = win.x + pos.x - sc.view.x + lx! + fr.x, oy = win.y + pos.y - sc.view.y + ly! + fr.y;
          for (let j = 0; j < fr.height; j++) for (let i = 0; i < fr.width; i++) {
            const px = ox + i, py = oy + j;
            if (fr.pixels[j * fr.width + i] && px >= win.x && px < win.x + win.w && py >= win.y && py < win.y + win.h) mask[py * f.width + px] = 1;
          }
        });
      }
      const cnt = { anim: [0, 0], map: [0, 0] };
      for (let y = win.y; y < win.y + win.h; y++) for (let px = win.x; px < win.x + win.w; px++) {
        const i = y * f.width + px, bad = f.px[i] !== to565(ref.rgba, i) ? 1 : 0;
        cnt.map[0] += bad; cnt.map[1]++;
        if (mask[i]) { cnt.anim[0] += bad; cnt.anim[1]++; }
      }
      console.log(`${id}/s${x.k} pf ${x.pf}: анимации построек ${cnt.anim[0]}/${cnt.anim[1]}, окно ${cnt.map[0]}/${cnt.map[1]}`);
      expect(cnt.anim[1]).toBeGreaterThan(0);
      expect(cnt.anim[0], 'анимации построек — точно').toBe(0);
      expect(cnt.map, 'всё окно карты: остаток — точно по записи (WINDOW_REST)').toEqual([WINDOW_REST[id]![x.k] ?? 0, WIN_FULL.w * WIN_FULL.h]);
    }, 120_000); // число: шаги кадров провинции и загрузка
  }
});

/** Слои, что у эталона рисуются, а в порте выключены, — из-за людей внутри (INSIDE_ONLY_ORACLE): у фермы 465 мастер (каста
 *  15) у эталона внутри, в порте — нет. Анимации построек не виноваты: при подстановке включённости кадр точный. */
const LAYER_DIFF: Record<string, string[]> = { h25: ['465:6'] };
/** Остаток всего окна карты (436 800 пикс.) по номеру кадра серии; нет номера — 0. r25, m22 — всё окно 0 (WINDOW_REST пуст).
 *  h25, k25 — не анимации (слои построек выше — 0): люди. Из-за расхождения экономики входа (INSIDE_ONLY_ORACLE: у порта
 *  в 7 постройках t3 нет работника внутри, «Входящие» stages/7-economy/STAGE.md) эти работники у порта ходят по карте, а у
 *  эталона сидят внутри. Числа — из прогона против записи; изменились — значит изменилась картинка окна, разбираться. */
const WINDOW_REST: Record<string, Record<number, number>> = {
  h25: { 2: 204, 3: 362, 4: 356 }, // число: пикс., кадры s02…s04 (люди); остальные 11 — 0
  // k25: этап 33 — раб №1292 (каста 25, идёт, клетка людей (74, 223) — клетка леса), которого у эталона на карте нет (сидит
  // внутри — та же экономика входа), теперь рисуется флажком полупрозрачно (cMan::Paint +0xe8, засада), а не человеком:
  // остаток −23 / −20 пикс. Вне его рамки (425…458, 232…268) множество расходящихся пикселей не изменилось ни в одном кадре.
  // этап 39: начальный порядок мест выхода — статическая инициализация процесса (✅ rndshim: 55 серий, 2674 вызова; s3 кадр 0 —
  // 112 из 112), а не порядок построения: те же рабы t3, что у эталона сидят внутри (INSIDE_ONLY_ORACLE; раб №1292 и др.), выходят
  // из построек в другие места выхода. Сверка с кадром эталона: в каждом кадре разных у порта «до» и «после» пикселей 1471…1474 —
  // в 724…727 из них эталону равен новый кадр, в 747 — прежний, «мимо обоих» — 0: во всех этих пикселях у эталона фон (людей нет
  // ни в одном из двух мест), разница — только где нарисованы лишние люди. Остаток +20…+23 — не ошибка расстановки (с картой
  // провинции — шов World, которого у portAt нет, — FUN_081ca040 убирает их внутрь, и эти 747 пикселей уходят: s00…s02 — 0).
  k25: { 0: 950, 1: 747, 2: 747, 3: 798, 4: 1074, 5: 1409, 6: 1382, 7: 1650, 8: 1538, 9: 1349, 10: 1565, 11: 1319, 12: 1010, 13: 983 }, // число: пикс., люди
  r25: {}, m22: {},
};
/** e7-govjobs/t3 → вход: у эталона к pf 67…224 внутри 12 построек, у порта — 5 (464, 474, 475, 629, 714) и те же. Экономика
 *  входа (этап 7: Governor/Emulate/AIPlaceWorkers при входе), «Входящие» stages/7-economy/STAGE.md. */
/** Внутри у порта, нет у эталона: after-enter этапа 10 — палатка Tent №629 с 5 мечниками; у эталона при входе люди палатки
 *  выходят (этап 16, frames_special.py shoot_tent), у порта — нет (вход в провинцию, этапы 10/16). Анимаций не касается. */
const PORT_ONLY_INSIDE: Record<string, string[]> = { m22: ['629:26,26,26,26,26'] };
const T3_INSIDE = ['462:25', '463:25', '465:15', '469:25', '471:25', '473:25', '479:25'];
const INSIDE_ONLY_ORACLE: Record<string, string[]> = { h25: T3_INSIDE, k25: T3_INSIDE, r25: T3_INSIDE };

// Птицы в дальнем виде (g25: e7-govjobs/t3, вид сохранения — дальний): шаг cBird::vslot2 идёт из cProvince::Do и там ✅;
// вода в дальнем виде стоит (счётчик cMap+0x10 = 0 — FUN_08075f40 не зовётся) ✅.
describe.skipIf(!have('g25'))('g25: дальний вид — птицы шагают, вода стоит', () => {
  const ss = have('g25') ? snaps('g25') : [];
  it('птицы памяти = порт по pf; счётчик воды 0', async () => {
    const s = portAt('g25', 25, 0);
    const { app } = await frameOf(s, 25);
    const p = s.save.game.realm.provinces.items[25];
    const birds = sceneLive(app.res, p, { frames: 0, water: 0, prepRng: (s.screen as { prepRng?: never }).prepRng }).birds;
    const edge = birdBounds(sceneMap(app.res, p).grid);
    expect(ss.length).toBeGreaterThanOrEqual(10);
    for (const x of ss) {
      expect(x.water, `s${x.k}`).toBe(0);
      expect(x.birds!.map(m => [m[0], m[3], m[4], m[5]]), `s${x.k}`).toEqual(birds.map(b => { const a = birdAt(b, x.pf, edge); return [b.kind, a.frame, a.x, a.y]; }));
    }
  }, 120_000); // число: загрузка файлов провинции
});
