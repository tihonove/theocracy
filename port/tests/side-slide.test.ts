// Выезд боковой панели (этап 24, кусок Д): cVOSidePanel::vslot2 0x080fd1e0 и cVOProvinceMap::vslot2 0x080bfff0 — шаг 0xf,
// фазы, звук; мгновенные FUN_080bf130 / FUN_080bf100 через сообщение 0x2d (FUN_080befe0). Разбор — stages/24-ui-tails/out/scenarios.md.
import { describe, expect, it } from 'vitest';
import { SLIDE_PATH, SLIDE_STEP, slideFrame, slideInstant, slideOff, slideToggle, slideViewMessage, sliding, type SlideCam, type SlideSound } from '../src/app/side-slide.ts';
import { mapWindow, sideOffset, WIN_FULL, WIN_PANEL } from '../src/view/province/index.ts';

/** Прогон выезда до остановки: сдвиги после каждого кадра и звук по кадрам. */
function run(c: SlideCam & { viewId?: number }): { offs: number[]; sound: SlideSound[][]; end: SlideCam } {
  const offs: number[] = [], sound: SlideSound[][] = [];
  for (let k = 0; k < 40 && sliding(c); k++) { const r = slideFrame(c); c = r.cam; sound.push(r.sound); offs.push(slideOff(c)); } // число: предел кадров теста
  return { offs, sound, end: c };
}

describe('выезд боковой панели (cVOSidePanel::vslot2 0x080fd1e0)', () => {
  it('путь — ширина панели 0xa0, шаг 0xf; окно карты 640 + сдвиг (cVOProvinceMap +0x70 + +0x7e)', () => {
    expect(SLIDE_PATH).toBe(0xa0);
    expect(SLIDE_STEP).toBe(0xf);
    expect(sideOffset(true)).toBe(0);
    expect(sideOffset(false)).toBe(SLIDE_PATH);
    expect(mapWindow(true)).toEqual(WIN_PANEL);
    expect(mapWindow(false)).toEqual(WIN_FULL);
    expect(mapWindow(true, 0x91).w).toBe(0x280 + 0x91);
  });

  it('въезд: 160 → 145 … 10 → 0 (11 кадров, окно 785 … 640 ✅ ev=cam build-1), остановка — кадром позже; звук: 2 PlayLoop, Stop', () => {
    const c = slideToggle<SlideCam>({ panel: false }, true);
    expect(c).toEqual({ panel: true, slide: { off: SLIDE_PATH, anim: true } });
    const r = run(c);
    expect(r.offs).toEqual([145, 130, 115, 100, 85, 70, 55, 40, 25, 10, 0, 0]);
    expect(r.offs.slice(0, 11).map(o => mapWindow(true, o).w)).toEqual([785, 770, 755, 740, 725, 710, 695, 680, 665, 650, 640]);
    expect(r.sound[0]).toEqual(['ensure', 'play']); // FUN_081a3110 → FUN_081a3070; сдвиг == ширине → ещё FUN_081a3070
    for (const s of r.sound.slice(1, 11)) expect(s).toEqual(['ensure']);
    expect(r.sound[11]).toEqual(['ensure', 'stop']); // сдвиг < 1 → флаг снят, FUN_081a30b0
    expect(r.end).toEqual({ panel: true }); // приехала — состояние без выезда
  });

  it('уезд: 0 → 15 … 150 → 160, остановка кадром позже; звук тот же', () => {
    const r = run(slideToggle<SlideCam>({ panel: true }, false));
    expect(r.offs).toEqual([15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 160, 160]);
    expect(r.sound[0]).toEqual(['ensure', 'play']);
    expect(r.sound[11]).toEqual(['ensure', 'stop']);
    expect(r.end).toEqual({ panel: false });
  });

  it('повторное нажатие посреди выезда (FUN_080bf160: направление ^= 1) — назад с того же места, без второго PlayLoop', () => {
    let c = slideToggle<SlideCam>({ panel: false }, true);
    for (let k = 0; k < 3; k++) c = slideFrame(c).cam; // число: 3 кадра въезда — сдвиг 115
    expect(slideOff(c)).toBe(115);
    c = slideToggle(c, false);
    expect(c.slide).toEqual({ off: 115, anim: true });
    const r = run(c);
    expect(r.offs).toEqual([130, 145, 160, 160]);
    expect(r.sound[0]).toEqual(['ensure']);
  });

  it('то же состояние — не переключение; стоящая панель кадром не меняется', () => {
    const c = { panel: true };
    expect(slideToggle(c, true)).toBe(c);
    expect(slideFrame(c)).toEqual({ cam: c, sound: [] });
  });

  it('мгновенно (FUN_080bf130 / FUN_080bf100): выезд снят, Stop петли', () => {
    const c = slideToggle<SlideCam>({ panel: false }, true);
    expect(slideInstant(c)).toEqual({ cam: { panel: true }, sound: ['stop'] });
  });

  it('сообщение 0x2d (FUN_080befe0): вид 2 — без выезда; вид 0/1 — на место, только если панель была видна; скрытие тем же вводом — уезд с места', () => {
    const opening = { ...slideToggle<SlideCam>({ panel: false }, true), viewId: 1 };
    expect(slideViewMessage(true, { ...opening, viewId: 2 }).cam.slide).toBeUndefined();
    expect(slideViewMessage(true, opening)).toEqual({ cam: { panel: true, viewId: 1 }, sound: ['stop'] });
    // кнопка build при скрытой панели (build-1): FUN_080fd5d0 → 0x2d при +0x400f9 = 0 — ничего, затем FUN_080bf160 — выезд
    expect(slideViewMessage(false, opening)).toEqual({ cam: opening, sound: [] });
    const closing = { ...slideToggle<SlideCam>({ panel: true }, false), viewId: 0 };
    expect(slideViewMessage(true, closing)).toEqual({ cam: { ...closing, slide: { off: 0, anim: true } }, sound: ['stop'] });
  });
});
