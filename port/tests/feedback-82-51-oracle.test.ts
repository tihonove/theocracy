// Этап 82, замечание 51: шкала времени Realm против записи эталона (stages/82-feedback-19/src/oracle51.py; кадры и сохранения —
// work/82-feedback-19/oracle51, не в git, хеши — stages/82-feedback-19/out/manifest-51.sha256). По каждому кадру — место бегунка:
// полоса порта (верхняя полоса, дорожка, бегунок в x) совпала с кадром во всей области дорожки 104×30 ровно при одном x.
// Сохранения — мс на сутки (+0x1408) после перетаскивания. Нет записи — тесты пропускаются.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame } from '../src/core/index.ts';
import { blit, compareRgba, createFrame, knobX, REALM_TOPBAR, realmSliderDragTo, scaleOf, SLIDER } from '../src/view/index.ts';
import { MS_PER_DAY_AT_SCALE_1 } from '../src/core/index.ts';
import { workDir } from './lib/data.ts';
import { shellRes } from './lib/shell-frames.ts';

const DIR = join(workDir(), '82-feedback-19/oracle51');
const has = existsSync(join(DIR, 'L-save00.png'));

/** Кадр эталона → место бегунка (x кадра) или null (ни одно место не совпало целиком). */
async function knobIn(name: string): Promise<number | null> {
  const { res } = await shellRes();
  const b = readFileSync(join(DIR, `${name}.png`)), ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
  const top = res.image(REALM_TOPBAR), track = res.image(SLIDER.img), knob = res.image(SLIDER.knob);
  const area = { x: SLIDER.x, y: SLIDER.y, w: track.width, h: track.height };
  const hits: number[] = [];
  for (let k = 0; k <= track.width - knob.width; k++) {
    const f = createFrame();
    blit(f, top, 0, 0, top.pal, 'copy');
    blit(f, track, SLIDER.x, SLIDER.y, track.pal, 'key');
    blit(f, knob, SLIDER.x + k, SLIDER.y, knob.pal, 'key');
    const r = compareRgba(f, ref, area);
    if (r.matched === r.total) hits.push(SLIDER.x + k);
  }
  return hits.length === 1 ? hits[0] : null;
}

/** Кадр → (что сделано: точка взятия, x указателя; null — не взят) → значение по коду порта; место бегунка эталона. */
const X0 = SLIDER.x; // бегунок значения 1 — у левого края дорожки
const ROWS: readonly (readonly [frame: string, value: number])[] = [
  ['s1-key-b', 1], ['s1-paused', 1], // A-grab: курсор над бегунком (кадр без увода указателя) — не сверяем
  // A: взят за левый край (точка взятия 0), указатель X0 + d
  ['A-p1', realmSliderDragTo0(1)], ['A-p2', realmSliderDragTo0(2)], ['A-p5', realmSliderDragTo0(5)], ['A-p10', realmSliderDragTo0(10)],
  ['A-p60', realmSliderDragTo0(60)], ['A-p83', realmSliderDragTo0(83)], ['A-p200', realmSliderDragTo0(200)], ['A-m100', realmSliderDragTo0(-100)],
  ['A-p38', realmSliderDragTo0(38)], ['A-up', realmSliderDragTo0(38)], ['A-saved', 46],
  // B: взят за правый край бегунка значения 46 (точка взятия 20): место 37 + d
  ['B-p1', realmSliderDragTo0(37 + 1)], ['B-p2', realmSliderDragTo0(37 + 2)], ['B-p5', realmSliderDragTo0(37 + 5)],
  ['B-m60', realmSliderDragTo0(37 - 60)], ['B-p200', realmSliderDragTo0(37 + 200)], ['B-to340', realmSliderDragTo0(340 - X0)], ['B-up', realmSliderDragTo0(340 - X0)],
  // C: дорожка — бегунок стоит
  ['C-track-right', 51], ['C-track-left', 51], ['C-track-drag', 51], ['C-track-up', 51],
  // D: взят за середину (точка взятия 10) бегунка значения 51 (место 41)
  ['D-p1', realmSliderDragTo0(41 + 1)], ['D-m1', realmSliderDragTo0(41 - 1)], ['D-p3', realmSliderDragTo0(41 + 3)], ['D-m3', realmSliderDragTo0(41 - 3)],
  ['D-far', realmSliderDragTo0(41 + 20)], ['D-up', realmSliderDragTo0(41 + 20)],
  // K: клавиши n, m, b (FUN_081f9390) — значение ⌊1000/мс⌋
  ['K-n', 50], ['K-m', 100], ['K-b', 1],
  // сеанс 2: загрузка save00 (21 мс/сутки) — ⌊1000/21⌋ = 47, не 46
  ['L-save00', 47],
];
function realmSliderDragTo0(pos: number): number {
  // место бегунка pos от левого края дорожки = указатель − точка взятия − SLIDER.x (ресурсы не нужны: ход 83 проверен ниже)
  const travel = 83; // число: дорожка 104 − бегунок 21 (проверяется в тесте ниже)
  const p = Math.min(travel, Math.max(0, pos)), xx = Math.trunc((p * 0xffff) / travel) & 0xffff;
  return 1 + Math.trunc((xx * 99) / 0xffff);
}

describe.skipIf(!has)('замечание 51 против эталона (oracle51)', () => {
  it('ход 83; формула места совпадает с кодом порта', async () => {
    const { res } = await shellRes();
    expect(res.image(SLIDER.img).width - res.image(SLIDER.knob).width).toBe(83);
    for (let p = -5; p <= 90; p++) expect(realmSliderDragTo(res, 0, SLIDER.x + p)).toBe(realmSliderDragTo0(p));
  });
  it('место бегунка на каждом кадре = knobX(значение по коду порта)', async () => {
    const { res } = await shellRes();
    const got: Record<string, number | null> = {}, want: Record<string, number> = {};
    for (const [fr, v] of ROWS) { got[fr] = await knobIn(fr); want[fr] = knobX(res, v); }
    expect(got).toEqual(want);
  });
  it('сохранения: мс/сутки = ⌊1000/значение⌋ (46 → 21, 51 → 19, клавиша n → 20); загрузка — бегунок по ⌊1000/мс⌋', () => {
    const ms = (i: number) => loadGame(new Uint8Array(readFileSync(join(DIR, `saves/save0${i}.tsg`)))).save.game.realm.msPerDay;
    expect([ms(0), ms(1), ms(2)]).toEqual([21, 19, 20]);
    expect(scaleOf(ms(0), MS_PER_DAY_AT_SCALE_1)).toBe(47);
  });
});
