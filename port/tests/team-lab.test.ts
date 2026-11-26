// Этап 32, кусок Б, критерий 4: вид лаборатории teamhandler (src/app/teamhandler-lab.ts) и состояния каталога built/team-*
// (states/built/team.ts). Снимки кадров вида — регрессия картинки (sha256 кадра в __snapshots__).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { loadGame, menOf, type GameState } from '../src/core/index.ts';
import { formPos, manSetsOf, manSetsRebuild, rotate } from '../src/combat/index.ts';
import { TEAM_COMM, TEAM_HERO, TEAM_MOJAGUAR, TEAM_STATES } from '../states/built/team.ts';
import { teamLabOpts, teamLabRender, teamLabStatus } from '../src/app/teamhandler-lab.ts';
import { teamViewOf } from '../src/app/teamhandler.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { gameFile } from './lib/data.ts';

const init = (): GameState => loadGame(gameFile('data/campaign/init.dat'));
const built = (id: string): GameState => TEAM_STATES.find(x => x.id === id)!.build(init());
const W = (leader = 0) => ({ leader, drag: 0, blink: false, ldrScroll: 0, lonelyScroll: 0 });
const PROV = 0x19; // число: провинция 25
/** Кадры вида: состояние × адрес. */
const SHOTS: readonly [string, string][] = [
  ['team-mojaguar', ''], ['team-mojaguar', `leader=${TEAM_MOJAGUAR}&at=100,200`], ['team-mojaguar', `leader=${TEAM_HERO}&at=100,12`], ['team-hero-squad', `leader=${TEAM_HERO}`],
  ['team-hero-grid3', `leader=${TEAM_HERO}&blink=1&at=430,12`], ['team-hero-overfull', `leader=${TEAM_HERO}`],
  ['team-comm-squad', `leader=${TEAM_COMM}`], ['team-comm-squad', `leader=${TEAM_COMM}&blink=1`], ['team-wounded', 'at=100,200'],
  ['team-highpriest', ''], ['team-no-leaders', `leader=${TEAM_HERO}`], ['team-hero-squad', `leader=${TEAM_HERO}&drag=${TEAM_HERO}&at=300,300`],
  // кусок В: механика строя и групп
  ['team-groups', ''], ['team-squad-all', `leader=${TEAM_HERO}`], ['team-hero-turned', `leader=${TEAM_HERO}&blink=1`],
  ['team-leader-changed', `leader=${TEAM_COMM}`], ['team-many-leaders', ''], ['team-many-lonely', ''],
];

describe('вид teamhandler и состояния built/team-*', () => {
  it('состояний этапа не меньше 10 (этап добавляет механику боя — критерий 4); без потерь через .tsg — tests/lab-catalog.test.ts (все built/*)', () => {
    expect(TEAM_STATES.length).toBeGreaterThanOrEqual(10); // число: порог критерия 4
    for (const [id] of SHOTS) expect(TEAM_STATES.some(x => x.id === id)).toBe(true);
    expect(new Set(TEAM_STATES.map(x => x.id)).size).toBe(TEAM_STATES.length);
    for (const st of TEAM_STATES) expect(SHOTS.some(([id]) => id === st.id)).toBe(true); // у каждого — снимок
  });

  it('кусок В: состояния механики дают то, что обещают (наборы из битов, поворот, смена лидера, длинные списки)', () => {
    const g = built('team-groups'), p = g.save.game.realm.provinces.items[PROV]!;
    manSetsRebuild(p); // вход в провинцию: наборы из битов +0xfa (Man_PlaceOnMap → FUN_081bf6c0)
    const sets = manSetsOf(p, 0);
    expect(sets[1]).toEqual([TEAM_HERO]); // число: Ctrl+2 — герой
    expect(sets[2]).toContain(TEAM_HERO);
    expect(sets[0].length).toBeGreaterThan(0); // шпионы
    expect(sets[9]).toEqual([]); // бит 9 (Ctrl+0) при входе не восстанавливается — цикл FUN_081bf6c0 по битам 0…8 ✅ reentered
    expect(menOf(p.men[0]!).filter(m => m.unkFa === 1 << 9).length).toBe(42); // число: бойцы провинции 25 с битом 9 (как эталон: Ctrl+0 — 42)
    const all = teamViewOf(built('team-squad-all'), PROV, 0, W(TEAM_HERO));
    expect([all.inferiors, all.grid.filter(Boolean).length]).toEqual([42, 43]); // число: 42 бойца + герой
    // поворот: место подчинённого на карте = клетка героя + rotate(3, место − место героя), y·2 (GetFormPosOnMap FUN_080a79b0)
    const t = built('team-hero-turned'), tp = t.save.game.realm.provinces.items[PROV]!;
    const hero = menOf(tp.men[0]!).find(m => m.index === TEAM_HERO)!, mem = tp.men[0]!.groups.find(x => x.leader === hero)!.members[0]!;
    expect(hero.unk1bd).toBe(3);
    const r = rotate(3, mem.unk1be[0]! - hero.unk1be[0]!, mem.unk1be[1]! - hero.unk1be[1]!);
    const c = { leaderOf: () => hero, g: { w: 1000, h: 1000 } }; // число: сетка людей с запасом (без обрезки к карте)
    expect(formPos(c as never, mem)).toEqual({ x: hero.x + r.x, y: hero.y + 2 * r.y });
    const lc = teamViewOf(built('team-leader-changed'), PROV, 0, W(TEAM_COMM));
    expect(lc.inferiors).toBe(12); // число: 12 копейщиков у Comm1
    expect(teamViewOf(built('team-leader-changed'), PROV, 0, W(TEAM_HERO)).inferiors).toBe(0);
    expect(teamViewOf(built('team-many-leaders'), PROV, 0, W()).leaders.length).toBeGreaterThan(7); // число: 7 видимых
    expect(teamViewOf(built('team-many-lonely'), PROV, 0, W()).lonely.length).toBeGreaterThan(170); // число: 170 видимых
  });

  it('состояния дают то, что обещают (данные окна)', () => {
    const v = (id: string, leader = 0) => teamViewOf(built(id), PROV, 0, W(leader));
    expect(v('team-mojaguar').leader).toBeNull();
    expect(v('team-mojaguar').leaders.map(m => m.index)).toEqual(expect.arrayContaining([TEAM_HERO, TEAM_MOJAGUAR]));
    const mj = v('team-mojaguar', TEAM_MOJAGUAR);
    expect([mj.leads, mj.lonely.length]).toEqual([false, 6]); // число: 6 копейщиков в окне «одиноких»
    const sq = v('team-hero-squad', TEAM_HERO);
    expect(sq.leads && sq.inferiors).toBe(12); // число: 12 копейщиков
    expect(sq.grid.filter(Boolean).length).toBe(13); // число: 12 + герой
    expect(sq.template).toBe(-1);
    const g3 = v('team-hero-grid3', TEAM_HERO);
    expect([g3.gridNo, g3.template]).toEqual([2, 1]); // число: сетка 3, шаблон 1
    const of = v('team-hero-overfull', TEAM_HERO);
    const maxes = of.templates.map(t => Math.max(...t));
    expect(maxes.some(m => m < of.inferiors)).toBe(true); // кресты есть
    expect(v('team-comm-squad', TEAM_COMM).inferiors).toBe(5); // число: 5 мечников
    expect(v('team-no-leaders', TEAM_HERO).leader).toBeNull();
    expect(v('team-no-leaders').leaders).toEqual([]);
  });

  it('адрес: leader, at, blink, drag', () => {
    expect(teamLabOpts(new URLSearchParams(`leader=${TEAM_HERO}&at=100,12&blink=1&drag=5`))).toMatchObject({ leader: TEAM_HERO, at: { x: 100, y: 12 }, blink: true, drag: 5 }); // число: адрес
  });

  it('кадры вида (снимки — регрессия картинки), строка состояния', async () => {
    const files = diskFiles(), hashes: Record<string, string> = {};
    for (const [id, q] of SHOTS) {
      const o = teamLabOpts(new URLSearchParams(q));
      const r = await teamLabRender(files, built(id), o);
      hashes[`${id}?${q}`] = createHash('sha256').update(r.f.px).digest('hex').slice(0, 16); // число: 16 знаков хэша
      const status = teamLabStatus(r.ctx, o, r.win, r.help);
      expect(status).toContain('экран: teamhandler');
      if (q.includes('at=100,12')) expect(status).toContain('«Formation 1 (F9)»');
      if (q.includes('at=430,12')) expect(status).toContain('«Default formations»');
    }
    expect(new Set(Object.values(hashes)).size).toBe(SHOTS.length); // все кадры разные
    expect(hashes).toMatchSnapshot();
  }, 120_000);
});
