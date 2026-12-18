// Этап 73, замечание 44: сценарии против записей эталона (stages/73-slaves-attack/src/oracle73.py; выжимка —
// tests/data/slaves-attack-73.json, digest73.py). Сцена порта: то же стартовое состояние, на кадре до тревоги — поля
// отслеживаемых рабов и чужие из записи (tests/lib/slaves-attack.ts syncAt), дальше кадры идут сами. Сверка по кадрам:
// класс раба (в здании / носит / идёт к месту работы / стоит), здание, цель команды носильщика, картинка груза; клетка — с
// допуском. Окно тревоги — до отбоя у обоих (бой у порта и у эталона кончается в разные кадры: путь и удары бойцов — модуль
// боя), после отбоя — до конца боя у обоих. Расхождения — stages/73-slaves-attack/out/scenarios.md.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame } from '../src/core/index.ts';
import { workDir } from './lib/data.ts';
import { compareScene, frame, fromSave, portMen, prov, REC, sceneNewGame, syncAt, type Cmp, type OScene, type PortSim } from './lib/slaves-attack.ts';

const GRACE = 4; // число: кадров — ворота логики cMan::Process (конец шага анимации) в начале тревоги (scenarios.md)
const PEACE = 574; // число: кадров мира у эталона до консоли (67…641)
const DUMP = process.env.SA73_DUMP; // каталог для записей порта (stages/73-slaves-attack/out/records) — по желанию
const HUMAN = join(workDir(), 'human-saves/save01.tsg');

/** Окна сверки сцены: тревога (старт + GRACE … отбой у первого из двух − 1) и после отбоя у обоих (до конца боя у первого). */
function windows(sc: OScene, r: Cmp): { alarm: Cmp['timeline']; after: Cmp['timeline'] } {
  const tl = r.timeline;
  const offP = tl.find(t => !t[1])?.[0] ?? Infinity, offO = sc.flagOff ?? Infinity;
  const off = Math.min(offP, offO);
  // конец боя у порта — через столько же кадров после отбоя, что у эталона (окно итогов; выход в Realm — ChangeToEmuMode)
  const endP = offP + (sc.battleEnd ?? Infinity) - (sc.flagOff ?? 0);
  return { alarm: tl.filter(t => t[0] > sc.start + GRACE && t[0] < off),
    after: tl.filter(t => t[0] >= Math.max(offP, offO) && t[0] < Math.min(endP, sc.battleEnd ?? Infinity)) };
}
/** Захват сцены K1: первый кадр эталона, где постройка стала племени 1 (FUN_081b0680 — только племя +0x3c 📖; у эталона —
 *  запись в память, событие capture-poke). Порт: то же поле перед этим кадром. */
function captured(sc: OScene): [number, number] {
  const hit = sc.frames.map(r => [r[0], Object.entries(r[5]).find(([, b]) => b[0] === 1)] as const).find(([, b]) => b);
  if (!hit) throw new Error('K1: захвата в записи нет');
  return [hit[0], +hit[1]![0]];
}
function captureAt(sc: OScene, p: () => PortSim): (f: number) => void {
  const [fc, bi] = captured(sc);
  return f => { if (f === fc - 1) prov(p()).buildings.find(b => b.index === +bi)!.tribe = 1; }; // число: племя захватчика
}
const same = (tl: Cmp['timeline']) => tl.filter(t => t[3] === t[4]).length;

function dump(id: string, sc: OScene, r: Cmp): void {
  if (!DUMP) return;
  mkdirSync(DUMP, { recursive: true });
  const tl = r.timeline.filter((t, k) => k === 0 || t.slice(1).join() !== r.timeline[k - 1].slice(1).join());
  writeFileSync(join(DUMP, `port-${id}.json`), JSON.stringify({ scene: id, tracked: sc.tracked, ...r, timeline: tl }));
}

describe('замечание 44: рабы при нападении — сценарии против эталона', () => {
  it.skipIf(!REC.scenes.A1)('A1 a-newgame: враг вошёл — носильщики бросают команду, идут к стройке; внутри остаются; новых нет', async () => {
    const sc = REC.scenes.A1;
    const r = compareScene(await sceneNewGame(sc), sc, sc.battleEnd! - 1);
    dump('A1', sc, r);
    const w = windows(sc, r);
    expect(r.timeline[0][1]).toBe(1); // флаг — в том же кадре, что у эталона (1390)
    expect(w.alarm.length).toBeGreaterThan(100); // число: кадров тревоги в сверке
    expect(same(w.alarm)).toBe(w.alarm.length); // все рабы того же класса каждый кадр
    expect(r.posMax).toBeLessThanOrEqual(3); // число: людских клеток — путь (модуль боя)
    expect(w.alarm.filter(t => t[3].includes('c')).length).toBe(0); // после ворот никто не носит
    // первые кадры: люди экономики — после шага 4 (как у оригинала), отставания на кадр нет; кадр флага — как у эталона
    expect(r.timeline[0][3]).toBe(r.timeline[0][4]);
    expect(r.slaveFrames - r.cls).toBeLessThanOrEqual(1); // число: 1 раб-кадр — ворота анимации носильщика 840 (scenarios.md)
  }, 300_000);

  for (const id of ['V1', 'V2'] as const) {
    it.skipIf(!REC.scenes[id])(`${id} a-visits: тревога и отбой (заход ${id === 'V1' ? 1 : 2})`, async () => {
      const sc = REC.scenes[id];
      const r = compareScene(await sceneNewGame(sc), sc, sc.battleEnd! - 1);
      dump(id, sc, r);
      const w = windows(sc, r);
      expect(same(w.alarm)).toBe(w.alarm.length);
      expect(same(w.after)).toBe(w.after.length);
    }, 300_000);
  }

  it.skipIf(!REC.scenes.K1)('K1 k-capture: стройку с рабами внутри захватили (племя 1) — рабы выходят без работы, своими; цикла нет', async () => {
    const sc = REC.scenes.K1;
    const p = await sceneNewGame(sc);
    const inside = sc.tracked.filter(i => sc.slave0[i]?.[0]);
    const r = compareScene(p, sc, sc.battleEnd! - 1, captureAt(sc, () => p));
    dump('K1', sc, r);
    const fc = captured(sc)[0], w = windows(sc, r);
    // выход — в ворота логики каждого (FUN_081b4140): у эталона в fc + 2 … fc + 5, у порта раньше — окно GRACE после захвата
    const alarm = w.alarm.filter(t => t[0] < fc || t[0] > fc + GRACE + 1); // число: кадр захвата и ворота
    expect(same(alarm)).toBe(alarm.length);
    expect(same(w.after)).toBe(w.after.length);
    const men = portMen(p);
    for (const i of inside) { // вышли, место работы снято (+0x20c = 0 у эталона), племя своё, внутрь не вернулись
      const m = men.get(i)!;
      expect([m.building, m.workBuilding ?? 0, m.tribe], `${i}`).toEqual([0, 0, 0]);
    }
    // враг сдался (Province_TransferTribe: его постройки — победителю) — стройка снова своя: у эталона в кадре 1285 ✅
    expect(prov(p).buildings.find(b => b.index === captured(sc)[1])!.tribe).toBe(0);
  }, 300_000);

  it.skipIf(!REC.scenes.H1 || !existsSync(HUMAN))('H1 h-spain: испанцы на сохранении человека', async () => {
    const sc = REC.scenes.H1;
    const p = await fromSave(loadGame(new Uint8Array(readFileSync(HUMAN))));
    syncAt(p, sc);
    const r = compareScene(p, sc, sc.battleEnd ? sc.battleEnd - 1 : sc.last); // испанцы не сдаются — тревога до конца записи
    dump('H1', sc, r);
    const w = windows(sc, r);
    expect(w.alarm.length).toBeGreaterThan(1000); // число: кадров тревоги в сверке (испанцы живы до конца записи)
    expect(same(w.alarm)).toBe(w.alarm.length);
    expect(r.cls).toBe(r.slaveFrames); // 89 рабов с работой: все внутри всю тревогу — и у эталона, и у порта
    // В этом сохранении носильщиков нет и в мире: у эталона в кадрах 67…641 (до консоли) ни один раб с работой не выходил,
    // у порта за PEACE кадров без испанцев — тоже. Сцена проверяет «внутри — остаются» на 89 рабах (scenarios.md, H1).
    const q = await fromSave(loadGame(new Uint8Array(readFileSync(HUMAN))));
    syncAt(q, { ...sc, foes: {} });
    for (let k = 0; k < PEACE; k++) frame(q);
    expect([...portMen(q).values()].filter(m => sc.tracked.includes(m.index) && !m.building).length).toBe(0);
  }, 600_000);
});
