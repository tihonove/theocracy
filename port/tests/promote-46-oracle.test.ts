// Этап 76, замечание 46: «повысить» / «понизить» против записи эталона (stages/76-pyramid-priest/src/oracle76c.py; записи —
// work/76-pyramid-priest/commander/{p,p6}/, манифест out/manifest-oracle-commander.sha256; без записей — пропуск).
// Эталон: новая партия Prophecy → провинция 25 → щелчок по человеку → кнопка панели одного. Порт: тот же старт (init.dat), те
// же номера людей, приказ — в кадре щелчка записи (кадры провинции от входа). Сверка: каста, номер, troopCaste (heroId),
// HP/ST/ATT/DEF текущие и максимум, опыт, сытость, клетка, отряд (лидер), призрак прежнего (каста, doing 10, клетка).
// P1 лучник 760, P2 мечник 774, P3 копейщик 55 → Comm1; P4 раб 754, разведчик 1638 — без изменений; P5 Comm1 760 → «понизить»
// (окно, Return) → лучник; P6 (отдельный сеанс): отряд 756 + 791, 1622 (рамка, g) → «повысить» 791.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, resolveModules, stepInPlace, PROVINCE_FRAME_US, type Command, type GameState, type Man, type World } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile, workDir } from './lib/data.ts';
import { requireGameDir } from '../src/platform/node/gamedir.ts';

const HOME = 25; // число: провинция игрока
const GHOST = 10; // число: doing — призрак
const PROMOTE_CODE = 0x23, DEMOTE_CODE = 0x24; // число: труба приказов провинции
const NEW_GAME = BUILT_STATES.find(b => b.id === 'new-game')!;
const REC = join(workDir(), '76-pyramid-priest/commander');
const hasGame = (() => { try { return existsSync(join(requireGameDir(), 'data/campaign/init.dat')); } catch { return false; } })();
const has = hasGame && existsSync(join(REC, 'p/meta.json')) && existsSync(join(REC, 'p6/meta.json'));

type OMan = { caste: number; cur: number[]; max: number[]; xp: number; food: number; x: number; y: number; troop: number | null; leader: number };
type People = Record<string, [number, number, number, number, number, number, number]>; // каста, doing, hp, лидер, x, y, здание
type Snap = { frame: number; men: Record<string, OMan & { ptr: number }>; people: People };
type Scene = { man: number; before: Snap; after: Snap };
const rec = (run: string, f: string) => JSON.parse(readFileSync(join(REC, run, f), 'utf8'));
const clickFrame = (run: string, tag: string): number => (rec(run, 'meta.json').events as { tag: string; frame: number }[]).find(e => e.tag === tag)!.frame;

async function start() {
  const s: GameState = NEW_GAME.build(loadGame(gameFile('data/campaign/init.dat'))); // состояние каталога built/new-game (как startProphecy)
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
  const mods = resolveModules({ economy: 'original', combat: 'original', magic: 'original', realm: 'original', ai: 'original', missions: 'original' }, REGISTRY);
  const P = selapParams();
  [...stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world)]; // генератор — до конца
  let frame = 0;
  const all = () => { const l = s.save.game.realm.provinces.items[HOME].men[0]!; return [...menOf(l)]; };
  const leaderOf = (m: Man) => s.save.game.realm.provinces.items[HOME].men[0]!.groups.find(g => g.members.includes(m))?.leader.index ?? 0;
  const live = (i: number) => all().find(m => m.index === i && m.doing !== GHOST)!;
  /** До кадра `f` (номер кадра провинции от входа), в кадре `f` — команды. */
  const at = (f: number, ...commands: Command[]) => {
    while (frame < f - 1) { [...stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: [] }, mods, P, world)]; frame++; } // генератор — до конца
    const ev = [...stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: commands as never }, mods, P, world)]; frame++;
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
    expect(s.screen.kind).toBe('province');
  };
  const order = (f: number, men: number[], o: 'promote' | 'demote') =>
    at(f, { type: 'menOrder', tribe: 0, province: HOME, men, order: o, code: o === 'promote' ? PROMOTE_CODE : DEMOTE_CODE } as never);
  return { s, all, live, leaderOf, at, order };
}

/** Поля человека порта в виде записи эталона. */
function portMan(m: Man, leader: number) {
  return { caste: m.caste, cur: [...m.cur], max: [...m.max], xp: m.xp, food: m.food, x: m.x, y: m.y, troop: m.caste === 10 ? m.heroId ?? null : null, leader }; // число: Comm1
}
function oracleMan(o: OMan, people: People, i: number) {
  return { caste: o.caste, cur: o.cur, max: o.max, xp: o.xp, food: o.food, x: o.x, y: o.y, troop: o.troop, leader: people[String(i)]![3] };
}
/** Призраки, появившиеся в сцене: [каста, клетка] (номера у порта свои — сверяются отдельно). */
const newGhosts = (sc: Scene) => Object.entries(sc.after.people).filter(([k, v]) => !(k in sc.before.people) && v[1] === GHOST).map(([k, v]) => ({ index: Number(k), caste: v[0], x: v[4], y: v[5] }));

describe.skipIf(!has)('замечание 46 против эталона (новая партия, провинция 25)', () => {
  it('P1–P5: повысить лучника, мечника, копейщика; отказ раба и разведчика; понизить командира обратно', async () => {
    const g = await start();
    for (const [tag, o] of [['p1-archer', 'promote'], ['p2-swordsman', 'promote'], ['p3-spearman', 'promote'], ['p4-slave', 'promote'],
      ['p4-scout', 'promote'], ['p5-demote', 'demote']] as const) {
      const sc = rec('p', `${tag}.json`) as Scene;
      const i = sc.man;
      expect(portMan(g.live(i), g.leaderOf(g.live(i))), `${tag}: до`).toEqual(oracleMan(sc.before.men[String(i)]!, sc.before.people, i));
      const ghostsBefore = new Set(g.all().filter(m => m.doing === GHOST).map(m => m.index));
      g.order(clickFrame('p', o === 'demote' ? 'p5-demote-return' : `${tag}-click`), [i], o);
      const n = g.live(i);
      expect(portMan(n, g.leaderOf(n)), `${tag}: после`).toEqual(oracleMan(sc.after.men[String(i)]!, sc.after.people, i));
      const ghosts = g.all().filter(m => m.doing === GHOST && !ghostsBefore.has(m.index)).map(m => ({ index: m.index, caste: m.caste, x: m.x, y: m.y }));
      expect(ghosts, `${tag}: призрак прежнего (номер — обмен номеров Man_CloneAsCaste)`).toEqual(newGhosts(sc));
    }
  }, 600_000);

  it('P6: подчинённый отряда → Comm1 без лидера (свой отряд), прежний отряд остальных цел, призрак вне отряда', async () => {
    const g = await start();
    const sq = rec('p6', 'p6-squad.json') as { c: number; selBox: number[] };
    const sc = rec('p6', 'p6-member.json') as Scene;
    const i = sc.man;
    g.at(clickFrame('p6', 'p6-group'), { type: 'menGroup', tribe: 0, province: HOME, men: sq.selBox, group: true } as never);
    const team = (ppl: People) => Object.entries(ppl).filter(([, v]) => v[3] === sq.c && v[1] !== GHOST).map(([k]) => Number(k)).sort((a, b) => a - b);
    const portTeam = () => g.s.save.game.realm.provinces.items[HOME].men[0]!.groups.find(x => x.leader.index === sq.c)!.members.filter(m => m.doing !== GHOST).map(m => m.index).sort((a, b) => a - b);
    expect(portTeam(), 'отряд до').toEqual(team(sc.before.people));
    expect(portMan(g.live(i), g.leaderOf(g.live(i)))).toEqual(oracleMan(sc.before.men[String(i)]!, sc.before.people, i));
    g.order(clickFrame('p6', 'p6-member-click'), [i], 'promote');
    expect(portMan(g.live(i), g.leaderOf(g.live(i)))).toEqual(oracleMan(sc.after.men[String(i)]!, sc.after.people, i));
    expect(portTeam(), 'отряд после').toEqual(team(sc.after.people));
    const ghost = g.all().filter(m => m.doing === GHOST).map(m => ({ index: m.index, caste: m.caste, x: m.x, y: m.y, leader: g.leaderOf(m) }));
    expect(ghost).toEqual(newGhosts(sc).map(x => ({ ...x, leader: 0 })));
    expect(g.s.save.game.realm.provinces.items[HOME].men[0]!.groups.some(x => x.leader === g.live(i))).toBe(true);
  }, 300_000);
});
