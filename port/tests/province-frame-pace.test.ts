// Темп кадров провинции в браузере (этап 18, замечание 1 «люди двигаются дёргано», причина (б) — out/port-timing.md).
// Оригинал: cProvince::Do 0x81da420 — кадр ровно раз в 83 333 мкс (usleep остатка) 📖; прокрутка камеры — сообщение 0x40
// того же кадра (FUN_081e76e0), то есть камера и люди сдвигаются в одном кадре экрана.
// Порт в браузере зовёт такт раз в кадр монитора (60 Гц, 16 667 мкс с дрожанием вызова); 83 333 ≈ 5 × 16 667, поэтому
// кадр провинции должен приходиться ровно на каждый 5-й вызов, а не то на 4-й, то на 6-й.
import { describe, expect, it } from 'vitest';
import { PROVINCE_FRAME_US, loadGame, resolveModules, stepInPlace, defaultParams, type GameState } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { gameFile } from './lib/data.ts';

const params = defaultParams();
const VSYNC_HZ = 60; // число: частота монитора, при которой меряли (out/port-timing.md)
const US_PER_S = 1_000_000; // число: мкс в секунде
const JITTER_US = 1000; // число: дрожание вызова ±1 мс (как просит менеджер; замер — до ±8 мс от performance.now())

/** Свой ГСЧ (LCG Numerical Recipes) — детерминированное дрожание. */
function lcg(seed: number) {
  let x = seed >>> 0;
  return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 0x1_0000_0000; }; // число: константы LCG, 2^32
}
/** dt вызовов rAF при 60 Гц: метка i·10^6/60 + дрожание ∈ [−J, +J], dt — разность соседних меток. */
function jitteredDts(n: number, seed: number, jitter = JITTER_US): number[] {
  const r = lcg(seed);
  const t = Array.from({ length: n + 1 }, (_, i) => Math.round((i * US_PER_S) / VSYNC_HZ) + Math.round((r() * 2 - 1) * jitter));
  return t.slice(1).map((v, i) => v - t[i]);
}
/** Номера вызовов, в которых был кадр, → интервалы между ними (в вызовах). */
const gaps = (calls: number[]) => calls.slice(1).map((c, i) => c - calls[i]);

const fresh = (): GameState => {
  const g = loadGame(gameFile('data/campaign/init.dat'));
  g.save.game.playerTribe = 0;
  return g;
};
const framesOf = (s: GameState) => (s.screen.kind === 'province' ? s.screen.frames : -1);

describe('кадр провинции при 60 Гц с дрожанием (ядро: такт stepInPlace)', () => {
  for (const seed of [1, 2, 3]) {
    it(`каждый кадр провинции — ровно через 5 вызовов (дрожание ±1 мс, зерно ${seed})`, () => {
      const s = fresh(), mods = resolveModules();
      stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: 25 }] }, mods, params); // число: провинция 25
      const calls: number[] = [];
      jitteredDts(600, seed).forEach((dt, i) => { // число: 10 с вызовов
        const f0 = framesOf(s);
        stepInPlace(s, { dtUs: dt }, mods, params);
        if (framesOf(s) !== f0) calls.push(i);
      });
      expect(calls.length).toBeGreaterThanOrEqual(119); // число: 600 вызовов / 5
      const g = gaps(calls);
      expect(g.filter(x => x !== 5)).toEqual([]);
    });
  }
});

describe('при dt = 83 333 (лаборатория, сценарии против эталона) — как до правки', () => {
  it('вход — кадр сразу; затем кадр в каждом вызове, накопитель 0; dt = 0 кадра не даёт', () => {
    const s = fresh(), mods = resolveModules();
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: 25 }] }, mods, params); // число: провинция 25
    expect(s.screen).toMatchObject({ kind: 'province', accUs: 0, frames: 1 });
    stepInPlace(s, { dtUs: 0 }, mods, params);
    expect(s.screen).toMatchObject({ accUs: 0, frames: 1 });
    for (let i = 0; i < 50; i++) { // число: 50 кадров
      stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, params);
      expect(s.screen).toMatchObject({ accUs: 0, frames: i + 2 });
    }
  });
  it('с ненулевым остатком: dt = 83 333 — по кадру за вызов, остаток сохраняется', () => {
    const s = fresh(), mods = resolveModules();
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: 25 }] }, mods, params); // число: провинция 25
    stepInPlace(s, { dtUs: 20_000 }, mods, params); // число: остаток 20 000 мкс (меньше половины кадра — кадра нет)
    expect(s.screen).toMatchObject({ accUs: 20_000, frames: 1 }); // число: тот же остаток
    for (let i = 0; i < 10; i++) stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, params);
    expect(s.screen).toMatchObject({ accUs: 20_000, frames: 11 }); // число: 1 + 10 кадров, остаток тот же
  });
});

describe('камера и люди — в одном вызове (AppSession: оболочка + партия)', () => {
  const files = diskFiles();
  async function inProvince(): Promise<AppSession> {
    const app = await AppSession.open(files);
    const b = app.lay.menu.buttons.find(x => x.id === 'single')!.rect;
    const p = { x: b.x + (b.w >> 1), y: b.y + (b.h >> 1) };
    app.input({ kind: 'move', ...p }); app.tick(0);
    app.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); app.tick(0);
    app.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); app.tick(0);
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); // число: Enter — Ok заставки
    await app.settled();
    app.tick(0);
    expect(app.shell.prov).not.toBeNull();
    return app;
  }
  /** Вызовы, где сдвинулись люди (кадр ядра) и где сдвинулась камера (курсор у правого края — прокрутка каждый кадр). */
  function run(app: AppSession, dts: number[]) {
    app.input({ kind: 'move', x: 799, y: 300 }); // число: правый край экрана — прокрутка mv = S/2 каждый кадр
    const people: number[] = [], camera: number[] = [];
    dts.forEach((dt, i) => {
      const f0 = framesOf(app.game!.state), v0 = app.shell.prov!.view.x;
      app.tick(dt);
      if (framesOf(app.game!.state) !== f0) people.push(i);
      if (app.shell.prov!.view.x !== v0) camera.push(i);
    });
    return { people, camera };
  }
  it('60 Гц с дрожанием: камера сдвигается ровно в тех вызовах, где кадр провинции', async () => {
    const app = await inProvince();
    // В браузере ядро уже копит время, пока оболочка грузит файлы панелей (enterScreen: вход → await res.load → prov):
    // к моменту, когда у оболочки появилась камера, накопитель ядра не на нуле. Здесь — то же явно.
    const sc = app.game!.state.screen;
    if (sc.kind === 'province') sc.accUs = 40_000; // число: остаток ядра к появлению камеры (≈ 2–3 кадра браузера)
    const { people, camera } = run(app, jitteredDts(120, 7)); // число: 2 с вызовов, зерно 7
    expect(people.length).toBeGreaterThan(10); // число: ≈ 24 кадра
    expect(camera.length).toBeGreaterThan(10); // число: камера не упёрлась в край сразу
    const n = Math.min(camera.length, people.length);
    expect(camera.slice(0, n)).toEqual(people.slice(0, n));
  });
  it('dt = 83 333: кадр провинции и шаг камеры в каждом вызове (как до правки)', async () => {
    const app = await inProvince();
    const { people, camera } = run(app, Array.from({ length: 10 }, () => PROVINCE_FRAME_US)); // число: 10 кадров
    expect(people).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(camera).toEqual(people);
  });
});
