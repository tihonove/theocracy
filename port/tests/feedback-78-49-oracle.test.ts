// Этап 78, замечание 49: прокрутка списков Province Info против эталона (запись e78-scroll — stages/78-feedback-16/src/oracle49.py,
// кадры в work/78-feedback-16/oracle49/, сохранение человека save02 — work/78-feedback-16/oracle49/saves/save00.tsg; в git их
// нет — без них тест пропущен). Тот же ход в порте (AppSession, те же события мыши и клавиш): Load слота 1 → Realm → правый
// щелчок по провинции → i → щелчок по дорожке, клавиши → бегунок построек 10 / 20 / 300 / 15 пикс. → отпустить → бегунок людей
// так же → Return. Сверка: области обоих списков (окно cVOScrollWindow с ползунком) кадра Info порта = кадру эталона после
// каждого шага (маска — курсор 40×40 у точки указателя).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { memoryStore } from '../src/platform/store.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { decodePng } from '@loaders/node/pngread.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { diffArea, infoFrame } from './lib/panel-frames.ts';

const DIR = `${process.env.HOME}/workspace/theocracy/work/78-feedback-16/oracle49`;
const HAS = existsSync(`${DIR}/saves/save00.tsg`) && existsSync(`${DIR}/p25-bld-d10.png`);
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: Load, слот 1 (oracle49.py SLOT_Y[0])
const PROV_AT: Record<number, { x: number; y: number }> = { 25: { x: 421, y: 352 }, 22: { x: 370, y: 340 } }; // число: oracle49.py PROV_AT
const KNOB = { bld: { x: 0x29 + 10, y: 104 }, men: { x: 0x1a1 + 10, y: 104 } }; // число: oracle49.py KNOB
const AREAS = [{ x: 0x29, y: 100, w: 0x13 + 326, h: 0x96 }, { x: 0x1a1, y: 100, w: 0x13 + 326, h: 0x96 }]; // число: cVOScrollWindow (FUN_0808c640), ширина — до края области hatter.raw
const PARK = { x: 790, y: 590 }; // число: oracle49.py PARK
const CURSOR = 40; // число: маска курсора (как tails3-unitreq)

const ref = (n: string) => { const b = readFileSync(`${DIR}/${n}.png`); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
async function click(app: AppSession, p: { x: number; y: number }, button = 0) {
  ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button }); ev(app, { kind: 'up', ...p, button }); await app.settled(); app.tick(0);
}
const key = (app: AppSession, k: string) => ev(app, { kind: 'key', code: keyCodeOf(k), qualifier: 0 });

/** Области списков кадра Info порта против кадра эталона: [совпало, всего] по каждой. */
function compare(app: AppSession, name: string, ptr: { x: number; y: number } | null) {
  const f = infoFrame(app.panelCtx()!), r = ref(name);
  const masks = ptr ? [{ x: ptr.x - 4, y: ptr.y - 4, w: CURSOR, h: CURSOR }] : []; // число: курсор — от точки указателя
  return AREAS.map(a => diffArea(f, r, a, masks));
}

describe.runIf(HAS)('замечание 49 против эталона e78-scroll (save02 человека)', () => {
  for (const prov of [25, 22]) {
    it(`провинция ${prov}: дорожка, клавиши, бегунки построек и людей — области списков = кадрам эталона`, async () => {
      const saves = memoryStore();
      await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(`${DIR}/saves/save00.tsg`))]]);
      const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
      await click(app, LOAD); await click(app, SLOT1);
      expect(app.shell.screen).toBe('realm');
      await click(app, PROV_AT[prov]!, 2);
      expect(app.shell.province).toBe(prov);
      ev(app, { kind: 'move', x: 400, y: 300 }); key(app, 'i'); await app.settled(); app.tick(0);
      const out: string[] = [];
      const check = (name: string, ptr: { x: number; y: number } | null) => {
        const d = compare(app, `p${prov}-${name}`, ptr);
        out.push(`${name}: ${d.map(x => `${x.matched}/${x.total}`).join(' ')}`);
        d.forEach((x, i) => expect.soft(x.matched, `${name}, список ${i}`).toBe(x.total));
      };
      check('open', null);
      const k = KNOB.bld;
      await click(app, { x: k.x, y: k.y + 130 }); // число: дорожка ниже бегунка (oracle49.py)
      check('track', null);
      ev(app, { kind: 'move', x: 150, y: 160 }); key(app, 'ArrowDown'); key(app, 'PageDown'); key(app, 'End'); // число: точка (oracle49.py)
      check('keys', null);
      for (const which of ['bld', 'men'] as const) {
        const g = { x: KNOB[which].x, y: KNOB[which].y + 6 }; // число: точка взятия (oracle49.py)
        ev(app, { kind: 'move', ...g }); ev(app, { kind: 'down', ...g, button: 0 });
        for (const dy of [10, 20, 300, 15]) { // число: шаги (oracle49.py drag_series)
          const p = { x: g.x, y: Math.min(599, g.y + dy) };
          ev(app, { kind: 'move', ...p });
          check(`${which}-d${dy}`, p);
        }
        ev(app, { kind: 'up', x: g.x, y: g.y + 15, button: 0 }); // число: последний шаг
        ev(app, { kind: 'move', ...PARK });
        check(`${which}-up`, PARK);
      }
      console.log(`[49 эталон, пр. ${prov}] ${out.join('; ')}`);
    }, 300_000);
  }
});
