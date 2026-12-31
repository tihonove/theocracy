// Лаборатория экономики (этап 7, критерии 4 и 8): состояния econ-* (port/states/built/economy.ts), вид `economy`
// (src/app/economy-lab.ts) с таблицами через адаптер чисел панелей (src/app/economy-values.ts), действия вида → команды
// ядра → числа в таблицах, адрес `cmd=` (сценарий воспроизводим ссылкой), шов World в лаборатории, время Realm и кадры
// открытой провинции, снимки таблиц и кадра (регрессия).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homeProvince, menOf, saveGame, type GameState } from '../src/core/index.ts';
import {
  birthsPerYear, C, countAdults, daysLeft, finishInOf, hospitalLevel, monthlyOf, recount, storageOf,
} from '../src/economy/index.ts';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { formatAddress, parseAddress, parseTimedCommand, formatTimedCommand, AddressError } from '../src/lab/address.ts';
import { moduleRows, openSession, type Session } from '../src/lab/session.ts';
import { findView, stateTablesHtml } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { ECONOMY_STATES } from '../states/built/economy.ts';
import {
  actionCommand, BUILDABLE, castesTaught, econEventText, economyControlsHtml, economyProvince, economyTablesHtml, economyView, runAction, timeCaption,
} from '../src/app/economy-lab.ts';
import { ECON_VALUE_NAMES, econValue, ECONOMY_VALUES, type EconQuery } from '../src/app/economy-values.ts';
import { provinceLabFrame } from '../src/app/lab-views.ts';
import type { Frame } from '../src/view/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (q: string) => openSession(cat, src, parseAddress(q));
/** Сессия вида economy по состоянию econ-*: экономика оригинала (real) или все заглушки (stub); game=pause, если не задано. */
const withGame = (extra: string) => (extra.includes('game=') ? extra : `&game=pause${extra}`);
const real = (id: string, extra = '') => open(`view=economy&state=built/${id}&modules=economy=original${withGame(extra)}`);
const stub = (id: string, extra = '') => open(`view=economy&state=built/${id}${withGame(extra)}`);
const ECON = ECONOMY_STATES.map(b => b.id);

/** Ячейка таблицы вида: строка data-b (здание) или data-row/data-job, столбец data-k. */
function cellOf(html: string, table: string, row: string, k: string): string {
  const t = new RegExp(`<table id="${table}">(.*?)</table>`).exec(html)?.[1] ?? '';
  const r = new RegExp(`<tr ${row}>(.*?)</tr>`).exec(t)?.[1];
  if (r === undefined) throw new Error(`нет строки ${row} в ${table}`);
  const c = new RegExp(`<td data-k="${k}">(.*?)</td>`).exec(r);
  if (!c) throw new Error(`нет ячейки ${k} в ${table} ${row}`);
  return c[1];
}
const bcell = (html: string, b: number, k: string) => cellOf(html, 'econ-buildings', `data-b="${b}"`, k);
const pcell = (html: string, k: string) => new RegExp(`<table id="econ-people">.*?<td data-k="${k}">(.*?)</td>`).exec(html)![1];
const home = (s: Session) => homeProvince(s.state.save);
const first = (s: Session, name: string) => home(s).buildings.find(b => b.type === typeIdOf(name))!;
import { BUILDING_TYPES } from '../src/core/index.ts';
const typeIdOf = (n: string) => BUILDING_TYPES.indexOf(n);

describe('состояния этапа 7 (econ-*)', () => {
  it('не меньше 10, в каталоге, «собрано кодом», с названием и описанием с пометками', () => {
    expect(ECON.length).toBeGreaterThanOrEqual(10);
    for (const b of ECONOMY_STATES) {
      expect(BUILT_STATES).toContain(b);
      const e = cat.find(x => x.id === `built/${b.id}`)!;
      expect(ORIGIN_TITLE[e.origin]).toBe('собрано кодом');
      expect(b.title.length, b.id).toBeGreaterThan(5);
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
  });
  it('без BuildEnv — понятная ошибка (собираются командами)', async () => {
    const init = await cat.find(e => e.id === 'init')!.load(src);
    expect(() => ECONOMY_STATES[0].build(init)).toThrow(/BuildEnv/);
  });
  it('детерминированы: две сборки — одни и те же байты', async () => {
    for (const id of ['econ-hut-masters', 'econ-crowd', 'econ-governor']) {
      const a = await stub(id), b = await stub(id);
      expect(Buffer.from(saveGame(a.state)).equals(Buffer.from(saveGame(b.state))), id).toBe(true);
    }
  });

  it('числа состояний — функциями модуля экономики (то, что сказано в описании)', async () => {
    const P = (await stub('econ-hut-slaves')).params;
    const s1 = await stub('econ-hut-slaves'), hut = first(s1, 'Hut');
    expect(hut.assignedMen[C.Slave]).toBe(8);
    expect(monthlyOf(hut, P)).toBe(3); // 8 рабов, SLAVE_WOOD_HOURS 1080 ✅ L1
    const m = await stub('econ-hut-masters'), mh = first(m, 'Hut');
    expect([mh.assignedMen[C.Slave], mh.assignedMen[C.Woodc]]).toEqual([7, 1]); // вытеснение ✅ L9
    const sc = await stub('econ-school');
    expect(daysLeft(first(sc, 'School1'), P)).toBe(70);
    expect(daysLeft(first(await stub('econ-barracks'), 'Barrack1'), P)).toBe(120); // ✅ E1
    expect(daysLeft(first(await stub('econ-palace'), 'Bossbld'), P)).toBe(210);
    const cr = await stub('econ-crowd'), cp = home(cr);
    expect(countAdults(cp).adults).toBe(200);
    expect(birthsPerYear(countAdults(cp).adults, hospitalLevel(cp), P)).toBe(10); // ✅ P1
    const bh = await stub('econ-build-hut'), nb = home(bh).buildings.at(-1)!;
    expect(nb.underConstruction).toBe(1);
    expect(nb.needLeft[2]).toBeLessThanOrEqual(50);
    expect(finishInOf(nb, P)).toBeGreaterThan(0);
    const gv = await stub('econ-governor');
    expect(gv.state.save.game.tribes[0].jewel).toBe(300); // ✅ G1
    expect(first(gv, 'Quarry').assignedMen[C.Slave]).toBe(12); // 📖 governor-jobs
    const em = await stub('econ-empty');
    expect([home(em).emptyDays, home(em).owner]).toEqual([9, 0]);
    expect(storageOf(home(await stub('econ-demolish')), P).total).toBe(900);
    const full = await stub('econ-stores-full'), fs = storageOf(home(full), P);
    expect(fs.total - fs.used).toBeLessThan(20);
    const hu = await stub('econ-hunger');
    expect(menOf(home(hu).men[0]).every(x => x.food < 250)).toBe(true);
    const wd = await stub('econ-wounded');
    expect(menOf(home(wd).men[0]).filter(x => x.cur[0] < x.max[0]).length).toBeGreaterThanOrEqual(10);
    expect(first(await stub('econ-quarry'), 'Quarry').deposit).toBeLessThan(6000);
    expect(home(await stub('econ-build-store')).buildings.at(-1)!.underConstruction).toBe(1);
    expect(first(await stub('econ-farms'), 'Ranch').assignedMen[C.Slave]).toBe(4);
  });

  it('пустая провинция: следующей ночью (экономика оригинала) уходит нейтралам', async () => {
    const s = await real('econ-empty', '&game=run');
    s.stepDay();
    expect(home.length).toBe(1);
    expect(s.state.save.game.realm.provinces.items[25].owner).toBe(7);
    expect(s.log.flatMap(r => r.events).some(e => e.type === 'provinceLost')).toBe(true);
  });
});

/** Подставной контейнер вида: подконтейнеры по id, обработчики событий, dispatchEvent. */
function fakeEl() {
  const nodes = new Map<string, { innerHTML: string; textContent: string; querySelector(sel: string): unknown }>();
  const node = () => {
    const n = { innerHTML: '', textContent: '', querySelector: (sel: string) => (sel === '#econ-action-status' ? status : null) };
    return n;
  };
  const status = { textContent: '' };
  const handlers = new Map<string, ((ev: unknown) => void)[]>();
  let changed = 0;
  const el = {
    set innerHTML(_v: string) { for (const id of ['#econ-ctl', '#econ-tables', '#econ-frame']) nodes.set(id, node()); },
    querySelector(sel: string) { return sel === '#econ-action-status' ? status : nodes.get(sel) ?? null; },
    addEventListener(t: string, f: (ev: unknown) => void) { handlers.set(t, [...handlers.get(t) ?? [], f]); },
    dispatchEvent(e: Event) { if (e.type === 'lab:changed') changed++; return true; },
  };
  const fire = (t: string, target: unknown) => { for (const f of handlers.get(t) ?? []) f({ target, preventDefault() {} }); };
  return { el: el as unknown as HTMLElement, nodes, status, fire, changed: () => changed };
}
/** Кнопка с data-* (вне формы). */
const button = (data: Record<string, string>, input?: string) => ({
  closest: (sel: string) => (sel.startsWith('form') ? null : { dataset: data, parentElement: { querySelector: () => (input === undefined ? null : { value: input }) } }),
});
/** Форма с полями. */
const form = (act: string, fields: Record<string, string>) => {
  const f = { dataset: { act }, querySelectorAll: () => Object.entries(fields).map(([name, value]) => ({ name, value })) };
  return { closest: (sel: string) => (sel.startsWith('form') || sel === '[data-act]' ? f : null) };
};
const tick = () => new Promise(r => setTimeout(r, 50)); // число: ожидание асинхронного действия, мс

describe('вид economy: таблицы и кадр на заглушках остальных модулей', () => {
  it('реестр: вид economy есть', () => { expect(findView('economy')?.title).toMatch(/экономика/); });

  for (const id of ECON) {
    it(`${id}: таблицы, действия, кадр провинции (все модули — заглушки)`, async () => {
      const s = await stub(id);
      expect(moduleRows(s.modules).every(r => r.stub)).toBe(true);
      const html = economyTablesHtml(s);
      for (const t of ['econ-head', 'econ-time', 'econ-buildings', 'econ-store', 'econ-capacity', 'econ-stores', 'econ-school', 'econ-people', 'econ-castes', 'econ-governor', 'econ-jobs', 'econ-events'])
        expect(html, t).toContain(`id="${t}"`);
      expect(html).toContain('заглушка');
      expect(economyControlsHtml(s)).toContain('data-act="build"');
      // кадр — тем же кодом, что вид (provinceLabFrame), через подставной frameInto
      const f = fakeEl();
      let frame: Frame | null = null, statusText = '';
      economyView(async (_el, fr) => { const r = await fr(); frame = r.f; statusText = r.status; }).render(f.el, s);
      for (let k = 0; k < 600 && !frame; k++) await tick();
      expect(frame!.px.some(v => v !== 0)).toBe(true);
      expect(statusText).toContain('провинция 25');
      expect(f.nodes.get('#econ-tables')!.innerHTML).toBe(html);
      // на заглушках сутки ничего не меняют, кроме даты
      const before = economyTablesHtml(s).replace(/такт <b id="econ-tick">\d+/, '');
      s.address.game = 'run';
      s.step(); // resume
      s.stepDay();
      expect(economyTablesHtml(s).replace(/такт <b id="econ-tick">\d+/, '').replace(/<p id="econ-time">.*?<\/p>/, ''))
        .toBe(before.replace(/<p id="econ-time">.*?<\/p>/, ''));
    }, 120_000); // число: сборка состояния и кадр провинции
  }

  it('любое состояние каталога открывается в виде economy (таблицы), в т. ч. init и сохранения эталона', async () => {
    for (const e of cat) {
      const s = await open(`view=economy&state=${e.id}&game=pause`);
      const html = economyTablesHtml(s);
      expect(html, e.id).toContain('id="econ-buildings"');
    }
  }, 300_000); // число: весь каталог
});

describe('адаптер чисел панелей (economy-values.ts) — те же функции модуля', () => {
  it('имена мест PanelValueMap этапа 14; значения = функции экономики', async () => {
    expect(ECON_VALUE_NAMES.slice(0, 8)).toEqual(['bld.monthlyProduction', 'bld.inStores', 'bld.buildPercent', 'bld.finishIn', 'bld.need', 'bld.daysLeft', 'province.jewels', 'info.birthsPerYear']); // + места этапа 15 (tests/economy-panels.test.ts)
    const s = await stub('econ-build-hut'), p = home(s), P = s.params, q = (b?: number): EconQuery => ({ state: s.state, province: 25, building: b, params: P });
    const hut = first(s, 'Hut'), nb = p.buildings.at(-1)!;
    const L = recount(s.state.save.game, p, P);
    expect(econValue('bld.monthlyProduction', q(hut.index))).toBe(monthlyOf(hut, P, L));
    expect(econValue('bld.inStores', q(hut.index))).toBe(L.inStores[2]);
    expect(econValue('bld.buildPercent', q(hut.index))).toBe(100);
    expect(econValue('bld.buildPercent', q(nb.index))).toBeGreaterThanOrEqual(50);
    expect(econValue('bld.finishIn', q(nb.index))).toBe(finishInOf(nb, P));
    expect(econValue('bld.finishIn', q(hut.index))).toBeNull();
    expect(econValue('bld.need', q(nb.index))).toBe(`wood ${nb.needLeft[2]}`);
    expect(econValue('bld.need', q(hut.index))).toBeNull();
    expect(econValue('bld.monthlyProduction', q(nb.index))).toBeNull();
    expect(econValue('bld.daysLeft', q(hut.index))).toBeNull();
    expect(econValue('bld.daysLeft', q(first(s, 'Barrack1').index))).toBe(-1);
    expect(econValue('province.jewels', q())).toBe(450);
    expect(econValue('info.birthsPerYear', q())).toBe(6); // ✅ population.md: 110 взрослых → 6
    expect(econValue('bld.monthlyProduction', q(99999))).toBeNull();
    expect(ECONOMY_VALUES['info.birthsPerYear']({ ...q(), province: 9999 })).toBeNull();
    expect(ECONOMY_VALUES['province.jewels']({ ...q(), province: 9999 })).toBeNull();
    expect(ECONOMY_VALUES['bld.inStores']({ ...q(first(s, 'Store1').index) })).toBeNull();
    // Days left без сброса таймера (вид не меняет состояние)
    const b = await stub('econ-barracks'), before = JSON.stringify(b.state.save);
    expect(econValue('bld.daysLeft', { state: b.state, province: 25, building: first(b, 'Barrack1').index, params: P })).toBe(120);
    economyTablesHtml(b);
    expect(JSON.stringify(b.state.save)).toBe(before);
  });
});

describe('действия вида (критерий 8): команда ядра → число в таблице', () => {
  it('рабы ± (кнопки строки здания), назначить формой, мастер — вытеснение', async () => {
    const s = await real('econ-hut-slaves');
    expect(bcell(economyTablesHtml(s), 462, 'slaves')).toBe('0(8)');
    await runAction(s, 'workers', { building: '462', caste: String(C.Slave), delta: '-1' });
    expect(bcell(economyTablesHtml(s), 462, 'slaves')).toBe('0(7)');
    await runAction(s, 'assign', { building: '463', caste: String(C.Slave), count: '5' });
    const h = economyTablesHtml(s);
    expect(bcell(h, 463, 'slaves')).toBe('0(5)');
    expect(Number(bcell(h, 463, 'monthly'))).toBeGreaterThan(0);
    const m = await real('econ-school');
    await runAction(m, 'workers', { building: '462', caste: String(C.Slave), delta: '1' });
    expect(bcell(economyTablesHtml(m), 462, 'slaves')).toBe('0(1)');
  });
  it('построить и снести: строка стройки (Need, готово %, Finish in); снесённый склад — вместимость меньше', async () => {
    const s = await real('econ-hut-slaves');
    const n = home(s).buildings.length;
    const r = await runAction(s, 'build', { type: String(typeIdOf('Hut')), x: '50', y: '47' });
    expect(r.events.filter(e => e.type === 'unhandled')).toEqual([]);
    const b = home(s).buildings[n];
    let h = economyTablesHtml(s);
    expect([bcell(h, b.index, 'state'), bcell(h, b.index, 'need'), bcell(h, b.index, 'percent')]).toEqual(['стройка', 'wood 100', '0']);
    await runAction(s, 'workers', { building: String(b.index), caste: String(C.Slave), delta: '1' });
    expect(Number(bcell(economyTablesHtml(s), b.index, 'finishIn'))).toBeGreaterThan(0);
    expect(new RegExp('<b data-k="total">2300</b>').test(h)).toBe(true);
    await runAction(s, 'demolish', { building: '468' });
    h = economyTablesHtml(s);
    expect(bcell(h, 468, 'state')).toBe('снесено');
    expect(h).toContain('<b data-k="total">900</b>');
  });
  it('учить: казарма — лучник; дворец — разведчик; наместник: купить, включить, ползунок', async () => {
    const s = await real('econ-barracks');
    await runAction(s, 'educate', { building: String(first(s, 'Barrack1').index), caste: String(C.Archer), count: '1' });
    expect(cellOf(economyTablesHtml(s), 'econ-school', `data-b="${first(s, 'Barrack1').index}"`, 'caste')).toBe('Archer');
    await runAction(s, 'buyGovernor', {});
    let h = economyTablesHtml(s);
    expect(h).toContain('<b data-k="has">есть</b>');
    expect(s.state.save.game.tribes[0].jewel).toBe(300);
    await runAction(s, 'governorOn', {});
    expect(economyTablesHtml(s)).toContain('<b data-k="on">включён</b>');
    await runAction(s, 'jobSlider', { job: '0', value: '5000' });
    h = economyTablesHtml(s);
    expect(cellOf(h, 'econ-jobs', 'data-job="0"', 'value')).toBe('5000');
    await runAction(s, 'governorOff', {});
    expect(economyTablesHtml(s)).toContain('<b data-k="on">выключен</b>');
    expect(actionCommand(s, 'нет', {})).toBeNull();
    expect(actionCommand(s, 'workers', { building: '4242' })).toBeNull();
    expect((await runAction(s, 'нет', {})).cmd).toBeNull();
  });
  it('после суток Realm числа в таблицах меняются (стройка, склад, школа)', async () => {
    const s = await real('econ-build-hut', '&game=run');
    const nb = home(s).buildings.at(-1)!;
    const need0 = nb.needLeft[2], stone0 = cellOf(economyTablesHtml(s), 'econ-store', 'data-row="stored"', 'stone');
    for (let d = 0; d < 5; d++) s.stepDay();
    expect(nb.needLeft[2]).toBeLessThan(need0);
    expect(bcell(economyTablesHtml(s), nb.index, 'need')).toBe(`wood ${nb.needLeft[2]}`);
    expect(stone0).toMatch(/^\d+$/);
    const sc = await real('econ-school', '&game=run');
    sc.stepDay();
    expect(cellOf(economyTablesHtml(sc), 'econ-school', `data-b="${first(sc, 'School1').index}"`, 'daysLeft')).toBe('69');
  });

  it('DOM вида: клик по кнопке и отправка формы шлют команду; адрес получает cmd=', async () => {
    const s = await real('econ-hut-slaves');
    const f = fakeEl();
    const v = economyView(async () => {});
    v.render(f.el, s);
    v.render(f.el, s); // формы не перерисовываются, если не изменились
    f.fire('click', button({ act: 'workers', building: '462', caste: String(C.Slave), delta: '-1' }));
    await tick();
    expect(home(s).buildings.find(b => b.index === 462)!.assignedMen[C.Slave]).toBe(7);
    expect(f.status.textContent).toBe('assignWorkers: исполнено');
    expect(f.changed()).toBe(1);
    f.fire('submit', form('build', { type: String(typeIdOf('Store1')), x: '30', y: '97' }));
    await tick();
    expect(home(s).buildings.at(-1)!.type).toBe(typeIdOf('Store1'));
    f.fire('click', button({ act: 'jobSlider', job: '0' }, '3000'));
    await tick();
    expect(f.status.textContent).toBe('jobSlider: исполнено'); // SetJobKeepSum: вес и остальные пропорционально
    expect(home(s).jobs.find(j => j.type === 0)!.value).toBe(3000);
    f.fire('click', form('build', {})); // клик внутри формы — ждём submit
    f.fire('click', { closest: () => null }); // мимо кнопок
    f.fire('click', button({ act: 'нет' }));
    await tick();
    expect(f.status.textContent).toBe('нечего слать');
    const addr = formatAddress({ ...s.address, t: s.ticks, cmds: s.cmds });
    expect(addr).toContain('&cmd=assignWorkers:tribe=0,province=25,building=462,caste=25,count=7');
    expect(addr).toContain('&cmd=1@build:tribe=0,province=25,building=1,x=30,y=97');
  });
});

describe('адрес cmd= — сценарий воспроизводим ссылкой', () => {
  it('разбор и запись; ошибки', () => {
    const t = parseTimedCommand('12@assignWorkers:tribe=0,province=25,building=462,caste=25,count=8');
    expect(t).toEqual({ tick: 12, cmd: { type: 'assignWorkers', tribe: 0, province: 25, building: 462, caste: 25, count: 8 } });
    expect(formatTimedCommand(t)).toBe('12@assignWorkers:tribe=0,province=25,building=462,caste=25,count=8');
    expect(parseTimedCommand('resume')).toEqual({ tick: 0, cmd: { type: 'resume' } });
    expect(parseTimedCommand('governor:tribe=0,province=25,on=true').cmd).toEqual({ type: 'governor', tribe: 0, province: 25, on: true });
    expect(() => parseTimedCommand('x y')).toThrow(AddressError);
    expect(() => parseTimedCommand('a:b')).toThrow(/поле=значение/);
    expect(() => parseTimedCommand('a:b=1x')).toThrow(/целое/);
    expect(parseAddress('view=economy').cmds).toBeUndefined();
    expect(parseAddress('cmd=resume&cmd=2@pause').cmds).toHaveLength(2);
  });
  it('действия из вида → адрес → новая сессия по адресу: те же байты', async () => {
    const s = await real('econ-hut-slaves');
    await runAction(s, 'workers', { building: '462', caste: String(C.Slave), delta: '-2' });
    s.step(); s.step();
    await runAction(s, 'build', { type: String(typeIdOf('Hut')), x: '50', y: '47' });
    await runAction(s, 'demolish', { building: '468' });
    const addr = formatAddress({ ...s.address, t: s.ticks, cmds: s.cmds });
    const again = await openSession(cat, src, parseAddress(addr));
    expect(Buffer.from(saveGame(again.state)).equals(Buffer.from(saveGame(s.state)))).toBe(true);
    expect(economyTablesHtml(again)).toBe(economyTablesHtml(s));
  });
});

describe('время: сутки Realm и кадры открытой провинции; карта (World) в лаборатории', () => {
  const slaves = (st: GameState) => menOf(st.save.game.realm.provinces.items[25].men[0]).filter(m => m.caste === C.Slave).map(m => `${m.x},${m.y}`).join(' ');
  it('вход адресом cmd=enterProvince: время Realm заперто, дат нет; носильщики ходят (экономика оригинала), на заглушке — нет', async () => {
    const q = '&cmd=enterProvince:province=25';
    const a = await real('econ-hut-slaves', q + '&t=1'), b = await real('econ-hut-slaves', q + '&t=120');
    expect(b.state.screen).toMatchObject({ kind: 'province', province: 25 });
    expect(b.state.save.game.realm.day).toBe(a.state.save.game.realm.day);
    expect(slaves(b.state)).not.toBe(slaves(a.state));
    expect(timeCaption(b.state)).toMatch(/время Realm заперто/);
    expect(economyTablesHtml(b)).toContain('Открыта провинция 25');
    expect(economyControlsHtml(b)).toContain('data-act="leave"');
    expect(economyProvince(b)).toBe(25);
    const c = await stub('econ-hut-slaves', q + '&t=1'), d = await stub('econ-hut-slaves', q + '&t=120');
    expect(slaves(d.state)).toBe(slaves(c.state));
  });
  it('карта провинции в прогоне лаборатории: 90 рабов без места встают при входе (FUN_081ca040, как в приложении)', async () => {
    const s = await stub('econ-crowd');
    const voids = () => menOf(home(s).men[0]).filter(m => m.x === 0xffff).length; // число: x = 0xffff — места нет
    expect(voids()).toBe(90);
    await runAction(s, 'enter', {});
    expect(voids()).toBe(0);
    expect(s.world.terrain(25)).not.toBeNull();
    await runAction(s, 'leave', {});
    expect(s.state.screen.kind).toBe('realm');
    expect(timeCaption(s.state)).toMatch(/Realm: время/);
  });
  it('пуск/пауза Realm действиями вида', async () => {
    const s = await real('econ-farms');
    const d0 = s.state.save.game.realm.day;
    await runAction(s, 'resume', {});
    s.stepDay();
    expect(s.state.save.game.realm.day).toBe(d0 + 1);
    await runAction(s, 'pause', {});
    expect(s.stepDay()).toBeGreaterThan(1);
    expect(s.state.save.game.realm.day).toBe(d0 + 1);
  });
});

describe('журнал событий и подписи', () => {
  it('голод: события economyMessage (starving) и время в журнале вида', async () => {
    const s = await real('econ-hunger', '&game=run');
    for (let d = 0; d < 3; d++) s.stepDay();
    const h = economyTablesHtml(s);
    expect(h).toMatch(/economyMessage \(starving\)/);
    expect(econEventText({ type: 'born', province: 25, count: 2 })).toBe('born province=25 count=2');
    expect(econEventText({ type: 'economyMessage', province: 25, code: 99 })).toContain('(?)');
    expect(Number(pcell(h, 'hungry'))).toBeGreaterThan(0);
  });
  it('нет провинции — сообщение; касты школ и строящиеся типы', async () => {
    const s = await stub('econ-barracks');
    expect(economyTablesHtml(s, 9999)).toContain('econ-error');
    expect(economyControlsHtml(s, 9999)).toBe('');
    expect(actionCommand(s, 'build', {}, 9999)).toBeNull();
    expect(castesTaught(typeIdOf('Barrack1'), s)).toEqual([C.Spearman, C.Archer, C.Swordsman].sort((a, b) => a - b));
    expect(BUILDABLE).toContain(typeIdOf('Hut'));
    expect(BUILDABLE).not.toContain(typeIdOf('Quarry'));
  });
});

describe('снимки (регрессия): таблицы вида и кадр провинции', () => {
  it('таблицы econ-* на заглушках', async () => {
    for (const id of ECON) await expect(economyTablesHtml(await stub(id))).toMatchFileSnapshot(`./__snapshots__/economy-lab/${id}.html`);
  }, 120_000); // число: сборка 16 состояний
  it('кадр провинции (sha256 пикселей) econ-*', async () => {
    const out: Record<string, string> = {};
    for (const id of ['econ-build-hut', 'econ-build-store', 'econ-school', 'econ-demolish']) {
      const s = await stub(id);
      const f = await provinceLabFrame(s.files, 'province', s.state, { prov: 25 });
      out[id] = createHash('sha256').update(f.px).digest('hex');
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/economy-lab/frames.json');
  }, 120_000); // число: кадры провинции
  it('вид table по econ-* тоже открывается (каталог общий)', async () => {
    expect(stateTablesHtml(await stub('econ-governor'))).toContain('Governor');
  });
});
