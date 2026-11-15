// Этап 16, кусок В2 (запись этапа 15, (в)): Trash Province Info. Кнопки ± меняют только значение окна (cVOValueBox::Notify
// 0x80806a0: +0x2c0 ± 1 в пределах +0x2c8 … +0x2cc; верхний — Stored строки, FUN_08082a80); при закрытии окна FUN_080853f0
// по работам 0…8 зовёт cProvince vtable+0x128 = Province_SubResource(ресурс работы, Trash) — команда trashResource,
// исполнитель — экономика (economy/commands.ts). Кадры эталона — набор v2-trash (stages/16-panels-rest/src/v2_frames.py):
// C0 этапа 10, Realm → i → Province Info 25; Trash дерева + ×3, − ×4, + ×3; OK; снова Info; сохранение trash.tsg.
// Сценарий прогоняется на AppSession порта (модули /play.html), кадр — весь экран с масками, как Province Info куска Б
// (строка подсказки, поля чисел правил infoValueRects); числа Trash и Stored — сверяются.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Rect } from '../src/view/index.ts';
import { infoValueRects } from '../src/view/panels/index.ts';
import { realmPanelCtx } from '../src/app/panels/realm.ts';
import { loadGame, storedInStores } from '../src/core/index.ts';
import { diffArea, dump } from './lib/panel-frames.ts';
import { hasTradeSet, tradeFrame, tradeReplay, tradeSetDir, type TradeShot } from './lib/trade-replay.ts';

const SET = 'v2-trash';
const SCREEN: Rect = { x: 0, y: 0, w: 800, h: 600 }; // число: экран
const HELP_BAR: Rect = { x: 0, y: 572, w: 800, h: 28 }; // число: нижняя полоса Province Info (подсказка наведения — не рисуется)
const WOOD = 2; // число: ресурс строки 2 (дерево)
/** Кадр → Trash дерева в окне порта (null — окна нет). */
const TRASH: Record<string, number | null> = { 'trash-open': 0, 'trash-3': 3, 'trash-minus4': 0, 'trash-3b': 3, 'trash-closed': null, 'trash-reopen': 0 };

describe('Trash Province Info против эталона (v2-trash)', () => {
  it.skipIf(!hasTradeSet(SET))('кадры Info — 100 % вне масок; ± — только окно; закрытие — минус 3 дерева, как в trash.tsg эталона', async () => {
    const seen: string[] = [];
    let wood0 = -1;
    const { app, saves } = await tradeReplay(SET, (s: TradeShot) => {
      if (!(s.name in TRASH)) return;
      const rp = s.app.shell.realmPanels!, rc = s.app.realmPanelCtx()!;
      const p = s.app.game!.state.save.game.realm.provinces.items[25]!; // число: провинция 25
      if (s.name === 'trash-open') wood0 = storedInStores(p)[WOOD]!;
      const want = TRASH[s.name];
      if (want === null) { expect(rp.info ?? null).toBeNull(); seen.push(s.name); return; }
      expect(rp.info).toBe(25); // число: провинция 25
      expect(rp.trash?.[WOOD] ?? 0).toBe(want);
      expect(storedInStores(p)[WOOD]).toBe(s.name === 'trash-reopen' ? wood0 - 3 : wood0); // число: выброшено 3
      dump(`v2-${s.name}`, s.frame);
      const masks = [HELP_BAR, ...infoValueRects(realmPanelCtx(rc, 25, null)).map(v => v.rect)];
      const d = diffArea(s.frame, tradeFrame(SET, s.name), SCREEN, masks);
      expect(d.residual, `${s.name}: ${JSON.stringify(d.box)}`).toBe(0);
      seen.push(s.name);
    });
    expect(seen).toEqual(Object.keys(TRASH));
    // состояние в момент сохранения эталона: склады провинции 25 по 6 ресурсам = trash.tsg
    const ref = join(tradeSetDir(SET), 'save/trash.tsg');
    if (existsSync(ref)) {
      const b = readFileSync(ref), o = loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const at = saves.find(x => x.slot === 1)?.state ?? app.game!.state; // число: слот 1 (v2_frames.py save(1))
      expect(storedInStores(at.save.game.realm.provinces.items[25]!)).toEqual(storedInStores(o.save.game.realm.provinces.items[25]!));
    }
  }, 120000);
});

describe('исполнитель trashResource (economy/commands.ts)', () => {
  it.skipIf(!hasTradeSet(SET))('Province_SubResource: из складов, не больше, чем есть; чужая провинция и ресурс вне 0…5 — отказ', async () => {
    const { economyCommand } = await import('../src/economy/commands.ts');
    const { provRes } = await import('./lib/province-frames.ts');
    const { params } = await provRes();
    const b = readFileSync(join(tradeSetDir(SET), 'in.tsg'));
    const s = loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
    const ev: { type: string; reason?: string }[] = [];
    const ctx = { params, emit: (e: { type: string }) => ev.push(e) } as never;
    const p = s.save.game.realm.provinces.items[25]!, w0 = storedInStores(p)[WOOD]!; // число: провинция 25
    expect(economyCommand(s, { type: 'trashResource', tribe: 0, province: 25, resource: WOOD, amount: 5 }, ctx)).toBe(true); // число: 5
    expect(storedInStores(p)[WOOD]).toBe(w0 - 5);
    expect(economyCommand(s, { type: 'trashResource', tribe: 0, province: 25, resource: WOOD, amount: w0 + 100 }, ctx)).toBe(true); // число: больше, чем есть
    expect(storedInStores(p)[WOOD]).toBe(0);
    expect(economyCommand(s, { type: 'trashResource', tribe: 0, province: 25, resource: 6, amount: 1 }, ctx)).toBe(true); // число: драгоценности — не строка Trash
    expect(economyCommand(s, { type: 'trashResource', tribe: 3, province: 25, resource: WOOD, amount: 1 }, ctx)).toBe(true); // число: чужое племя
    expect(ev.filter(e => e.type === 'unhandled').length).toBe(2);
  });
});
