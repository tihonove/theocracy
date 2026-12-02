// Этап 39, реализатор А, строка 10 (stages/39-province-enter/out/feedback-a.md): «строители и носильщики после стройки —
// 20 из 20 у школы (у порта 10 в складе)». Тем же вводом, что tests/feedback-37.test.ts (сценарий эталона e37-school), но
// столько кадров провинции, сколько прошло у эталона за «30 с»: своя запись work/39-province-enter/a/school (rndshim +
// трасса): от «+» ×20 до Escape — 909 кадров трассы (≈ 30 кадров/с в прогоне эталона) + кадры щелчков; перед Escape у эталона
// 10 рабов в школе и 10 носильщиков со стадией 1 (несут материал обратно) → при выходе (ChangeToEmuMode, mode 1 status 2) все
// входят в школу. Порт с 360 кадрами (12 кадров/с × 30 с) — носильщики ещё шли к складу (стадия 0) и при выходе входили в
// склад: «10 в складе» — не ошибка правил, а другое число кадров. Нет записи — сверка с ней пропускается.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { mibDismissMan } from '../src/app/economy-panels.ts';
import { BUILDING_TYPES, menOf, readSave, saveGame, type Building, type Man, type Province, type SaveData } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { BLD_PANEL, BLDSEL_PANEL, BUILD_PANEL } from '../src/view/panels/province/index.ts';
import { workDir } from './lib/data.ts';
import { restSide } from './lib/side-rest.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB37_BUILDERS, FB37_SCHOOL, FB37_STATES, FB37_STUDENTS } from '../states/built/feedback-37.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25; // число: Halls of Freedom
const SLAVE = 25; // число: каста раба
const VOID = 0xffff; // число: места нет
const RIGHT = 2; // число: правая кнопка мыши
const KEY_ENTER = 0x48, KEY_ESC = 1; // число: eKeyCode Return, Escape
// точки ввода — те же, что у эталона (stages/37-feedback-7/src/oracle/school.txt)
const BUILD_BTN = { x: 371, y: 13 }, PLACE = { x: 240, y: 470 }, SITE = { x: 291, y: 422 }; // число: экран 800 × 600
const PAUSE = { x: 277, y: 13 }, HOME_ON_REALM = { x: 421, y: 352 }; // число: кнопка Pause, 25 на карте Realm
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: меню Load и слот 1 (0-oracle load.txt)
const ORACLE_WALK = 909; // число: кадров трассы a/school от конца щелчков «+» до Escape (meta.frames1 − 4)
const CLICK_FRAMES = 200; // число: ≈ кадров за 20 щелчков «+» с паузами 0,3 с у эталона (≈ 30 кадров/с × 6,5 с) ❓
const MAX_DAYS = 1000; // число: предел суток до готовности
const US_PER_MS = 1000; // число: мкс в мс
const MIB_ADD = 'mib-202', MIB_SUB = 'mib-203'; // число: cVOBldMIB, третий слот (раб): 0xc6 + 2·2 «+», 0xc7 + 2·2 «−»

function click(app: AppSession, p: Pt, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const schoolOf = (p: Province): Building => p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('School1'))!;
const region = (app: AppSession, panel: typeof BLD_PANEL, id: string) => { restSide(app); return panelRegions(panel, app.panelCtx()!).find(r => r.id === id); };
const press = (app: AppSession, id: string) => { const r = region(app, BLD_PANEL, id); expect(r, id).toBeDefined(); click(app, center(r!.rect)); };
const frames = (app: AppSession, n: number) => { for (let k = 0; k < n; k++) app.tick(FRAME); };
/** Внутри школы и назначено рабов. */
const school = (app: AppSession) => { const b = schoolOf(prov(app)); return { inside: b.workers.length, assigned: b.assignedMen[SLAVE] }; };
const unhandled = (app: AppSession) => app.log.filter(e => e.type === 'unhandled');

function oracleSave(name: 'save00' | 'save01'): SaveData | null {
  const f = join(workDir(), '0-oracle/runs/e37-school/save', `${name}.tsg`);
  return existsSync(f) ? readSave(new Uint8Array(readFileSync(f))) : null;
}

/** Новая партия, Ok заставки — провинция 25. */
async function newGame(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  key(app, KEY_ENTER);
  await app.settled(); app.tick(0);
  return app;
}
/** Время Realm до готовности школы: Pause (пуск), сутки, Pause. */
function untilBuilt(app: AppSession) {
  click(app, PAUSE);
  for (let d = 0; d < MAX_DAYS && schoolOf(prov(app)).underConstruction; d++) app.tick(app.game!.state.save.game.realm.msPerDay * US_PER_MS);
  click(app, PAUSE);
  expect(schoolOf(prov(app)).underConstruction).toBe(0);
}
async function enter(app: AppSession) {
  click(app, HOME_ON_REALM, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
}


function aSchool(f: string): SaveData | null {
  const p = join(workDir(), '39-province-enter/a/school', f);
  return existsSync(p) ? readSave(new Uint8Array(readFileSync(p))) : null;
}

describe('строка 10: строители и носильщики после стройки — 20 из 20 у школы ✅ e37-school, a/school', () => {
  it.each([
    ['кадров как у эталона (909 + щелчки)', ORACLE_WALK + CLICK_FRAMES, 20],
    ['360 кадров (12 кадров/с × 30 с) — носильщики при выходе ещё шли к складу', 360, 10],
  ] as const)('вводом, как эталон: School1, «+» ×20, %s → Realm → готово → вход', async (_n, walk, atSchool) => {
    const app = await newGame();
    click(app, BUILD_BTN);
    click(app, center(region(app, BUILD_PANEL, 'build-19')!.rect)); // Small School
    click(app, center(region(app, BLDSEL_PANEL, 'bldsel-19')!.rect));
    app.input({ kind: 'move', ...PLACE }); app.tick(0);
    click(app, PLACE); app.game!.runner.stepBy(0);
    const b = schoolOf(prov(app));
    click(app, SITE);
    for (let k = 0; k < FB37_BUILDERS; k++) { press(app, MIB_ADD); app.tick(FRAME); } // этап 50 (п. 12): «+» — трубой, исполняется в начале кадра; два «+» без кадра — один назначенный (✅ pipe12 A)
    app.game!.runner.stepBy(0);
    const builders = allMen(prov(app)).filter(m => m.workBuilding === b.index).map(m => m.index);
    expect(builders.length).toBe(FB37_BUILDERS);
    frames(app, walk);
    key(app, KEY_ESC); await app.settled(); app.tick(0);
    const inSchool = allMen(prov(app)).filter(m => builders.includes(m.index) && m.building === b.index).length;
    expect(inSchool).toBe(atSchool); // ✅ трасса a/school, кадр 1498: 10 внутри + 10 носильщиков стадии 1 → при выходе все в школе
    if (atSchool !== FB37_BUILDERS) return;
    untilBuilt(app);
    await enter(app);
    key(app, KEY_ESC); await app.settled(); app.tick(0); // выход — как эталон (save00 / after.tsg после входа и выхода)
    const p = prov(app), mine = allMen(p).filter(m => builders.includes(m.index));
    expect(mine.every(m => m.building === 0 && m.x !== VOID && !m.workBuilding)).toBe(true);
    const cell = (m: Man) => `${m.x},${m.y},${m.unkF8 & 0xf}`; // число: подклетка — младшие 4 бита +0xf8
    for (const o of [oracleSave('save00'), aSchool('after.tsg')]) {
      if (!o) continue;
      const om = new Map(allMen(o.game.realm.provinces.items[HOME]).map(m => [m.index, m]));
      const near = mine.filter(m => om.get(m.index) && cell(m) === cell(om.get(m.index)!)).length;
      process.stderr.write(`\nстрока 10: у школы ${mine.length}; клетки как у эталона: ${near} из ${mine.length}\n`);
      expect(near).toBe(FB37_BUILDERS); // число: 20 из 20 (tests/feedback-37.test.ts с 360 кадрами — 10)
    }
  }, 900_000);
});
