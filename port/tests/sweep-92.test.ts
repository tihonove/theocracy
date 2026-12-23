// Этап 92, критерий 3 (перебор, кусок В; stages/92-black-buildings/out/research.md, «Перебор»): каждая постройка рисуется картинкой.
//   (1) все провинции init.dat, состояний каталога (собранные, эталона — что есть в work/, battles) и сохранений человека: у каждой
//       постройки файл стадии найден (ближний и дальний вид) и загружается;
//   (2) синтетика: все типы × стадии, возможные у оригинала × племена 0…10 × ближний и дальний × светлая и тёмная палитра —
//       картинка есть, след (центры клеток маски) накрыт картинкой и не чёрный, картинка не сплошной чёрный прямоугольник.
// Известные исключения — явным списком с причиной (то же, что у оригинала).
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { BUILDING_TYPES, ruinsNothing, RUIN_STAGE, type Building, type GameState } from '../src/core/index.ts';
import { footprintCells } from '../src/economy/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { gameDir } from '../src/platform/node/gamedir.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { createFrame } from '../src/view/frame.ts';
import { buildingFile, buildingImagePos, paintBuildings } from '../src/view/province/buildings.ts';
import { cellCenter, FAR, NEAR, type Scale } from '../src/view/province/geometry.ts';
import { BUILDING_GFX } from '../src/view/province/tables.gen.ts';
import { start } from './lib/economy.ts';
import { workDir } from './lib/data.ts';

const HUMAN = `${workDir()}/human-saves`;
const TRIBES = 11; // число: племена 0…10 (палитры 2·племя, 2·племя + 1)
const BOSS = BUILDING_TYPES.indexOf('Bossbld');
const SENTINEL = 0xf81f; // число: цвет-метка 565 (пурпурный) — «картинка сюда не легла»
/** Нет картинки стадии — и у оригинала: Scroll — vslot59 базовый (стадия 3), картинки нет; оригинал падает при рисовании ✅
 *  (work/92-black-buildings/oracle-b/scroll3-crash-game.log). Порт — постройка не рисуется. */
const NO_IMAGE: Readonly<Record<string, string>> = { 'Scroll/3': 'vslot59 базовый, картинки стадии 3 нет; оригинал падает (этап 92, кусок Б)' };
/** Чёрный прямоугольник и у оригинала (классика) ✅ кадры эталона oracle-b/bbar3-*; в веб-режиме (keyBackground) — нет. */
const BLACK_RECT: Readonly<Record<string, string>> = { 'Barrackb3/3': '1bbar-d.spn / s1bbar-d.spn — фон индексом 238 (чёрный); эталон этапа 92' };
/** Состояния каталога, собранные кодом: у типов одной стадии (картинка только у стадии 0) стоит стадия 2 — постройка скопирована
 *  с готовой Hut (стадия 2) со сменой типа. В игре так не бывает: Tent ставится стадией 0 (realm/enter.ts, economy/camp.ts),
 *  в 2029 сохранениях эталона и человека (work/) Tent, RoadStone, Mhut1…4, Oracle, Ring, Monsta, Scroll, Vampire — всегда
 *  стадия 0 ✅. В лаборатории такие постройки — без картинки. Записано во «Входящие» этапов 14, 16, 39 (этап 92). */
const BUILT_STAGE2: readonly string[] = [
  'built/panels-bld-work P25 Mhut1/2', 'built/special-scroll P25 Scroll/2', 'built/special-monsta P25 Monsta/2',
  'built/special-monsta-men P25 Monsta/2', 'built/special-tent P25 Tent/2', 'built/special-tent-castes P25 Tent/2',
  'built/fb39b-owner-tent P25 Tent/2', 'built/fb39b-owner-road P25 Tent/2', 'built/fb39b-owner-road P25 RoadStone_E/2',
];
const key = (t: number, st: number) => `${BUILDING_TYPES[t]}/${st}`;

/** Стадии, возможные у оригинала: со своей картинкой (набор +0x6c — по 2 на стадию) и стадия 3 у типов с базовым vslot59. */
function stagesOf(t: number): number[] {
  const g = BUILDING_GFX[t];
  if (!g) return [];
  const out = new Set<number>();
  for (const set of g.sets) for (let st = 0; st < set.length / 2; st++) if (set[st * 2]) out.add(st); // число: 2 картинки на стадию
  if (!ruinsNothing(t)) out.add(RUIN_STAGE);
  return [...out].sort();
}

describe.skipIf(!existsSync(join(gameDir(), 'data')))('этап 92, перебор: каждая постройка рисуется картинкой', () => {
  it('(1) init.dat, каталог состояний и сохранения человека: файл стадии найден (ближний и дальний) и загружается', async () => {
    const src: StateSource = {
      files: diskFiles(),
      async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
      human: name => (existsSync(join(HUMAN, name)) ? new Uint8Array(readFileSync(join(HUMAN, name))) : null),
    };
    const humans = existsSync(HUMAN) ? readdirSync(HUMAN).filter(f => f.endsWith('.tsg')).sort() : [];
    const cat = buildCatalog(readOracleDescs(), humans, readBattleDescs());
    const missing: string[] = [], files = new Set<string>();
    let buildings = 0, states = 0;
    const scan = (id: string, s: GameState) => { // по одному: состояний сотни, все сразу не помещаются в память
      states++;
      for (const [pi, p] of s.save.game.realm.provinces.items.entries()) for (const b of p.buildings) {
        buildings++;
        for (const far of [false, true]) {
          const f = buildingFile(b, far);
          if (f) files.add(f);
          else if (!NO_IMAGE[key(b.type, b.stage)]) missing.push(`${id} P${pi} ${key(b.type, b.stage)}${far ? ' дальний' : ''}`);
        }
      }
    };
    scan('init', start());
    for (const e of cat) {
      for (const v of e.variants.length ? e.variants : [undefined]) {
        let s: GameState | null = null;
        try { s = await e.load(src, v); } catch { /* нет файла в work/ — состояние недоступно */ }
        if (s) scan(`${e.id}${v ? `:${v}` : ''}`, s);
      }
    }
    console.log(`этап 92, перебор (1): состояний ${states}, построек ${buildings}, файлов картинок ${files.size}`);
    expect(states).toBeGreaterThan(20); // число: init + собранные состояния каталога (без work/ — только они)
    expect(buildings).toBeGreaterThan(1000); // число: построек во всех состояниях
    const known = new Set(BUILT_STAGE2.flatMap(x => [x, `${x} дальний`]));
    expect(missing.filter(x => !known.has(x))).toEqual([]);
    // список известных — точный: каталог без work/ тоже собирает их (собранные кодом лежат в git)
    expect([...new Set(missing)].sort()).toEqual([...known].sort());
    const app = await AppSession.open(diskFiles());
    await app.res.load([...files]);
    expect([...files].filter(f => !app.res.has(f) || !app.res.sprite(f).sprite.frames[0]?.width)).toEqual([]);
  }, 600_000);

  it('(2) синтетика: типы × стадии оригинала × племена 0…10 × ближний/дальний × светлая/тёмная — картинка есть, след накрыт и не чёрный', async () => {
    const app = await AppSession.open(diskFiles());
    const proto = start().save.game.realm.provinces.items.find(q => q.buildings.length)!.buildings[0];
    const combos: { b: Building; t: number; st: number }[] = [];
    for (let t = 0; t < BUILDING_TYPES.length; t++) for (const st of stagesOf(t)) for (const up of t === BOSS ? [0, 1] : [0]) { // число: Bossbld — обычный и улучшенный набор
      const g = BUILDING_GFX[t]!;
      combos.push({ t, st, b: { ...structuredClone(proto), type: t, stage: st, upgraded: up, w: g.w, h: g.h, x: 20, y: 20 } }); // число: клетка постройки в синтетике
    }
    await app.res.load([...new Set(combos.flatMap(c => [buildingFile(c.b), buildingFile(c.b, true)]).filter((x): x is string => !!x))]);
    const bad: string[] = [], seenNoImage = new Set<string>(), seenRect = new Set<string>();
    let checked = 0;
    const f = createFrame(800, 600), win = { x: 0, y: 0, w: 800, h: 600 }; // число: кадр-полигон
    for (const { b, t, st } of combos) {
      const k = key(t, st);
      for (const s of [NEAR, FAR] as Scale[]) {
        const file = buildingFile(b, s === FAR);
        if (!file) { if (NO_IMAGE[k]) seenNoImage.add(k); else bad.push(`${k} ${s.id}: нет картинки`); continue; }
        for (const keyBg of [false, true]) for (let tribe = 0; tribe < TRIBES; tribe++) for (const dark of [false, true]) {
          const bb = { ...b, tribe }, pos = buildingImagePos(bb, s), view = { x: pos.x - 100, y: pos.y - 100 }; // число: картинка в кадре
          f.px.fill(SENTINEL);
          paintBuildings(f, app.res, [bb], view, win, s, dark, undefined, keyBg);
          checked++;
          let drawn = 0, black = 0;
          for (const v of f.px) if (v !== SENTINEL) { drawn++; if (v === 0) black++; }
          const rect = drawn > 0 && black * 2 > drawn; // больше половины картинки — чёрный
          if (rect) { if (BLACK_RECT[k] && !keyBg) seenRect.add(k); else bad.push(`${k} ${s.id} племя ${tribe}${dark ? ' тёмная' : ''}${keyBg ? ' веб' : ''}: чёрный прямоугольник`); }
          let open = 0, blk = 0;
          const cells = footprintCells(t, bb.x, bb.y).length;
          for (const q of footprintCells(t, bb.x, bb.y)) {
            const c = cellCenter(q.x, q.y, s.cw, s.ch), sx = c.x - view.x, sy = c.y - view.y;
            if (sx < 0 || sy < 0 || sx >= f.width || sy >= f.height) { open++; continue; }
            const v = f.px[sy * f.width + sx];
            if (v === SENTINEL) open++; else if (v === 0) blk++;
          }
          // число: четверть — чёрный штрих рисунка (тень) на центре одной клетки — не след; чёрное больше чем на четверти центров — след
          if (open || (blk * 4 > cells && !(BLACK_RECT[k] && !keyBg))) bad.push(`${k} ${s.id} племя ${tribe}${dark ? ' тёмная' : ''}${keyBg ? ' веб' : ''}: след — не накрыто ${open}, чёрных ${blk} из ${cells}`);
        }
      }
    }
    console.log(`этап 92, перебор (2): сочетаний ${checked}, типов×стадий ${combos.length}`);
    expect(checked).toBeGreaterThan(5000); // число: сочетаний
    expect(bad.slice(0, 30)).toEqual([]);
    expect([...seenNoImage]).toEqual(Object.keys(NO_IMAGE));
    expect([...seenRect]).toEqual(Object.keys(BLACK_RECT));
  }, 600_000);
});
