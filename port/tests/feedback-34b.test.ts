// Этап 34, замечания человека 3 и 7 (stages/34-feedback-4/out/feedback.md, разделы «Строка 3», «Строка 7»). Тем же кодом
// страницы игры (AppSession, ввод — события мыши и клавиш), как играет человек:
//   строка 3 — наместник выходит из дворца: Palace_BuyGovernor 0x828f7a0 создаёт его в дворце и даёт приказ «выйти»
//     (FUN_080a8b60: userCmd 5) — в открытой провинции он на месте выхода дворца (FUN_081b4360), +0xfc = 3 ✅ b34-gov эталона;
//     до правки порт оставлял его в дворце навсегда (не виден, в панели дворца — наместник);
//   строка 7 — выход из провинции доигрывает приказы (cMan::ChangeToEmuMode 0x80965a0): идущие в палатку входят в неё —
//     в отряде все ✅ b34-camp (24); идущие в клетку — в клетке цели ✅ b34-march-esc.
// Записи эталона — work/0-oracle/runs/b34-* (сценарии stages/34-feedback-4/src/oracle/, манифест —
// stages/34-feedback-4/out/manifest-oracle-b.sha256); нет записи — сверка с ней пропускается.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { TENT } from '../src/app/panels.ts';
import { BUILDING_TYPES, menOf, readSave, type Man, type Province, type SaveData } from '../src/core/index.ts';
import { leaveCell, leavePositions } from '../src/economy/place.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { CAMP_CELL, campFighters, FB34B_STATES } from '../states/built/feedback-34b.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const KEY_L = 0x17, KEY_ESC = 1, KEY_ENTER = 0x48; // число: eKeyCode l, Escape, Return (KeyTableConvert)
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25; // число: Halls of Freedom
const GOVERNOR = 7, PALACE = BUILDING_TYPES.indexOf('Bossbld'); // число: каста cMan_Governor
const PALACE_AT = { x: 320, y: 282 }; // число: дворец новой партии на экране (economy-panels-game.spec.ts)
const GOVERNOR_BUY = { x: 640 + 0x12 + 50, y: 30 + 0x1ab + 10 }; // число: кнопка Governor панели дворца (palace.ts (0x12, 0x1ab))
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
function drag(app: AppSession, a: Pt, b: Pt) {
  app.input({ kind: 'move', ...a }); app.tick(0);
  app.input({ kind: 'down', ...a, button: 0 }); app.tick(0);
  app.input({ kind: 'move', ...b }); app.tick(0);
  app.input({ kind: 'up', ...b, button: 0 }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };
async function inProvince(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  key(app, KEY_ENTER); // Ok заставки
  await app.settled(); app.tick(0);
  return app;
}
async function escape(app: AppSession) { key(app, KEY_ESC); await app.settled(); app.tick(0); expect(app.shell.screen).toBe('realm'); }
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const governors = (p: Province) => allMen(p).filter(m => m.casteField === GOVERNOR);
/** Адрес лаборатории строки 7 от built/fb34-camp: вход в 25, лагерь, 24 бойца в лагерь (хэндл 629 — первый свободный), выход. */
const campAddress = (men: number[]) => `view=play&state=built/fb34-camp&modules=${PLAY_MODULES}&cmd=enterProvince:province=25` +
  `&cmd=1@build:tribe=0,province=25,building=${TENT},x=${CAMP_CELL.x},y=${CAMP_CELL.y}` +
  `&cmd=2@manToBuilding:tribe=0,province=25,men=${men.join('.')}.,building=629&cmd=7@leaveProvince&t=8`; // число: хэндл 629 (camp.test.ts)
const unitSizes = (s: SaveData) => s.game.realm.realmUnits.items.map(u => menOf(u.men).length);
/** Запись эталона: сохранение прогона work/0-oracle/runs/<id>/save/save00.tsg; нет — null. */
function oracleSave(id: string): SaveData | null {
  const f = join(workDir(), '0-oracle/runs', id, 'save/save00.tsg');
  return existsSync(f) ? readSave(new Uint8Array(readFileSync(f))) : null;
}
/** Клетки выхода дворца (FUN_081b4360: места типа, cBuilding::GetLeavingPos). */
const palaceExits = (p: Province) => { const b = p.buildings.find(x => x.type === PALACE)!; return leavePositions(PALACE).map(l => leaveCell(b.x, b.y, l)); };

describe('строка 3: наместник выходит из дворца (Palace_BuyGovernor → userCmd 5)', () => {
  it('дворец → Governor: наместник сразу вне дворца, на месте выхода дворца, +0xfc = 3; в дворце никого; казна −150', async () => {
    const app = await inProvince();
    const p = prov(app), palace = p.buildings.find(b => b.type === PALACE)!;
    for (const [dx, dy] of [[0, 0], [12, -8], [-12, -8], [0, -16]]) { // число: точки на картинке дворца
      click(app, { x: PALACE_AT.x + dx, y: PALACE_AT.y + dy });
      if (app.shell.prov?.selectedBuilding === palace.index) break;
    }
    expect(app.shell.prov?.selectedBuilding).toBe(palace.index);
    for (let k = 0; k < 20; k++) app.tick(FRAME); // число: панель доехала (12 кадров)
    const jewel0 = app.game!.state.save.game.tribes[0].jewel;
    click(app, GOVERNOR_BUY);
    app.tick(FRAME);
    expect(app.game!.state.save.game.tribes[0].jewel).toBe(jewel0 - 150); // число: EGY_DB_GOVERNOR_ARA (selap) ✅ эталон 450 → 300
    const g = governors(p);
    expect(g.length).toBe(1);
    expect(g[0]).toMatchObject({ building: 0, voidPosReason: 3, unk100: 0 }); // до правки: building = дворец, x = y = 0xffff
    expect(palaceExits(p)).toContainEqual({ x: g[0].x, y: g[0].y });
    expect(palace.workers).not.toContain(g[0].index);
    // на экране (ближний вид): человек на карте — в отрисовке провинции
    for (let k = 0; k < 10; k++) app.tick(FRAME);
    expect(governors(p)[0]).toMatchObject({ building: 0, x: g[0].x, y: g[0].y }); // стоит (работы у наместника нет)
    await escape(app);
    expect(governors(prov(app))[0]).toMatchObject({ building: 0, voidPosReason: 3 });
  }, 120_000);

  it('✅ эталон b34-gov / _setup/chain/3: после покупки и выхода наместник вне дворца, на месте выхода, +0xfc = 3, +0x100 = 0', () => {
    for (const f of [join(workDir(), '0-oracle/runs/b34-gov/save/save00.tsg'), join(workDir(), '7-economy/scenarios/_setup/chain/3.tsg')]) {
      if (!existsSync(f)) continue;
      const p = readSave(new Uint8Array(readFileSync(f))).game.realm.provinces.items[HOME];
      const g = governors(p);
      expect(g.length).toBe(1);
      expect(g[0]).toMatchObject({ building: 0, voidPosReason: 3, unk100: 0 });
      expect(palaceExits(p)).toContainEqual({ x: g[0].x, y: g[0].y }); // место — одно из мест выхода (порядок — ГСЧ входа)
    }
  });
});

const CAMP_AT = { x: 250, y: 450 }, CAMP_CLICK = { x: 240, y: 440 }; // число: play_oracle.py этапа 13 (как camp-game.spec.ts)
const WARRIORS = [{ x: 160, y: 180 }, { x: 300, y: 365 }] as const; // число: рамка вокруг войска (WARRIORS_RECT)

async function campOrdered(): Promise<AppSession> {
  const app = await inProvince();
  key(app, KEY_L);
  click(app, CAMP_AT);
  app.tick(100_000);
  await app.settled(); app.tick(0); // картинка палатки (попадание правого клика — по её пикселям)
  drag(app, WARRIORS[0], WARRIORS[1]);
  expect(app.shell.prov!.selectedMen.length).toBe(24); // число: 24 воина (c0 эталона)
  click(app, CAMP_CLICK, 2);
  return app;
}

describe('строка 7: выход из провинции доигрывает приказы (cMan::ChangeToEmuMode)', () => {
  it('правый клик по палатке и через 5 кадров Escape (никто не дошёл): в отряде Realm все 24 ✅ b34-camp', async () => {
    const app = await campOrdered();
    for (let k = 0; k < 5; k++) app.tick(FRAME); // число: ≈ 0,4 с — как у эталона b34-camp
    const tent = prov(app).buildings.find(b => b.type === TENT)!;
    expect(tent.menInside).toBeLessThan(24); // число: ещё не вошли (до правки в отряд попадали только они)
    await escape(app);
    expect(unitSizes(app.game!.state.save)).toEqual([24]); // число: до правки — [tent.menInside] или []
    const o = oracleSave('b34-camp');
    if (o) expect(unitSizes(o)).toEqual([24]); // число: эталон — 24
  }, 120_000);

  it('идущие в клетку (mode 0): в сохранении — в клетке цели, +0xfc = 3 ✅ b34-march-esc (перенесённые — в клетках эталона, 30 из 41)', async () => {
    const app = await inProvince();
    drag(app, { x: 25, y: 185 }, { x: 310, y: 375 }); // число: рамка march.txt эталона
    const sel = [...app.shell.prov!.selectedMen];
    expect(sel.length).toBeGreaterThan(0);
    click(app, { x: 450, y: 470 }, 2); // число: rclick march.txt
    for (let k = 0; k < 6; k++) app.tick(FRAME); // число: ≈ 0,5 с
    const live = new Map(allMen(prov(app)).filter(m => sel.includes(m.index)).map(m => [m.index, { mode: m.combat!.rt.mode, status: m.combat!.rt.status, x: m.combat!.mv.destX, y: m.combat!.mv.destY }]));
    await escape(app);
    const port = allMen(prov(app)).filter(m => sel.includes(m.index));
    const walking = port.filter(m => live.get(m.index)!.mode === 0 && live.get(m.index)!.status < 2); // число: mode 0 «идти», status 0/1
    expect(walking.length).toBeGreaterThan(0);
    const moved = walking.filter(m => m.x === live.get(m.index)!.x && m.y === live.get(m.index)!.y);
    expect(moved.length).toBeGreaterThan(0);
    for (const m of moved) expect(m.voidPosReason).toBe(3); // число: +0xfc = 3
    const o = oracleSave('b34-march-esc');
    if (!o) return;
    const om = new Map(allMen(o.game.realm.provinces.items[HOME]).map(m => [m.index, m]));
    const at = (m: Man) => [m.index, m.x, m.y, m.unkF8 & 0xf]; // число: подклетка — младшие 4 бита +0xf8
    // ✅ перенесённые портом (путь TD к цели есть) — в той же клетке и подклетке, что у эталона (30 из 41). Остальные 11 у порта
    // стоят: их клетка цели непроходима — у эталона цель у них другая: клетка щелчка (125, 241) — FUN_081c0fb0 при
    // непроходимой клетке смещения даёт смещение 0; у порта этой проверки нет (app/combat-orders.ts ❓, вне строки 7)
    expect(moved.map(at)).toEqual(moved.map(m => at(om.get(m.index)!)));
    expect(moved.length).toBe(30); // число: из 41 выделенных
    const CLICK_CELL = [125, 241]; // число: клетка людей под (450, 470) у эталона
    for (const m of port.filter(x => !moved.includes(x))) expect([om.get(m.index)!.x, om.get(m.index)!.y]).toEqual(CLICK_CELL);
  }, 120_000);
});

describe('состояния воспроизведения (каталог, лаборатория)', () => {
  const src: StateSource = {
    files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
  };
  const cat = buildCatalog(readOracleDescs());
  it('в каталоге', () => { for (const b of FB34B_STATES) expect(BUILT_STATES).toContain(b); });
  it('fb34-camp + адрес лаборатории (вход, лагерь, в лагерь, через 5 тактов выход): в отряде Realm все 24 ✅ b34-camp', async () => {
    const s0 = await cat.find(e => e.id === 'built/fb34-camp')!.load(src);
    const men = campFighters(s0);
    expect(men.length).toBe(24); // число: войско c0
    const addr = campAddress(men);
    const s = await openSession(cat, src, parseAddress(addr));
    expect(s.state.screen.kind).toBe('realm');
    expect(unitSizes(s.state.save)).toEqual([24]); // число: до правки — успевшие войти за 5 тактов (0)
    process.stderr.write(`\nадрес строки 7: ${addr}\n`);
  }, 120_000);
  it.each(FB34B_STATES.map(b => b.id))('view=play&state=built/%s открывается (модули игры), кадр не пуст', async id => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 120_000);
});
