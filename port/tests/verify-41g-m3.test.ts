// Этап 41, кусок Г, критерий 14: М3 Finish (0x82195c0) — Man_Die + Man_Vaporize живых чужих (кроме игрока и племени 9), кого
// игрок не видит (Man_IsVisibleToPlayer == 2), печать «Scroll: N people are dead. / N people are live in visibility.».
// Сцена эталона g-m3 (stages/41-verify-tails/src/g_oracle.py m3): before.tsg сцены m3 этапа 28 → брифинг → автовход в 28 →
// снимок A (туман, люди, постройки) → hp вора := 0 (подмостки) → Finish → снимок B. Порт: провинция 28 из before.tsg, люди — по
// снимку A (места, hp, doing; созданных миссией — тем же номером, кастой, племенем), туман — счёт ядра, как в m03.ts
// (m3Unseen: радиус +0xb0 и засада hideTime/revealTime — из снимка через тело боя), — тот же набор погибших, те же N.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { countFog, createManObject, loadGame, maskFromFlags, menOf, rngInit, FOG_BUILDING_VISION, FOG_ON, type GameState, type Man, type SpellBody } from '../src/core/index.ts';
import { M, descrOf, mctx as slot } from '../src/missions/index.ts';
import { m3Unseen } from '../src/missions/descr/m03.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles } from '../src/view/province/index.ts';
import { BUILDING_VISION, FOG_ENABLED } from '../src/view/province/tables.gen.ts';
import { provRes } from './lib/province-frames.ts';
import { readAbs, workDir } from './lib/data.ts';
import { mctx, selap } from './lib/missions.ts';
import { expand, hasRec, readRec, unrle, type FogDump, type OMan } from './lib/g41-fog.ts';

const P = selap();
const PROV = 28; // число: провинция М3
const ITEMS = 9, GHOST = 10, DYING = 2; // число: племя 9 не считается; doing 10 — призрак, 2 — умирает
const BEFORE = join(workDir(), '41-verify-tails/g/scenes/g-m3/before.tsg');
type Rec = { events: { m3pre: { thief: number[] }; m3post: { dead: number; live: number } }; 'm3-A': never; 'm3-B': never };

const aliveO = (o: OMan) => o.hp > 0 && o.doing !== DYING && o.doing !== GHOST;

/** Провинция 28 порта: постройки — из before.tsg, люди — ровно снимок A эталона. */
function stateFrom(a: FogDump): GameState {
  const s = loadGame(readAbs(BEFORE));
  const p = s.save.game.realm.provinces.items[PROV];
  const old = new Map<number, Man>();
  for (const l of p.men) for (const m of menOf(l)) old.set(m.index, m);
  p.men = p.men.map(() => ({ groups: [], singles: [] }));
  for (const o of Object.values(a.men)) {
    const m = old.get(o.index) ?? createManObject(o.caste, o.tribe, o.index, [100, 100, 100, 100], P, rngInit()); // число: качество (не влияет)
    Object.assign(m, { index: o.index, tribe: o.tribe, caste: o.caste, x: o.x < 0 ? 0xffff : o.x, y: o.y < 0 ? 0xffff : o.y, building: o.building, doing: o.doing }); // число: 0xffff — нет места
    m.cur[0] = o.hp;
    p.men[o.tribe].singles.push(m);
  }
  s.screen = { kind: 'province', province: PROV, accUs: 0, frames: 0 };
  return s;
}

describe.skipIf(!hasRec('m3.json') || !existsSync(BEFORE))('verify-41g: М3 — кто «невидим» и гибнет при успехе (сцена g-m3 эталона)', () => {
  it('туман 28 (счётчики клеток) = памяти эталона; погибшие и «видимые» — те же, что у Finish эталона', async () => {
    const rec = readRec<Rec>('m3.json');
    const a = expand(rec['m3-A']), b = expand(rec['m3-B']);
    const s = stateFrom(a);
    const p = s.save.game.realm.provinces.items[PROV];
    const { res } = await provRes();
    await res.load(screenFiles(p));
    const t = provinceTerrain(res, p);
    expect({ W: t.w, H: t.h }).toEqual({ W: a.W, H: a.H });
    for (const o of Object.values(a.blds)) expect(p.buildings.find(x => x.index === o.index), `постройка ${o.index}`).toMatchObject({ x: o.x, y: o.y, tribe: o.tribe });
    expect(FOG_BUILDING_VISION).toBe(BUILDING_VISION); // ядро и таблицы вида (генератор этапа 6) — одно число
    expect(FOG_ON).toBe(FOG_ENABLED);
    const byIdx = new Map(Object.values(a.men).map(o => [o.index, o]));
    // туман: счёт ядра с радиусом +0xb0 эталона
    const grid = { w: t.w, h: t.h };
    const vis = countFog({ province: p, grid, tribes: s.save.game.tribes, playerTribe: s.save.game.playerTribe,
      mask: x => maskFromFlags(t.flags, grid, x), buildingVision: FOG_BUILDING_VISION, radius: m => byIdx.get(m.index)!.vision });
    const oc = unrle(a.count), bad: number[] = [];
    oc.forEach((c, i) => { if (c !== vis.count[i]) bad.push(i); });
    expect(bad.length, 'клеток со счётчиком не как у эталона').toBe(0);
    for (const o of Object.values(a.blds)) expect(vis.litBuilding[p.buildings.findIndex(x => x.index === o.index)], `засветка ${o.index}`).toBe(o.lit ? 1 : 0);
    // кто погиб у эталона: жив в A (кроме вора — hp 0 подмостками), не жив в B
    const thief = rec.events.m3pre.thief[0];
    const deadO = Object.values(a.men).filter(o => o.tribe !== 0 && o.tribe !== ITEMS && o.index !== thief && aliveO(o) && !(b.men[o.index] && aliveO(b.men[o.index])))
      .map(o => o.index).sort((x, y) => x - y);
    expect(deadO.length).toBe(rec.events.m3post.dead);
    // порт: m3Unseen (тело боя — обзор и засада из снимка A)
    const body = { vision: (m: Man) => byIdx.get(m.index)!.vision, hide: (m: Man) => ({ hideTime: byIdx.get(m.index)!.hideTime, revealTime: byIdx.get(m.index)!.revealTime }) } as unknown as SpellBody;
    const c = { ...mctx(s, P), spellBody: () => body, terrain: () => t };
    const unseen = m3Unseen(slot(s, c as never, M.scroll));
    const cand = menOf({ groups: [], singles: p.men.flatMap(l => menOf(l)) }).filter(m => m.tribe !== 0 && m.tribe !== ITEMS && m.index !== thief && m.cur[0] > 0 && m.doing !== DYING && m.doing !== GHOST);
    const deadP = cand.filter(unseen).map(m => m.index).sort((x, y) => x - y);
    expect(deadP).toEqual(deadO);
    expect(cand.length - deadP.length).toBe(rec.events.m3post.live);
    expect(descrOf(M.scroll).no).toBe(M.scroll);
  }, 120_000);
});
