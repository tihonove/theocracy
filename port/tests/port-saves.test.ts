// Критерий 12 этапа 6 по записям эталона (без живого эталона): сохранения порта (tests/lib/port-saves.ts — тот же код,
// что play.html) эталон загрузил (Loading OK), показал Realm — кадр совпадает с кадром порта для того же состояния
// попиксельно, — и пересохранил: пересохранение = P после того, что делает загрузка оригинала (Д-1: члены отрядов в
// обратном порядке; Д-20: +0x51 из .gamesettings), побайтно с 0x40 (заголовок — имя позиции и мусор памяти).
// Записи — work/6-shell/port-saves/ (манифест stages/6-shell/out/manifest-port-saves.sha256); пересоздать — RECREATE_PORT_SAVES.
import { describe, expect, it } from 'vitest';
import { buildPortSaves, checkPortSave } from './lib/port-saves.ts';

describe('сохранения порта в эталоне — по записям', async () => {
  const ps = await buildPortSaves();
  for (const p of ps) {
    it(`${p.name} (${p.note}): Loading OK, кадр Realm = порт, пересохранение эталона = порт`, async () => {
      const c = await checkPortSave(p);
      console.log(`${p.name}: Loading OK ${c.loadingOk}, Saving OK ${c.savingOk}, заставка ${c.introShown}; кадр Realm ${c.frame.matched}/${c.frame.total}; пересохранение ${c.qDiff} байт из ${c.qLen} (без Д-1/Д-20: ${c.rawDiff})`);
      expect(c.loadingOk).toBe(true);
      if (c.intro) { expect(c.introShown).toBe(true); return; } // новая партия порта: заставка кампании (см. lib)
      expect(c.savingOk).toBe(true);
      expect(c.qDiff).toBe(0);
      expect(c.frame.matched).toBe(c.frame.total);
    });
  }
});
