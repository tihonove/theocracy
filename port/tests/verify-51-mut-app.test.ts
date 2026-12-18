// Этап 51: тесты-убийцы мутаций аудита (stages/51-verify-tails-2/out/mutations.md) на уровне сеанса игры: видимость
// (Man_IsVisibleToPlayer) доходит до рисования Stars2 (cSpell_Stars2::vslot9 — выход, если жрец ≠ 0) в кадре игры
// (AppSession.provinceScreen) и лаборатории (provinceLabScreen) и до подсказки под курсором (AppSession.hoverHelp →
// GetHelpText 0x80bf450, +0x40e44 — только видимый). Состояние — built/land-gates-32 (враги в тумане вдали от своих).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';
import { ufoSprites } from '../src/app/magic-view.ts';
import { manHelp } from '../src/app/hover-help.ts';
import { menOf, saveGame, type GameState, type Man } from '../src/core/index.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { cellCenter, manRect, mapWindow, MAN_H, MAN_W, screenPeople, SIGHT_NONE, VIEW_NEAR } from '../src/view/province/index.ts';
import { click } from './lib/port-saves.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const TARGET = 32; // число: Mirror of Kauni (Axocopan)
const RIGHT = 2; // число: правая кнопка мыши
const PLAYER = 0; // число: племя игрока
const STARS2 = 14; // число: класс cSpell_Stars2 (0xe)

async function loaded(bytes: Uint8Array): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); // число: внутри кнопки
  await app.settled();
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); // число: внутри слота
  await app.settled(); app.tick(0);
  const f = app.game!.state.save.game.realm.crosses.items.find(c => c.province === TARGET)!.fields;
  click(app, { x: f[0], y: f[1] + 23 }, RIGHT); // число: верх карты Realm
  await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: TARGET });
  return app;
}

function stars2(caster: number): ActiveSpell {
  return { id: 777, no: STARS2, sphere: 0, tribe: 1, caster, target: 0, startX: 100, startY: 50, targetX: 0, targetY: 0, dirX: 0, dirY: 0, posX: 100, posY: 50,
    flightMode: 0, flightSteps: 0, flightAccel: 0, flightSpeed: 0, flightProgress: 0, flightFromX: 0, flightFromY: 0, spTurn: 0, spX: 0, spY: 0,
    spLeg: 0, spStep: 0, spDir: 0, cost: 0, phase: PHASE.act2, frame: 3, animFrames: 9, cancelled: false, totalDamage: 0, inserted: true, men: [], data: {} }; // число: подмостки; фаза 3 — Stars2 рисует только в ней (vslot9 0x8267fb0, этап 71)
}

describe('видимость доходит до рисования Stars2 и подсказки: игра (AppSession) и лаборатория', () => {
  it('враг-жрец в тумане: Stars2 не рисуется ни в кадре игры, ни в лаборатории; подсказка под курсором — не его', async () => {
    const st: GameState = await cat.find(e => e.id === 'built/land-gates-32')!.load(src);
    const app = await loaded(saveGame(st));
    const p = app.game!.state.save.game.realm.provinces.items[TARGET];
    const sight = (m: Man) => screenPeople(app.res, app.provinceScreen()!)!.sight!(m);
    const e = p.men.flatMap(menOf).find(m => m.tribe !== PLAYER && m.building === 0 && m.doing !== 10 && m.cur[0] > 0 && sight(m) === SIGHT_NONE)!; // число: призрак
    expect(e).toBeDefined();
    // Stars2 врага в ufoList (подмостки): без видимости он бы рисовался
    const sp = stars2(e.index);
    (p as { magic?: { spells: ActiveSpell[] } }).magic = { ...p.magic, spells: [...(p.magic?.spells ?? []), sp] };
    (p as { combat?: { ufos: unknown[] } }).combat = { ...p.combat, ufos: [...(p.combat?.ufos ?? []), { spell: sp.id }] } as never;
    const blind = ufoSprites(p).length, seen = ufoSprites(p, undefined, () => SIGHT_NONE).length;
    expect(blind).toBeGreaterThan(seen);
    expect(app.provinceScreen()!.missiles!.length, 'кадр игры').toBe(seen);
    expect((await provinceLabScreen(app, app.game!.state, { prov: TARGET })).missiles!.length, 'лаборатория').toBe(seen);
    // подсказка: курсор на середине рамки врага в ближнем виде
    const c = app.shell.prov!;
    expect(c.viewId).toBe(VIEW_NEAR);
    const r = manRect(e, cellCenter(e.x, e.y, MAN_W, MAN_H)), win = mapWindow(c.panel, c.slide?.off);
    c.view = { x: r.x + (r.w >> 1) - (win.w >> 1), y: r.y + (r.h >> 1) - (win.h >> 1) }; // число: враг — в середине окна
    app.shell.pointer = { x: win.x + (win.w >> 1), y: win.y + (win.h >> 1) }; // число: середина окна
    const h = app.hoverHelp(), eh = manHelp(app.res, e);
    expect(eh).not.toBeNull();
    expect(h).not.toEqual(eh);
  }, 180_000);
});
