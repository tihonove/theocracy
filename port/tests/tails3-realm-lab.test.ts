// Этап 40, кусок Б: вид лаборатории `realm-help` (src/app/realm-help-lab.ts) и состояния каталога t40-realm-* (states/built/
// tails3-realm.ts) — открываются и показывают подсветку и строку полосы.
import { describe, expect, it } from 'vitest';
import { loadGame, type GameState } from '../src/core/index.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { findView } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { realmHelpLabOpts, realmHelpLabRender } from '../src/app/realm-help-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { gameFile } from './lib/data.ts';

const init = (): GameState => loadGame(gameFile('data/campaign/init.dat'));
const built = async (id: string): Promise<GameState> => BUILT_STATES.find(s => s.id === id)!.build(init(), await buildEnv(diskFiles()));

describe('вид realm-help и состояния t40-realm-*', () => {
  it('вид зарегистрирован; адрес: at, lit, trade, dest', () => {
    expect(findView('realm-help')).toBeTruthy();
    expect(realmHelpLabOpts(new URLSearchParams('at=455,385&trade=0&dest=31&lit=1,2'))).toEqual({ at: { x: 455, y: 385 }, lit: { x: 1, y: 2 }, trade: 0, dest: 31 });
  });
  it('init: курсор над 32 — горит 32, строка — имя провинции; над кнопкой выхода — «Exit from game», ничего не горит', async () => {
    const a = await realmHelpLabRender(diskFiles(), init(), { at: { x: 455, y: 385 } });
    expect(a.lit).toBe(32); // число: провинция под (455, 385)
    expect(a.help?.id).toBe('provincename_32');
    const b = await realmHelpLabRender(diskFiles(), init(), { at: { x: 91, y: 12 } });
    expect(b.lit).toBeNull();
    expect(b.help?.id).toBe('HTLE_ExitGame');
  }, 60_000);
  it('t40-realm-army — Tharm0; t40-realm-caravan — Tharm1 (ящик Trade_xesw); t40-realm-route с dest=31 — Tharm2', async () => {
    const army = await built('t40-realm-army');
    expect((await realmHelpLabRender(diskFiles(), army, { trade: 0, at: { x: 72 + 0x73 + 5, y: 45 + 0x9c + 5 } })).help?.id).toBe('NVL_help'); // число: TRADE_AT + c1NumberVO
    const car = await built('t40-realm-caravan');
    expect((await realmHelpLabRender(diskFiles(), car, { trade: 0, at: { x: 72 + 0xf0 + 0x30 + 5, y: 45 + 0x2f + 0x4a + 5 } })).help?.id).toBe('Trade_xesw'); // число: Tharm + ящик строки 0
    const route = await built('t40-realm-route');
    expect((await realmHelpLabRender(diskFiles(), route, { trade: 0, dest: 31, at: { x: 72 + 0xf0 + 0x30 + 5, y: 45 + 0x2f + 0x48 + 5 } })).help?.id).toBe('TradeTharm2Res0'); // число: Tharm2, c1NumberVO строки 0
  }, 120_000);
});
