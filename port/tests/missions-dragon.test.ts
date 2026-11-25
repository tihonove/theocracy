// Дракон М6 в игре (этап 23): состояния каталога states/built/dragon.ts, модули combat + missions (+ realm) = original, карта
// провинции 43 из файлов игры (шов World.terrain). Вход → Start ставит дракона (dragonSpawn) → автомат и взрывы →
// кольцо в пещере → dragonDie → М6 засчитана только после гибели дракона (критерий 7; stages/23-mechanics/out/dragon.md §4).
import { describe, expect, it } from 'vitest';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';
import { menOf, PROVINCE_FRAME_US, resolveModules, stepInPlace, type Command, type GameEvent, type GameState, type World } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { DSTATE, isDragonUfo, tilePx, type Dragon } from '../src/combat/index.ts';
import { COMPLETE, M, RESULT, mission } from '../src/missions/index.ts';
import { DRAGON_STATES } from '../states/built/dragon.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';
import { selap, start } from './lib/economy.ts';

const P = selap();
const PROV = 43; // число: провинция М6
const mods = () => resolveModules('combat=original,missions=original,realm=original', REGISTRY);

async function open(id: string): Promise<{ s: GameState; world: World }> {
  const s = DRAGON_STATES.find(x => x.id === id)!.build(start());
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, PROV).province));
  const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]), gameText: p => parseTextFile(gameFile(p)).data };
  return { s, world };
}
const tick = (s: GameState, w: World, commands: Command[] = [], dt = 0): GameEvent[] => stepInPlace(s, { dtUs: dt, commands }, mods(), P, w);
const dragonOf = (s: GameState): Dragon | undefined => (s.save.game.realm.provinces.items[PROV].combat?.ufos ?? []).find((u): u is Dragon => isDragonUfo(u) && u.kind === 'dragon');
const dragonEv = (ev: GameEvent[]) => ev.filter(e => e.type === 'dragon') as (GameEvent & { action: string; killed?: number })[];

describe('М6: дракон в провинции 43 (бой и миссии — настоящие)', () => {
  it('вход: Start ставит дракона в (35,35) — первый кадр (combatEnter) его не снимает, он сразу начинает заход', async () => {
    const { s, world } = await open('dragon-m6');
    const ev = tick(s, world, [{ type: 'enterProvince', province: PROV }]); // вход и кадр 1 — в одном такте (accUs = кадр)
    expect(dragonEv(ev).map(e => e.action)).toEqual(['spawn', 'show']);
    expect(dragonEv(ev)[0]).toMatchObject({ x: tilePx(35, 35)[0], y: tilePx(35, 35)[1] }); // число: клетка Start
    expect(dragonOf(s)!.state).toBe(DSTATE.show);
  });
  it('атака: шар, взрыв, гибель людей игрока в радиусе — М6 не засчитана (дракон жив); погибли все — провал', async () => {
    const { s, world } = await open('dragon-m6-crowd');
    const all: GameEvent[] = tick(s, world, [{ type: 'enterProvince', province: PROV }]);
    for (let f = 0; f < 400 && !dragonEv(all).some(e => e.action === 'burn'); f++) all.push(...tick(s, world, [], PROVINCE_FRAME_US)); // число: кадров
    const acts = dragonEv(all).map(e => e.action);
    expect(acts.slice(0, 7)).toEqual(['spawn', 'show', 'fly', 'attack', 'ball', 'fly', 'splash']); // число: порядок автомата
    const burn = dragonEv(all).find(e => e.action === 'burn')!;
    expect(burn.killed).toBeGreaterThan(0);
    expect(all.filter(e => e.type === 'manDied').length).toBeGreaterThanOrEqual(burn.killed!);
    expect(mission(s, M.dragon).flags[COMPLETE]).not.toBe(RESULT.success);
    const alive = menOf(s.save.game.realm.provinces.items[PROV].men[0]).filter(m => m.cur[0] > 0).length;
    expect(mission(s, M.dragon).flags[COMPLETE]).toBe(alive ? RESULT.none : RESULT.fail); // кучу из 30 взрыв выжигает целиком
  });
  it('Dragon Ring: вошёл в пещеру → проверка → dragonDie (смерть у пещеры, 26 кадров), следующая — успех; без гибели дракона успеха нет', async () => {
    const { s, world } = await open('dragon-m6-ring');
    const p = s.save.game.realm.provinces.items[PROV];
    const cave = p.buildings.filter(b => b.unkC & 2).at(-1)!; // число: флаг здания миссии
    const bearer = menOf(p.men[0]).find(m => m.items.length)!;
    tick(s, world, [{ type: 'enterProvince', province: PROV }]); // вход и кадр 1 (живое состояние людей — заново)
    const go: Command = { type: 'manToBuilding', tribe: 0, province: PROV, building: cave.index, men: [bearer.index] };
    let ev1 = tick(s, world, [go], PROVINCE_FRAME_US);
    for (let f = 0; f < 60 && !ev1.some(e => e.type === 'missionDragon'); f++) { // число: кадров ходьбы (дошёл за 12)
      expect(mission(s, M.dragon).flags[COMPLETE]).toBe(RESULT.none); // кольцо снаружи — не в счёт
      ev1 = tick(s, world, [], PROVINCE_FRAME_US);
    }
    expect(bearer.building).toBe(cave.index);
    expect(ev1.some(e => e.type === 'missionDragon' && (e as { action: string }).action === 'toCave')).toBe(true);
    const d = dragonOf(s)!;
    expect([d.dieReq, d.dieX, d.dieY, d.dieDir]).toEqual([true, cave.x - 1, cave.y, 3]); // число: направление 3
    expect(mission(s, M.dragon).flags[COMPLETE]).toBe(RESULT.none);
    const ev2 = tick(s, world, [], PROVINCE_FRAME_US); // следующий кадр: дракон — die; миссии — успех
    expect(dragonEv(ev2).map(e => e.action)).toEqual(['die']);
    expect([d.x, d.y]).toEqual(tilePx(cave.x - 1, cave.y));
    expect(mission(s, M.dragon).flags[COMPLETE]).toBe(RESULT.success);
    const all: GameEvent[] = [];
    let goneAt = 0;
    for (let f = 0; f < 60 && s.screen.kind === 'province'; f++) { const ev = tick(s, world, [], PROVINCE_FRAME_US); all.push(...ev); if (!goneAt && dragonEv(ev).some(e => e.action === 'gone')) goneAt = f + 2; } // число: кадров; +2 — кадры приказа и die
    expect(goneAt).toBe(26); // ✅ эталон m6-kill: дракон удалён на 26-м кадре после кадра приказа (die_down — 26 кадров)
    expect(dragonOf(s)).toBeUndefined();
    expect(all.some(e => e.type === 'missionInfo' && (e as { text: string }).text === 'mission06_text_e0')).toBe(true);
    expect(s.save.game.realm.provinces.items[PROV].owner).toBe(0);
  });
  it('кольценосец уже в пещере при входе — не «вошёл»: дракон жив, М6 не засчитана (✅ эталон m6-ring)', async () => {
    const { s, world } = await open('dragon-m6-ring');
    const p = s.save.game.realm.provinces.items[PROV];
    const cave = p.buildings.filter(b => b.unkC & 2).at(-1)!; // число: флаг здания миссии
    const bearer = menOf(p.men[0]).find(m => m.items.length)!;
    bearer.building = cave.index; cave.workers.push(bearer.index); cave.menInside++;
    const all: GameEvent[] = tick(s, world, [{ type: 'enterProvince', province: PROV }]);
    for (let f = 0; f < 20; f++) all.push(...tick(s, world, [], PROVINCE_FRAME_US)); // число: кадров
    expect(all.some(e => e.type === 'missionDragon' && (e as { action: string }).action === 'toCave')).toBe(false);
    expect(dragonOf(s)!.dieReq).toBe(false);
  });
  it('на карте никого: случайный сдвиг (2 Rnd), атаки нет, дракон висит у точки ухода', async () => {
    const { s, world } = await open('dragon-m6-alone');
    const all: GameEvent[] = tick(s, world, [{ type: 'enterProvince', province: PROV }]);
    for (let f = 0; f < 300; f++) all.push(...tick(s, world, [], PROVINCE_FRAME_US)); // число: кадров
    const show = dragonEv(all).find(e => e.action === 'show') as unknown as { men: number };
    expect(show.men).toBe(0);
    expect(dragonEv(all).some(e => e.action === 'attack')).toBe(false);
    const d = dragonOf(s)!;
    expect([d.state, d.x, d.y]).toEqual([DSTATE.fly, d.awayX, d.awayY]);
    expect(menOf(s.save.game.realm.provinces.items[PROV].men[0]).every(m => m.cur[0] > 0)).toBe(true);
  });
});
