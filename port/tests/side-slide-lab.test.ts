// Этап 24, кусок Д: вид лаборатории panel-slide (src/app/side-slide-lab.ts) и состояния каталога built/slide-* — открываются
// через реестр лаборатории на заглушках модулей, кадр считается в node; фазы выезда — как в коде (cVOSidePanel::vslot2
// 0x080fd1e0); в покое кадр вида = кадру панели этапа 14 / экрану без панели (кадры панелей в покое не меняются).
import { describe, expect, it } from 'vitest';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { SLIDE_STATES } from '../states/built/slide.ts';
import { loadGame } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { panelLabFrame } from '../src/app/panel-lab.ts';
import { slideLabFrame, slideLabOpts, slideOffsetOf, slidePhases, slideStatus } from '../src/app/side-slide-lab.ts';
import { findView } from '../src/lab/views.ts';
import { provinceLabFrame } from '../src/app/lab-views.ts';
import { gameFile } from './lib/data.ts';

const init = () => loadGame(gameFile('data/campaign/init.dat'));
const st = (id: string) => SLIDE_STATES.find(b => b.id === id)!.build(init());
const same = (a: Uint16Array, b: Uint16Array) => a.length === b.length && a.every((v, i) => v === b[i]);

describe('вид panel-slide и состояния built/slide-*', () => {
  it('состояния в каталоге, с пометками; вид в реестре лаборатории', () => {
    expect(SLIDE_STATES.length).toBeGreaterThanOrEqual(3);
    for (const b of SLIDE_STATES) { expect(BUILT_STATES).toContain(b); expect(b.description).toMatch(/📖|✅|❓/); }
    expect(findView('panel-slide')).toBeDefined();
  });

  it('фазы: скрыта → 160, 145 … 10, 0, стоп; видна → 0, 15 … 160, стоп; звук — ensure+play, ensure…, ensure+stop', () => {
    const open = slidePhases(false), close = slidePhases(true);
    expect(open.map(p => p.off)).toEqual([160, 145, 130, 115, 100, 85, 70, 55, 40, 25, 10, 0, 0]);
    expect(open.map(p => p.win).slice(1, 12)).toEqual([785, 770, 755, 740, 725, 710, 695, 680, 665, 650, 640]); // ✅ ev=cam build-1
    expect(close.map(p => p.off)).toEqual([0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 160, 160]);
    expect(open[1].sound).toEqual(['ensure', 'play']);
    expect(open[12].sound).toEqual(['ensure', 'stop']);
    expect(open[12].moving).toBe(false);
  });

  it('адрес: phase от panelToggle состояния, dir, slide напрямую', () => {
    const q = (s: string) => slideLabOpts(new URLSearchParams(s));
    expect(slideOffsetOf(st('slide-hidden'), q('phase=5'))).toBe(85);
    expect(slideOffsetOf(st('slide-shown'), q('phase=3'))).toBe(45);
    expect(slideOffsetOf(st('slide-shown'), q('phase=3&dir=open'))).toBe(115);
    expect(slideOffsetOf(st('slide-hidden'), q('phase=99'))).toBe(0);
    expect(slideOffsetOf(st('slide-hidden'), q('slide=33'))).toBe(33);
    expect(slideStatus(st('slide-far'), q('phase=1'))).toBe('экран: panel-slide; панель приезжает; кадр 1: сдвиг 145, окно карты 785, slider3: ensure+play');
    expect(slideStatus(st('slide-far'), q('phase=12'))).toContain('кадр 12: сдвиг 0, окно карты 640, slider3: ensure+stop (стоит)');
  });

  it('кадр в покое = кадрам этапа 14: сдвиг 0 — panel-side / panel-build, сдвиг 160 — провинция без панели', async () => {
    const app = await AppSession.open(diskFiles());
    const s = st('slide-hidden');
    const a = await slideLabFrame(app.files, s, { slide: 0 });
    const aPx = a.px.slice();
    const b = await panelLabFrame(app.files, 'panel-side', s, {});
    expect(same(aPx, b.px)).toBe(true);
    const c = (await slideLabFrame(app.files, s, { slide: 0, child: 'build' })).px.slice();
    expect(same(c, (await panelLabFrame(app.files, 'panel-build', s, {})).px)).toBe(true);
    const d = (await slideLabFrame(app.files, s, { slide: 160 })).px.slice();
    expect(same(d, (await provinceLabFrame(app.files, 'province', s, { panel: 0 })).px)).toBe(true);
  }, 120_000);

  it('посреди выезда: панель с ребёнком — на 640 + сдвиг (столбец панели x переезжает в x + сдвиг), левее — окно карты', async () => {
    const app = await AppSession.open(diskFiles());
    const s = st('slide-hidden');
    const rest = (await slideLabFrame(app.files, s, { slide: 0, child: 'build' })).px.slice();
    const off = 85; // число: сдвиг фазы 5
    const mid = (await slideLabFrame(app.files, s, { slide: off, child: 'build' })).px.slice();
    const W = 800, Y0 = 40, Y1 = 0x209; // число: экран 800; строки панели выше украшения d2 (0x300, 0x209) — оно на месте (CORNERS)
    for (let y = Y0; y < Y1; y += 7) for (let x = 640 + off; x < W; x++) expect(mid[y * W + x], `${x},${y}`).toBe(rest[y * W + x - off]); // число: шаг строк проверки
  }, 120_000);
});
