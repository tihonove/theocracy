// Лодка испанцев cPunt (этап 23, stages/23-mechanics/out/punt.md): формулы и условия модуля миссий (src/missions/punt.ts)
// со ссылками на код оригинала; связь с высадкой испанцев и тактом ядра; спрайты вида (src/app/punt-view.ts).
import { describe, expect, it } from 'vitest';
import { parseSprite } from '@loaders/formats/sprite.ts';
import {
  createRunner, loadGame, PROVINCE_FRAME_US, resolveModules, saveGame, startNewGame, type GameEvent, type GameState, type ModuleSet,
} from '../src/core/index.ts';
import {
  fireSpain, LANDING_PROVINCES, originalMissions, PUNT_FRAMES, PUNT_POINTS, PUNT_PROVINCES, puntCheck, puntEnter, puntFrame,
  puntLeave, realMode, T,
} from '../src/missions/index.ts';
import { hasPunt, PUNT_ANIM, PUNT_SHADOW, puntFiles, puntSprite, puntSprites } from '../src/app/punt-view.ts';
import { ufoSprites } from '../src/app/magic-view.ts';
import { combatFiles } from '../src/app/combat-view.ts';
import { gameFile } from './lib/data.ts';
import { mctx, selap, start } from './lib/missions.ts';

const inProvince = (s: GameState, p: number): GameState => { s.screen = { kind: 'province', province: p, accUs: 0, frames: 0 }; return s; };
const prov = (s: GameState, p: number) => s.save.game.realm.provinces.items[p];
const sink = () => { const ev: GameEvent[] = []; return { ev, emit: (e: GameEvent) => { ev.push(e); } }; };

describe('FUN_081ed050 0x81ed050 — таблицы', () => {
  it('провинции с лодкой — 15, 25, 32 (сравнения 0xf, 0x19, 0x20); 5 из таблицы высадок DAT_084ca528 — без лодки', () => {
    expect(PUNT_PROVINCES).toEqual([0xf, 0x19, 0x20]);
    expect(LANDING_PROVINCES.filter(p => !PUNT_PROVINCES.includes(p))).toEqual([5]);
  });
  it('точки DAT_0865a1e0 + 8·p (статический инициализатор cProvince.c): 15 → (5719,1486), 25 → (3556,712), 32 → (2432,913)', () => {
    expect(PUNT_POINTS).toEqual({ 15: { x: 5719, y: 1486 }, 25: { x: 3556, y: 712 }, 32: { x: 2432, y: 913 } });
  });
  it('число кадров PUNT_FRAMES = кадрам punt_anim.spn (DAT_08645098) = кадрам тени (иначе Fatal в FUN_0817a380); рамка 428×373', () => {
    const anim = parseSprite(gameFile(PUNT_ANIM)), shadow = parseSprite(gameFile(PUNT_SHADOW));
    expect(anim.frames.length).toBe(PUNT_FRAMES);
    expect(shadow.frames.length).toBe(anim.frames.length);
    expect(anim.frames.map(f => [f.x, f.y, f.width, f.height])).toEqual([[0, 0, 428, 373]]); // число: рамка кадра (punt-lab PUNT_SIZE)
  });
});

describe('FUN_081ed050: лодка и puntChecked', () => {
  it('игрок на Realm (realMode +0x400fb = 0): лодки нет, puntChecked := 1', () => {
    const s = start(), { ev, emit } = sink();
    expect(realMode(s, 25)).toBe(false);
    puntCheck(s, 25, emit);
    expect(prov(s, 25).puntChecked).toBe(1);
    expect(prov(s, 25).punts).toBeUndefined();
    expect(ev).toEqual([]);
  });
  it('игрок в провинции 15/25/32: новый cPunt в точке таблицы, кадр 0, событие «Punt added to province pixel»', () => {
    for (const p of PUNT_PROVINCES) {
      const s = inProvince(start(), p), { ev, emit } = sink();
      expect(realMode(s, p)).toBe(true);
      puntCheck(s, p, emit);
      expect(prov(s, p).punts).toEqual([{ ...PUNT_POINTS[p], frame: 0 }]);
      expect(ev).toEqual([{ type: 'puntAdded', province: p, ...PUNT_POINTS[p] }]);
      expect(prov(s, p).puntChecked).toBe(1);
    }
  });
  it('игрок в другой провинции — не realMode этой; провинция 5 — флаг без лодки; нет провинции — ничего', () => {
    const s = inProvince(start(), 15), { ev, emit } = sink();
    puntCheck(s, 25, emit);
    expect(prov(s, 25).punts).toBeUndefined();
    const s5 = inProvince(start(), 5);
    puntCheck(s5, 5, emit);
    expect(prov(s5, 5).puntChecked).toBe(1);
    expect(prov(s5, 5).punts).toBeUndefined();
    puntCheck(s5, 999, emit); // число: нет такой провинции
    expect(ev).toEqual([]);
  });
  it('каждый вызов в открытой провинции — ещё один объект (prov.vslot37 — в конец ufoList)', () => {
    const s = inProvince(start(), 25), { emit } = sink();
    puntCheck(s, 25, emit); puntCheck(s, 25, emit);
    expect(prov(s, 25).punts).toHaveLength(2);
  });
});

describe('cProvince::vslot1 0x81c81d0 / Do / vslot2 0x81c9110 — вход, кадр, выход', () => {
  it('вход: лодка только при puntChecked ≠ 0', () => {
    const s = inProvince(start(), 25), { emit } = sink();
    puntEnter(s, 25, emit);
    expect(prov(s, 25).punts).toBeUndefined();
    prov(s, 25).puntChecked = 1;
    puntEnter(s, 25, emit);
    expect(prov(s, 25).punts).toHaveLength(1);
    puntEnter(s, 999, emit); // число: нет такой провинции
  });
  it('cPunt::vslot2 0x817aa40: кадр := (кадр + 1) mod числа кадров; не удаляется (FUN_0817a480 не зовётся)', () => {
    const s = inProvince(start(), 25);
    prov(s, 25).punts = [{ x: 1, y: 2, frame: 0 }];
    for (let k = 0; k < 5; k++) puntFrame(s, 25); // число: кадров
    expect(prov(s, 25).punts).toEqual([{ x: 1, y: 2, frame: 5 % PUNT_FRAMES }]); // число: кадров
    puntFrame(s, 999); // число: нет такой провинции
  });
  it('выход: ufoList удаляется целиком — лодок нет; puntChecked остаётся', () => {
    const s = inProvince(start(), 25);
    prov(s, 25).puntChecked = 1; prov(s, 25).punts = [{ x: 1, y: 2, frame: 0 }];
    puntLeave(s, 25);
    expect(prov(s, 25).punts).toBeUndefined();
    expect(prov(s, 25).puntChecked).toBe(1);
    puntLeave(s, 999); // число: нет такой провинции
  });
  it('puntChecked — в .tsg (u8 +0x40a51), лодка — нет (живое состояние)', () => {
    const s = inProvince(start(), 32), { emit } = sink();
    puntCheck(s, 32, emit);
    const back = loadGame(saveGame(s));
    expect(prov(back, 32).puntChecked).toBe(1);
    expect(prov(back, 32).punts).toBeUndefined();
  });
});

describe('высадка испанцев (cMissionTimer_Spain0::Fire 0x82138d0 → FUN_081ed050) и такт ядра', () => {
  it('высадка: puntChecked провинции высадки := 1 (✅ spain/L1-post этапа 12: 25); игрок на Realm — лодки нет; ГСЧ — 1 Rnd, как было', () => {
    const s = start(), c = mctx(s);
    const n0 = s.rng.main.count;
    fireSpain(s, c, T.spain0);
    const l = c.events.find(e => e.type === 'spainLanding') as { province: number } | undefined;
    expect(l?.province).toBe(25); // у игрока из 15/25/32/5 только 25
    expect(prov(s, 25).puntChecked).toBe(1);
    expect(s.save.game.realm.provinces.items.filter(p => p.puntChecked).length).toBe(1);
    expect(prov(s, 25).punts).toBeUndefined();
    expect(s.rng.main.count - n0).toBe(1);
  });
  it('модуль миссий в такте: вход → лодка, кадры, выход → нет, снова вход → одна (не две); не только Prophecy', () => {
    const P = selap(), mods: ModuleSet = { ...resolveModules(), missions: originalMissions() };
    for (const scenario of [0, 3]) { // число: scenarioId Prophecy и не Prophecy
      const s = startNewGame(loadGame(gameFile('data/campaign/init.dat')));
      s.save.game.scenarioId = scenario;
      prov(s, 25).puntChecked = 1;
      const r = createRunner(s, mods, P);
      r.send({ type: 'enterProvince', province: 25 });
      const ev = r.stepBy(0);
      expect(ev.filter(e => e.type === 'puntAdded')).toHaveLength(1);
      r.stepBy(PROVINCE_FRAME_US * 3); // число: три кадра провинции
      expect(prov(s, 25).punts).toHaveLength(1);
      expect(prov(s, 25).punts![0].frame).toBeLessThan(PUNT_FRAMES);
      r.send({ type: 'leaveProvince' }); r.stepBy(0);
      expect(prov(s, 25).punts).toBeUndefined();
      r.send({ type: 'enterProvince', province: 25 }); r.stepBy(0);
      expect(prov(s, 25).punts).toHaveLength(1);
    }
  });
});

describe('вид: cPunt::vslot3 0x817a490', () => {
  it('корпус — PutAnimBitmap (+0x34, ключ), затем тень — PutAnimBitmapSub (+0x44, вычитание), та же точка и кадр', () => {
    expect(puntSprite({ x: 10, y: 20, frame: 0 })).toEqual([
      { file: PUNT_ANIM, frame: 0, x: 10, y: 20, mode: 'key' }, { file: PUNT_SHADOW, frame: 0, x: 10, y: 20, mode: 'sub' },
    ]);
  });
  it('ufoSprites: лодка первой; файлы лодки — только когда она есть', () => {
    const s = inProvince(start(), 25), p = prov(s, 25);
    expect(hasPunt(p)).toBe(false);
    expect(combatFiles(p)).not.toContain(PUNT_ANIM);
    p.punts = [{ ...PUNT_POINTS[25], frame: 0 }];
    expect(hasPunt(p)).toBe(true);
    expect(puntSprites(p)).toHaveLength(2);
    expect(ufoSprites(p).slice(0, 2)).toEqual(puntSprites(p));
    expect(combatFiles(p)).toEqual(expect.arrayContaining(puntFiles()));
  });
});
