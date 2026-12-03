// Этап 53, кусок 6: аудит слияния main с этапом 51 (stages/53-wide-screen/out/design.md §3, differences.md) — что этап 51 принёс
// в вид и ввод провинции, на широком кадре: живой туман (core/fog.ts fogLive → screenVisibility), призрак постройки стадии 2
// (Ghost.stage), обрушение стены М11 (cWallDestruct — спрайт вида снарядов), подсказка и charinfo по видимым людям (manAtNear,
// people.sight). Всё это рисуется и ищется через окно карты mapWindow(…, fw) — проверка: широкий кадр при камере v в столбцах
// [dx, W) = классический при камере v + dx (тот же участок мира), с туманом, призраком и стеной в кадре; человек «в тумане»
// (sight 2) справа от 800 не находится, как и в классике.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { centerShift, WIDE_CHROME } from '../src/app/web-mode.ts';
import { manUnderPointer, mapHelp, type HelpScreen } from '../src/app/hover-help.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { ghostCell } from '../src/app/shell.ts';
import { WALL_DESTRUCT } from '../src/app/wall-view.ts';
import { ghostStage } from '../src/app/panels.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILDING_TYPES, defaultParams, menOf, type Man } from '../src/core/index.ts';
import { createFrame, type Frame } from '../src/view/index.ts';
import {
  FAR, ghostFiles, mapWindow, NEAR, paintProvinceScreen, sceneMap, screenFiles, screenFromState, VIEW_FAR, VIEW_NEAR, worldPx,
  type ProvinceScreen,
} from '../src/view/province/index.ts';

const PROV = 25; // число: провинция игрока Prophecy
const E = 40; // число: украшения углов (f1, d1, d2) заходят на окно карты у краёв кадра — не сравниваем
const Y0 = 30, Y1 = 571; // число: окно карты без верхней полосы и линии dd2

async function game(): Promise<AppSession> {
  const app = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'classic' });
  const r = app.lay.menu.buttons.find(b => b.id === 'single')!.rect, p = { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
  for (const e of [{ kind: 'move', ...p }, { kind: 'down', ...p, button: 0 }, { kind: 'up', ...p, button: 0 }] as const) { app.input(e); app.tick(0); }
  app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); await app.settled(); app.tick(0); // число: Enter
  return app;
}
/** Разных пикселей: `a` с x0a и `b` с x0b, строки [Y0, Y1), ширина w. */
function diff(a: Frame, x0a: number, b: Frame, x0b: number, w: number): number {
  let n = 0;
  for (let y = Y0; y < Y1; y++) for (let x = 0; x < w; x++) if (a.px[y * a.width + x0a + x] !== b.px[y * b.width + x0b + x]) n++;
  return n;
}

describe('широкий кадр со слитым этапом 51: туман, призрак стадии 2, стена М11 — тот же участок мира, что в классике', () => {
  for (const W of [1066, 1422]) { // число: W окон 1920×1080 и 2560×1080
    for (const viewId of [VIEW_NEAR, VIEW_FAR] as const) {
      it(`W ${W}, ${viewId === VIEW_NEAR ? 'ближний' : 'дальний'}: столбцы [dx, W) = классика при камере + dx`, async () => {
        const app = await game(), st = app.game!.state, res = app.res, dx = W - 800;
        const store = BUILDING_TYPES.indexOf('Store1');
        const p = st.save.game.realm.provinces.items[PROV]!;
        await res.load([...screenFiles(p), ...ghostFiles(store, ghostStage(store)), WALL_DESTRUCT]);
        expect(ghostStage(store)).toBe(2); // число: стадия кнопки стройки
        const base = screenFromState(st, PROV, {}, defaultParams());
        const grid = sceneMap(res, p).grid, far = viewId === VIEW_FAR, world = worldPx(grid, far), sc = far ? FAR : NEAR;
        const winC = mapWindow(false), winW = mapWindow(false, undefined, W);
        const paint = (s: ProvinceScreen, fw: number): Frame => {
          const f = createFrame(fw, 600); // число: высота кадра
          paintProvinceScreen(f, res, fw === 800 ? s : { ...s, wide: { fw, chrome: WIDE_CHROME } }, { MANA_GRADIENT: 1 });
          return f;
        };
        // камера широкого — у правого нижнего угла мира (там туман: свои — у середины провинции); классика — та же точка мира + dx
        let found = false;
        for (const [fx, fy] of [[1, 1], [0, 1], [1, 0], [0, 0], [0.5, 1], [1, 0.5]] as const) { // число: углы и края мира (доли)
          const vw = { x: Math.round((world.w - winW.w) * fx), y: Math.round((world.h - winW.h) * fy) }, vc = { x: vw.x + dx, y: vw.y };
          if (vw.x < 0 || vw.y < 0) continue;
          // призрак — клетка под точкой (dx + 300, 300) широкого; стена — точка мира посреди сравниваемой полосы
          const ghostAt = { x: dx + 300, y: 300 }; // число: точка окна карты
          const cell = ghostCell(store, ghostAt, vw, winW, viewId);
          expect(ghostCell(store, { x: 300, y: 300 }, vc, winC, viewId)).toEqual(cell); // число: та же точка мира в классике
          const ghost = { type: store, tribe: 0, ...cell, ok: true, stage: ghostStage(store) };
          const wall = { file: WALL_DESTRUCT, frame: 3, x: vw.x + dx + 520, y: vw.y + 260, mode: 'add' as const }; // число: кадр; точка мира
          const s0: ProvinceScreen = { ...base, viewId, panel: false, slide: undefined, people: { ...base.people, pose: combatPose } };
          const full = (s: ProvinceScreen) => ({ ...s, ghost, missiles: far ? [] : [wall] }); // стену рисует только ближний (--paintufo)
          const cW = paint(full({ ...s0, view: vw }), W), cC = paint(full({ ...s0, view: vc }), 800); // число: кадр оригинала
          expect(diff(cW, dx + E, cC, E, 800 - 2 * E)).toBe(0); // число: полоса без украшений
          // в сравниваемой полосе правда есть туман, призрак и (в ближнем) стена — иначе проверка пустая
          const noFog = paint({ ...full({ ...s0, view: vc }), fog: undefined }, 800); // число: то же
          const noGhost = paint({ ...s0, view: vc, missiles: far ? [] : [wall] }, 800); // число: то же
          const noWall = paint({ ...s0, view: vc, ghost }, 800); // число: то же
          expect(diff(cC, E, noGhost, E, 800 - 2 * E)).toBeGreaterThan(0); // число: то же
          if (!far) expect(diff(cC, E, noWall, E, 800 - 2 * E)).toBeGreaterThan(0); // число: то же
          if (diff(cC, E, noFog, E, 800 - 2 * E) > 0) { found = true; break; } // число: то же
        }
        expect(found).toBe(true); // нашёлся участок с туманом
      }, 120_000);
    }
  }
});

describe('подсказка и charinfo по видимым людям (этап 51: manAtNear + people.sight) справа от 800', () => {
  it('W 1422: человек под точкой x > 800 — тот же, что в классике; «не виден» (sight 2) — нет ни там, ни там; подсказка — карты', async () => {
    const app = await game(), st = app.game!.state, p = st.save.game.realm.provinces.items[PROV]!;
    await app.res.load(screenFiles(p));
    const W = 1422, S = 760, view = app.shell.prov!.view; // число: W; сдвиг камеры широкого
    const men = p.men[0]!.groups.flatMap(g => [g.leader, ...g.members]).concat(p.men[0]!.singles); // число: племя игрока
    const at = (m: Man) => ({ x: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - view.x, y: m.y * 10 - view.y + 30 - 10 }); // число: клетка людей 32×20; тело
    const m = men.map(x => ({ m: x, p: at(x) })).find(q => q.p.x > 60 && q.p.x < 300 && q.p.y > 200 && q.p.y < 360)!; // число: левая часть окна
    expect(m).toBeDefined();
    for (const viewId of [VIEW_NEAR] as const) {
      const cls: HelpScreen = { province: p, view, viewId, panel: false, mana: [0, 0, 0, 0, 0], people: { pose: combatPose } }; // число: мана
      const wide: HelpScreen = { ...cls, view: { x: view.x - S, y: view.y }, fw: W };
      const q = { x: m.p.x + S, y: m.p.y };
      expect(q.x).toBeGreaterThan(800); // число: добавленная ширина
      const c = manUnderPointer(cls, m.p), w = manUnderPointer(wide, q);
      expect(c).not.toBeNull();
      expect(w?.index).toBe(c!.index);
      const hidden = (x: Man) => (x.index === c!.index ? 2 : 0); // число: Man_IsVisibleToPlayer — не виден
      const ch = manUnderPointer({ ...cls, people: { pose: combatPose, sight: hidden } }, m.p);
      const wh = manUnderPointer({ ...wide, people: { pose: combatPose, sight: hidden } }, q);
      expect(wh?.index ?? null).toBe(ch?.index ?? null);
      expect(wh?.index).not.toBe(c!.index);
      expect(mapHelp(app.res, { ...wide, people: { pose: combatPose, sight: hidden } }, q)).toEqual(mapHelp(app.res, { ...cls, people: { pose: combatPose, sight: hidden } }, m.p));
      expect(mapHelp(app.res, wide, q)).toEqual(mapHelp(app.res, cls, m.p));
    }
    expect(menOf(p.men[0]!).length).toBe(men.length);
    expect(centerShift(W)).toBe(311); // число: (1422 − 800) / 2
  }, 60_000);
});
