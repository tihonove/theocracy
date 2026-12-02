// Этап 50, реализатор Т, п. 12 (stages/50-province-enter-2/out/feedback-12.md): «труба» DAT_08645360 для кнопок панелей и
// клавиш — исполнение в начале следующего кадра провинции, Escape трубу не чистит (app/pipe.ts, app/session.ts).
// Запись эталона pipe12 (src/oracle50.py): Load save00 e37-school → вход в 25 → школа 629 →
//   A) «+» раба дважды без кадра между → назначен только 794 (кадр 127: mode 1 status 3, цель 629);
//   B) «+» и Escape одной пачкой → в Realm и exit.tsg назначен только 794; повторный вход — первый кадр (180): 834 назначен,
//      mode 1 status 3, цель 629; кадр 181 — status 2.
// Сверка покадрово: люди 794, 834 (клетка, постройка, mode, status, место работы) и слоты школы — по трассам trace.jsonl
// (кадры 1…179) и trace2.jsonl (180…236). Нет записи — сценарий пропускается.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { menOf, readSave, type Command, type Man, type Province } from '../src/core/index.ts';
import { piped, pipeOnEnter } from '../src/app/pipe.ts';
import { liveOf } from '../src/combat/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { BLD_PANEL } from '../src/view/panels/province/index.ts';
import { workDir } from './lib/data.ts';
import { restSide } from './lib/side-rest.ts';

const files = diskFiles();
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25, SCHOOL = 629; // число: Halls of Freedom, школа записи
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, HOME_ON_REALM = { x: 421, y: 352 }, SITE = { x: 291, y: 422 }; // число: экранные точки plus3.py (как feedback-50-n16)
const MIB_ADD = 'mib-202'; // число: «+» строки раба cVOBldMIB (0xc6 + 2·2)
const KEY_ESC = 1; // число: eKeyCode Escape
const REC = join(workDir(), '50-province-enter-2/pipe12');
const WATCH = ['794', '834']; // число: первый и второй свободные рабы (pipe12)
const F_A = 127, F_ESC = 179; // число: кадр трассы, в котором исполнены «+» случая A; последний кадр до Escape случая B
type TMan = { x: number; y: number; building: number; mode: number; status: number; work: number };
type Row = { f: number; men: Record<string, TMan>; bslots: Record<string, { slots: number[] }> };

function click(app: AppSession, p: { x: number; y: number }, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const trim = (a: readonly number[]) => { const b = [...a]; while (b.length && b[b.length - 1] === 0) b.pop(); return b; };
const rows = (f: string): Row[] => readFileSync(join(REC, f), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row).filter(r => r.men);
const workersOf = (p: Province) => allMen(p).filter(m => m.workBuilding === SCHOOL).map(m => m.index).sort((a, b) => a - b);

async function start(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  await app.importSave(new Uint8Array(readFileSync(join(REC, 'start.tsg'))), 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
  click(app, SITE);
  expect(app.shell.prov!.selectedBuilding).toBe(SCHOOL);
  return app;
}
const plusAt = (app: AppSession) => { restSide(app); return center(panelRegions(BLD_PANEL, app.panelCtx()!).find(r => r.id === MIB_ADD)!.rect); };
/** Расхождения людей WATCH и слотов школы с кадром трассы. */
function diff(app: AppSession, o: Row, noSlots = false): string[] {
  const bad: string[] = [];
  const school = prov(app).buildings.find(b => b.index === SCHOOL)!;
  const os = trim(o.bslots[SCHOOL].slots);
  if (!noSlots && JSON.stringify(school.workers) !== JSON.stringify(os)) bad.push(`${o.f} слоты ${JSON.stringify(school.workers)}≠${JSON.stringify(os)}`);
  const men = new Map(allMen(prov(app)).map(m => [String(m.index), m]));
  for (const k of WATCH) {
    const m = men.get(k)!, t = o.men[k], rt = liveOf(m).rt;
    const xy = (b: number, x: number, y: number) => (b ? [] : [x, y]); // в постройке клетки нет (у порта 0xffff, в трассе −1)
    const a = [...xy(m.building, m.x, m.y), m.building, rt.mode, rt.status, m.workBuilding], b = [...xy(t.building, t.x, t.y), t.building, t.mode, t.status, t.work];
    if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${o.f} ${k} ${JSON.stringify(a)}≠${JSON.stringify(b)}`);
  }
  return bad;
}

describe('п. 12: «труба» для кнопок панелей — «+» и Escape в одном кадре (✅ pipe12)', () => {
  it.skipIf(!existsSync(join(REC, 'trace2.jsonl')))('A: «+» дважды без кадра — назначен один (794); B: «+» и Escape — 834 назначен в первом кадре повторного входа; кадры 1…236 = трассам', async () => {
    const t1 = rows('trace.jsonl'), t2 = rows('trace2.jsonl');
    // кадры записи: A — первый кадр, где назначен 794; Escape B — последний кадр первой трассы
    expect(t1.find(r => r.men['794'].work === SCHOOL)!.f).toBe(F_A);
    expect(t1[t1.length - 1].f).toBe(F_ESC);
    expect(t1.every(r => r.men['834'].work === 0)).toBe(true); // до выхода 834 не назначен
    expect(t2[0].f).toBe(F_ESC + 1); // первый кадр повторного входа
    const app = await start();
    const by1 = new Map(t1.map(r => [r.f, r]));
    const bad: string[] = [];
    for (let f = 1; f <= F_ESC; f++) {
      if (f === F_A) { // A: «+» дважды без кадра провинции между щелчками (такты tick(0) — не кадр)
        const p = plusAt(app);
        click(app, p); click(app, p);
        expect(workersOf(prov(app))).toEqual([]); // до кадра — ничего (команды ждут в трубе)
      }
      if (f > 1) app.tick(FRAME);
      const o = by1.get(f);
      // кадр 179 трассы снят во время выхода (ChangeToEmuMode: 794 уже в слоте школы, но ещё снаружи) — его слоты сверяем
      // с exit.tsg ниже
      if (o) bad.push(...diff(app, o, f === F_ESC));
    }
    expect(workersOf(prov(app))).toEqual([794]); // число: случай A — один назначенный
    // B: «+» и Escape одной пачкой — без такта между событиями
    const p = plusAt(app);
    app.input({ kind: 'move', ...p }); app.tick(0);
    app.input({ kind: 'down', ...p, button: 0 });
    app.input({ kind: 'up', ...p, button: 0 });
    app.input({ kind: 'key', code: KEY_ESC, qualifier: 0 });
    app.tick(0); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    expect(workersOf(prov(app))).toEqual([794]); // число: в Realm — только 794 (как meta B.workRealm)
    const ex = readSave(new Uint8Array(readFileSync(join(REC, 'exit.tsg')))).game.realm.provinces.items[HOME];
    expect(workersOf(prov(app))).toEqual(workersOf(ex)); // exit.tsg
    const exSchool = ex.buildings.find(b => b.index === SCHOOL)!, school = prov(app).buildings.find(b => b.index === SCHOOL)!;
    expect(school.workers.filter(x => x)).toEqual(exSchool.workers.filter(x => x));
    // повторный вход: первый кадр — остаток трубы исполнен (834 — mode 1 status 3, цель 629)
    click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
    expect(app.shell.province).toBe(HOME);
    for (const o of t2) {
      app.tick(FRAME);
      bad.push(...diff(app, o));
    }
    expect(bad).toEqual([]); // до правки: 834 назначен до выхода (кнопка — ядру сразу), в Realm [794, 834]
    expect(workersOf(prov(app))).toEqual([794, 834]); // число: meta B.workAfter
  }, 600_000);
});

/** Загрузка pipe12, школа выбрана; «+» и Escape одной пачкой — в Realm, остаток в трубе. */
async function plusEscape(): Promise<AppSession> {
  const app = await start();
  for (let k = 0; k < 3; k++) app.tick(FRAME); // число: кадры до щелчка (боковая панель)
  const p = plusAt(app);
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 });
  app.input({ kind: 'up', ...p, button: 0 });
  app.input({ kind: 'key', code: KEY_ESC, qualifier: 0 });
  app.tick(FRAME); // такт с кадром сразу после Escape (выход ещё в очереди): труба не разбирается — Escape обрывает цикл до Do
  await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  expect(workersOf(prov(app))).toEqual([]);
  return app;
}
/** Команды, ушедшие ядру (перехват runner.send). */
function spy(app: AppSession): string[] {
  const r = app.game!.runner, send = r.send.bind(r), sent: string[] = [];
  r.send = (c: Command) => { sent.push(c.type); send(c); };
  return sent;
}

describe('п. 12: остаток трубы — где исполняется, где отброшен', () => {
  it.skipIf(!existsSync(join(REC, 'start.tsg')))('«+» до кадра — в трубе; Escape и такт с кадром до выхода — не исполнен; повторный вход — исполнен в первом кадре', async () => {
    const app = await plusEscape();
    click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
    expect(workersOf(prov(app))).toEqual([]); // вход (stepBy(0)) — ещё без кадра
    app.tick(FRAME);
    expect(workersOf(prov(app))).toEqual([794]); // число: первый кадр входа — «+» исполнен
  }, 300_000);
  it.skipIf(!existsSync(join(REC, 'start.tsg')))('в Realm команда — мимо трубы, ядру сразу (труба — только у экрана провинции)', async () => {
    const app = await plusEscape();
    const sent = spy(app);
    (app as unknown as { act(a: { type: 'command'; command: Command }): void }).act({ type: 'command', command: { type: 'menOrder', tribe: 0, province: HOME, men: [], order: 'stop', code: 0x14 } as unknown as Command }); // число: труба 0x14 (Stop)
    expect(sent).toEqual(['menOrder']);
  }, 300_000);
  it.skipIf(!existsSync(join(REC, 'start.tsg')))('загрузка партии — остаток трубы прошлой партии отброшен ❓', async () => {
    const app = await plusEscape();
    click(app, center(app.lay.realm.find(b => b.id === 'exit')!.rect)); app.tick(0); // Exit → окно подтверждения
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); await app.settled(); app.tick(0); // число: Return — Yes
    expect(app.shell.screen).toBe('menu');
    click(app, LOAD); await app.settled(); app.tick(0);
    click(app, SLOT1); await app.settled(); app.tick(0);
    click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
    const sent = spy(app);
    for (let k = 0; k < 3; k++) app.tick(FRAME); // число: кадры
    expect(sent).not.toContain('assignWorkers');
    expect(workersOf(prov(app))).toEqual([]);
  }, 300_000);
  it.skipIf(!existsSync(join(REC, 'start.tsg')))('новая партия Prophecy — остаток отброшен ❓', async () => {
    const app = await plusEscape();
    click(app, center(app.lay.realm.find(b => b.id === 'exit')!.rect)); app.tick(0); // Exit → окно подтверждения
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); await app.settled(); app.tick(0); // число: Return — Yes
    const r = app.lay.menu.buttons.find(b => b.id === 'single')!.rect;
    click(app, center(r));
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // число: Enter — Ok заставки, вход в 25
    await app.settled(); app.tick(0);
    expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
    const sent = spy(app);
    for (let k = 0; k < 3; k++) app.tick(FRAME); // число: кадры
    expect(sent).not.toContain('assignWorkers');
  }, 300_000);
  it.skipIf(!existsSync(join(REC, 'start.tsg')))('«+» ждёт кадра: такты без кадра — ядро команды не получило, такт с кадром — получило до кадра (один раз)', async () => {
    const app = await start();
    for (let k = 0; k < 3; k++) app.tick(FRAME); // число: кадры
    const sent = spy(app);
    click(app, plusAt(app));
    app.tick(0); app.tick(0);
    expect(sent).toEqual([]);
    expect(workersOf(prov(app))).toEqual([]);
    app.tick(FRAME);
    expect(sent.filter(t => t === 'assignWorkers')).toEqual(['assignWorkers']);
    expect(workersOf(prov(app))).toEqual([794]); // число: исполнен в этом кадре
    app.tick(FRAME); app.tick(FRAME);
    expect(sent.filter(t => t === 'assignWorkers')).toEqual(['assignWorkers']); // не повторяется
  }, 300_000);
});

describe('п. 12: повтор зажатой «+» (0x40 после разбора трубы) — исполняется в следующем кадре', () => {
  it.skipIf(!existsSync(join(REC, 'start.tsg')))('каждая команда повтора, выданная в кадре N, уходит ядру в кадре N + 1', async () => {
    const app = await start();
    for (let k = 0; k < 3; k++) app.tick(FRAME); // число: кадры
    const sent = spy(app);
    const p = plusAt(app);
    app.input({ kind: 'move', ...p }); app.tick(0);
    app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
    const issued: number[] = [], got: number[] = [];
    const issuedNow = () => app.log.filter(a => (a as { type: string }).type === 'command' && (a as { command: Command }).command.type === 'assignMen').length;
    for (let k = 0; k < 12; k++) { // число: кадров удержания (повтор — с 5-го, cVOAButton (5, 750, 40, 3000))
      app.tick(FRAME);
      issued.push(issuedNow()); got.push(sent.filter(t => t === 'assignWorkers').length);
    }
    expect(issued[issued.length - 1]).toBeGreaterThan(2); // число: нажатие + повторы
    for (let k = 1; k < issued.length; k++) expect([k, got[k]]).toEqual([k, issued[k - 1]]); // отстаёт ровно на кадр
  }, 300_000);
});

describe('п. 12: что идёт трубой (app/pipe.ts) 📖', () => {
  const c = (type: string) => ({ type }) as unknown as Command;
  it('писатели трубы — кнопки панелей, клавиши, окно построений; мимо — постановка, снос, окна, радио строя', () => {
    for (const t of ['assignMen', 'leaveBuilding', 'manLeave', 'menOrder', 'menGroup', 'formation', 'cast', 'leaveSquad', 'teamAdd', 'teamPlace', 'teamLayout', 'teamCopy', 'teamAssemble', 'manSetStore', 'menKill'])
      expect([t, piped(c(t), false)]).toEqual([t, true]);
    for (const t of ['build', 'demolish', 'manSelect', 'teamSetGrid', 'teamGridCustom', 'openProvinceInfo', 'closeProvinceInfo', 'setGovernor', 'jobSlider', 'jobLock', 'trashResource', 'setStoreLimit', 'train', 'setEducation', 'educationCount', 'ceremony', 'sacrifice', 'buyGovernor', 'provinceEscape', 'provinceEmulate', 'dropItem'])
      expect([t, piped(c(t), false)]).toEqual([t, false]);
    expect(piped(c('manMove'), true)).toBe(true); // правая кнопка — по пометке оболочки
    expect(piped(c('manMove'), false)).toBe(false);
  });
  it('вход: приказы выделенным — впустую (выделение пусто), с номером человека — как есть; другая провинция — всё прочь', () => {
    const sel = ['manMove', 'manToBuilding', 'manAttack', 'manPickUp', 'manPatrol', 'manStop', 'manGuard', 'cast', 'menOrder', 'menGroup', 'manSetStore', 'menKill'];
    const own = ['assignWorkers', 'manDismiss', 'leaveBuilding', 'manLeave', 'formation', 'leaveSquad', 'teamAdd', 'teamPlace', 'teamLayout', 'teamCopy', 'teamAssemble'];
    const pipe = [...sel, ...own].map(c);
    expect(pipeOnEnter(pipe, HOME, HOME).map(x => x.type)).toEqual(own);
    expect(pipeOnEnter(pipe, HOME, HOME + 1)).toEqual([]);
    expect(pipeOnEnter(pipe, null, HOME)).toEqual([]);
    expect(pipeOnEnter([], HOME, HOME)).toEqual([]);
  });
});
