// Этап 33, кусок Б — замечания человека 11 («герой по правому щелчку по врагу чаще идёт к нему, а не атакует — неверный
// хитбокс») и 12 (приказы в дальнем виде, F2). Разбор — stages/33-feedback-3/out/feedback-b.md. Вся цепочка — в node тем же
// кодом страницы игры (AppSession, ввод — события мыши и клавиш; время не идёт: tick(0)):
//   у оригинала правая кнопка (FUN_081e0510, событие 2) берёт человека под курсором cProvince +0x40e44 — его ставит кадр
//   FUN_081e76e0: ближний вид — FUN_081dd510, дальний — FUN_081dd990 (обход 7 × 3 клеток, точка в рамке человека
//   FUN_080991d0 / FUN_080992d0 — спрайт, со сдвигом идущего); атака — если кто-то из выделенных бьёт (FUN_081c20c0) 📖.
//   Порт до этапа брал в ближнем виде только человека в клетке ног — щелчок по телу давал «идти».
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { defaultParams, saveGame, type Command, type Man } from '../src/core/index.ts';
import { panelRegions, sidePanels } from '../src/view/panels/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { REGISTRY } from '../src/registry.ts';
import { cellCenter, FAR, radarPos, sceneMap, MAN_H, MAN_W, MAN_RECTS, manAtFar, manAtNear, manShift, mapWindow, menOnMap } from '../src/view/province/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { HIT_FOE_STATES } from '../states/built/hit-foe.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { click, key } from './lib/port-saves.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
// без ИИ: враг стоит (с ИИ при входе он становится командиром и идёт к своим — сетка «двигалась бы»)
const MODS = 'economy=original,combat=original,magic=original,realm=original,missions=original';
const RIGHT = 2, F2 = 0x27, F1 = 0x26, F3 = 0x28, SPACE = 0x51; // число: правая кнопка; eKeyCode F2 (KeyTableConvert)
const TOWN25 = { x: 421, y: 358 }; // число: город 25 на карте Realm (tests/e2e/trade-realm.spec.ts)
const FOE_AT = { x: 117, y: 206 }; // число: клетка врага состояния built/hit-foe (A1 эталона этапа 8)
const SWORDSMAN = 26, SLAVE = 25; // число: касты Swordsman, Slave (CASTES)
const FOG_AT = { x: 80, y: 130 }; // число: враг в тумане состояния built/hit-foe
const FRAME = 83333; // число: кадр провинции, мкс

async function enter(id: string): Promise<AppSession> {
  const s = await cat.find(e => e.id === `built/${id}`)!.load(src);
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(s)]]);
  const app = await AppSession.open(files, MODS, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, TOWN25, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: 25 });
  return app;
}
const prov = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[25];
const men = (app: AppSession) => menOnMap(prov(app));
const foeOf = (app: AppSession) => men(app).find(m => m.tribe === 1 && m.x === FOE_AT.x && m.y === FOE_AT.y)!;
const ownOf = (app: AppSession) => men(app).find(m => m.tribe === 0 && m.caste === SWORDSMAN)!;
/** Точка человека на экране: центр клетки (+ сдвиг идущего) − камера + окно. */
function screenOf(app: AppSession, m: Man): { x: number; y: number } {
  const c = app.shell.prov!, win = mapWindow(c.panel, c.slide?.off), sh = manShift(m, combatPose(m));
  if (c.viewId === 1) { const hw = FAR.mw >> 1; return { x: m.x * FAR.mw - (m.y & 1 ? hw : 0) + hw + Math.trunc(sh.x / 5) - c.view.x + win.x, y: m.y * (FAR.mh >> 1) + Math.trunc(sh.y / 5) - c.view.y + win.y }; } // число: FUN_080992d0 — сдвиг / 5
  const q = cellCenter(m.x, m.y, MAN_W, MAN_H);
  return { x: q.x + sh.x - c.view.x + win.x, y: q.y + sh.y - c.view.y + win.y };
}
/** Правый щелчок мышью — команды, что ушли (журнал страницы). */
function rclick(app: AppSession, p: { x: number; y: number }): Command[] {
  const n = app.log.length;
  click(app, p, RIGHT);
  return app.log.slice(n).flatMap(a => (a as { type: string }).type === 'command' ? [(a as { command: Command }).command] : []);
}
const REC = JSON.parse(readFileSync(new URL('../../stages/33-feedback-3/out/records/oracle-hit.json', import.meta.url), 'utf8')) as {
  foe: { x: number; y: number }; near: { dx: number[]; grid: { dy: number; row: string[] }[]; bodyClick: { own: { mode: number; atkTarget: number } } };
  far: { foe: { x: number; y: number }; dx: number[]; grid: { dy: number; row: string[] }[]; foeClick: { own: { mode: number } }; groundClick: { own: { mode: number } } } };
const kind = (cmds: Command[]) => cmds.some(c => c.type === 'manAttack') ? 'A' : cmds.some(c => c.type === 'manMove') ? 'm' : '-';

describe('замечания 11, 12: правый щелчок по врагу', () => {
  it('состояния воспроизведения — в каталоге (built/hit-foe, built/hit-foe-far) и открываются в лаборатории', async () => {
    for (const b of HIT_FOE_STATES) expect(BUILT_STATES).toContain(b);
    for (const id of ['hit-foe', 'hit-foe-far']) {
      const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${MODS}&t=1`));
      const f = await playLabFrame(s.files, s.state);
      expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
    }
  }, 180_000);

  it('11: ближний вид — атака по всей рамке спрайта врага (FUN_080991d0, мечник 20×30 от (−10, −26)), мимо — «идти»', async () => {
    const app = await enter('hit-foe');
    expect(app.shell.prov!.viewId).toBe(0);
    const own = ownOf(app), foe = foeOf(app);
    click(app, { ...screenOf(app, own), y: screenOf(app, own).y - 15 }); // число: щелчок по телу своего — выделить
    expect(app.shell.prov!.selectedMen).toEqual([own.index]);
    const r = MAN_RECTS[SWORDSMAN]!; // [0, 4, 20, 30] — таблица 0x85a2000
    expect(r).toEqual([0, 4, 20, 30]); // число: рамка касты мечника (FUN_080991d0)
    const c = screenOf(app, foe), DX = [-12, -11, -10, -5, 0, 5, 9, 10], DY = [-30, -27, -26, -20, -15, -10, -5, 0, 3, 4];
    const got: string[] = [], want: string[] = [];
    for (const dy of DY) for (const dx of DX) {
      got.push(kind(rclick(app, { x: c.x + dx, y: c.y + dy })));
      // в рамке: x ∈ [c − w/2 + r0, c + w/2), y ∈ [c − h + r1, c + r1) — у мечника dx ∈ [−10, 10), dy ∈ [−26, 4)
      want.push(dx >= -(r[2] >> 1) + r[0] && dx < (r[2] >> 1) + r[0] && dy >= -r[3] + r[1] && dy < r[1] ? 'A' : 'm');
    }
    expect(got).toEqual(want);
    // до этапа 33 «атака» была только в клетке ног (ромб 32×20 вокруг (c.x, c.y)): тело (dy −15) давало «идти»
    expect(kind(rclick(app, { x: c.x, y: c.y - 15 }))).toBe('A'); // число: 15 пикс. выше ног
    expect(rclick(app, { x: c.x, y: c.y - 15 })).toEqual([{ type: 'manAttack', tribe: 0, province: 25, men: [own.index], target: foe.index }]);
  }, 120_000);

  it('11: идущий враг — рамка со сдвигом идущего (FUN_080997e0): атака по нарисованному спрайту', async () => {
    const app = await enter('hit-foe');
    const own = ownOf(app), foe = foeOf(app);
    click(app, { ...screenOf(app, own), y: screenOf(app, own).y - 15 }); // число: тело своего
    app.game!.runner.send({ type: 'manMove', tribe: 1, province: 25, men: [foe.index], x: foe.x - 6, y: foe.y }); // число: враг уходит влево (подмостки)
    let shifted = false;
    for (let i = 0; i < 60 && !shifted; i++) { app.tick(FRAME); const f = foeOf(app) ?? men(app).find(m => m.index === foe.index)!; shifted = manShift(f, combatPose(f)).x !== 0; } // число: предел кадров
    const f = men(app).find(m => m.index === foe.index)!;
    const sh = manShift(f, combatPose(f));
    expect(sh.x).not.toBe(0);
    const c = screenOf(app, f);
    expect(kind(rclick(app, { x: c.x, y: c.y - 15 }))).toBe('A'); // число: тело нарисованного (сдвинутого) спрайта
  }, 120_000);

  it('12: дальний вид — F2, выделение рамкой, правый по точке врага — атака, по земле — «идти»; рамка в дальнем виде', async () => {
    const app = await enter('hit-foe');
    const own = ownOf(app);
    click(app, { ...screenOf(app, own), y: screenOf(app, own).y - 15 }); // число: тело своего — выделить в ближнем
    key(app, F2);
    expect(app.shell.prov!.viewId).toBe(1);
    expect(app.shell.prov!.selectedMen).toEqual([own.index]); // выделение переживает смену вида
    const foe = foeOf(app), c = screenOf(app, foe);
    expect(kind(rclick(app, { x: c.x, y: c.y - 1 }))).toBe('A'); // число: рамка 4×4 FUN_080992d0 — от (−2, −3)
    expect(kind(rclick(app, { x: c.x - 3, y: c.y - 1 }))).toBe('m'); // число: мимо рамки по x
    const g = screenOf(app, own);
    const cmds = rclick(app, { x: g.x - 30, y: g.y }); // число: земля левее своего
    expect(cmds.map(x => x.type)).toEqual(['manMove']);
    // рамка в дальнем виде (FUN_081de1f0) — тот же свой
    click(app, { x: 700, y: 500 }); // число: пустое место — снять выделение
    expect(app.shell.prov!.selectedMen).toEqual([]);
    const a = screenOf(app, own);
    app.input({ kind: 'move', x: a.x - 6, y: a.y - 6 }); app.tick(0); // число: рамка вокруг точки своего
    app.input({ kind: 'down', x: a.x - 6, y: a.y - 6, button: 0 }); app.tick(0);
    app.input({ kind: 'move', x: a.x + 6, y: a.y + 6 }); app.tick(0);
    app.input({ kind: 'up', x: a.x + 6, y: a.y + 6, button: 0 }); app.tick(0);
    expect(app.shell.prov!.selectedMen).toEqual([own.index]);
    expect(kind(rclick(app, { x: c.x, y: c.y - 1 }))).toBe('A');
  }, 120_000);

  it('✅ эталон: человек под курсором (+0x40e44) по сетке вокруг мечника — ближний (FUN_081dd510) и дальний (FUN_081dd990) вид = записи', async () => {
    const st = await cat.find(e => e.id === 'built/hit-foe')!.load(src);
    const p = st.save.game.realm.provinces.items[25];
    const foe = menOnMap(p).find(m => m.tribe === 1 && m.x === FOE_AT.x && m.y === FOE_AT.y)!;
    for (const [rec, far] of [[REC.near, false], [REC.far, true]] as const) {
      const at = far ? REC.far.foe : REC.foe;
      foe.x = at.x; foe.y = at.y; // клетка врага эталона
      const got = rec.grid.map(g => ({ dy: g.dy, row: rec.dx.map(dx => {
        const hw = FAR.mw >> 1;
        const c = far ? { x: at.x * FAR.mw - (at.y & 1 ? hw : 0) + hw, y: at.y * (FAR.mh >> 1) } : cellCenter(at.x, at.y, MAN_W, MAN_H);
        const w = { x: c.x + dx, y: c.y + g.dy };
        return (far ? manAtFar(w, p) : manAtNear(w, p))?.index === foe.index ? 'F' : '-';
      }) }));
      expect(got).toEqual(rec.grid);
    }
    // приказы эталона: правый по телу (ближний) и по точке врага (дальний) — атака (mode 4), по земле — идти (mode 0)
    expect([REC.near.bodyClick.own.mode, REC.far.foeClick.own.mode, REC.far.groundClick.own.mode]).toEqual([4, 4, 0]); // число: cMan.mode — 4 атака, 0 идти
  });

  it('12 (второй заход): правая кнопка вне окна карты (верхняя полоса y < 30, нижняя y ≥ 576) — приказа нет (FUN_081e76a0), в окне — есть', async () => {
    const app = await enter('hit-foe');
    const own = ownOf(app);
    click(app, { ...screenOf(app, own), y: screenOf(app, own).y - 15 }); // число: тело своего
    for (const far of [false, true]) {
      if (far) key(app, F2);
      expect(app.shell.prov!.viewId).toBe(far ? 1 : 0);
      expect(rclick(app, { x: 400, y: 10 })).toEqual([]); // число: верхняя полоса
      expect(rclick(app, { x: 300, y: 590 })).toEqual([]); // число: нижняя полоса
      expect(rclick(app, { x: 300, y: 300 }).map(c => c.type)).toEqual(['manMove']); // число: поле
    }
  });

  // Курсор (этап 33, валидатор №1): у оригинала FUN_081e76e0 берёт того же человека под курсором +0x40e44 (FUN_081dd510 /
  // FUN_081dd990, видимый, рамка спрайта со сдвигом идущего): враг и кто-то из выделенных бьёт (FUN_081c20c0) — attack;
  // враг, но никто не бьёт — курсор не трогать (null); никого — клетка (move2 / no). До этапа дальний вид человека не искал
  // (над врагом — move2), ближний брал всех на экране без тумана.
  it('курсор: ближний — «атака» по телу и голове врага, мимо — нет; дальний — «атака» над видимым врагом, не над землёй и не в тумане; раб — не «атака»', async () => {
    const app = await enter('hit-foe');
    const ptr = (p: { x: number; y: number }) => { app.input({ kind: 'move', ...p }); app.tick(0); return app.provPointerOf(app.shell); };
    const own = ownOf(app), slave = men(app).find(m => m.tribe === 0 && m.caste === SLAVE)!, fogFoe = men(app).find(m => m.tribe === 1 && m.x === FOG_AT.x && m.y === FOG_AT.y)!;
    // выделен раб (не бьёт): над врагом — не «атака» (null — указатель не трогать), ближний и дальний вид
    click(app, { ...screenOf(app, slave), y: screenOf(app, slave).y - 15 }); app.tick(83_334); // число: тело раба; кадр — этап 50 (п. 12): выделение — трубой, показ (панель, указатель) — с кадра
    expect(app.shell.prov!.selectedMen).toEqual([slave.index]);
    const c0 = screenOf(app, foeOf(app));
    expect.soft(ptr({ x: c0.x, y: c0.y - 15 })).toBeNull();
    key(app, F2);
    const cf = screenOf(app, foeOf(app));
    expect.soft(ptr({ x: cf.x, y: cf.y - 1 })).toBeNull();
    key(app, F1);
    expect(app.shell.prov!.viewId).toBe(0);
    app.shell.prov!.view = { x: 3472, y: 1960 }; // число: камера состояния (F1 ставит её по курсору) — подмостки теста
    click(app, { ...screenOf(app, own), y: screenOf(app, own).y - 15 }); app.tick(83_334); // число: тело своего — выделить; кадр — этап 50 (п. 12): выделение — трубой, показ (панель, указатель) — с кадра
    expect(app.shell.prov!.selectedMen).toEqual([own.index]);
    const c = screenOf(app, foeOf(app));
    const near = { feet: ptr(c), body: ptr({ x: c.x, y: c.y - 15 }), head: ptr({ x: c.x, y: c.y - 25 }), aside: ptr({ x: c.x - 16, y: c.y - 15 }) }; // число: ноги, тело, голова (рамка мечника до −26), мимо по x
    expect.soft(near).toEqual({ feet: 'attack', body: 'attack', head: 'attack', aside: 'move2' });
    key(app, F2);
    expect(app.shell.prov!.viewId).toBe(1);
    const f = screenOf(app, foeOf(app)), fg = screenOf(app, fogFoe), g = screenOf(app, own);
    const far = { foe: ptr({ x: f.x, y: f.y - 1 }), ground: ptr({ x: g.x - 30, y: g.y }), fog: ptr({ x: fg.x, y: fg.y - 1 }) }; // число: точка 4 × 4 от (−2, −3); земля левее своего
    expect.soft(far.foe).toBe('attack');
    expect.soft(far.ground).not.toBe('attack');
    expect.soft(far.fog).not.toBe('attack'); // враг в тумане (Man_IsVisibleToPlayer = 2) — не под курсором
  });

  // Видимость (Man_IsVisibleToPlayer ≠ 2) у человека под курсором — FUN_081dd510 / FUN_081dd990 (валидатор №2): приказ правой,
  // выделение левой, радар. Засада — живое состояние боя: hideTime ≠ 0, revealTime = 0 (fog.ts manSight) — подмостки теста.
  const ambush = (m: Man) => { const rt = (m as { combat?: { rt?: { hideTime: number; revealTime: number } } }).combat?.rt; expect(rt).toBeDefined(); rt!.hideTime = 1; rt!.revealTime = 0; };

  it('туман у приказа: правый по врагу в тумане (дальний) и в засаде (ближний) — «идти», по видимому — «атаковать»', async () => {
    const app = await enter('hit-foe');
    const own = ownOf(app), foe = foeOf(app), fogFoe = men(app).find(m => m.tribe === 1 && m.x === FOG_AT.x && m.y === FOG_AT.y)!;
    click(app, { ...screenOf(app, own), y: screenOf(app, own).y - 15 }); // число: тело своего — выделить
    const c = screenOf(app, foe);
    expect(rclick(app, { x: c.x, y: c.y - 15 }).map(x => x.type)).toEqual(['manAttack']); // число: тело видимого
    ambush(foe);
    expect(rclick(app, { x: c.x, y: c.y - 15 }).map(x => x.type)).toEqual(['manMove']); // засада — не под курсором
    key(app, F2);
    const fg = screenOf(app, fogFoe);
    expect(rclick(app, { x: fg.x, y: fg.y - 1 }).map(x => x.type)).toEqual(['manMove']); // число: точка врага в тумане
    const g = screenOf(app, men(app).find(m => m.tribe === 1 && m.x >= 120)!); // число: видимый враг в стороне (x ≥ 120; этап 36: при входе их клетки (125…126, 200…202), где встать нельзя, — FUN_081cd500 переносит рядом)
    expect(rclick(app, { x: g.x, y: g.y - 1 }).map(x => x.type)).toEqual(['manAttack']);
  });

  it('левый щелчок: свой по телу и голове выделяется; враг в засаде поверх своего не перехватывает щелчок (FUN_081dd510 + видимость)', async () => {
    const app = await enter('hit-foe');
    const own = ownOf(app), foe = foeOf(app);
    for (const dy of [-15, -25]) { // число: тело, голова (выше клетки ног)
      click(app, { x: 700, y: 500 }); // число: пустое место — снять
      click(app, { ...screenOf(app, own), y: screenOf(app, own).y + dy });
      expect(app.shell.prov!.selectedMen).toEqual([own.index]);
    }
    // свой — на 2 ряда выше врага в том же столбце: у ног своего (−3) рамки обоих накрывают точку, враг — позже по обходу
    own.x = foe.x; own.y = foe.y - 2; // число: подмостки — свой вплотную над врагом
    click(app, { x: 700, y: 500 }); // число: снять
    const q = screenOf(app, own);
    click(app, { x: q.x, y: q.y - 3 }); // число: у ног своего
    expect(app.shell.prov!.selectedMen).toEqual([]); // видимый враг — под курсором он (последний по обходу), своего не выделить
    ambush(foe);
    click(app, { x: q.x, y: q.y - 3 });
    expect(app.shell.prov!.selectedMen).toEqual([own.index]); // враг в засаде не под курсором — выделен свой
  });

  it('радар (F3): видимый враг — точка есть; в тумане и в засаде — точки нет', async () => {
    const app = await enter('hit-foe');
    key(app, F3);
    expect(app.shell.prov!.viewId).toBe(2);
    const p = prov(app), grid = sceneMap(app.res, p).grid, pos = radarPos(grid);
    // точка человека на радаре — cRealRadarVO::vslot1: (x·4 − (y нечётн. ? 2 : 0))/3 + 2, 2y/3 + 2 (radar.ts)
    const dot = (m: Man) => ({ x: pos.x + 2 + Math.trunc((m.x * 4 - (m.y & 1 ? 2 : 0)) / 3), y: pos.y + 2 + Math.trunc((m.y * 2) / 3) }); // число: radar.ts MAN_*
    const drawn = (m: Man) => { // точка есть, если без человека пиксель другой
      const at = dot(m), i = at.y * app.frame.width + at.x;
      const a = app.render().px[i];
      const hp = m.cur[0]; m.cur[0] = 0; const b = app.render().px[i]; m.cur[0] = hp;
      return a !== b;
    };
    const foe = foeOf(app), fogFoe = men(app).find(m => m.tribe === 1 && m.x === FOG_AT.x && m.y === FOG_AT.y)!;
    expect(drawn(foe)).toBe(true);
    expect(drawn(fogFoe)).toBe(false);
    ambush(foe);
    expect(drawn(foe)).toBe(false);
  });

  it('патруль (mouseState 1, кнопка patrol): правый по верхней и нижней полосе — точки нет (FUN_081e0510 событие 2 case 1: FUN_081e76a0), в окне карты — есть', async () => {
    const app = await enter('hit-foe');
    if (!app.shell.prov!.panel) key(app, SPACE); // боковая панель (кнопка sp, пробел)
    const own = ownOf(app);
    click(app, { ...screenOf(app, own), y: screenOf(app, own).y - 15 }); app.tick(83_334); // число: тело своего — выделить; кадр — этап 50 (п. 12): выделение — трубой, показ (панель, указатель) — с кадра
    const btn = panelRegions(sidePanels(defaultParams()).men, app.panelCtx()!).find(g => g.id === 'man-patrol')!.rect;
    click(app, { x: btn.x + (btn.w >> 1), y: btn.y + (btn.h >> 1) });
    expect(app.shell.prov!.input?.mouse).toBe(1); // число: mouseState 1 — патруль
    expect(rclick(app, { x: 300, y: 10 })).toEqual([]); // число: верхняя полоса
    expect(rclick(app, { x: 300, y: 590 })).toEqual([]); // число: нижняя полоса
    expect(app.shell.prov!.input?.mouse).toBe(1); // режим не снят
    expect(rclick(app, { x: 300, y: 300 }).length).toBe(1); // число: поле — точка патруля
    expect(app.shell.prov!.input?.mouse).toBe(0); // LAB_081e107a: mouseState := 0
  });
});
