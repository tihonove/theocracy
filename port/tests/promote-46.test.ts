// Этап 76, замечание человека 46: «нельзя назначить командира — лучника, возможно любого воина: разжаловать смог, а кнопка
// создания командира не работает» (stages/76-pyramid-priest/out/research-commander.md).
// Оригинал 📖: кнопка promote панели одного (cVOSelectedMan::Notify 0x80c8c00, сообщение 0xd) пишет в трубу 0x23 без окна;
// cProvince — case 0x23 → FUN_081c5f50: каждому выделенному с vtable +0xe4 (vslot55) ≠ '*' — PromoteMan FUN_081bf050 →
// Man_CloneAsCaste 0x81bed40 (+ vslot56 нового: cMan_Comm1 0x8246150 — troopCaste := каста прежнего). vslot55: Swordsman,
// Spearman, Archer → 10 (Comm1), Lovas → 36, Musketas → 37, прочие — 42. Других условий (опыт, деньги, предел) нет.
// До правки у menOrder promote не было исполнителя (combat/orders.ts → unhandled). Состояние — старт Prophecy, провинция 25.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, resolveModules, saveGame, stepInPlace, IS_LEADER_CASTE, PROVINCE_FRAME_US,
  type Command, type GameEvent, type GameState, type Man, type World } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { manClass } from '../src/view/panels/province/man.ts';
import { MAN_CLASSES } from '../src/view/panels/province/tables.gen.ts';
import { promoteOf } from '../src/combat/capture.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';
import { requireGameDir } from '../src/platform/node/gamedir.ts';

const HOME = 25; // число: провинция игрока в начале Prophecy
const SPEARMAN = 1, ARCHER = 6, SWORDSMAN = 26, COMM1 = 10, SLAVE = 25, SCOUT = 31, HERO_SPEARMAN = 34; // число: касты
const LOVAS = 17, MUSKETAS = 18, MAIN_KNIGHT = 36, MAIN_MUSKETEER = 37; // число: касты испанцев (vslot55)
const NO_CASTE = 42; // число: '*' — нельзя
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
  const list = () => s.save.game.realm.provinces.items[HOME].men[0]!;
  const live = () => [...menOf(list())].filter(m => m.doing !== GHOST && m.cur[0] > 0);
  const byIndex = (i: number) => live().find(m => m.index === i)!;
  const step = (...commands: Command[]) => ev.push(...stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: commands as never }, mods, P, world));
  const order = (men: number[], o: 'promote' | 'demote') =>
    step({ type: 'menOrder', tribe: 0, province: HOME, men, order: o, code: o === 'promote' ? PROMOTE_CODE : DEMOTE_CODE } as never);
  return { s, ev, list, live, byIndex, step, order };
}

const firstOf = (men: Man[], caste: number) => men.find(m => m.caste === caste);
const unhandled = (ev: GameEvent[]) => ev.filter(e => e.type === 'unhandled');

describe('замечание 46: таблица повышения (vtable +0xe4)', () => {
  it('promoteOf = поле promote таблицы вида (из бинарника) у всех 42 каст', () => {
    MAN_CLASSES.forEach((d, caste) => {
      if (!d) return;
      const want = Array.isArray(d.promote) ? d.promote[0] : d.promote;
      expect(promoteOf({ caste } as Man), `каста ${caste}`).toBe(want);
    });
    expect([LOVAS, MUSKETAS].map(c => promoteOf({ caste: c } as Man))).toEqual([MAIN_KNIGHT, MAIN_MUSKETEER]);
    for (const c of [0, 21, 22, 23, 24, SLAVE, COMM1, HERO_SPEARMAN, 33, 35, SCOUT]) expect(promoteOf({ caste: c } as Man), `каста ${c}`).toBe(NO_CASTE); // число: жрецы, герои
  });
});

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
    it(`${name} → командир Comm1 (каста 10) с тем же номером, свой отряд; troopCaste — прежняя каста`, async () => {
      const { ev, list, live, byIndex, order } = await start();
      const m = firstOf(live(), caste)!;
      const idx = m.index, xp = m.xp, comm = live().filter(x => x.caste === COMM1).length;
      order([idx], 'promote');
      expect(unhandled(ev)).toEqual([]);
      const n = byIndex(idx);
      expect({ caste: n.caste, heroId: n.heroId, tribe: n.tribe, xp: n.xp }).toEqual({ caste: COMM1, heroId: caste, tribe: 0, xp }); // опыт бойцу переносится
      expect(live().filter(x => x.caste === COMM1).length).toBe(comm + 1);
      expect(list().groups.some(g => g.leader === n && g.members.length === 0)).toBe(true); // командир — в списке отрядов
      expect(manClass(n).promote).toBe(NO_CASTE); // у Comm1 «повысить» серая
      expect(manClass(n).demote).toBe(caste); // «понизить» — в прежнюю касту (troopCaste)
      expect(ev.some(e => e.type === 'manCaste' && (e as { man: number }).man === idx)).toBe(true);
    }, 120_000);
  }

  it('повысить, затем понизить — снова прежняя каста (лучник), тот же номер', async () => {
    const { ev, byIndex, live, order } = await start();
    const idx = firstOf(live(), ARCHER)!.index;
    order([idx], 'promote');
    expect(byIndex(idx).caste).toBe(COMM1);
    order([idx], 'demote');
    expect(unhandled(ev)).toEqual([]);
    expect(byIndex(idx).caste).toBe(ARCHER);
  }, 120_000);

  it('отказ: раб, разведчик, герой, Comm1 — без изменений и без unhandled (vslot55 = 42)', async () => {
    const { ev, live, byIndex, order } = await start();
    const men = [SLAVE, SCOUT, HERO_SPEARMAN, COMM1].map(c => firstOf(live(), c)!);
    expect(men.every(Boolean)).toBe(true);
    const n = live().length;
    order(men.map(m => m.index), 'promote');
    expect(unhandled(ev)).toEqual([]);
    expect(men.map(m => byIndex(m.index).caste)).toEqual([SLAVE, SCOUT, HERO_SPEARMAN, COMM1]);
    expect(live().length).toBe(n);
    expect(ev.some(e => e.type === 'manCaste')).toBe(false);
  }, 120_000);

  it('группа выделенных: повышаются все, у кого можно (FUN_081c5f50 — по всем выделенным), прочие — как были', async () => {
    const { ev, live, byIndex, order } = await start();
    const a = firstOf(live(), ARCHER)!.index, sw = firstOf(live(), SWORDSMAN)!.index, sl = firstOf(live(), SLAVE)!.index;
    order([a, sw, sl], 'promote');
    expect(unhandled(ev)).toEqual([]);
    expect([a, sw, sl].map(i => byIndex(i).caste)).toEqual([COMM1, COMM1, SLAVE]);
  }, 120_000);

  it('подчинённый отряда: новый Comm1 — свой (пустой) отряд, из прежнего отряда выбыл', async () => {
    const { ev, list, live, byIndex, step, order } = await start();
    const leader = list().groups.find(g => g.leader.caste === COMM1)!.leader;
    const a = firstOf(live(), ARCHER)!.index;
    step({ type: 'menGroup', tribe: 0, province: HOME, men: [leader.index, a], group: true } as never);
    const g = () => list().groups.find(x => x.leader === leader)!;
    expect(g().members.map(m => m.index)).toContain(a);
    order([a], 'promote');
    expect(unhandled(ev)).toEqual([]);
    const n = byIndex(a);
    expect(n.caste).toBe(COMM1);
    expect(g().members.filter(m => m.doing !== GHOST).map(m => m.index)).not.toContain(a);
    expect(list().groups.some(x => x.leader === n)).toBe(true);
    expect(IS_LEADER_CASTE[n.caste]).toBeTruthy();
  }, 120_000);

  // «В постройке» не проверяется: свои постройки бойца не держат (combat/stay.ts buildingAccepts / mayStay — боец остаётся
  // только в чужой, при захвате), выделить его там нельзя; путь Man_CloneAsCaste в постройке (prov vslot 0xe8) — out/assumptions.md.

  it('тот же ввод — то же состояние (сохранение побайтно)', async () => {
    const run = async () => {
      const { live, order, s } = await start();
      order([firstOf(live(), ARCHER)!.index, firstOf(live(), SPEARMAN)!.index], 'promote');
      for (let i = 0; i < 20; i++) order([], 'promote'); // число: кадры после
      return Buffer.from(saveGame(s));
    };
    const [x, y] = [await run(), await run()];
    expect(x.equals(y)).toBe(true);
  }, 240_000);

  it('«разжаловать» по-прежнему работает: лучник → раб (combat/orders.ts, ветка demote)', async () => {
    const { ev, live, byIndex, order } = await start();
    const idx = firstOf(live(), ARCHER)!.index;
    order([idx], 'demote');
    expect(unhandled(ev)).toEqual([]);
    expect(byIndex(idx).caste).toBe(SLAVE);
  }, 120_000);
});
