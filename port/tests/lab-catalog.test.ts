// Каталог состояний и сессия лаборатории (src/lab/catalog.ts, session.ts, views.ts; port/states/built).
// Файлы игры — каталог эталона (diskFiles); сохранения эталона — work/ (описания port/states/oracle/*.json).
// Нет файла — тест падает с понятной ошибкой и командой пересоздания (не пропускается молча).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadGame, readSave, saveGame, writeSave, summary, rawBuildingStock, dayToDate } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryFiles } from '../src/platform/files.ts';
import {
  buildCatalog, findEntry, humanEntry, initEntry, oracleEntry, splitStateRef, StateUnavailable,
  type CatalogEntry, type OracleDesc, type StateSource,
} from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { dayStepLimit, moduleRows, openSession, startCommands } from '../src/lab/session.ts';
import { formatEvent, findView, stateTablesHtml, VIEWS } from '../src/lab/views.ts';
import { listedWorkFiles, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { BUILT_STATES, MANA_CONSOLE, PLAYER_TRIBE, playerPeople, playerProvinces, YEAR_EDGE } from '../states/built/index.ts';

const files = diskFiles();
const nodeSource = (human: Record<string, Uint8Array> = {}): StateSource => ({
  files,
  async work(f) {
    const { status, path } = workFileStatus(f);
    return status === 'ok' ? new Uint8Array(readFileSync(path)) : null;
  },
  human: n => human[n] ?? null,
});
const src = nodeSource();
const descs = readOracleDescs();
const cat = buildCatalog(descs);
const open = (q: string) => openSession(cat, src, parseAddress(q));

describe('каталог состояний', () => {
  it('не меньше 10 состояний: стартовое, эталона (со скриптом пересоздания и файлами с sha256), не меньше 3 собранных кодом', () => {
    expect(cat.length).toBeGreaterThanOrEqual(10);
    const by = (o: string) => cat.filter(e => e.origin === o);
    expect(by('init')).toHaveLength(1);
    expect(by('oracle').length).toBeGreaterThanOrEqual(5);
    expect(by('built').length).toBeGreaterThanOrEqual(3);
    for (const e of by('oracle')) {
      expect(e.recreate, e.id).toMatch(/oracle\.py/);
      for (const f of Object.values(e.work!)) expect(f.sha256, `${e.id} ${f.file}`).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(new Set(cat.map(e => e.id)).size).toBe(cat.length);
  });

  it('файлы эталона на месте и sha256 совпадает (иначе — команда пересоздания)', () => {
    const bad: string[] = [];
    for (const d of descs) for (const f of Object.values(d.files)) {
      const st = workFileStatus(f).status;
      if (st !== 'ok') bad.push(`${d.name}: work/${f.file} — ${st}; пересоздать: ${d.recreate}`);
    }
    expect(bad).toEqual([]);
    expect(listedWorkFiles(descs).size).toBeGreaterThan(descs.length);
  });

  it.each(cat.map(e => [e.id, e] as const))('%s: открывается на заглушках, сводка считается, сутки идут', async (_id, e: CatalogEntry) => {
    const s = await open(`view=table&state=${e.id}`);
    const sm = summary(s.state.save, 0);
    expect(sm.provinces.length).toBeGreaterThan(0);
    expect(sm.date).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
    expect(moduleRows(s.modules).every(r => r.stub)).toBe(true);
    const day0 = s.state.save.game.realm.day;
    const stock0 = JSON.stringify(sm.provinces.map(p => p.stock));
    if (s.state.save.game.realm.unk5c0 !== 0) {
      // осада (провинция игрока атакована, игрок не входил): время заперто, кнопка паузы (`game=run` → resume) не действует —
      // cVOTime::vslot2 0x81af620 ✅ этап 28 spain-closed; сутки пойдут после входа и выхода игрока
      s.stepDay();
      expect(s.state.save.game.realm.day).toBe(day0);
      expect(s.log.flatMap(r => r.events).some(x => x.type === 'unhandled'), `${e.id}: resume при осаде`).toBe(true);
      return;
    }
    const n = s.stepDay();
    expect(s.last.some(x => x.type === 'days'), `${e.id}: сутки за ${n} тактов`).toBe(true);
    expect(s.state.save.game.realm.day).toBeGreaterThan(day0);
    // на заглушках всё, кроме даты, стоит
    expect(JSON.stringify(summary(s.state.save, 0).provinces.map(p => p.stock))).toBe(stock0);
    expect(stateTablesHtml(s)).toContain(`id="date">${summary(s.state.save, 0).date}<`);
  });

  it('варианты эталона: id@Y; неизвестный вариант и состояние — ошибка', async () => {
    const e = cat.find(x => x.id === 'oracle/s3-built')!;
    expect(e.variants[0]).toBe('X');
    expect(e.variants).toContain('Y');
    const s = await open('view=table&state=oracle/s3-built@Y');
    expect(s.variant).toBe('Y');
    expect(() => findEntry(cat, 'oracle/s3-built@Q')).toThrow(/нет варианта/);
    expect(() => findEntry(cat, 'нет/такого')).toThrow(StateUnavailable);
    expect(splitStateRef('a/b@')).toEqual({ id: 'a/b', variant: undefined });
  });

  it('oracle/settings: файл .gamesettings подхватывается', async () => {
    const s = await open('view=table&state=oracle/settings');
    expect(s.state.settings).not.toBeNull();
  });

  it('нет файла эталона — StateUnavailable с командой пересоздания', async () => {
    const d: OracleDesc = { name: 'oracle/nope', description: 'нет', origin: 'oracle', recreate: 'python3 x.py nope', files: { X: { file: 'nope/X.tsg', sha256: '0'.repeat(64) } } };
    const e = oracleEntry(d);
    await expect(e.load(src)).rejects.toThrow(/пересоздать: python3 x\.py nope/);
    await expect(e.load(src, 'gamesettings')).rejects.toThrow(/нет варианта/);
    expect(workFileStatus(d.files.X).status).toBe('missing');
    const real = descs[0].files[Object.keys(descs[0].files)[0]];
    expect(workFileStatus({ ...real, sha256: 'f'.repeat(64) }).status).toBe('sha256');
  });

  it('сохранение человека: открывается из источника; не открыто — понятная ошибка', async () => {
    const bytes = await files.read('data/campaign/init.dat');
    const h = humanEntry('my.tsg');
    expect(buildCatalog([], ['my.tsg']).map(e => e.id)).toContain('human/my.tsg');
    const st = await h.load(nodeSource({ 'my.tsg': bytes }));
    expect(summary(st.save, 0).treasury).toBe(450);
    await expect(h.load(src)).rejects.toThrow(/не открыт/);
  });
});

describe('собранные кодом (port/states/built)', () => {
  const start = () => initEntry.load(src);
  const get = async (id: string) => (await open(`view=table&state=built/${id}&game=pause`)).state;

  it.each(BUILT_STATES.map(b => [b.id] as const))('%s: собирается, saveGame → loadGame без потерь', async id => {
    const s = await get(id);
    const bytes = saveGame(s);
    expect(readSave(bytes)).toEqual(s.save); // кодек: модель → байты → модель без потерь
    expect(writeSave(readSave(bytes))).toEqual(bytes);
    // loadGame повторяет шаг загрузки оригинала (Д-1, порядок членов отрядов, период 2): два цикла — исходное
    const back = loadGame(saveGame(loadGame(bytes)));
    expect(back.save).toEqual(s.save);
    expect(JSON.stringify(s.save)).not.toBe(JSON.stringify((await start()).save)); // что-то изменено
  });

  it('склады полны / пусты', async () => {
    const full = await get('stores-full'), empty = await get('stores-empty');
    for (const p of playerProvinces(full)) {
      const used = rawBuildingStock(p).reduce((a, x) => a + x, 0);
      expect(used).toBe(p.buildings.reduce((a, b) => a + Math.max(b.capacity, b.stock.reduce((x, y) => x + y, 0)), 0));
    }
    expect(playerProvinces(full).length).toBeGreaterThan(0);
    for (const p of playerProvinces(empty)) expect(rawBuildingStock(p).every(x => x === 0)).toBe(true);
  });

  it('казна 0, мана 300, стык года, без людей', async () => {
    expect(summary((await get('treasury-0')).save, PLAYER_TRIBE).treasury).toBe(0);
    expect(summary((await get('mana-300')).save, PLAYER_TRIBE).mana).toEqual([MANA_CONSOLE, MANA_CONSOLE, MANA_CONSOLE, MANA_CONSOLE, MANA_CONSOLE]);
    expect(playerPeople(await start())).toBeGreaterThan(0);
    expect(playerPeople(await get('no-people'))).toBe(0);
    // стык года: сутки → 1420/01/01 (календарь ✅ verified.md п. 4)
    const s = await open('view=table&state=built/year-edge');
    expect(dayToDate(s.state.save.game.realm.day)).toEqual(YEAR_EDGE);
    s.stepDay();
    expect(summary(s.state.save, 0).date).toBe('1420/01/01');
  });
});

describe('сессия лаборатории', () => {
  it('адрес с тактом воспроизводим: дважды одно и то же', async () => {
    const q = 'view=table&state=init&t=40&modules=economy=stub,ai=stub';
    const a = await open(q), b = await open(q);
    expect(a.ticks).toBe(40);
    expect(a.state.tick).toBe(40);
    expect(stateTablesHtml(a)).toBe(stateTablesHtml(b));
    expect(saveGame(a.state)).toEqual(saveGame(b.state));
  });

  it('game=run: время идёт (msPerDay 1000, шаг 83 333 мкс: resume в 1-м такте, сутки на 14-м); game=pause — стоит', async () => {
    const run = await open('view=table&state=init&t=14');
    expect(run.state.save.game.realm.msPerDay).toBe(1000);
    expect(summary(run.state.save, 0).date).toBe('1419/07/05');
    expect(run.log.map(r => r.events.map(e => e.type).join()).join(';')).toBe('resumed;days');
    const paused = await open('view=table&state=init&t=200&game=pause');
    expect(summary(paused.state.save, 0).date).toBe('1419/07/04');
    expect(paused.stepDay()).toBe(dayStepLimit(paused.state, paused.address.dt));
  });

  it('scale задаёт шкалу первым тактом; t в сутках не теряется при шаге', async () => {
    const s = await open('view=table&state=init&scale=100&t=1');
    expect(s.state.save.game.realm.msPerDay).toBe(10);
    expect(startCommands(parseAddress('game=pause'))).toEqual([]);
    const before = s.ticks;
    s.step();
    expect(s.ticks).toBe(before + 1);
  });

  it('журнал ограничен LOG_LIMIT; события печатаются', async () => {
    const s = await open('view=table&state=init&scale=100&t=300&dt=1000000');
    expect(s.log.length).toBeLessThanOrEqual(200);
    expect(formatEvent({ type: 'days', count: 2, day: 5 })).toBe('days count=2 day=5');
    expect(formatEvent({ type: 'paused' })).toBe('paused');
  });

  it('настоящий модуль из реестра виден как «настоящий»', async () => {
    const s = await openSession(cat, src, parseAddress('view=table&state=init&modules=clock=manual'));
    expect(moduleRows(s.modules).find(r => r.aspect === 'clock')).toEqual({ aspect: 'clock', impl: 'manual', stub: false });
  });

  it('реестр видов: table есть; таблицы содержат дату, казну, провинции, склады, людей по кастам, здания', async () => {
    expect(VIEWS.map(v => v.id)).toContain('table');
    expect(findView('нет')).toBeUndefined();
    const html = stateTablesHtml(await open('view=table&state=init'));
    for (const id of ['summary', 'date', 'tick', 'modules', 'tribes', 'provinces', 'people', 'buildings', 'events'])
      expect(html, id).toContain(`id="${id}"`);
    expect(html).toContain('казна 450');
    expect(html).toContain('Farm1');
    // числа как на Province Info (query.ts) и сырые — с подписью
    for (const h of ['corn (Stored)', 'вмест. складов', 'люди живые', 'призраки', 'строятся', 'сырое: Σ stock построек'])
      expect(html, h).toContain(h);
  });

  it('вид table на s6-year (призраки) и s1-orders (стройка): числа провинции игрока — из provinceSummary ядра', async () => {
    for (const [state, key] of [['oracle/s6-year', 'ghosts'], ['oracle/s1-orders', 'underConstruction']] as const) {
      const s = await open(`view=table&state=${state}&game=pause`);
      const sm = summary(s.state.save, 0);
      const home = sm.provinces.find(p => p.owner === 0)!;
      expect(home[key], state).toBeGreaterThan(0);
      const row = stateTablesHtml(s).match(new RegExp(`<tr><td>${home.index}</td><td>[^<]*</td><td>0</td>((?:<td>[^<]*</td>)*)</tr>`))!;
      const cells = [...row[1].matchAll(/<td>([^<]*)<\/td>/g)].map(m => m[1]);
      expect(cells.slice(0, 7).map(Number)).toEqual(home.stock);
      expect(cells.slice(7, 13).map(Number)).toEqual([home.storage.used, home.storage.total, home.buildings, home.underConstruction, home.people, home.ghosts]);
    }
  });

  it('файлов игры нет — понятная ошибка', async () => {
    await expect(openSession(cat, { files: memoryFiles({}), work: async () => null }, parseAddress('state=init'))).rejects.toThrow(/init\.dat/);
  });
});

