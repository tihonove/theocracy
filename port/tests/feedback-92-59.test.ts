// Этап 92, замечание 59: «пара зданий отображалась чёрными квадратами — как будто потеряли текстуру» (stages/92-black-buildings/
// out/research.md). Причина в приложении (загрузка ресурсов): вход в провинцию правым щелчком по Realm (AppSession.enterScreen)
// грузит картинки построек по состоянию ДО команды enterProvince, а экономика входа (Emulate своей провинции, cProvince::vslot1)
// двигает стройки — стадия 0 → 1 → 2 (набор картинок +0x6c[стадия·2]). Первый же provinceFiles() после входа запоминал подпись
// построек и не грузил ничего («файлы загрузил вход») — картинок новых стадий не было, paintBuildings их пропускал, а клетки следа
// постройки земля не рисует (0x40, FUN_081b2c30) — чёрные ромбы на месте построек, пока подпись не сменится.
// Сцена: сохранение человека save02.tsg (work/human-saves, не в git), провинция 7 игрока; день последней эмуляции сдвинут на 60
// суток назад (как провинция, где игрок давно не был) — пять Farm2 при входе переходят 0 → 1 (2falu-b.spn, которой ни у одной
// постройки до входа не было).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { BUILDING_TYPES, loadGame, saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { realmProvinceAt } from '../src/view/index.ts';
import { buildingFile, buildingFiles, buildingImagePos } from '../src/view/province/buildings.ts';
import { cellCenter } from '../src/view/province/geometry.ts';
import { footprintCells } from '../src/economy/index.ts';
import { workDir } from './lib/data.ts';

const SAVE = `${workDir()}/human-saves/save02.tsg`;
const P = 7; // число: провинция игрока в save02 со стройками (Farm2 ×5 на стадии 0)
const BACK = 60; // число: суток без эмуляции (своё: «давно не был»)
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, RIGHT = 2; // число: кнопка Load, слот 1, правая кнопка мыши
const FRAME_US = 83_334; // число: кадр провинции, мкс (PROVINCE_FRAME_US + 1)
const FARM2 = BUILDING_TYPES.indexOf('Farm2');

type Pt = { x: number; y: number };
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
function click(app: AppSession, p: Pt, button = 0) { ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button }); ev(app, { kind: 'up', ...p, button }); }

describe.skipIf(!existsSync(SAVE))('замечание 59: постройки, сменившие стадию при входе, рисуются (не чёрные ромбы)', () => {
  it('save02, провинция 7, 60 суток без эмуляции: вход с Realm — картинки новых стадий загружены, след постройки не чёрный', async () => {
    const s = loadGame(new Uint8Array(readFileSync(SAVE)));
    const p0 = s.save.game.realm.provinces.items[P];
    p0.lastEmulateDay -= BACK; p0.lastEatDay -= BACK;
    const before = new Set(buildingFiles(p0.buildings));
    const stage0 = new Map(p0.buildings.map(b => [b.index, b.stage]));
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await app.importSave(saveGame(s), 0);
    click(app, LOAD); await app.settled(); app.tick(0);
    click(app, SLOT1); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    const v = app.realmView()!;
    let at: Pt | null = null;
    for (let y = 40; y < 560 && !at; y += 3) for (let x = 10; x < 790 && !at; x += 3) if (realmProvinceAt(app.res, v, x, y) === P) at = { x, y }; // число: шаг поиска точки провинции на карте Realm
    expect(at).not.toBeNull();
    click(app, at!, RIGHT); await app.settled(); app.tick(0);
    for (let k = 0; k < 3; k++) { app.tick(FRAME_US); await app.settled(); } // число: несколько кадров провинции
    expect(app.shell.screen).toBe('game');
    const p = app.game!.state.save.game.realm.provinces.items[P];
    // сцена та, что нужна: стройки сменили стадию при входе, и картинки новой стадии до входа не было
    const moved = p.buildings.filter(b => stage0.get(b.index) !== b.stage);
    expect(moved.filter(b => b.type === FARM2).length).toBeGreaterThanOrEqual(5); // число: пять Farm2 0 → 1
    expect(moved.some(b => !before.has(buildingFile(b)!))).toBe(true);
    // все картинки построек загружены
    expect(p.buildings.map(x => buildingFile(x)).filter((f): f is string => !!f && !app.res.has(f))).toEqual([]);
    // кадр: камера на первую сменившую стадию постройку (ближний вид), след постройки — не чёрный
    const b = moved.find(x => x.type === FARM2)!, pos = buildingImagePos(b);
    const view = { x: pos.x - 150, y: pos.y - 100 }; // число: постройка в окне карты
    (app as unknown as { shell: typeof app.shell }).shell = { ...app.shell, prov: { ...app.shell.prov!, view, viewId: 0 } };
    app.tick(FRAME_US); await app.settled();
    const f = app.render(), sc = app.provinceScreen()!;
    let tot = 0, black = 0;
    for (const q of footprintCells(b.type, b.x, b.y)) {
      const c = cellCenter(q.x, q.y), sx = c.x - sc.view.x, sy = c.y - sc.view.y + 30; // число: окно карты с y = 30 (под верхней полосой)
      if (sx < 0 || sy < 30 || sx >= 640 || sy >= 570) continue; // число: окно карты 640 × 540 (боковая панель открыта)
      tot++; if (f.px[sy * f.width + sx] === 0) black++;
    }
    expect(tot).toBeGreaterThan(0);
    expect(black).toBe(0);
  }, 300_000);
});
