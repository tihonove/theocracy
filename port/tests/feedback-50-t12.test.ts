// Этап 50, реализатор Т, п. 12 (stages/50-province-enter-2/out/feedback-12.md): «труба» DAT_08645360 для кнопок панелей и
// клавиш — исполнение в начале следующего кадра провинции, Escape трубу не чистит (app/pipe.ts, app/session.ts).
// Запись эталона pipe12 (src/oracle50.py): Load save00 e37-school → вход в 25 → школа 629 →
//   A) «+» раба дважды без кадра между → назначен только 794 (кадр 127: mode 1 status 3, цель 629);
//   B) «+» и Escape одной пачкой → в Realm и exit.tsg назначен только 794; повторный вход — первый кадр (180): 834 назначен,
//      mode 1 status 3, цель 629; кадр 181 — status 2.
// Сверка покадрово: люди 794, 834 (клетка, постройка, mode, status, место работы) и слоты школы — по трассам trace.jsonl
// (кадры 1…179) и trace2.jsonl (180…236). Нет записи — сценарий пропускается.
import { bldDiffs, showBld } from './lib/bld-fields.ts';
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
    const exit = readSave(new Uint8Array(readFileSync(join(REC, 'exit.tsg')))), ex = exit.game.realm.provinces.items[HOME];
    expect(showBld(bldDiffs(app.game!.state.save, exit))).toBe(''); /* все поля построек — этап 95 */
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
    expect(piped(c('manMove'), true)).toBe(true); // правая кнопка и выделение — по пометке оболочки
    expect(piped(c('manSelect'), false)).toBe(false); // без пометки (выход: cProvince::vslot2 — снять сразу)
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
  it('вход: выделение из остатка — от чужого действующего племени, игроку следа нет (✅ selesc); приказы после него — тоже', () => {
    const ms = (men: number[]) => ({ type: 'manSelect', tribe: 0, province: HOME, men }) as unknown as Command;
    const mv = c('manMove'), plus = c('assignWorkers');
    expect(pipeOnEnter([ms([5, 6]), mv, plus], HOME, HOME)).toEqual([plus]); // число: номера людей
  });
});

// Запись selesc (src/oracle50.py): Load save00 e37-school → вход → вид (3549, 1978) → B) рамка (45, 332)–(345, 492) и Escape одной
// пачкой → повторный вход: выделение игрока пусто (4 с опроса памяти); A) та же рамка одной пачкой без Escape → 28 человек.
const SEL = join(workDir(), '50-province-enter-2/selesc');
describe('п. 12: выделение — трубой (✅ selesc)', () => {
  type Meta = { box: number[]; view: number[]; viewA: number[]; selEnter: [number, number[] | null][]; selA: number[] };
  const flagged = (app: AppSession) => allMen(prov(app)).filter(m => m.tribe === 0 && (m.unkF8 & 0x80)).map(m => m.index); // число: флаг выделения 0x80
  function drag(app: AppSession, box: number[], esc: boolean) {
    const a = { x: box[0]!, y: box[1]! }, b = { x: box[2]!, y: box[3]! };
    app.input({ kind: 'move', ...a }); app.tick(0);
    app.input({ kind: 'down', ...a, button: 0 });
    app.input({ kind: 'move', x: (a.x + b.x) >> 1, y: (a.y + b.y) >> 1 });
    app.input({ kind: 'move', ...b });
    app.input({ kind: 'up', ...b, button: 0 });
    if (esc) app.input({ kind: 'key', code: KEY_ESC, qualifier: 0 });
    app.tick(0);
  }
  const atView = (app: AppSession, v: number[]) => { app.shell = { ...app.shell, prov: { ...app.shell.prov!, view: { x: v[0]!, y: v[1]! } } }; };
  it.skipIf(!existsSync(join(SEL, 'meta.json')))('рамка и Escape одной пачкой — после входа выделения нет; та же рамка без Escape — те же 28, показ и флаг 0x80 — с кадра', async () => {
    const o = JSON.parse(readFileSync(join(SEL, 'meta.json'), 'utf8')) as Meta;
    expect(o.selEnter.every(([, s]) => s !== null && s.length === 0)).toBe(true); // ✅ эталон: после входа выделение игрока пусто
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await app.importSave(new Uint8Array(readFileSync(join(REC, 'start.tsg'))), 0);
    click(app, LOAD); await app.settled(); app.tick(0);
    click(app, SLOT1); await app.settled(); app.tick(0);
    click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
    for (let k = 0; k < 3; k++) app.tick(FRAME); // число: кадры
    atView(app, o.view);
    drag(app, o.box, true);
    await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
    for (let k = 0; k < 12; k++) app.tick(FRAME); // число: кадры (1 с)
    expect(app.shell.prov!.selectedMen).toEqual([]);
    expect(flagged(app)).toEqual([]); // исполни порт выделение из остатка — флаг 0x80 был бы у 28
    // A: без Escape — выделение считается сразу, показ (панель, рамки) и флаг ядра — с началом следующего кадра
    atView(app, o.viewA);
    drag(app, o.box, false);
    expect([...app.shell.prov!.selectedMen].sort((x, y) => x - y)).toEqual([...o.selA].sort((x, y) => x - y)); // ✅ те же 28
    expect(app.panelCtx()!.ui.selectedMen).toEqual([]); // показ — ещё прежнее
    expect(flagged(app)).toEqual([]);
    app.tick(FRAME);
    expect([...app.panelCtx()!.ui.selectedMen].sort((x, y) => x - y)).toEqual([...o.selA].sort((x, y) => x - y));
    expect(flagged(app).sort((x, y) => x - y)).toEqual([...o.selA].sort((x, y) => x - y));
  }, 300_000);
  it.skipIf(!existsSync(join(SEL, 'meta.json')))('показ — исполненное выделение: в кадре два изменения — показано прежнее; рамки, панель и указатель — с кадра; вход — показ с нуля', async () => {
    const o = JSON.parse(readFileSync(join(SEL, 'meta.json'), 'utf8')) as Meta;
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await app.importSave(new Uint8Array(readFileSync(join(REC, 'start.tsg'))), 0);
    click(app, LOAD); await app.settled(); app.tick(0);
    click(app, SLOT1); await app.settled(); app.tick(0);
    click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
    for (let k = 0; k < 3; k++) app.tick(FRAME); // число: кадры
    atView(app, o.viewA);
    drag(app, o.box, false); app.tick(FRAME);
    const all = [...o.selA].sort((x, y) => x - y), shown = () => [...app.panelCtx()!.ui.selectedMen].sort((x, y) => x - y);
    expect(shown()).toEqual(all);
    let EMPTY = { x: 0, y: 0 }; // земля: приказ выделенным туда — «идти» (щелчок — снять, 0xf)
    for (let y = 60; y < 560 && !EMPTY.x; y += 20) for (let x = 20; x < 560 && !EMPTY.x; x += 20) if (app.ordersOf(app.shell.prov!, x, y)[0]?.type === 'manMove') EMPTY = { x, y }; // число: шаг поиска, окно карты
    const PARK = { x: EMPTY.x, y: EMPTY.y }; // указатель — над той же землёй
    app.input({ kind: 'move', ...PARK }); app.tick(0);
    const f1 = app.render().px.slice();
    // точка, где указатель зависит от выделения (с выделенными — один, без — другой)
    const at = (q: { x: number; y: number }, men?: number[]) => app.provPointerOf({ ...app.shell, pointer: q, prov: men ? { ...app.shell.prov!, selectedMen: men, selSlots: men } : app.shell.prov! });
    let Q = { x: 0, y: 0 };
    for (let y = 60; y < 560 && !Q.x; y += 10) for (let x = 20; x < 560 && !Q.x; x += 10) if (at({ x, y }) !== at({ x, y }, [])) Q = { x, y }; // число: шаг поиска, окно карты
    expect(Q.x).toBeGreaterThan(0);
    const p1 = at(Q), p0 = at(Q, []);
    click(app, EMPTY);
    expect(app.shell.prov!.selectedMen).toEqual([]);
    app.input({ kind: 'move', ...PARK }); app.tick(0);
    expect(shown()).toEqual(all); // снятие ещё в трубе
    expect(at(Q)).toBe(p1); // указатель — по исполненному выделению
    expect(app.shell.prov!.selectedBuilding).toBeNull();
    const W = app.frame.width, outside = (f: ArrayLike<number>) => Array.from(f).filter((_, k) => Math.abs((k % W) - PARK.x - 16) > 24 || Math.abs(Math.trunc(k / W) - PARK.y - 16) > 24); // число: спрайт указателя (≤ 32 × 32) — мимо
    expect(outside(app.render().px)).toEqual(outside(f1)); // рамки людей и панель — прежние (указатель — свой счётчик кадров)
    drag(app, o.box, false); // второе изменение в том же кадре: показ — по-прежнему исходное (а не «снято»)
    expect(shown()).toEqual(all);
    click(app, EMPTY);
    app.input({ kind: 'move', ...PARK }); app.tick(0);
    app.tick(FRAME);
    expect(shown()).toEqual([]);
    expect(at(Q)).toBe(p0); // исполнено: без выделенных — другой указатель
    // вход: выделение снова (кадр), затем снять и Escape одной пачкой — после входа показ пуст сразу (до первого кадра)
    drag(app, o.box, false); app.tick(FRAME);
    expect(shown()).toEqual(all);
    app.input({ kind: 'move', ...EMPTY }); app.tick(0);
    app.input({ kind: 'down', ...EMPTY, button: 0 }); app.input({ kind: 'up', ...EMPTY, button: 0 }); app.input({ kind: 'key', code: KEY_ESC, qualifier: 0 });
    app.tick(0); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('game');
    expect(app.panelCtx()!.ui.selectedMen).toEqual([]);
  }, 300_000);
  it.skipIf(!existsSync(join(REC, 'start.tsg')))('повтор «−» касты (cVOManIcon) — после кадра: подсказка портрета кадра видит исполненное выделение', async () => {
    const app = await start();
    for (let k = 0; k < 3; k++) app.tick(FRAME); // число: кадры
    const slaves = allMen(prov(app)).filter(m => m.tribe === 0 && m.caste === 25 && !m.building && m.cur[0] > 0).slice(0, 3).map(m => m.index); // число: раб, трое (при двух — панель группы; при одном — панель одного, без «−»)
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: slaves, selSlots: slaves, selectedBuilding: null, panels: { ...app.shell.prov!.panels!, side: { open: true, child: 'men' } } } };
    restSide(app);
    const r = panelRegions(app.panels.men, app.panelCtx()!).find(g => g.id === 'men-drop-25')!; // число: каста раба
    expect(r.repeat).toBe('icon');
    const p = center(r.rect);
    const ci = () => (app as unknown as { charinfo: { sel: number | null } }).charinfo.sel;
    app.input({ kind: 'move', ...p }); app.tick(0);
    app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
    const seen: string[] = [];
    for (let k = 0; k < 12; k++) { // число: кадров удержания
      app.tick(FRAME);
      const sh = app.panelCtx()!.ui.selectedMen;
      seen.push(`${sh.length}`);
      expect([k, ci()]).toEqual([k, sh.length === 1 ? sh[0] : null]); // подсказка портрета (FUN_080c6810: выделен ровно один) — по показанному
    }
    app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
    expect(seen).toContain('2'); // нажатие
    expect(seen.at(-1)).toBe('1'); // повтор снял ещё одного (дальше — панель одного, «−» нет)
  }, 300_000);
});
