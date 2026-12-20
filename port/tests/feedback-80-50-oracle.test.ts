// Этап 80, замечание 50: бегунок людей Transportation Panel против эталона (запись e80-trade — stages/80-feedback-17/src/oracle50.py,
// кадры в work/80-feedback-17/oracle50/, сохранения — oracle50/saves/save00.tsg (built/fb80-caravan-scroll, .tsg порта) и
// save01.tsg (save02 человека); в git их нет — без них тест пропущен). Тот же ход в порте (AppSession, те же события мыши и
// клавиш): Load → Realm → щелчок по отряду, второй — окно → щелчок по дорожке, клавиши → бегунок 10 / 20 / 60 / 600 / 560 пикс.
// → отпустить → Exit → снова окно. Сверка: область ползунка и людей (cVOSlider + cClient) кадра окна порта = кадру эталона после
// каждого шага (маска — курсор 40×40 у точки указателя).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { memoryStore } from '../src/platform/store.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame } from '../src/view/index.ts';
import { paintPanel, tradePanel, tradePressed } from '../src/view/panels/index.ts';
import { realmPanelCtx } from '../src/app/panels/realm.ts';
import { decodePng } from '@loaders/node/pngread.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { diffArea } from './lib/panel-frames.ts';

const DIR = `${process.env.HOME}/workspace/theocracy/work/80-feedback-17/oracle50`;
const LOAD = { x: 43, y: 291 }, SLOTS = [156, 187]; // число: Load, слоты 1 и 2 (oracle50.py SLOT_Y)
const UNIT_AT = { fb80: { x: 423, y: 355 }, h02: { x: 337, y: 357 } }; // число: oracle50.py UNIT_AT
const KNOB = { x: 72 + 0x47 + 2 + 6, y: 46 + 0x16f + 2 + 4 }; // число: oracle50.py KNOB
const EXIT = { x: 72 + 300 + 20, y: 46 + 0x1dd + 8 }; // число: oracle50.py EXIT
const AREA = { x: 72 + 0x47, y: 46 + 0x16f, w: 0x1fd, h: 0x17f + 0x56 - 0x16f }; // число: cVOSlider (0x47, 0x16f, 0x1fd) … низ cClient (0x17f + 0x56)
const PARK = { x: 790, y: 590 }; // число: oracle50.py PARK
const CURSOR = 40; // число: маска курсора (как этап 78)
const has = (tag: string) => existsSync(`${DIR}/saves/save0${tag === 'fb80' ? 0 : 1}.tsg`) && existsSync(`${DIR}/${tag}-d10.png`);

const ref = (n: string) => { const b = readFileSync(`${DIR}/${n}.png`); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
async function click(app: AppSession, p: { x: number; y: number }) {
  ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button: 0 }); ev(app, { kind: 'up', ...p, button: 0 }); await app.settled(); app.tick(0);
}
const key = (app: AppSession, k: string) => ev(app, { kind: 'key', code: keyCodeOf(k), qualifier: 0 });

/** Область ползунка и людей кадра окна порта против кадра эталона: [совпало, всего]. */
function portFrame(app: AppSession) {
  const u = app.shell.realmPanels!.trade!, c = realmPanelCtx(app.realmPanelCtx()!, 0, null, tradePressed(u)), f = createFrame();
  paintPanel(f, tradePanel(u), c);
  return f;
}
function compare(app: AppSession, name: string, ptr: { x: number; y: number } | null) {
  const masks = ptr ? [{ x: ptr.x - 4, y: ptr.y - 4, w: CURSOR, h: CURSOR }] : []; // число: курсор — от точки указателя
  return diffArea(portFrame(app), ref(name), AREA, masks);
}
/** Сколько пикселей области отличается от кадра при открытии (список уехал или нет — эталон равен порту). */
function moved(a: ReturnType<typeof createFrame>, b: ReturnType<typeof createFrame>): number {
  let n = 0;
  for (let y = AREA.y; y < AREA.y + AREA.h; y++) for (let x = AREA.x; x < AREA.x + AREA.w; x++) if (a.px[y * a.width + x] !== b.px[y * b.width + x]) n++;
  return n;
}

describe('замечание 50 против эталона e80-trade', () => {
  for (const tag of ['fb80', 'h02'] as const) {
    it.runIf(has(tag))(`${tag}: дорожка, клавиши, бегунок, Exit и снова — область ползунка и людей = кадрам эталона`, async () => {
      const saves = memoryStore();
      await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(`${DIR}/saves/save00.tsg`))], [slotPath(1), new Uint8Array(readFileSync(`${DIR}/saves/save01.tsg`))]]);
      const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
      await click(app, LOAD); await click(app, { x: 400, y: SLOTS[tag === 'fb80' ? 0 : 1]! });
      expect(app.shell.screen).toBe('realm');
      const open = async () => { await click(app, UNIT_AT[tag]); await click(app, UNIT_AT[tag]); expect(app.shell.realmPanels?.trade).toBeTruthy(); };
      await open();
      const out: string[] = [], f0 = portFrame(app);
      const check = (name: string, ptr: { x: number; y: number } | null) => {
        const d = compare(app, `${tag}-${name}`, ptr);
        out.push(`${name}: ${d.matched}/${d.total} (сдвиг ${moved(portFrame(app), f0)})`);
        expect.soft(d.matched, name).toBe(d.total);
      };
      check('open', null);
      await click(app, { x: 640, y: KNOB.y }); // число: дорожка правее бегунка (oracle50.py)
      check('track', null);
      ev(app, { kind: 'move', x: 400, y: 470 }); key(app, 'ArrowRight'); key(app, 'PageDown'); key(app, 'End'); // число: точка (oracle50.py)
      check('keys', null);
      ev(app, { kind: 'move', ...KNOB }); ev(app, { kind: 'down', ...KNOB, button: 0 });
      for (const dx of [10, 20, 60, 600, 560]) { // число: шаги (oracle50.py drag_series)
        const p = { x: Math.min(799, KNOB.x + dx), y: KNOB.y }; // число: край кадра
        ev(app, { kind: 'move', ...p });
        check(`d${dx}`, p);
      }
      ev(app, { kind: 'up', x: KNOB.x + 560, y: KNOB.y, button: 0 }); // число: последний шаг
      ev(app, { kind: 'move', ...PARK });
      check('up', PARK);
      await click(app, EXIT);
      expect(app.shell.realmPanels?.trade ?? null).toBe(null);
      await open();
      check('reopen', null);
      console.log(`[50 эталон, ${tag}] ${out.join('; ')}`);
    }, 300_000);
  }
});
