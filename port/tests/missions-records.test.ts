// Сценарии против записей эталона (stages/12-missions/out/scenarios.md, срезы out/records/<id>.json — кусок Б):
// обработчик миссий порта, прогнанный по суткам записи, против памяти обработчика оригинала на каждую дату Realm
// (даты и флаги 12 миссий, 4 таймера, счётчик высадок realm+0x838). Владельцы провинций берутся из записи (подмостки
// `owner 0` эталона); прыжки `date` — строка, где сутки обработчика не сдвинулись. ГСЧ раннего прихода — состояние записи
// в момент снимка строки: снимок с датой D сделан после суток D−1 и до «после суток» кадра (Spain_CheckEarlyArrival);
// spain-early: d = 912 — первый Rnd из (0, 42), база — новая дата Realm 518060 ✅ (как formulas §4.2).
// Записи с входом в провинцию и концом партии (m3-scroll, m3-win, enter-*, defeat-*, after-win) — missions-records-province.test.ts.
// «До» — work/12-missions/scenarios/start/t01.tsg; нет файла — тесты пропускаются.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadGame, type GameState } from '../src/core/index.ts';
import { checkGameEnd, dailyTick, earlyArrival, landingsLeft, timer, sync } from '../src/missions/index.ts';
import { readAbs, workDir } from './lib/data.ts';
import { mctx, selap, start } from './lib/missions.ts';

const RECORDS = resolve(dirname(fileURLToPath(import.meta.url)), '../../stages/12-missions/out/records');
const T01 = join(workDir(), '12-missions/scenarios/start/t01.tsg');

interface Row {
  day: number; cur: number; rng: [number, number];
  missions?: number[][]; timers?: (number | null)[][]; spainEntered?: number; owners?: number[];
}
interface Rec { id: string; src: string; gameEnd: unknown; trace: Row[] }

/** Мой обработчик в формате записи: миссия [день, complete, active, initialized, timeIsActive, firstTime] (без endDelay и
 *  finished — их нет в .tsg), таймер [день, missionNo, fired, armed, landingsLeft|null]. */
function mine(s: GameState) {
  const h = s.save.game.missions;
  return {
    missions: h.missions.map(m => [m.day, ...m.flags]),
    timers: h.timers.map((t, k) => [t.day, ...t.flags, t.extra.length ? landingsLeft(timer(s, k)) : null]),
    spainEntered: s.save.game.realm.unk838,
  };
}
const theirs = (r: Row) => ({
  missions: r.missions!.map(m => [m[0], m[1], m[2], m[3], m[4], m[7]]), // число: поля среза — день, complete, active, initialized, timeIsActive, firstTime
  timers: r.timers!, spainEntered: r.spainEntered!,
});

/** Прогон записи: возвращает число сверенных строк. */
function replay(rec: Rec): { rows: number; s: GameState } {
  const P = selap();
  const fromNew = rec.id === 'start';
  const s = fromNew ? start() : loadGame(readAbs(T01));
  const c = mctx(s, P);
  const setOwners = (o?: number[]) => { if (o) o.forEach((t, i) => { s.save.game.realm.provinces.items[i].owner = t; }); };
  let rows = 0, last = fromNew ? -1 : rec.trace[0].cur;
  if (!fromNew) setOwners(rec.trace[0].owners); // правка «до» (spain-early) — владельцы первой строки
  let known: Row | null = fromNew ? null : rec.trace[0];
  for (const r of fromNew ? rec.trace : rec.trace.slice(1)) {
    const stepped = r.cur !== last;
    if (stepped) {
      setOwners(r.owners);
      for (let d = s.save.game.realm.day; d <= r.cur; d++) dailyTick(s, c, d);
      last = r.cur;
    }
    s.save.game.realm.day = r.day; // после суток — или консоль `date` (сутки обработчика не шли)
    sync(s);
    if (r.missions) known = r; // строка без полей — ничего не изменилось с прошлой полной
    if (known) {
      expect(mine(s), `${rec.id} ${r.day}`).toEqual(theirs(known));
      rows++;
    }
    // снимок записи — до «после суток» (Spain_CheckEarlyArrival): ГСЧ — состояние строки
    if (stepped) {
      c.rng.x = r.rng[1];
      earlyArrival(s, c);
    }
  }
  return { rows, s };
}

const IDS = ['start', 'conds', 'm11-m9', 'm1-walk', 'm1-skip', 'spain', 'spain-early', 'spain-win'];
const have = (id: string) => existsSync(join(RECORDS, `${id}.json`)) && (id === 'start' || existsSync(T01));
const rec = (id: string): Rec => JSON.parse(readFileSync(join(RECORDS, `${id}.json`), 'utf8')) as Rec;

describe('обработчик миссий против записей эталона (scenarios.md, кусок Б)', () => {
  for (const id of IDS) {
    it.skipIf(!have(id))(`${id}: даты и флаги миссий, таймеры, realm+0x838 на каждой строке трассы`, () => {
      const { rows } = replay(rec(id));
      expect(rows).toBeGreaterThan(0);
    });
  }
  it.skipIf(!have('spain-win'))('spain-win: YOU WIN на 6-й высадке (realm+0x838 = 6, испанских провинций нет)', () => {
    const { s } = replay(rec('spain-win'));
    expect(s.save.game.realm.unk838).toBe(2 * selap().SPAIN_UNITS_BY_PROV);
    expect(checkGameEnd(s, mctx(s))).toEqual({ result: 'won', code: 2 }); // число: код YOU WIN
  });
});
