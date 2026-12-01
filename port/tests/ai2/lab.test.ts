// Этап 44, критерий 5: лаборатория своего ИИ — вид `ai2` (src/app/ai2-lab.ts) по состояниям каталога этапа
// (states/built/ai2.ts, не меньше 10) под ai=own. Провинция племени своего ИИ открывается, время Realm идёт, за N суток
// свой ИИ отдаёт команды хозяйства, они исполняются (журнал вида), на кадре и в таблицах видно хозяйство (стройка,
// люди на работах, запасы). При ai=original журнал пуст и карт вид не грузит (поведение оригинала не меняется).
// Снимки (регрессия картинки): таблицы вида и sha256 кадра — tests/__snapshots__/ai2-lab/.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { buildingName, loadGame, saveGame } from '../../src/core/index.ts';
import { ai2Camera, ai2Journal, ai2Province, ai2TablesHtml, ai2Tribe, commandText, ownProvinceList } from '../../src/app/ai2-lab.ts';
import { provinceLabFrame } from '../../src/app/lab-views.ts';
import { buildCatalog, type StateSource } from '../../src/lab/catalog.ts';
import { parseAddress } from '../../src/lab/address.ts';
import { openSession, type Session } from '../../src/lab/session.ts';
import { findView, VIEWS } from '../../src/lab/views.ts';
import { readOracleDescs } from '../../src/lab/node/work-plugin.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../../src/registry.ts';
import { AI2_STATES, AI2_STATE_TRIBE } from '../../states/built/ai2.ts';
import { BUILT_STATES } from '../../states/built/index.ts';

const files = diskFiles();
const src: StateSource = { files, work: async () => null, human: () => null };
const cat = buildCatalog(readOracleDescs());
const OWN = PLAY_MODULES.replace('ai=original', 'ai=own');
/** Адрес вида: состояние каталога, все модули игры с ai=own, время идёт, шкала 100 (10 мс на сутки — 8 суток за кадр 83 мс). */
const address = (id: string, ai = OWN, extra = '') => parseAddress(`view=ai2&state=built/${id}&modules=${ai}&game=run&scale=100${extra}`); // число: шкала времени
const open = (id: string, ai = OWN, extra = '') => openSession(cat, src, address(id, ai, extra), undefined, findView('ai2')!.open!.bind(findView('ai2')));
/** Такты до `days` суток Realm (не больше `limit`). */
function runDays(s: Session, days: number, limit = 400): void { // число: предел тактов
  const d0 = s.state.save.game.realm.day;
  for (let k = 0; k < limit && s.state.save.game.realm.day - d0 < days; k++) s.step();
}

describe('состояния своего ИИ в каталоге (states/built/ai2.ts)', () => {
  it('не меньше 10, в общем каталоге, с описанием и пометками; у испорченных — племя', () => {
    expect(AI2_STATES.length).toBeGreaterThanOrEqual(10);
    for (const b of AI2_STATES) {
      expect(BUILT_STATES, b.id).toContain(b);
      expect(b.description, b.id).toMatch(/📖|✅|❓|ai2Materialize/);
      if (b.id !== 'ai2-start') expect(AI2_STATE_TRIBE[b.id], b.id).toBeGreaterThan(0);
    }
  });
  it('ai2-no-stores: у племени 4 нет ни одного неснесённого склада; у прочих склады есть', async () => {
    const s = await open('ai2-no-stores');
    const P = s.state.save.game.realm.provinces.items;
    const stores = (t: number) => P.filter(p => p.owner === t).reduce((a, p) => a + p.buildings.filter(b => b.tribe === t && !b.unkB9 && /^(Store[123]|Mstore)$/.test(buildingName(b.type))).length, 0);
    expect(stores(AI2_STATE_TRIBE['ai2-no-stores'])).toBe(0);
    expect(stores(3)).toBeGreaterThan(0); // число: соседнее племя не тронуто
  }, 120_000);
  it('вид ai2 — в реестре лаборатории', () => {
    expect(VIEWS.map(v => v.id)).toContain('ai2');
  });
});

describe('вид ai2 под ai=own: каждое состояние открывается, сутки идут, свой ИИ исполняет команды хозяйства', () => {
  for (const b of AI2_STATES) it(b.id, async () => {
    const s = await open(b.id);
    expect(s.modules.ai.impl).toBe('own');
    const j = ai2Journal(s);
    expect(j.maps.total).toBeGreaterThan(0);
    expect(j.maps.loaded).toBe(j.maps.total); // карты своих провинций загружены (Б-1)
    const tribe = ai2Tribe(s), prov = ai2Province(s);
    expect(s.state.save.game.realm.provinces.items[prov].owner).toBe(tribe);
    runDays(s, 10); // число: сутки — за два срока каждой провинции (ECON_PERIOD = 5)
    expect(s.state.screen.kind).toBe('realm');
    expect(j.executed, b.id).toBeGreaterThan(0);
    expect(j.rows.some(r => r.tribe === tribe && r.ok), b.id).toBe(true);
    expect(j.rejected, b.id).toBe(0);
    const h = ai2TablesHtml(s);
    expect(h).toContain('id="ai2-journal"');
    expect(h).toContain(`<b id="ai2-impl">own</b>`);
    expect(loadGame(saveGame(s.state)).save.game.realm.day).toBe(s.state.save.game.realm.day);
  }, 120_000); // число: сборка состояния и 10 суток
});

describe('вид ai2: хозяйство видно — стройка, люди на работах, запасы', () => {
  it('ai2-no-wood: за 30 суток племя 4 ставит лесопилку (build исполнен), на кадре провинции — новая постройка', async () => {
    const s = await open('ai2-no-wood');
    const tribe = ai2Tribe(s);
    expect(tribe).toBe(AI2_STATE_TRIBE['ai2-no-wood']);
    const P = s.state.save.game.realm.provinces.items;
    const before = new Map(ownProvinceList(s.state).map(i => [i, P[i].buildings.length]));
    const placed: number[] = [];
    s.observers.push(x => { for (const e of x.last) if (e.type === 'buildingPlaced') placed.push((e as { province: number }).province); });
    runDays(s, 30); // число: сутки
    const j = ai2Journal(s);
    const builds = j.rows.filter(r => r.tribe === tribe && r.cmd.type === 'build' && r.ok);
    expect(builds.length).toBeGreaterThan(0);
    expect(commandText(builds[0].cmd)).toMatch(/^Hut в \(\d+, \d+\)$/);
    const i = builds[0].province!;
    expect(P[i].buildings.length).toBeGreaterThan(before.get(i)!);
    // кадр провинции со стройкой отличается от кадра до неё
    const s0 = await open('ai2-no-wood');
    const f0 = await provinceLabFrame(s0.files, 'province', s0.state, ai2Camera(s, i)); // та же камера, что после
    const h0 = createHash('sha256').update(f0.px).digest('hex');
    const f1 = await provinceLabFrame(s.files, 'province', s.state, ai2Camera(s, i));
    expect(createHash('sha256').update(f1.px).digest('hex')).not.toBe(h0);
    const h = ai2TablesHtml(s, i);
    expect(h).toMatch(/стройка, осталось \d+|Hut/);
  }, 180_000);
  it('ai2-start: люди идут на работы (работают растёт), команд всех видов хозяйства', async () => {
    const s = await open('ai2-start', OWN, '&tribe=1');
    const work = (x: Session) => Number(/data-k="work">(\d+)</.exec(ai2TablesHtml(x))![1]);
    const w0 = work(s);
    runDays(s, 10); // число: сутки
    expect(work(s)).toBeGreaterThan(w0);
    const j = ai2Journal(s);
    expect(j.byType.assignWorkers ?? 0).toBeGreaterThan(0);
  }, 120_000);
});

describe('вид ai2 при ai=original: журнал пуст, карт не грузит', () => {
  it('ai2-start + PLAY_MODULES', async () => {
    const s = await open('ai2-start', PLAY_MODULES);
    runDays(s, 10); // число: сутки
    const j = ai2Journal(s);
    expect(j.total).toBe(0);
    expect(j.maps).toEqual({ loaded: 0, total: 0 });
    expect(ai2TablesHtml(s)).toContain('не свой: журнал пуст');
  }, 120_000);
});

describe('снимки (регрессия): таблицы вида ai2 и кадр провинции', () => {
  it('ai2-no-schools, 10 суток: таблицы и sha256 кадра', async () => {
    const s = await open('ai2-no-schools');
    runDays(s, 10); // число: сутки
    await expect(ai2TablesHtml(s)).toMatchFileSnapshot('../__snapshots__/ai2-lab/ai2-no-schools-10d.html');
    const f = await provinceLabFrame(s.files, 'province', s.state, ai2Camera(s, ai2Province(s))); // кадр вида: камера на стройке
    await expect(JSON.stringify({ 'ai2-no-schools-10d': createHash('sha256').update(f.px).digest('hex') }, null, 1))
      .toMatchFileSnapshot('../__snapshots__/ai2-lab/frames.json');
  }, 120_000);
});
