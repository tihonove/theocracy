// Этап 40, кусок В: состояния торговли (states/built/trade.ts) — номера людей (cMan +0x96) не повторяются, включая людей отрядов
// Realm. Повтор номера эталон не грузит: «Fatal: cManIndexArray::Alloc2Index : Index is not free» (прогон e40-unitreq, первая
// попытка — built/trade-seven, номер 1643 ×7). Нужно для сверки списка отрядов cUnitReq с эталоном (tails3-unitreq*.test.ts).
import { describe, expect, it } from 'vitest';
import { loadGame, menOf, type GameState } from '../src/core/index.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { TRADE_STATES } from '../states/built/trade.ts';
import { gameFile } from './lib/data.ts';

function indices(s: GameState): number[] {
  const out: number[] = [];
  for (const p of s.save.game.realm.provinces.items) for (const l of p.men) if (l) for (const m of menOf(l)) out.push(m.index);
  for (const u of s.save.game.realm.realmUnits.items) for (const m of menOf(u.men)) out.push(m.index);
  return out;
}

describe('built/trade-*: номера людей уникальны (эталон грузит сохранение)', async () => {
  const env = await buildEnv(diskFiles());
  for (const b of TRADE_STATES) {
    it(b.id, async () => {
      const ix = indices(await b.build(loadGame(gameFile('data/campaign/init.dat')), env));
      expect(ix.length - new Set(ix).size).toBe(0);
    });
  }
});
