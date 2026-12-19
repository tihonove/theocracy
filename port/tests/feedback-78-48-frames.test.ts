// Этап 78, замечание 48: Province Info при наместнике против кадров эталона (stages/78-feedback-16/src/oracle48.py, набор a:
// новая партия → консоль `man governor 0 1` → i → кнопка наместника (gov-on) → OK → Lumberyard (Hut) у леса (built) → i
// (info-after-build) → OK → i (info-reopen)). Кадры — work/78-feedback-16/oracle48/a/ (не в git; манифест
// stages/78-feedback-16/out/manifest-oracle48.sha256); нет кадров — тесты пропускаются.
// Состояние порта — те же действия командами ядра: наместник — «консольный» человек (createManObject касты 7, как `man
// governor 0 1`), governor on (Governor_Enable), build Hut, provinceInfo (открытие — Governor_Run, правка этапа 78).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addManToList, createManObject, manIndexAllocator, resolveModules, stepInPlace, type Command, type GameState } from '../src/core/index.ts';
import { decodePng } from '@loaders/node/pngread.ts';
import { infoValueRects } from '../src/view/panels/index.ts';
import type { Rect } from '../src/view/index.ts';
import { C } from '../src/economy/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, infoFrame, panelCtx, PROVINCE } from './lib/panel-frames.ts';
import { hall, selap, start, typeId } from './lib/economy.ts';

const DIR = join(workDir(), '78-feedback-16/oracle48/a');
const have = existsSync(join(DIR, 'info-after-build.png'));
const ref = (name: string) => { const b = readFileSync(join(DIR, `${name}.png`)); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const mods = () => resolveModules('economy=original', REGISTRY);
const run = (s: GameState, ...commands: Command[]) => stepInPlace(s, { dtUs: 0, commands }, mods(), selap());
const CURSOR: Rect = { x: 684, y: 574, w: 64, h: 26 }; // число: курсор на нижней полосе (PARK (700, 590) сценария)
const BAR: Rect = { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 }; // число: бегущая строка полосы (BAR_TEXT этапа 6)
const JOB_BUILD = 7; // число: работа 7 — стройка

/** Новая партия, «консольный» наместник, наместник включён; `built` — ещё и стройка Hut (Lumberyard), затем открытие Info. */
function scene(built: boolean): GameState {
  const s = start(), p = hall(s);
  const gov = createManObject(C.Governor, 0, manIndexAllocator(s.save)(), s.save.game.tribes[0].unkRect, selap(), s.rng.main);
  addManToList(p.men[0]!, gov);
  run(s, { type: 'governor', tribe: 0, province: PROVINCE, on: true });
  if (built) run(s, { type: 'build', tribe: 0, province: PROVINCE, building: typeId('Hut'), x: 10, y: 20 },
    { type: 'provinceInfo', tribe: 0, province: PROVINCE });
  return s;
}

describe('замечание 48: Province Info при наместнике против эталона', () => {
  for (const [frame, built] of [['gov-on', false], ['info-after-build', true], ['info-reopen', true]] as const) {
    it.runIf(have)(frame, async () => {
      const s = scene(built);
      expect(!!hall(s).jobs.find(j => j.type === JOB_BUILD)!.unk10).toBe(built);
      const c = await panelCtx(s);
      const f = infoFrame(c);
      dump(`fb78-48-${frame}`, f);
      const d = diffArea(f, ref(frame), { x: 0, y: 0, w: 800, h: 600 }, [...infoValueRects(c).map(v => v.rect), BAR, CURSOR]);
      console.log(`${frame}: ${d.matched}/${d.total}, маски ${d.masked}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual, 'Province Info вне полей чисел правил').toBe(0);
    });
  }
  it.runIf(have)('без Governor_Run при открытии (как порт до правки) кадр info-after-build расходится — нет строки 7', async () => {
    const s = start(), p = hall(s);
    addManToList(p.men[0]!, createManObject(C.Governor, 0, manIndexAllocator(s.save)(), s.save.game.tribes[0].unkRect, selap(), s.rng.main));
    run(s, { type: 'governor', tribe: 0, province: PROVINCE, on: true }, { type: 'build', tribe: 0, province: PROVINCE, building: typeId('Hut'), x: 10, y: 20 });
    const c = await panelCtx(s);
    const d = diffArea(infoFrame(c), ref('info-after-build'), { x: 0, y: 0, w: 800, h: 600 }, [...infoValueRects(c).map(v => v.rect), BAR, CURSOR]);
    expect(d.residual).toBeGreaterThan(0);
    expect(d.box!.y).toBeGreaterThanOrEqual(0x11b + JOB_BUILD * 0x1d - 2); // число: строка 7 окна работ (и её Capacity)
  });
});
