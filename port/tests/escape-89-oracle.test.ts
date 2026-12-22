// Этап 89, замечание 58 — против эталона: наборы stages/89-escape-exit/src/oracle89.py (work/89-escape-exit/frames/{human,esc,exit}/,
// в git — sha256 в stages/89-escape-exit/out/manifest-oracle89.sha256; без них тест пропущен) прогоняются на AppSession порта
// (tests/lib/trade-replay.ts — те же щелчки и клавиши). В каждой точке кадра: окна порта — по таблице, и область окна в кадре
// порта = кадру эталона: открытое окно — само окно, закрытое — то, что под ним (карта, список). Return у обоих окон — ничего;
// Escape закрывает; окна выхода тем же нажатием нет. Сохранение после Escape = после Exit (эталон и порт).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { realmPanelStack } from '../src/app/panels/realm.ts';
import { loadGame, type GameState } from '../src/core/index.ts';
import type { Rect } from '../src/view/index.ts';
import { STORAGE_AT, STORAGE_SIZE, TRADE_AT, TRADE_SIZE, UNITCMD_AT, UNITREQ_AT, UNITREQ_SIZE } from '../src/view/panels/index.ts';
import { diffArea } from './lib/panel-frames.ts';
import { hasTradeSet, tradeFrame, tradeReplay, tradeSetDir, type SaveMark } from './lib/trade-replay.ts';

const DIR = '89-escape-exit/frames/';
const TRADE: Rect = { ...TRADE_AT, ...TRADE_SIZE }, LIST: Rect = { ...UNITREQ_AT, ...UNITREQ_SIZE };
const CMD: Rect = { ...UNITCMD_AT, w: 266, h: 116 }; // число: 4gombos.raw
const STORAGE: Rect = { x: TRADE_AT.x + STORAGE_AT.x, y: TRADE_AT.y + STORAGE_AT.y, ...STORAGE_SIZE };
/** Кадр → стопка окон порта и область сверки с эталоном (null — только стопка: Province Info сверяют этапы 14–16). */
type Shot = [windows: string, area: Rect | null];
const HUMAN: Record<string, Shot> = {
  'realm': ['', TRADE],
  'trade': ['trade', TRADE], 'trade-return': ['trade', TRADE], 'trade-escape': ['', TRADE],
  'cmd': ['unitcmd', CMD], 'cmd-return': ['unitcmd', CMD], 'cmd-escape': ['', TRADE],
};
const ROUTE: Record<string, Shot> = {
  'realm': ['', TRADE],
  'list': ['unitreq', LIST], 't1': ['unitreq+trade', TRADE], 't1-return': ['unitreq+trade', TRADE], 't1-escape': ['unitreq', LIST], 'list-escape': ['', TRADE],
  'cmd': ['unitcmd', CMD], 'cmd-return': ['unitcmd', CMD], 'cmd-escape': ['', TRADE],
  't2-flags': ['trade', TRADE], 't2-price': ['trade+storage', STORAGE], 't2-price-escape': ['trade', TRADE],
  't2-pinfo': ['trade+info', null], 't2-pinfo-escape': ['trade', TRADE], 't2-closed': ['', TRADE],
  'exit-window': ['exit-realm', TRADE], 'exit-window-escape': ['', TRADE],
};
const SETS: Record<string, Record<string, Shot>> = { human: HUMAN, esc: ROUTE, exit: ROUTE };

const units = (s: GameState) => s.save.game.realm.realmUnits.items.map(u => ({ cmds: u.cmds.items.map(c => [c.cls, c.unk10]), cur: u.currentCmd, store: u.unkA4, here: u.unk28, there: u.unk2e, tail: u.tail }));
const oracleSave = (set: string) => loadGame(new Uint8Array(readFileSync(join(tradeSetDir(DIR + set), 'save/route.tsg'))));

describe('замечание 58 против эталона', () => {
  for (const [set, shots] of Object.entries(SETS)) {
    it.skipIf(!hasTradeSet(DIR + set))(`${set}: окна и кадры в каждой точке = эталону`, async () => {
      const got: Record<string, [string, number]> = {}, want: Record<string, [string, number]> = {};
      const { saves } = await tradeReplay(DIR + set, s => {
        const [win, area] = shots[s.name]!;
        const stack = realmPanelStack(s.app.shell.realmPanels ?? { mode: 0, settings: null, diplomacy: null, info: null, storage: null }).map(p => p.panel.id).join('+');
        got[s.name] = [stack, area ? diffArea(s.frame, tradeFrame(DIR + set, s.name), area).residual : 0];
        want[s.name] = [win, 0];
      });
      expect(Object.keys(got).sort()).toEqual(Object.keys(shots).sort());
      expect(got).toEqual(want);
      if (set !== 'human') {
        const sv = saves.find((x: SaveMark) => x.slot === 1)!; // число: слот 1
        expect(units(sv.state)).toEqual(units(oracleSave(set)));
      }
    }, 300_000); // число: мс
  }

  it.skipIf(!hasTradeSet(DIR + 'esc') || !hasTradeSet(DIR + 'exit'))('эталон: сохранение после Escape = сохранению после Exit (маршрут записан)', () => {
    expect(units(oracleSave('esc'))).toEqual(units(oracleSave('exit')));
    expect(units(oracleSave('esc'))[3]!.cmds.length).toBeGreaterThan(0); // число: отряд T — команды маршрута
  });
});
