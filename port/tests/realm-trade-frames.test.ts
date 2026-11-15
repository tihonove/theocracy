// Этап 16, кусок Б: торговля против кадров эталона — сценарий съёмки (stages/16-panels-rest/src/trade_frames.py) прогоняется
// на AppSession порта (tests/lib/trade-replay.ts), кадр порта в каждой точке «shot» сравнивается с кадром эталона в
// прямоугольнике окна (курсор эталона и порта — в (760, 300), вне окон). Наборы: trade-c0 (C0 этапа 10: 4 отряда в городе 25),
// trade-r0 (R0: 3 отряда). Остатки — в таблице SHOTS (число и причина), подробности — stages/16-panels-rest/out/scenarios.md, «Б».
import { describe, expect, it } from 'vitest';
import type { Rect } from '../src/view/index.ts';
import { infoValueRects, STORAGE_AT, STORAGE_SIZE, TRADE_AT, TRADE_SIZE, UNITCMD_AT, UNITREQ_AT, UNITREQ_SIZE } from '../src/view/panels/index.ts';
import { realmPanelCtx } from '../src/app/panels/realm.ts';
import { diffArea, dump } from './lib/panel-frames.ts';
import { dumpCrop } from './lib/realm-panel-frames.ts';
import { hasTradeSet, tradeFrame, tradeReplay, tradeSetDir, type CargoMark, type SaveMark, type TradeShot } from './lib/trade-replay.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, type GameState } from '../src/core/index.ts';
import { storedOf } from '../src/view/panels/index.ts';

const SCREEN: Rect = { x: 0, y: 0, w: 800, h: 600 }; // число: экран
const TRADE: Rect = { ...TRADE_AT, ...TRADE_SIZE };
const LIST: Rect = { ...UNITREQ_AT, ...UNITREQ_SIZE };
const CMD: Rect = { ...UNITCMD_AT, w: 266, h: 116 }; // число: 4gombos.raw
const STORAGE_T: Rect = { x: TRADE_AT.x + STORAGE_AT.x, y: TRADE_AT.y + STORAGE_AT.y, ...STORAGE_SIZE };

/** Кадр → что сверяется (окна поверх Realm; карта под окнами — вид этапа 6/10, не наш) и записанный остаток (пикс.). */
interface ShotSpec { areas: Rect[]; masks?: Rect[]; info?: boolean; residual?: number; why?: string }
/** Province Info (весь экран): маска — строка подсказки под курсором в нижней полосе (help-текст элемента под (760, 300) —
 *  «Number of … being educated»; подсказки наведения в порте нет — оболочка, не окно торговли). */
const HELP_BAR: Rect = { x: 0, y: 572, w: 800, h: 28 }; // число: нижняя полоса Province Info (FUN_0807b7e0)
/** И поля чисел правил Province Info (infoValueRects: Births per year, Monthly, полосы еды — места экономики, этапы 7/15;
 *  полоса еды у эталона на 1–2 пикс. шире — известный остаток этапов 14/15). */
const PI: ShotSpec = { areas: [SCREEN], masks: [HELP_BAR], info: true };
const T: ShotSpec = { areas: [TRADE] };
const SHOTS: Record<string, Record<string, ShotSpec>> = {
  'trade-c0': {
    'list4': { areas: [LIST] }, 'list-after-t1': { areas: [LIST] },
    't1-L': T, 't1-L-corn3': T, 't1-L-wood15': T, 't1-L-dump': T, 't1-T': T, 't1-T-meat2': T,
    'cmd-T-31': { areas: [CMD] }, 't2-T-31': T, 't2-T-31-flags': T,
    'cmd-W-32': { areas: [CMD] }, 'cmd-T-19': { areas: [CMD] }, 't2-T-19': T,
    't2-price1': { areas: [TRADE, STORAGE_T] }, 't2-price1-ok': T, 't2-price2': { areas: [TRADE, STORAGE_T] },
    't2-pinfo2': PI, 't2-pinfo2-ok': T, 't2-pinfo': PI,
    't1-L-again': T, 't1-pinfo': PI, 't1-pinfo-ok': T,
  },
  'trade-r0': { 'list3': { areas: [LIST] }, 'cmd-L-31': { areas: [CMD] }, 't0-S': T, 'list-after-t0': { areas: [LIST] } },
};

async function runSet(set: string): Promise<{ results: { name: string; residual: number; box: unknown }[]; marks: CargoMark[]; saves: SaveMark[] }> {
  const results: { name: string; residual: number; box: unknown }[] = [];
  const { marks, saves } = await tradeReplay(set, (s: TradeShot) => {
    const spec = SHOTS[set][s.name];
    if (!spec) return;
    const ref = tradeFrame(set, s.name);
    dump(`${set}-${s.name}`, s.frame);
    let residual = 0, box: unknown = null;
    const rp = s.app.shell.realmPanels, rc = s.app.realmPanelCtx();
    const masks = [...(spec.masks ?? []), ...(spec.info && rp?.tradeInfo != null && rc ? infoValueRects(realmPanelCtx(rc, rp.tradeInfo, null)).map(v => v.rect) : [])];
    for (const a of spec.areas) {
      const d = diffArea(s.frame, ref, a, masks);
      residual += d.residual;
      if (d.box) { box ??= d.box; dumpCrop(`${set}-${s.name}-diff`, s.frame, ref, d.box.x, d.box.y, Math.min(d.box.w, 200), Math.min(d.box.h, 100)); } // число: размер вырезки отладки
    }
    results.push({ name: s.name, residual, box });
  });
  return { results, marks, saves };
}

/** Сохранения эталона набора trade-c0 по слотам (trade_frames.py: save(s, слот, имя)). */
const SAVE_NAMES: Record<string, Record<number, string>> = { 'trade-c0': { 1: 'cargo.tsg', 2: 'trade.tsg', 3: 'trade19.tsg' } }; // число: слоты 1…3
/** Что сверяется: отряды (команды, склад +0xa4 и его предел +0xc4, флаги «грузить», хвост маршрута), склады провинций 19, 25, 31
 *  (Σ запаса готовых складов по ресурсам) и Storage Limit. */
function tradeFields(s: GameState) {
  const r = s.save.game.realm;
  return {
    units: r.realmUnits.items.map(u => ({ cmds: u.cmds.items.map(c => [c.cls, c.unk10]), cur: u.currentCmd, store: u.unkA4, c4: u.unkC4, here: u.unk28, there: u.unk2e, tail: u.tail })),
    provinces: [19, 25, 31].map(i => ({ i, limit: r.provinces.items[i].storageLimit, stock: [0, 1, 2, 3, 4, 5].map(k => storedOf(s, i, k)) })), // число: провинции набора
  };
}

for (const set of Object.keys(SHOTS)) {
  describe(`торговля против кадров эталона: ${set}`, () => {
    it.skipIf(!hasTradeSet(set))('каждый кадр: окна — 100 % (или записанный остаток); склад отряда после стрелок = эталону', async () => {
      const { results, marks, saves } = await runSet(set);
      expect(results.map(r => r.name).sort()).toEqual(Object.keys(SHOTS[set]).sort());
      const got = Object.fromEntries(results.map(r => [r.name, r.residual]));
      const want = Object.fromEntries(results.map(r => [r.name, SHOTS[set][r.name].residual ?? 0]));
      expect(got, JSON.stringify(results.filter(r => got[r.name] !== want[r.name]))).toEqual(want);
      for (const m of marks) expect(m.port, `mark строка ${m.line}`).toEqual(m.oracle);
      // сценарии «до → команды → после»: состояние порта в момент сохранения эталона = его .tsg
      const names = SAVE_NAMES[set] ?? {};
      expect(saves.map(x => x.slot).filter(k => names[k])).toEqual(Object.keys(names).map(Number));
      for (const sv of saves) {
        const n = names[sv.slot];
        if (!n) continue;
        const oracle = loadGame(new Uint8Array(readFileSync(join(tradeSetDir(set), 'save', n))));
        expect(tradeFields(sv.state), n).toEqual(tradeFields(oracle));
      }
    }, 300_000); // число: прогон сценария — до 5 мин
  });
}
