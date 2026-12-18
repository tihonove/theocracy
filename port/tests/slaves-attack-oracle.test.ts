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
import { compareScene, fromSave, REC, sceneNewGame, syncAt, type Cmp, type OScene } from './lib/slaves-attack.ts';

const GRACE = 4; // число: кадров — ворота логики cMan::Process (конец шага анимации) в начале тревоги (scenarios.md)
const DUMP = process.env.SA73_DUMP; // каталог для записей порта (stages/73-slaves-attack/out/records) — по желанию
const ARR = join(workDir(), '11-ai/scenarios/attack-player-men/arr.tsg');
const HUMAN = join(workDir(), 'human-saves/save01.tsg');

/** Окна сверки сцены: тревога (старт + GRACE … отбой у первого из двух − 1) и после отбоя (до конца боя у первого). */
function windows(sc: OScene, r: Cmp): { alarm: Cmp['timeline']; after: Cmp['timeline'] } {
  const tl = r.timeline;
  const offP = tl.find(t => !t[1])?.[0] ?? Infinity, offO = sc.flagOff ?? Infinity;
  const off = Math.min(offP, offO);
  return { alarm: tl.filter(t => t[0] > sc.start + GRACE && t[0] < off), after: tl.filter(t => t[0] >= Math.max(offP, offO)) };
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

  it.skipIf(!REC.scenes.C1 || !existsSync(ARR))('C1 c-capture (K1): рабы фермы и каменоломни при захвате', async () => {
    const sc = REC.scenes.C1;
    const p = await fromSave(loadGame(new Uint8Array(readFileSync(ARR))));
    syncAt(p, sc);
    const r = compareScene(p, sc, Math.min(sc.last, sc.start + 1500)); // число: кадров сверки
    dump('C1', sc, r);
    expect(r.cls / r.slaveFrames).toBeGreaterThan(0.9); // число: доля совпавших (захват — ИИ, у порта в свой кадр)
  }, 600_000);

  it.skipIf(!REC.scenes.H1 || !existsSync(HUMAN))('H1 h-spain: испанцы на сохранении человека', async () => {
    const sc = REC.scenes.H1;
    const p = await fromSave(loadGame(new Uint8Array(readFileSync(HUMAN))));
    syncAt(p, sc);
    const r = compareScene(p, sc, sc.battleEnd! - 1);
    dump('H1', sc, r);
    const w = windows(sc, r);
    expect(same(w.alarm)).toBe(w.alarm.length);
  }, 600_000);
});
