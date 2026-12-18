// Этап 76, замечание человека 46: «нельзя назначить командира — лучника, возможно любого воина: разжаловать смог, а кнопка
// создания командира не работает». Воспроизведение (фаза 1, до правки).
// Оригинал 📖: кнопка promote панели одного (cVOSelectedMan::Notify 0x80c8c00, сообщение 0xd) пишет в трубу 0x23 без окна;
// cProvince — case 0x23 → FUN_081c5f50: каждому выделенному с vtable +0xe4 (vslot55) ≠ '*' — PromoteMan FUN_081bf050 →
// Man_CloneAsCaste 0x81bed40. vslot55: Swordsman/Spearman/Archer → 10 (Comm1), Lovas → 36, Musketas → 37, прочие — 42.
// Других условий (опыт, деньги, предел числа командиров) нет. Порт: combat/orders.ts — у menOrder есть только demote, stop,
// holdpos; promote возвращает false («экономика, этап 7»), исполнителя нет ни у кого → событие unhandled, каста прежняя.
// Тесты, красные до правки, помечены it.fails (снять пометку при правке).
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, resolveModules, stepInPlace, PROVINCE_FRAME_US, type GameEvent, type GameState, type Man, type World } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { manClass } from '../src/view/panels/province/man.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';
import { requireGameDir } from '../src/platform/node/gamedir.ts';

const HOME = 25; // число: провинция игрока в начале Prophecy
const SPEARMAN = 1, ARCHER = 6, SWORDSMAN = 26, COMM1 = 10, SLAVE = 25; // число: касты
const PROMOTE_CODE = 0x23, DEMOTE_CODE = 0x24; // число: труба приказов провинции
const GHOST = 10; // число: doing — призрак

const hasGame = (() => { try { return existsSync(join(requireGameDir(), 'data/campaign/init.dat')); } catch { return false; } })();

async function start() {
  const s: GameState = loadGame(gameFile('data/campaign/init.dat'));
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
  const mods = resolveModules({ economy: 'original', combat: 'original' }, REGISTRY);
  const P = selapParams();
  const ev: GameEvent[] = [...stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world)];
  const live = () => [...menOf(s.save.game.realm.provinces.items[HOME].men[0]!)].filter(m => m.doing !== GHOST && m.cur[0] > 0);
  const byIndex = (i: number) => live().find(m => m.index === i)!;
  const order = (men: number[], o: 'promote' | 'demote') =>
    ev.push(...stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: [{ type: 'menOrder', tribe: 0, province: HOME, men, order: o, code: o === 'promote' ? PROMOTE_CODE : DEMOTE_CODE } as never] }, mods, P, world));
  return { s, ev, live, byIndex, order };
}

const firstOf = (men: Man[], caste: number) => men.find(m => m.caste === caste);

describe.skipIf(!hasGame)('замечание 46: «повысить» (menOrder promote, труба 0x23)', () => {
  it('в старте Prophecy у игрока есть мечник, копейщик, лучник; кнопка promote в панели одного доступна', async () => {
    const { live } = await start();
    for (const c of [SWORDSMAN, SPEARMAN, ARCHER]) {
      const m = firstOf(live(), c);
      expect(m, `каста ${c}`).toBeDefined();
      expect(manClass(m!).promote).toBe(COMM1); // vtable +0xe4 → 10: кнопка не серая (FUN_080c7e90)
    }
  }, 120_000);

  for (const [name, caste] of [['лучник', ARCHER], ['мечник', SWORDSMAN], ['копейщик', SPEARMAN]] as const) {
    it.fails(`${name} → командир Comm1 (каста 10) с тем же номером; прежняя каста — troopCaste (до правки: unhandled, каста прежняя)`, async () => {
      const { ev, live, byIndex, order } = await start();
      const m = firstOf(live(), caste)!;
      const idx = m.index;
      order([idx], 'promote');
      expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
      expect(byIndex(idx).caste).toBe(COMM1);
      expect(byIndex(idx).heroId).toBe(caste); // cMan_Comm1::vslot56 0x8246150: troopCaste := каста прежнего
    }, 120_000);
  }

  it('сейчас (до правки): promote лучника — событие unhandled, каста не меняется — причина замечания 46', async () => {
    const { ev, live, byIndex, order } = await start();
    const idx = firstOf(live(), ARCHER)!.index;
    order([idx], 'promote');
    expect(ev.some(e => e.type === 'unhandled')).toBe(true);
    expect(byIndex(idx).caste).toBe(ARCHER);
  }, 120_000);

  it('«разжаловать» работает: лучник → раб (combat/orders.ts, ветка demote)', async () => {
    const { ev, live, byIndex, order } = await start();
    const idx = firstOf(live(), ARCHER)!.index;
    order([idx], 'demote');
    expect(ev.some(e => e.type === 'unhandled')).toBe(false);
    expect(byIndex(idx).caste).toBe(SLAVE);
  }, 120_000);
});
