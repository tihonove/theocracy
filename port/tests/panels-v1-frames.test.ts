// Этап 16, кусок В1: хвосты ввода провинции против кадров эталона (stages/16-panels-rest/src/v1_frames.py, кадры —
// work/16-panels-rest/v1/frames/<набор>/<кадр>.png, манифест — stages/16-panels-rest/out/manifest-frames-v1.sha256).
// Состояние порта — after.tsg набора v1-new (сохранение в конце прогона) с правкой полей, названных в тесте.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame, type GameState, type Province } from '../src/core/index.ts';
import { infoValueRects, JOB_WIN, paintPanel, storageFiles, storagePanel, storageUiOf, type PanelUi } from '../src/view/panels/index.ts';
import { createFrame, rgb565, type Frame, type Rect } from '../src/view/index.ts';
import { exitFiles } from '../src/view/panels/windows/index.ts';
import { paintWindows, windowStack, type WindowsState } from '../src/app/panels/windows.ts';
import { LIMIT_FOCUS } from '../src/app/panels/input.ts';
import { jobLockAt, jobLockIdle, type JobLockUi } from '../src/app/panels/job-lock.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, infoFrame, panelCtx, PROVINCE } from './lib/panel-frames.ts';

export const V1 = join(workDir(), '16-panels-rest/v1');
export const v1Frame = (set: string, name: string) => {
  const b = readFileSync(join(V1, 'frames', set, `${name}.png`));
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
};
export const v1Has = (set: string) => existsSync(join(V1, 'frames', set, 'run.json'));
export const v1After = (): GameState => { const b = readFileSync(join(V1, 'frames/v1-new/after.tsg')); return loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), null); };
const prov = (st: GameState): Province => st.save.game.realm.provinces.items[PROVINCE]!;

const BAR: Rect = { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 }; // число: бегущая строка нижней полосы (как panels-a5-frames)
const CURSOR: Rect = { x: 684, y: 574, w: 64, h: 26 }; // число: курсор на нижней полосе (PARK сценария)
const FULL: Rect = { x: 0, y: 0, w: 800, h: 600 }; // число: экран
const slider = (k: number) => ({ x: JOB_WIN.x + 50, y: JOB_WIN.y + k * JOB_WIN.dy + 6 }); // число: точка правого щелчка (v1_frames.py SLIDER)

describe.runIf(v1Has('v1-new'))('замок работы окна наместника против кадров v1-new (cVOJobWindow::Notify 0x8084370)', () => {
  // сцена: правый щелчок по ползункам 0, 1, 2, 3 (на 3-м незапертой остаётся одна — работа 8 запирается сама), снова по 3
  const steps: [string, number | null][] = [['gov-on', null], ['lock-0', 0], ['lock-1', 1], ['lock-2', 2], ['lock-auto', 3], ['lock-undo', 3], ['lock-drag', null]];
  it('замки на кадрах = порт (вид +0x10c — Alfa бегунка), Job.flag после сцены = сохранению эталона', async () => {
    const st = v1After(), p = prov(st);
    const want = p.jobs.map(j => [j.type, j.flag]);
    for (const j of p.jobs) j.flag = false; // до сцены замков нет (наместник только что включён)
    let ui: JobLockUi = jobLockIdle();
    for (const [frame, k] of steps) {
      if (k !== null) {
        const c = await panelCtx(st, { jobLocked: ui.shown });
        const r = jobLockAt(c, ui, slider(k).x, slider(k).y);
        expect(r, frame).not.toBeNull();
        ui = r!.ui;
        for (const t of (r!.command as { jobs: number[] }).jobs) { const j = p.jobs.find(x => x.type === t)!; j.flag = !j.flag; } // исполнитель — экономика
      }
      const c = await panelCtx(st, { jobLocked: ui.shown } as Partial<PanelUi>);
      const f = infoFrame(c);
      dump(`v1-${frame}`, f);
      const d = diffArea(f, v1Frame('v1-new', frame), FULL, [...infoValueRects(c).map(v => v.rect), BAR, CURSOR]);
      console.log(`v1-new/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)} замки ${ui.shown}`);
      expect(d.residual, frame).toBe(0);
    }
    expect(p.jobs.map(j => [j.type, j.flag])).toEqual(want);
  });
});

/** Фон — кадр эталона (под окном живёт провинция), поверх — окна порта (как panels-bld-frames). */
export function frameOf(ref: { width: number; height: number; rgba: Uint8Array }): Frame {
  const f = createFrame();
  for (let i = 0; i < f.px.length; i++) f.px[i] = rgb565(ref.rgba[i * 4], ref.rgba[i * 4 + 1], ref.rgba[i * 4 + 2]); // число: RGBA
  return f;
}

describe.runIf(v1Has('v1-new'))('окно «понизить» против кадров v1-new (cVOSelectedMan / cVOSelectedMen::Notify, сообщение 0xe)', () => {
  for (const [frame, kind, after] of [['demote-win', 'demote', 'demote-no'], ['demote2-win', 'demote2', 'demote2-no']] as const) {
    it(`${frame}: окно ${kind === 'demote' ? 'BLDTEXT_DemoteConfirm' : 'BLDTEXT_DemoteConfirm2'} по центру — 100 % прямоугольника; после No окна нет`, async () => {
      const c = await panelCtx(v1After());
      await c.res.load(exitFiles());
      const w: WindowsState = { confirm: { kind, command: { type: 'menOrder', tribe: 0, province: PROVINCE, men: [], order: 'demote', code: 0x24 } } }; // число: труба 0x24
      const ref = v1Frame('v1-new', frame), f = frameOf(ref);
      paintWindows(f, w, c.res, null, null);
      const rect = windowStack(w).at(-1)!.rect;
      const d = diffArea(f, ref, rect);
      console.log(`v1-new/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual).toBe(0);
      expect(diffArea(f, v1Frame('v1-new', after), rect).residual).toBeGreaterThan(1000); // число: окна на кадре после No нет
    });
  }
});

describe.runIf(v1Has('v1-new'))('Storage Limit из Province Info провинции против кадров v1-new (кнопка Limit, 0x801 → FUN_081ac4b0)', () => {
  for (const [frame, up] of [['limit', 0], ['limit-up', 1]] as const) {
    it(`${frame}: Province Info + Storage Limit (▲ строки 0: ${up ? 'после двух щелчков' : 'нет'}) — весь экран вне полей правил`, async () => {
      const st = v1After();
      const u = storageUiOf(st, PROVINCE);
      // лимит строки 0: до сцены — 100 (как остальные строки); два щелчка ▲ (click сценария держит кнопку 50 мс — автоповтор
      // cVOValueBox vslot2 0x8080740) дали 110 = сохранение после Ok (исполнитель setStoreLimit — Realm, этап 10)
      expect(prov(st).storageLimit.slice(0, 6)).toEqual([110, 100, 100, 100, 100, 100]); // число: кадры limit / limit-up
      u.limits[0] = up ? 110 : 100; // число: то же
      const c = await panelCtx(st, { jobLocked: [0, 1, 2], focus: LIMIT_FOCUS }); // замки сцены lock-*; Limit — в фокусе (застыл под окном)
      await c.res.load(storageFiles());
      const f = infoFrame(c);
      paintPanel(f, storagePanel(u), c);
      dump(`v1-${frame}`, f);
      const d = diffArea(f, v1Frame('v1-new', frame), FULL, [...infoValueRects(c).map(v => v.rect), BAR, CURSOR]);
      console.log(`v1-new/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)} лимит ${u.limits[0]}`);
      expect(d.residual).toBe(0);
    });
  }
});
