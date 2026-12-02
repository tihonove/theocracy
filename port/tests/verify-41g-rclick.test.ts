// Этап 41, кусок Г, критерий 15 (часть 2): правая кнопка не шлёт боковой панели 0x2a. У оригинала сообщение 0x2a (щелчок по
// своей постройке → панель постройки) шлёт только событие 1 (отпускание левой) FUN_081e0510 📖; событие 2 (правая) шлёт
// приказ 0x1a / 0x12 (+0x22), панель не трогает. В порте — province-input.ts provMouseUpHit: `button !== LEFT` → bldClick false.
// Мутация N15 валидатора №2 этапа 36 (`bldClick: true` у правой) выжила — этот тест её убивает: после «стройка → раб → панель
// людей» правый щелчок по земле и по самой стройке панель людей не меняет. Ход и точки — запись эталона этапа 36 (oracle-bld).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { BUILDING_TYPES } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { click, newGame } from './lib/port-saves.ts';

type At = { at: number[]; selMan: number; selBld: number };
const REC = JSON.parse(readFileSync(new URL('../../stages/36-feedback-6/out/records/oracle-bld.json', import.meta.url), 'utf8')) as {
  site1: At; man: At & { man: number }; ground: At;
};
const BUILD_PANEL = { x: 371, y: 13 }, HUT_ICON = { x: 672, y: 58 }, PLACE_AT = { x: 320, y: 500 }; // число: как у эталона (oracle_bld.py)
const OFF = { x: 330, y: 560 }; // число: «увести курсор» — как у эталона
const RIGHT = 2; // число: правая кнопка
const pt = (a: number[]) => ({ x: a[0], y: a[1] });

describe('verify-41g: правая кнопка не шлёт панели 0x2a (FUN_081e0510: 0x2a — только событие 1)', () => {
  it('стройка → раб (панель людей) → правый по земле и по стройке: панель людей, выбор постройки и людей те же', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    click(app, BUILD_PANEL);
    click(app, HUT_ICON);
    expect(app.shell.prov!.panels!.placing).toBe(BUILDING_TYPES.indexOf('Hut'));
    click(app, PLACE_AT);
    app.input({ kind: 'move', ...OFF }); app.tick(0);
    const cam = () => app.shell.prov!;
    click(app, pt(REC.site1.at)); // левый по стройке — её панель (0x2a)
    expect(cam().panels!.side.child).toBe('bld');
    click(app, pt(REC.man.at)); // левый по рабу — панель людей
    expect(cam().selectedMen).toEqual([REC.man.selMan]);
    expect(cam().panels!.side.child).toBe('men');
    const bld = cam().selectedBuilding;
    for (const p of [pt(REC.ground.at), pt(REC.site1.at)]) { // земля, затем сама стройка (приказ «в здание», 0x1a)
      click(app, p, RIGHT);
      expect(cam().panels!.side, `правый (${p.x}, ${p.y})`).toEqual({ open: true, child: 'men' });
      expect(cam().selectedBuilding).toBe(bld);
      expect(cam().selectedMen).toEqual([REC.man.selMan]);
    }
  }, 120_000);
});
