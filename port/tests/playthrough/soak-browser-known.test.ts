// Этап 30, К5: падение браузерного автопрогона (soak.md, «Найдено и не исправлено») — воспроизведение в node.
// Новая партия: в провинции 11 (владелец 7) живые люди двух чужих племён — 6 и 7 (init.dat). Оболочка порта пускает правым
// кликом в любую провинцию Realm (этап 6), ядро входит, SetupBattleAI (0x8060ec0) видит два племени — Fatal «More than one
// tribe on the province» (у оригинала тоже Fatal 📖; можно ли туда войти у оригинала — не разобрано ❓). Тест фиксирует
// известное поведение; исправят (вход не пускает или ИИ не падает) — тест перевернуть и запись в soak.md убрать.
import { describe, expect, it } from 'vitest';
import { menOf, newGame } from '../../src/core/index.ts';
import { gameFile } from '../lib/data.ts';
import { playWorld, apply } from './lib/play.ts';

const PROV = 11; // число: провинция падения (browser-crash.json)

describe('известное падение: вход в 11 новой партии — два чужих племени', () => {
  it('init.dat: в 11 живые люди племён 6 и 7; вход — Fatal SetupBattleAI', async () => {
    const s = newGame(gameFile('data/campaign/init.dat'));
    const p = s.save.game.realm.provinces.items[PROV];
    const tribes = p.men.map((l, t) => (l && menOf(l).some(m => m.cur[0] > 0) ? t : -1)).filter(t => t >= 0 && t !== s.save.game.playerTribe);
    expect(tribes).toEqual([6, 7]); // число: племена
    const w = await playWorld(s, [PROV]);
    expect(() => apply(s, [{ type: 'enterProvince', province: PROV }], w)).toThrow(/More than one tribe on the province/);
  }, 120_000);
});
