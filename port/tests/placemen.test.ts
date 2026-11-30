// Расстановка людей без места при входе в провинцию (этап 7, критерий 11): src/core/placemen.ts (FUN_081ca040,
// FUN_081cd500, FUN_081508e0, FUN_08151160) против эталона:
//   ✅ s3-built: двух рабов без места (Man.index 275, 276) оригинал ставит на (110, 209) и (110, 211) — так они стоят в
//      сохранении s6-year (через год, не двигались) и в записи place-s3-built (R: вход в провинцию → выход → сохранение);
//   ✅ s6-year: семь рабов — запись place-s6-year (R);
//   кадры province-s3-built / province-s6-year (этап 6) — остаток вида до и после расстановки.
import { describe, expect, it } from 'vitest';
import {
  menOf, placeVoidMen, readSave, specialCell, stepInPlace, resolveModules, paramsFromSelap, SELAP_PATH,
  type GameState, type Man, type ProvinceTerrain,
} from '../src/core/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { loadSave, provRes, verdict } from './lib/province-frames.ts';
import { cases, setPlaceVoid } from './lib/province-cases.ts';
import { gameFile, workFile } from './lib/data.ts';
import { stage7File } from './lib/newgame-oracle.ts';

const P25 = 25; // число: Halls of Freedom
const VOID = 0xffff; // число: место пусто
const params = paramsFromSelap(gameFile(SELAP_PATH));

async function terrainOf(s: GameState): Promise<ProvinceTerrain> {
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, P25).province));
  return provinceTerrain(res, s.save.game.realm.provinces.items[P25]);
}
const voidMen = (s: GameState): Man[] => s.save.game.realm.provinces.items[P25].men.flatMap(l => menOf(l)).filter(m => m.x === VOID);
const byIndex = (s: { game: { realm: { provinces: { items: { men: Parameters<typeof menOf>[0][] }[] } } } }, i: number) =>
  s.game.realm.provinces.items[P25].men.flatMap(l => menOf(l)).find(m => m.index === i)!;

describe('особая клетка и начало поиска', () => {
  it('провинция 25: тайл 0x2aa в клетке карты (37, 70) → клетка людей (112, 210); под ней статуя (тип 0xb)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg');
    const t = await terrainOf(s);
    expect(specialCell(t)).toEqual({ x: 112, y: 210 });
    expect(t.flags[t.w * 70 + 37 + 35]).toBe(0xb); // число: клетка (37, 70), индекс W·y + x + (y >> 1)
  });
  it('без карты ядро людей не трогает (шов World не дан)', () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg');
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: P25 }] }, resolveModules({}), params);
    expect(voidMen(s).length).toBe(2); // число: рабов без места в s3-built
  });
});

describe('✅ s3-built: два раба без места — как у оригинала', () => {
  it('placeVoidMen: (110, 209) и (110, 211), причина 3, подклетка по таблице; остальные люди не тронуты', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg');
    const before = structuredClone(s.save.game.realm.provinces.items[P25].men);
    const r = placeVoidMen(s.save, P25, await terrainOf(s));
    expect(r).toMatchObject({ placed: 10, notFound: 0 }); // число: два раба без места и 8 выселенных из лесопилки 629 (этап 37)
    const a = byIndex(s.save, 275), b = byIndex(s.save, 276); // число: Man.index рабов без места s3-built
    expect([a.x, a.y, b.x, b.y]).toEqual([110, 209, 110, 211]); // число: места у оригинала (s6-year.tsg, place-s3-built R)
    expect([a.voidPosReason, b.voidPosReason]).toEqual([3, 3]); // число: «стоит»
    // ✅ сохранение s6-year: те же двое на тех же клетках и с той же подклеткой (+0xf8 & 0xf)
    const y6 = readSave(workFile('5-core/saves/s6-year/X.tsg'));
    for (const m of [a, b]) {
      const o = byIndex(y6, m.index);
      expect([o.x, o.y, o.unkF8 & 0xf]).toEqual([m.x, m.y, m.unkF8 & 0xf]); // число: младшие 4 бита — подклетка
    }
    // остальные люди — как были, кроме стоявших в одной клетке с другим (этап 36: FUN_081cd500 — занята клетка → ближайшая
    // свободная); те — на местах записи эталона place-s3-built R (вход → выход → сохранение)
    const after = s.save.game.realm.provinces.items[P25].men.flatMap(l => menOf(l)).filter(m => m.index !== 275 && m.index !== 276);
    const was = new Map(before.flatMap(l => menOf(l)).map(m => [m.index, m]));
    const moved = after.filter(m => m.x !== was.get(m.index)!.x || m.y !== was.get(m.index)!.y);
    expect(after.filter(m => !moved.includes(m))).toEqual(after.filter(m => !moved.includes(m)).map(m => was.get(m.index)));
    expect(moved.length).toBe(25); // число: 10 из 11 в (125, 241), трое из пар и четверо цепочкой (их клетку занял сдвинутый) — s3-built после march эталона; + 8 выселенных (этап 37)
    const R = readSave(stage7File('place-s3-built', 'R.tsg'));
    for (const m of moved) {
      const o = byIndex(R, m.index);
      expect([m.x, m.y, m.unkF8 & 0xf]).toEqual([o.x, o.y, o.unkF8 & 0xf]); // число: младшие 4 бита — подклетка
    }
  });

  it('через ядро: enterProvince с картой (шов World) — то же', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg');
    const t = await terrainOf(s);
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: P25 }] }, resolveModules({}), params, { terrain: () => t });
    expect(voidMen(s).length).toBe(0);
    expect([byIndex(s.save, 275).x, byIndex(s.save, 275).y]).toEqual([110, 209]); // число: см. выше
  });
});

describe('этап 37, замечание 17: при входе снятые с работы выходят из построек (FUN_081ca040, первая часть) ✅ place-s3-built R', () => {
  it('s3-built: 8 рабов без работы в лесопилке 629 — после входа у неё, клетка и подклетка как у эталона; все на карте — как у эталона', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg');
    const p = s.save.game.realm.provinces.items[P25];
    const idle = p.men.flatMap(l => menOf(l)).filter(m => m.building && !m.workBuilding);
    expect(idle.map(m => m.index)).toEqual([837, 838, 839, 840, 841, 842, 843, 844]); // число: Man.index — в 629 без работы (s1-orders…s3-built)
    const hut = p.buildings.find(b => b.index === 629)!; // число: хэндл лесопилки
    const workers0 = hut.workers.length;
    placeVoidMen(s.save, P25, await terrainOf(s));
    const R = readSave(stage7File('place-s3-built', 'R.tsg'));
    for (const m of idle) {
      const o = byIndex(R, m.index);
      expect([m.building, m.x, m.y, m.unkF8 & 0xf, m.voidPosReason]).toEqual([0, o.x, o.y, o.unkF8 & 0xf, 3]); // число: 3 — «стоит»
    }
    expect(hut.workers.length).toBe(workers0 - idle.length);
    // все на карте и у эталона на карте — на тех же клетках (до правки — 96 из 96: без этих восьми, они были внутри)
    const onMap = p.men.flatMap(l => menOf(l)).filter(m => !m.building && m.x !== VOID && byIndex(R, m.index)?.building === 0);
    expect(onMap.length).toBe(104); // число: людей на карте после входа (и у эталона)
    expect(onMap.filter(m => { const o = byIndex(R, m.index); return o.x === m.x && o.y === m.y && (o.unkF8 & 0xf) === (m.unkF8 & 0xf); }).length).toBe(104); // число: все
  });
  it('племена, которых при бое ставит cBattleAI::Init (skip), не выселяются — FUN_081ca040 их пропускает (DAT_084c75b4 ≠ 0)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg');
    placeVoidMen(s.save, P25, await terrainOf(s), t => t === 0); // число: племя 0 — пропустить (пример)
    for (const i of [837, 838, 839, 840, 841, 842, 843, 844]) expect(byIndex(s.save, i).building).toBe(629); // число: Man.index, хэндл лесопилки
  });
  it('работник с местом работы в этой провинции не выселяется (проход работников оригинала не разобран ❓): s6-year 1637 в 468', async () => {
    const s = loadSave('5-core/saves/s6-year/X.tsg');
    placeVoidMen(s.save, P25, await terrainOf(s));
    expect(byIndex(s.save, 1637).building).toBe(468); // число: Man.index и хэндл склада s6-year (эталон: в своей 629 ❓)
  });
});

describe('✅ запись эталона: вход в провинцию → выход → сохранение (place-*: R.tsg)', () => {
  for (const st of ['s3-built', 's6-year']) {
    it(`${st}: места людей без места у порта = у оригинала`, async () => {
      const R = readSave(stage7File(`place-${st}`, 'R.tsg'));
      const s = loadSave(`5-core/saves/${st}/X.tsg`);
      const ids = voidMen(s).map(m => m.index);
      placeVoidMen(s.save, P25, await terrainOf(s));
      const port = ids.map(i => { const m = byIndex(s.save, i); return `${i}:${m.x},${m.y}`; });
      const orig = ids.map(i => { const m = byIndex(R, i); return `${i}:${m.x},${m.y}`; });
      console.log(`${st}: порт ${port.join(' ')}; эталон ${orig.join(' ')}`);
      expect(port).toEqual(orig);
    });
  }
});

describe('кадры этапа 6: остаток вида до и после расстановки (province-s3-built, province-s6-year, ближний вид)', () => {
  for (const set of ['province-s3-built', 'province-s6-year']) {
    it(set, async () => {
      const c = cases.find(x => x.set === set && x.frame === 'near-a')!;
      setPlaceVoid(false);
      const before = (await verdict(await c.screen(), c.set, c.frame)).v;
      setPlaceVoid(true);
      const after = (await verdict(await c.screen(), c.set, c.frame)).v;
      console.log(`${set}/near-a: до ${before.matched}/${before.total} (остаток ${before.residual}, людей ${before.men}), после ${after.matched}/${after.total} (остаток ${after.residual}, людей ${after.men})`);
      expect(after.residual).toBeLessThan(before.residual);
      expect(after.residual).toBe(c.residual);
    }, 300_000); // число: подбор поз людей
  }
});


describe('приложение (play.html): вход в провинцию через оболочку расставляет людей', () => {
  it('s6-year-enter (tests/lib/port-saves.ts): в P людей без места нет, места = эталону (place-s6-year R)', async () => {
    const { buildPortSaves } = await import('./lib/port-saves.ts');
    const P = readSave((await buildPortSaves()).find(x => x.name === 's6-year-enter')!.bytes);
    const R = readSave(stage7File('place-s6-year', 'R.tsg'));
    const ids = voidMen(loadSave('5-core/saves/s6-year/X.tsg')).map(m => m.index);
    expect(ids.length).toBe(7); // число: рабов без места в s6-year
    for (const i of ids) {
      const a = byIndex(P, i), b = byIndex(R, i);
      expect([a.x, a.y]).toEqual([b.x, b.y]);
    }
  }, 120_000);
});
