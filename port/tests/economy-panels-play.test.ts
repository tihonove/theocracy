// Этап 15, кусок В: партия /play.html в node (AppSession) — постройка нового типа, поставленная из сетки, выделяется щелчком
// по карте: картинки построек и панелей грузились только при входе в провинцию (session.ts provinceFiles — догрузка при смене
// построек). Точки — те же, что у e2e tests/e2e/economy-panels-game.spec.ts.
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, type Province } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { BUILD_HOTKEY } from '../src/app/panels.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { buildingFile } from '../src/view/province/index.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

type Pt = { x: number; y: number };
const PROV = 25; // число: Halls of Freedom — провинция новой партии
const SCHOOL_AT = { x: 235, y: 370 }, GRID_SCHOOL1 = { x: 672, y: 239 }; // число: место School1 на карте и её кнопка в сетке (e2e)
// щелчок постановки — ниже на полрамки School1 3×2 ((3 + 2)·0x3c / 4 = 75): клетка — та же, что под SCHOOL_AT (placeCellUnder, этап 26)
const SCHOOL_PLACE = { x: SCHOOL_AT.x, y: SCHOOL_AT.y + 75 }; // число: 75 — см. выше

describe('play.html: поставленная постройка нового типа', () => {
  it('School1 из сетки: картинка догружена, щелчок по ней — панель постройки', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    const click = (p: Pt) => { app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button: 0 }); app.tick(0); app.input({ kind: 'up', ...p, button: 0 }); app.tick(0); };
    const key = (code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); restSide(app); };
    click(app.lay.menu.buttons.find(b => b.id === 'single')!.rect);
    key(0x48); // число: Enter — Ok заставки
    await app.settled(); app.tick(0);
    const p: Province = app.game!.state.save.game.realm.provinces.items[PROV]!;
    expect(p.buildings.some(b => b.type === BUILDING_TYPES.indexOf('School1'))).toBe(false);
    key(BUILD_HOTKEY);
    click(GRID_SCHOOL1);
    click({ x: 771, y: 207 }); // число: этап 31, Г2 — School1 открывает выбор касты (cVOBuildingSelection, mouseState 0): кнопка C (0x6f, 0x93) — крестьянин
    click(SCHOOL_PLACE);
    const school = p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('School1'))!;
    expect(school, 'School1 поставлена').toBeDefined();
    // постановка (0x2c) сама закрыла сетку — панель людей (этап 36, строка 15 ✅ кадр placed эталона; раньше здесь закрывали
    // сетку клавишей b — теперь b открыла бы её снова, и щелчок по постройке панель не сменил бы, как и у оригинала)
    expect(app.shell.prov!.panels!.side.child).toBe('men');
    await app.settled(); app.tick(0);
    expect(app.res.has(buildingFile(school)!)).toBe(true);
    click(SCHOOL_AT);
    expect(app.shell.prov!.selectedBuilding).toBe(school.index);
    expect(app.shell.prov!.panels!.side.child).toBe('bld');
  });
});
