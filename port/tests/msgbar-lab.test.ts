// Этап 24, кусок Б: вид лаборатории msgbar (src/app/msgbar-lab.ts) и состояния каталога built/msgbar-* (states/built/msgbar.ts).
import { describe, expect, it } from 'vitest';
import { loadGame, type GameState } from '../src/core/index.ts';
import { MSGBAR_STATES } from '../states/built/msgbar.ts';
import { msgBarLabBar, msgBarLabFrame, msgBarLabOpts, msgBarStatus, stateWarnings } from '../src/app/msgbar-lab.ts';
import { msgBarShown } from '../src/app/msgbar.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { diffArea } from './lib/panel-frames.ts';
import { frameToRgba } from '../src/view/index.ts';
import { gameFile } from './lib/data.ts';

const init = (): GameState => loadGame(gameFile('data/campaign/init.dat'));
const built = (id: string): GameState => MSGBAR_STATES.find(x => x.id === id)!.build(init());
const PROV = 0x19; // число: провинция 25

describe('вид msgbar и состояния built/msgbar-*', () => {
  it('состояния куска: не меньше трёх, условия дают своё предупреждение (FUN_081d86d0, FUN_081b92d0)', () => {
    expect(MSGBAR_STATES.length).toBeGreaterThanOrEqual(3); // число: состояний куска
    expect(stateWarnings(init(), PROV)).toEqual(['provmsg_1']);
    expect(stateWarnings(built('msgbar-governor'), PROV)).toEqual(['warning_governor1']);
    expect(stateWarnings(built('msgbar-ecenter'), PROV)).toEqual(['warning_governor1', 'warning_governor2']);
    expect(stateWarnings(built('msgbar-noslave'), PROV)).toEqual(['warning_noslaveedu']);
  });

  it('адрес: msgs и ticks; предупреждение истекает через 100 кадров — снова подсказка (✅ place-019)', () => {
    const o = msgBarLabOpts(new URLSearchParams('msgs=provmsg_4,warning_bldplace_nonpassable&ticks=101'), {});
    expect(o).toMatchObject({ msgs: ['provmsg_4', 'warning_bldplace_nonpassable'], ticks: 101 }); // число: кадров
    const b = msgBarLabBar(init(), o), s = msgBarShown(b);
    expect(s && 'msg' in s ? s.msg.key : null).toBe('provmsg_4');
    expect(msgBarStatus(init(), o)).toContain('показ: provmsg_4');
  });

  it('кадр: текст красным в полосе (0, 0x240) — пустая полоса и с сообщением различаются только в окне текста', async () => {
    const files = diskFiles(), st = init();
    const a = await msgBarLabFrame(files, st, { msgs: [] });
    const b = await msgBarLabFrame(files, st, { msgs: ['warning_governor1'] });
    const ra = frameToRgba(a), d = diffArea(b, { width: a.width, rgba: new Uint8Array(ra.buffer, ra.byteOffset, ra.byteLength) }, { x: 0, y: 0, w: 800, h: 600 }); // число: экран
    expect(d.residual).toBeGreaterThan(0);
    expect(d.box!.y).toBeGreaterThanOrEqual(0x240); // число: полоса
    expect(d.box!.x).toBeGreaterThanOrEqual(0x96); // число: окно текста
    expect(d.box!.x + d.box!.w).toBeLessThanOrEqual(0x96 + 0x1e0); // число: окно текста
  });
});
