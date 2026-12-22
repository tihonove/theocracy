// Этап 89, часть 2 — остальные окна против эталона, где код неоднозначен: наборы stages/89-escape-exit/src/windows89.py
// (work/89-escape-exit/frames/{name,dip,info,pinfo}/, sha256 — out/manifest-oracle89.sha256; без них тест пропущен). Те же щелчки
// и клавиши на AppSession порта (tests/lib/trade-replay.ts): открытые окна в каждой точке — по таблице, а область кадра,
// по которой видно, какое окно открыто, = эталону до пикселя.
import { describe, expect, it } from 'vitest';
import type { AppSession } from '../src/app/session.ts';
import { realmPanelStack } from '../src/app/panels/realm.ts';
import type { Rect } from '../src/view/index.ts';
import { diffArea } from './lib/panel-frames.ts';
import { hasTradeSet, tradeFrame, tradeReplay } from './lib/trade-replay.ts';

const DIR = '89-escape-exit/frames/';
/** Открытые окна порта одной строкой: экран и стопка окон. */
export function windowsOf(app: AppSession): string {
  const s = app.shell, pn = s.prov?.panels;
  if (s.screen === 'realm') return ['realm', ...(s.realmPanels ? realmPanelStack(s.realmPanels).map(p => p.panel.id) : [])].join('+');
  if (s.screen !== 'game') return s.saveName !== null ? `${s.screen}+name` : s.screen;
  return ['prov', ...(pn?.info ? ['info'] : []), ...(pn?.storage ? ['storage'] : []), ...(s.windows?.pause ? ['pause'] : [])].join('+');
}
type Shot = [windows: string, area: Rect | null];
const MAP: Rect = { x: 110, y: 60, w: 580, h: 460 }; // число: окна Realm и карта под ними
const NAME: Rect = { x: 230, y: 312, w: 340, h: 40 }; // число: низ окна имени (Ok, Cancel) — без строки ввода с мигающим курсором
const LIST: Rect = { x: 195, y: 95, w: 410, h: 45 }; // число: заголовок списка слотов и рамка — без имён слотов
const STO: Rect = { x: 244, y: 420, w: 311, h: 61 }; // число: низ Storage Limit (кнопка Ok) — без чисел: прибавка ▲ зависит от удержания
const BAR: Rect = { x: 0, y: 0, w: 60, h: 20 }; // число: левый край верхней полосы — у Province Info и у провинции разный
const realm = (w = '', area: Rect | null = MAP): Shot => [w ? `realm+${w}` : 'realm', area];
const sto = (base: string, bare: Shot): Record<string, Shot> => {
  const open: Shot = [`${base}+info+storage`, STO];
  return Object.fromEntries(['Escape', 'Return', 'i', 'p'].flatMap(k => [[`sto-${k}-0`, open], [`sto-${k}-1`, open],
    [`sto-${k}-2`, k === 'p' ? [`${base}+info`, STO] as Shot : bare]]));
};
const SETS: Record<string, Record<string, Shot>> = {
  name: {
    realm: realm(), name: ['save+name', NAME], 'name-escape': ['save+name', NAME], 'name-cancel': ['save', NAME], 'name2-escape': ['save+name', NAME],
    'name2-return': realm(), saved: realm(), list: ['save', LIST], 'list-return': ['save', LIST], 'list-escape': realm(),
  },
  dip: {
    realm: realm(), dip: realm('diplomacy'), 'dip-return': realm('diplomacy'), sure: realm('diplomacy+dip-surebox'), 'sure-escape': realm('diplomacy'), 'sure-d': realm(),
    jewel: realm('diplomacy+dip-jewelbox'), 'jewel-escape': realm('diplomacy'), 'jewel-d': realm(),
    answer: realm('diplomacy+dip-answer'), 'answer-escape': realm('diplomacy+dip-answer'), 'answer-return': realm('diplomacy'), 'dip-escape': realm(),
  },
  info: { realm: realm(), ...sto('realm', realm()), 'info-i': realm() },
  pinfo: {
    realm: realm(), province: ['prov', BAR], ...sto('prov', ['prov', BAR]), 'info-i': ['prov', BAR],
    pause: ['prov+pause', null], 'pause-escape': ['prov+pause', null], 'pause-return': ['prov', null], // кадр паузы — tests/hotkeys-69-pause-frame.test.ts
  },
};

describe('замечание 58, остальные окна против эталона', () => {
  for (const [set, shots] of Object.entries(SETS)) {
    it.skipIf(!hasTradeSet(DIR + set))(`${set}: окна и кадры в каждой точке = эталону`, async () => {
      const got: Record<string, [string, number]> = {}, want: Record<string, [string, number]> = {}, limit: Record<string, number> = {};
      await tradeReplay(DIR + set, s => {
        const [win, area] = shots[s.name]!, u = s.app.shell.realmPanels?.storage ?? s.app.shell.prov?.panels?.storage;
        got[s.name] = [windowsOf(s.app), area ? diffArea(s.frame, tradeFrame(DIR + set, s.name), area).residual : 0];
        want[s.name] = [win, 0];
        if (u) limit[s.name] = u.limits[0]!;
      });
      expect(Object.keys(got).sort()).toEqual(Object.keys(shots).sort());
      expect(got).toEqual(want);
      if (!limit['sto-p-0']) return;
      // лимит первой строки: Escape и Return записали то, что было в окне; i — нет
      expect(limit['sto-Escape-1']).toBeGreaterThan(limit['sto-Escape-0']!);
      expect([limit['sto-Return-0'], limit['sto-i-0'], limit['sto-p-0']]).toEqual([limit['sto-Escape-1'], limit['sto-Return-1'], limit['sto-Return-1']]);
      expect(limit['sto-i-1']).toBeGreaterThan(limit['sto-i-0']!);
      // то же на кадрах эталона: число первой строки до клавиши и при новом открытии окна
      const VAL: Rect = { x: 244 + 0xab, y: 119 + 99, w: 0x30, h: 18 }; // число: ящик первой строки (view/panels/realm/storage.ts ROW)
      const same = (a: string, b: string) => { const f = tradeFrame(DIR + set, a), g = tradeFrame(DIR + set, b);
        for (let y = VAL.y; y < VAL.y + VAL.h; y++) for (let x = VAL.x; x < VAL.x + VAL.w; x++) for (let k = 0; k < 3; k++) if (f.rgba[4 * (y * f.width + x) + k] !== g.rgba[4 * (y * g.width + x) + k]) return false; // число: RGBA
        return true; };
      expect([same('sto-Escape-0', 'sto-Escape-1'), same('sto-Escape-1', 'sto-Return-0'), same('sto-Return-1', 'sto-i-0'), same('sto-i-1', 'sto-p-0'), same('sto-i-0', 'sto-p-0')])
        .toEqual([false, true, true, false, true]);
    }, 300_000); // число: мс
  }
});
