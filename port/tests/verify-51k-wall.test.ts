// Этап 51, кусок К, критерий 10: анимация обрушения стены М11 — cWallDestruct (vtable 0x83a8be0) в ufoList открытой
// провинции. Разбор — stages/51-verify-tails-2/out/part-k-frames.md. Оригинал 📖: конструктор 0x8215670 (точка DAT_08660ca0/ca4
// = (0xecf, 0xb21), счётчик +0x10 = 0, звук 0x1c), vslot2 0x8215b00 (счётчик 10 → FUN_08215c30; счётчик < DAT_08662f78 − 1 → +1,
// иначе 1 — снять), vslot3 0x8215700 (кадр = счётчик картинки walldestruct.sp0, точка − камера + окно + смещение кадра,
// PutAnimBitmapAdd, своя палитра). Сцена эталона k-wall (stages/51-verify-tails-2/src/k_wall.py) — стоп-кадры всей анимации.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createManObject, loadGame, manIndexAllocator, rngInit, type GameEvent, type GameState, type Province } from '../src/core/index.ts';
import { createFrame, type Frame, type Rect } from '../src/view/index.ts';
import { mapWindow, NEAR, paintMissiles, paintTerrain, sceneMap, screenFiles } from '../src/view/province/index.ts';
import { WALL_DOWN, WALL_UFO_AT, WALL_UFO_FRAMES, wallUfoFrame } from '../src/missions/descr/m11.ts';
import { combatFiles } from '../src/app/combat-view.ts';
import { ufoSprites } from '../src/app/magic-view.ts';
import { WALL_DESTRUCT, wallSprites } from '../src/app/wall-view.ts';
import { originalSound } from '../src/sound/index.ts';
import { CALLS, EVENT_FILES } from '../src/sound/table.gen.ts';
import { ITEM, M, descrOf, mctx as slot, originalMissions } from '../src/missions/index.ts';
import { mctx, selap, start } from './lib/missions.ts';
import { provRes } from './lib/province-frames.ts';
import { hasKRecord, hasKScene, kDir, kRecord, kShots, K51_RECREATE, replayKAligned, type KRun, type KShot } from './lib/k51.ts';

const PROV = 2; // число: провинция М11

describe('cWallDestruct: числа из файла и кода', () => {
  it('DAT_08662f78 = число кадров data/8/walldestruct.sp0 (cAnimBitmap +0x38) = WALL_UFO_FRAMES; точка (0xecf, 0xb21)', async () => {
    const { res } = await provRes();
    await res.load([WALL_DESTRUCT]);
    expect(res.sprite(WALL_DESTRUCT).sprite.frames.length).toBe(WALL_UFO_FRAMES);
    expect(WALL_UFO_AT).toEqual({ x: 0xecf, y: 0xb21 }); // число: DAT_08660ca0/ca4
  });
});

describe('cWallDestruct::vslot2 — жизнь объекта: кадры 0…31 на экране, тайлы в шаге со счётчиком 10, затем снят', () => {
  it('создан со счётчиком 0 → шаги: 1…31; FUN_08215c30 — в 11-м шаге; 32-й шаг снимает', () => {
    const s = start(), P = selap(), ctx = mctx(s, P), p = s.save.game.realm.provinces.items[PROV];
    p.wallUfo = { ...WALL_UFO_AT, counter: 0 };
    const shown: (number | null)[] = [p.wallUfo.counter], fired: number[] = [];
    for (let f = 1; f <= 33; f++) { // число: шаги после создания
      const n0 = ctx.events.length;
      wallUfoFrame({ s, P, ctx }, PROV);
      if (ctx.events.slice(n0).some((e: GameEvent) => e.type === 'wallDestroyed')) fired.push(f);
      shown.push(p.wallUfo?.counter ?? null);
    }
    expect(fired).toEqual([11]); // число: счётчик 10 на входе шага 11
    expect(shown).toEqual([...Array.from({ length: 32 }, (_, i) => i), null, null]); // число: кадры 0…31, затем объекта нет
    expect(s.mapEdits?.cells).toEqual(WALL_DOWN);
  });
  it('спрайт вида: файл, кадр = счётчик, точка объекта, сложение (+0x40); нет объекта — пусто; в ufoList после лодки', () => {
    const p = { wallUfo: { ...WALL_UFO_AT, counter: 7 } } as unknown as Province; // число: кадр
    expect(wallSprites(p)).toEqual([{ file: WALL_DESTRUCT, frame: 7, x: 0xecf, y: 0xb21, mode: 'add' }]); // число: кадр, точка
    expect(wallSprites({} as Province)).toEqual([]);
    expect(ufoSprites({ ...p, men: [] } as unknown as Province)).toEqual(wallSprites(p));
  });
  it('файл анимации грузится с экраном провинции (посреди визита — без ожидания)', () => {
    const s = start();
    expect(combatFiles(s.save.game.realm.provinces.items[PROV])).toContain(WALL_DESTRUCT);
  });
});

describe('М11 Check 0x821e130 создаёт cWallDestruct; выход из провинции (cProvince::vslot2) снимает его с ufoList', () => {
  /** Носитель Symbol of Power игрока в центре тайла стены (0x27, 99) — как verify-41g-m11 этапа 41. */
  function keyAtWall(): { s: GameState; ctx: ReturnType<typeof mctx> } {
    const s = start(), P = selap(), p = s.save.game.realm.provinces.items[PROV];
    s.screen = { kind: 'province', province: PROV, accUs: 0, frames: 0 };
    p.men = p.men.map(() => ({ groups: [], singles: [] }));
    const m = createManObject(26, 0, manIndexAllocator(s.save)(), [100, 100, 100, 100], P, rngInit()); // число: мечник, качество
    m.x = 0x27 * 3 + (~99 & 1); m.y = 99 * 3; // число: центр клетки людей тайла стены (117, 297)
    m.items = [{ type: ITEM.Symbol_of_Power, flag: 0, handle: 0 }] as never;
    p.men[0].singles.push(m);
    const ctx = mctx(s, P), sc = slot(s, ctx, M.theWall);
    sc.m.flags[2] = 1; // число: initialized
    sc.live.sub = { markedMen: [], marked: 0, wallDown: 0 };
    descrOf(M.theWall).check(sc);
    return { s, ctx };
  }
  it('объект со счётчиком 0 в точке и одно событие такта wallUfoCreated (звук конструктора 0x82156c2) — тайлы ещё целы', () => {
    const { s, ctx } = keyAtWall();
    expect(s.save.game.realm.provinces.items[PROV].wallUfo).toEqual({ ...WALL_UFO_AT, counter: 0 });
    expect(ctx.events.filter((e: GameEvent) => e.type === 'wallUfoCreated')).toEqual([{ type: 'wallUfoCreated', province: PROV }]);
    expect(ctx.events.some((e: GameEvent) => e.type === 'wallDestroyed')).toBe(false);
  });
  it('provinceLeave модуля миссий удаляет Province.wallUfo (ufoList освобождается), тайлы остаются как есть', () => {
    const { s, ctx } = keyAtWall();
    originalMissions().provinceLeave!(s, PROV, ctx);
    expect(s.save.game.realm.provinces.items[PROV].wallUfo ?? null).toBeNull();
  });
});

describe('звук 0x1c — конструктор cWallDestruct (0x82156c2): М11 — при создании, М12 Start — с тайлами', () => {
  const file = EVENT_FILES[CALLS.wallDestroyed![0].index];
  const plays = (events: GameEvent[]): number => {
    const snd = originalSound({ keepLog: 1000 }), s = start(); // число: строк журнала
    snd.play(events, s); snd.play([], s);
    return snd.log.filter(l => (l.ev === 'play' || l.ev === 'loop') && l.file === file).length;
  };
  it('wallUfoCreated — звук; wallDestroyed animated (FUN_08215c30 из vslot2) — нет; animated = false (Start М12) — звук', () => {
    expect(plays([{ type: 'wallUfoCreated', province: PROV }])).toBe(1);
    expect(plays([{ type: 'wallDestroyed', province: PROV, animated: true }])).toBe(0);
    expect(plays([{ type: 'wallDestroyed', province: PROV, animated: false }])).toBe(1);
  });
});

// ---------------------------------------------------------------- сцена эталона k-wall
/** Кадр порта: земля (карта файла + правки кадра) и спрайт cWallDestruct в камере стоп-кадра эталона. Люди и постройки не
 *  рисуются: сверяются только пиксели кадра спрайта (индекс ≠ 0), кроме клеток людей у стены (маска). */
async function portFrame(s: ReturnType<typeof loadGame>, x: KShot, run: KRun): Promise<{ f: Frame; rect: Rect | null; px: Uint8Array | null }> {
  const { res } = await provRes();
  const p = s.save.game.realm.provinces.items[PROV], at = run.at.get(x.pf)!;
  const view = { x: x.view[0], y: x.view[1] }, win = mapWindow(true), f = createFrame();
  paintTerrain(f, res, sceneMap(res, p, at.edits.length ? at.edits : undefined), view, win, NEAR);
  const sp = wallSprites({ wallUfo: at.wall } as Province);
  paintMissiles(f, res, sp, view, win);
  const fr = res.sprite(WALL_DESTRUCT).sprite.frames[x.wall?.counter ?? WALL_UFO_FRAMES - 1];
  const rect = { x: WALL_UFO_AT.x - view.x + win.x + fr.x, y: WALL_UFO_AT.y - view.y + win.y + fr.y, w: fr.width, h: fr.height };
  return { f, rect, px: fr.pixels };
}
const to565 = (r: number, g: number, b: number) => (Math.round(r * 31 / 255) << 11) | (Math.round(g * 63 / 255) << 5) | Math.round(b * 31 / 255); // число: RGB888 → 565
/** Клетки людей у стены: прямоугольник фигуры (32×56 над клеткой) — маска. */
const menMask = (x: KShot): Rect[] => x.near.map(([, mx, my]) => ({ x: 32 * mx - (my & 1 ? 16 : 0) + 16 - x.view[0] - 24, y: 10 * my - x.view[1] + 30 - 50, w: 48, h: 64 })); // число: клетка людей 32×10, фигура

describe.skipIf(!(hasKRecord('k-wall') && hasKScene('k-wall')))(`k-wall: обрушение кадрами эталона (${K51_RECREATE})`, () => {
  let run: KRun | null = null;
  const replay = async () => {
    if (run) return run;
    const a = await replayKAligned('k-wall');
    expect(a, 'кадр приказа из [f0 + 1, f1], при котором трасса носителя = эталону').not.toBeNull();
    console.log(`приказ в кадр ${a!.orderAt} (пробовали ${a!.tried.join(', ')})`);
    return (run = a!.run);
  };

  it('путь носителя к ключу = эталону; объект: кадр создания и счётчик в каждом стоп-кадре = эталону; тайлы — с кадра 11', async () => {
    const r = await replay(), shots = kShots(kRecord('k-wall'));
    expect(shots.length).toBeGreaterThan(20); // число: стоп-кадров за анимацию
    const d: string[] = [];
    for (const x of shots) {
      const at = r.at.get(x.pf);
      if (!at) { d.push(`pf ${x.pf}: порт не дошёл`); continue; }
      if ((at.wall?.counter ?? null) !== (x.wall?.counter ?? null)) d.push(`pf ${x.pf}: счётчик ${at.wall?.counter} ≠ ${x.wall?.counter}`);
      if (x.wall && (at.wall?.x !== x.wall.x || at.wall?.y !== x.wall.y)) d.push(`pf ${x.pf}: точка`);
      const down = x.tile[1] === 0x19e; // число: тайл пролома
      if ((at.edits.length > 0) !== down) d.push(`pf ${x.pf}: тайлы ${at.edits.length} ≠ ${x.tile}`);
    }
    expect(d).toEqual([]);
    const counters = shots.map(x => x.wall?.counter ?? null);
    expect(counters).toContain(0);
    expect(counters).toContain(WALL_UFO_FRAMES - 1);
    expect(counters.at(-1)).toBeNull();
  }, 300_000); // число: мс

  it('кадры: пиксели спрайта walldestruct.sp0 (и земли под ним) = стоп-кадрам эталона во всей анимации', async () => {
    const r = await replay(), rec = kRecord('k-wall'), shots = kShots(rec);
    const { res } = await provRes();
    const s = loadGame(new Uint8Array(readFileSync(join(kDir('k-wall'), 'before.tsg'))));
    await res.load([...screenFiles(s.save.game.realm.provinces.items[PROV]), WALL_DESTRUCT]);
    const out: string[] = [], bad: string[] = [];
    for (const x of shots) {
      const png = decodePng(new Uint8Array(readFileSync(join(kDir('k-wall'), x.file))));
      const { f, rect, px } = await portFrame(s, x, r);
      const masks = menMask(x), win = mapWindow(true);
      let n = 0, eq = 0;
      const miss: number[][] = [];
      for (let y = 0; y < rect!.h; y++) for (let xx = 0; xx < rect!.w; xx++) {
        if (!px![y * rect!.w + xx]) continue;
        const sx = rect!.x + xx, sy = rect!.y + y;
        if (sx < win.x || sy < win.y || sx >= win.x + win.w || sy >= win.y + win.h) continue;
        if (masks.some(m => sx >= m.x && sy >= m.y && sx < m.x + m.w && sy < m.y + m.h)) continue;
        const i = sy * f.width + sx;
        n++; if (f.px[i] === to565(png.rgba[i * 4], png.rgba[i * 4 + 1], png.rgba[i * 4 + 2])) eq++; else miss.push([sx, sy]);
      }
      out.push(`pf ${x.pf} кадр ${x.wall?.counter ?? '—'}: ${eq}/${n}${miss.length ? ` мимо ${JSON.stringify(miss.slice(0, 6))}` : ''}`);
      // до FUN_08215c30 (тайлы стены на месте) — те же 2…6 пикселей земли у стены, что и в кадре «до» этапа 41 (verify-41d-wall:
      // 99,98 %), не спрайт: ≤ 8 мимо; после смены тайлов — все
      const down = x.tile[1] === 0x19e; // число: тайл пролома
      if (n < 300 || (down ? eq !== n : n - eq > 8)) bad.push(`pf ${x.pf}: ${eq}/${n}`); // число: пикселей, «мимо» до смены тайлов
    }
    console.log(out.join('\n'));
    expect(bad).toEqual([]);
  }, 300_000); // число: мс
});
