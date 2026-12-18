// Этап 76, замечание человека 45 — путь человека кодом страницы игры (AppSession, ввод — события мыши, все модули игры):
// состояние каталога built/pp76-* → .tsg → Load → слот 1 → Realm → правый щелчок по 25 → провинция → щелчок по пирамиде →
// «+» касты жреца в MIB (cVOBldMIB, первый слот: сообщение 0xc6 «+», 0xc7 «−») → жрец назначен, идёт и входит; «−» — выходит и
// снят. До правки этапа 76 «+» ничего не делал (жрец в модели порта не был работником). Браузер — tests/e2e/pyramid-priest-76-game.spec.ts.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { menOf, saveGame, type Building, type Man, type Province } from '../src/core/index.ts';
import { canCeremony } from '../src/magic/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { BLD_PANEL } from '../src/view/panels/province/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { PP76_SPHERES, PP76_STATES } from '../states/built/pyramid-76.ts';
import { restSide } from './lib/side-rest.ts';
import { selap } from './lib/economy.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25; // число: Halls of Freedom
const RIGHT = 2; // число: правая кнопка мыши
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, HOME_ON_REALM = { x: 421, y: 352 }; // число: меню Load, слот 1, 25 на Realm
const WALK = 360, FAR_WALK = 1080, OUT = 36; // число: кадров — 30 с (дойти), 90 с (до большой пирамиды), 3 с (выйти)
const MIB_ADD = 'mib-198', MIB_SUB = 'mib-199'; // число: cVOBldMIB, первый слот (жрец): 0xc6 «+», 0xc7 «−»
const PAUSE = { x: 277, y: 13 }, US_PER_MS = 1000; // число: кнопка Pause; мкс в мс
const KEY_ESC = 1, C_SLAVE = 25; // число: eKeyCode Escape; каста раба
const SCAN = 15, STEP = 8; // число: сетка поиска точки щелчка по пирамиде (15 × 15, шаг 8 пикселей)

function click(app: AppSession, p: Pt, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const region = (app: AppSession, id: string) => { restSide(app); return panelRegions(BLD_PANEL, app.panelCtx()!).find(r => r.id === id); };
const press = (app: AppSession, id: string) => { const r = region(app, id); expect(r, id).toBeDefined(); click(app, center(r!.rect)); app.tick(FRAME); };
const frames = (app: AppSession, n: number) => { for (let k = 0; k < n; k++) app.tick(FRAME); };
const unhandled = (app: AppSession) => app.log.filter(e => e.type === 'unhandled');
const pyramidOf = (p: Province): Building => p.buildings.find(b => b.pyramid)!;

const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());

/** Состояние каталога → Load → вход в 25 → выделена пирамида (камера — на неё, щелчок по клетке (x + 1, y + 1) её следа). */
async function open(state: string): Promise<AppSession> {
  const bytes = saveGame(await cat.find(e => e.id === `built/${state}`)!.load(src));
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  await app.importSave(bytes, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  click(app, HOME_ON_REALM, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
  const b = pyramidOf(prov(app));
  const c = app.shell.prov!;
  const world = { x: b.x * 96 + 48 - (b.y & 1 ? 48 : 0) + 96, y: (b.y + 1) * 30 + 30 }; // число: центр клетки (x + 1, y + 1) следа ближнего вида
  app.shell = { ...app.shell, prov: { ...c, view: { ...c.view, x: world.x - 200, y: world.y - 250 } } }; // число: камера — пирамида в окне карты (как прокрутка игрока)
  // щелчок по следу пирамиды: точка у (200, 250) кадра, первая из сетки, что выделяет её (форма следа у типов разная)
  for (let k = 0; k < SCAN * SCAN && app.shell.prov!.selectedBuilding !== b.index; k++)
    click(app, { x: 200 + ((k % SCAN) - (SCAN >> 1)) * STEP, y: 250 + (Math.trunc(k / SCAN) - (SCAN >> 1)) * STEP }); // число: точка кадра
  expect(app.shell.prov!.selectedBuilding).toBe(b.index);
  return app;
}

describe('этап 76: состояния каталога', () => {
  it('не меньше 10 состояний, все в каталоге', () => {
    expect(PP76_STATES.length).toBeGreaterThanOrEqual(10); // число: критерий 4
    for (const b of PP76_STATES) expect(BUILT_STATES).toContain(b);
  });
});

describe('замечание 45: «+» жреца в MIB пирамиды — вводом, как человек', () => {
  it('малая пирамида Солнца: «+» → назначен, за 30 с вошёл; «−» → вышел и снят', async () => {
    const app = await open('pp76-small-c');
    const b = pyramidOf(prov(app)), sun = PP76_SPHERES[2]!.priest;
    const priest = allMen(prov(app)).find(m => m.caste === sun)!;
    press(app, MIB_ADD);
    expect([b.assignedMen[sun], priest.workBuilding]).toEqual([1, b.index]);
    frames(app, WALK);
    expect(priest.building).toBe(b.index); // дошёл и вошёл (у пирамиды vslot11 = 1)
    press(app, MIB_SUB);
    frames(app, OUT);
    expect([priest.building, priest.workBuilding, b.assignedMen[sun]]).toEqual([0, 0, 0]);
    frames(app, WALK);
    expect(priest.building).toBe(0); // не вернулся
    expect(unhandled(app)).toEqual([]);
  }, 600_000);

  for (const sp of PP76_SPHERES) for (const big of [false, true]) {
    const id = `pp76-${big ? 'big' : 'small'}-${sp.letter}`;
    it(`${id}: «+» — жрец ${sp.title} назначен и вошёл`, async () => {
      const app = await open(id);
      const b = pyramidOf(prov(app)), priest = allMen(prov(app)).find(m => m.caste === sp.priest)!;
      press(app, MIB_ADD);
      frames(app, big ? FAR_WALK : WALK); // большая — дальше от центра 25 (у Души — вход на ~45 с)
      expect([b.assignedMen[sp.priest], priest.workBuilding, priest.building]).toEqual([1, b.index, b.index]);
    }, 600_000);
  }

  it('правый щелчок жрецом по пирамиде (приказ «в здание», труба 0x1a): назначен и вошёл', async () => {
    const app = await open('pp76-small-c');
    const b = pyramidOf(prov(app)), priest = allMen(prov(app)).find(m => m.caste === PP76_SPHERES[2]!.priest)!;
    app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: [priest.index], building: b.index });
    frames(app, WALK);
    expect([b.assignedMen[priest.caste], priest.workBuilding, priest.building]).toEqual([1, b.index, b.index]);
  }, 600_000);

  it('жрец чужой сферы: «+» касты пирамиды — некого (warning_noman2assign); приказ «в здание» — вошёл, но не назначен', async () => {
    const app = await open('pp76-small-c-foreign');
    const b = pyramidOf(prov(app)), moon = allMen(prov(app)).find(m => m.caste === PP76_SPHERES[3]!.priest)!;
    press(app, MIB_ADD);
    expect(b.assignedMen.reduce((a, x) => a + x, 0)).toBe(0);
    app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: [moon.index], building: b.index });
    frames(app, WALK);
    expect([moon.workBuilding, moon.building]).toEqual([0, b.index]); // vslot11 = 1 пускает всех; AssignMan — только раб и жрец сферы
  }, 600_000);

  it('большая пирамида Солнца: «+» жреца с опытом 1000 → вошёл → Ceremony доступна и проходит (−200 драгоценностей, верховный)', async () => {
    const app = await open('pp76-big-c-ceremony');
    const b = pyramidOf(prov(app)), priest = allMen(prov(app)).find(m => m.caste === PP76_SPHERES[2]!.priest)!;
    const s = app.game!.state, jewels = s.save.game.tribes[0].jewel;
    expect(canCeremony(s, prov(app), b, selap())).toBeNull(); // никого внутри
    press(app, MIB_ADD);
    frames(app, FAR_WALK);
    expect(priest.building).toBe(b.index);
    expect(canCeremony(s, prov(app), b, selap())).toBe(priest);
    press(app, 'bld-ceremony');
    expect([priest.isHighPriest, s.save.game.tribes[0].jewel]).toEqual([1, jewels - selap().EGY_DB_FOPAP_ARA]);
  }, 600_000);

  it('выпуск жреца: через сутки Realm раб в малой пирамиде становится жрецом Солнца, назначенным ей', async () => {
    const app = await open('pp76-small-c-educate');
    const b = pyramidOf(prov(app)), sun = PP76_SPHERES[2]!.priest;
    expect([b.assignedMen[C_SLAVE], b.school!.educateCount]).toEqual([1, 1]);
    app.input({ kind: 'key', code: KEY_ESC, qualifier: 0 }); await app.settled(); app.tick(0); // в Realm: сутки идут там
    expect(app.shell.screen).toBe('realm');
    click(app, PAUSE);
    for (let d = 0; d < 5 && !b.assignedMen[sun]; d++) app.tick(app.game!.state.save.game.realm.msPerDay * US_PER_MS); // число: суток с запасом
    click(app, PAUSE);
    const priest = allMen(prov(app)).find(m => m.caste === sun)!;
    expect([b.assignedMen[sun], priest?.workBuilding]).toEqual([1, b.index]);
  }, 600_000);
});
