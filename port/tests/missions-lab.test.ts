// Лаборатория этапа 12 (критерий 4): виды окон миссий, список миссий, высадка испанцев на Realm — на состояниях этапа
// (states/built/missions.ts, mission-windows.ts) с missions=original и заглушками остальных модулей; снимки кадров — регрессия.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { parseAddress } from '../src/lab/address.ts';
import { findView } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { infoTextOf, MISSION_LAB_VIEWS, missionLabFrame, missionLabOpts, missionTablesHtml } from '../src/app/missions/lab.ts';
import { MISSION_STATES } from '../states/built/missions.ts';
import { MISSION_WINDOW_STATES } from '../states/built/mission-windows.ts';
import { Resources, UNIT_SPRITE } from '../src/view/index.ts';
import { menOf, type GameEvent } from '../src/core/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const IDS = [...MISSION_STATES, ...MISSION_WINDOW_STATES].map(b => b.id);
const open = (id: string, extra = '') => openSession(cat, src, parseAddress(`view=missions&state=built/${id}&modules=missions=original${extra}`));
const hash = (f: { px: Uint16Array }) => createHash('sha256').update(f.px).digest('hex').slice(0, 16); // число: 16 знаков хватает
const DAY_TICKS = 14; // число: сутки при 1000 мс/сутки и dt 83333 мкс — 13 тактов (12·83333 < 1e6), +1 — resume в 1-м такте

describe('адрес видов и текст окна', () => {
  it('text, m+kind, early, result; без них — последнее окно журнала, иначе mission03_info', () => {
    const q = (s: string) => missionLabOpts(new URLSearchParams(s));
    expect(infoTextOf('mission-info', q('text=mission11_info'))).toBe('mission11_info');
    expect(infoTextOf('mission-info', q('m=1'))).toBe('mission01_info');
    expect(infoTextOf('mission-info', q('m=1&kind=s&early=1'))).toBe('mission01_text_s1');
    expect(infoTextOf('mission-info', q('m=9&kind=i'))).toBe('mission09_text_i0');
    expect(infoTextOf('mission-outcome', q(''))).toBe('mission03_text_f0');
    expect(infoTextOf('mission-outcome', q('m=5&result=1'))).toBe('mission05_text_e0');
    expect(infoTextOf('mission-info', q(''))).toBe('mission03_info');
    const log: GameEvent[] = [{ type: 'missionInfo', mission: 1, text: 'mission01_info', bg: 'n1', overlay: 'lib' }, { type: 'enteredProvince', province: 3 }];
    expect(infoTextOf('mission-info', q(''), log)).toBe('mission01_info');
    expect(q('prov=11&code=2&scroll=10')).toMatchObject({ prov: 11, code: 2, scroll: 10 });
  });
});

describe('виды этапа на состояниях этапа (missions=original, остальное — заглушки)', () => {
  it('состояний этапа не меньше 10; виды в реестре лаборатории', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(10);
    for (const v of ['missions', ...MISSION_LAB_VIEWS]) expect(findView(v), v).toBeDefined();
  });

  it('каждый вид открывается на каждом состоянии этапа', { timeout: 600_000 }, async () => {
    for (const id of IDS) {
      const s = await open(id);
      expect(s.modules.missions.impl).toBe('original');
      expect(s.modules.economy.impl).toBe('stub');
      expect(missionTablesHtml(s.state)).toContain('id="missions-list"');
      for (const v of MISSION_LAB_VIEWS) {
        const f = await missionLabFrame(s.files, v, s.state, {});
        expect(f.px.some(p => p !== 0), `${id} × ${v}`).toBe(true);
      }
    }
  });

  it('сутки на заглушках: окно из журнала сессии — брифинг М1', { timeout: 120_000 }, async () => {
    const s: Session = await open('mw-m1-eve', `&t=${DAY_TICKS}`);
    const log = s.log.flatMap(r => r.events);
    expect(infoTextOf('mission-info', {}, log)).toBe('mission01_info');
    const a = await missionLabFrame(s.files, 'mission-info', s.state, {}, log), b = await missionLabFrame(s.files, 'mission-info', s.state, { text: 'mission01_info' });
    expect(hash(a)).toBe(hash(b));
  });
});

describe('итог миссии в сессии лаборатории', () => {
  it('mw-m3-fail-enter: вход в 28 командой адреса → итог «провал» М3 в журнале (26 кадров ✅ Б2)', { timeout: 120_000 }, async () => {
    const s = await open('mw-m3-fail-enter', '&cmd=enterProvince:province=28&t=40'); // число: провинция 28, 40 тактов
    expect(infoTextOf('mission-info', {}, s.log.flatMap(r => r.events))).toBe('mission03_text_f0');
  });
});

describe('лаборатория даёт миссиям misiNNN.man (World.gameText, src/lab/world.ts — как /play.html)', () => {
  it('m5-enter: вход в 23 командой адреса — misi005: 20 людей игрока поставлены, предупреждений нет', { timeout: 120_000 }, async () => {
    const s = await open('m5-enter', '&cmd=enterProvince:province=23&t=2'); // число: провинция 23, 2 такта
    const ev = s.log.flatMap(r => r.events);
    expect(ev.filter(e => e.type === 'missionWarning')).toEqual([]);
    expect(ev.some(e => e.type === 'missionInfo' && (e as { text: string }).text === 'mission05_text_s0')).toBe(true);
    const n = menOf(s.state.save.game.realm.provinces.items[23].men[0]).length; // число: провинция 23, племя игрока
    expect(n).toBeGreaterThanOrEqual(20 + 10); // число: misi005 — 20 своих ✅ С13, + 10 мечников подмостков
  });
});

describe('высадка испанцев на Realm', () => {
  it('спрайт отряда Realm знает палитру племени 6 (испанцы)', async () => {
    const res = new Resources(src.files);
    await res.load([UNIT_SPRITE]);
    expect(res.sprite(UNIT_SPRITE).pal.length).toBeGreaterThan(6); // число: племя 6
  });

  it('накануне первой высадки → сутки: отряд племени 6 в таблице и на карте Realm', { timeout: 120_000 }, async () => {
    const before = await open('spain-first-eve');
    const s = await open('spain-first-eve', `&t=${DAY_TICKS}`);
    const ev = s.log.flatMap(r => r.events).find(e => e.type === 'spainLanding');
    expect(ev).toMatchObject({ type: 'spainLanding', first: true, timer: 2 }); // число: Spain0
    const html = missionTablesHtml(s.state);
    expect(html).toContain('id="spain-landed">1<');
    expect(/<table id="missions-spain">.*?<\/tr><tr>/.test(html)).toBe(true);
    const a = await missionLabFrame(s.files, 'mission-landing', before.state), b = await missionLabFrame(s.files, 'mission-landing', s.state);
    expect(hash(a)).not.toBe(hash(b)); // на карте появился отряд (дата в полосе тоже сменилась)
    // окно первой высадки — из журнала сессии: missionSpain_info_1 (М10 не выиграна), n1 + sp2 ✅ кадр spain-win/brief-554502
    expect(infoTextOf('mission-info', {}, s.log.flatMap(r => r.events))).toBe('missionSpain_info_1');
  });
});

describe('снимки (регрессия): кадры видов этапа', () => {
  it('sha256 пикселей', { timeout: 300_000 }, async () => {
    const out: Record<string, string> = {};
    const day1 = await open('missions-day1');
    for (const v of MISSION_LAB_VIEWS) out[`missions-day1/${v}`] = hash(await missionLabFrame(day1.files, v, day1.state, {}));
    for (const [k, o] of [['m1-info', { m: 1 }], ['m5-win', { m: 5, result: 1 }], ['spain', { text: 'missionSpain_info_0' }], ['win', { code: 2 }], ['spain-end', { code: 0 }]] as const)
      out[`missions-day1/${k}`] = hash(await missionLabFrame(day1.files, 'code' in o ? 'mission-gameend' : 'result' in o ? 'mission-outcome' : 'mission-info', day1.state, o));
    for (const id of ['m5-enter', 'm3-eve']) { const s = await open(id); out[`${id}/mission-objectives`] = hash(await missionLabFrame(s.files, 'mission-objectives', s.state, { prov: id === 'm5-enter' ? 23 : 28 })); } // число: провинции 23, 28
    const sp = await open('spain-first-eve', `&t=${DAY_TICKS}`);
    out['spain-first-eve+1/mission-landing'] = hash(await missionLabFrame(sp.files, 'mission-landing', sp.state));
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/missions-lab/frames.json');
  });
});
