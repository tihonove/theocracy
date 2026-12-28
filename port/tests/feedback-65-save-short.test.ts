// Этап 101, замечание 65: «SaveFormatError: запись: значение -100 вне [0, 65535]» — партия не сохранялась (миссия дракона,
// после броска предметов, замечание 61). Причина: cMan +0x88 magicRes — short[5] (structs.md этапа 4 📖), снятый Medalion of
// Antimagic (предмет 46) присваивает −100, конец Soul2 — −80, конец Nature2 — −Nature2_MagicResPercent; кодек писал поле как u16
// и падал на отрицательном. Теперь — i16 (2 байта дополнительным кодом, как у оригинала: в файле 0xff9c), читается со знаком;
// читатели обрезают [0, 100] (Man_TakeSpellHit 0x8098180, FUN_080aded0: short < 0 → 0) — −100 после загрузки ведёт себя как
// до сохранения (stages/101-artifact-drop/out/research.md, «Замечание 65»).
import { describe, expect, it } from 'vitest';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';
import { loadGame, menOf, PROVINCE_FRAME_US, readSave, resolveModules, saveGame, stepInPlace, writeSave, type Command, type GameState, type Man, type World } from '../src/core/index.ts';
import { gridFor, manDie, moveCtx, resisted } from '../src/combat/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { DRAGON_STATES } from '../states/built/dragon.ts';
import { field, frame, put, type Field } from './lib/move.ts';
import { arena, make, NATURE, priestAt, rig, runSpell, SOUL } from './lib/magic.ts';
import { ctxOf, selap, start } from './lib/economy.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';

const MEDALION = 46; // число: тип предмета Medalion of Antimagic (combat/items.ts)
const ITEMS_TRIBE = 9, CASTE_MITEM = 5, GHOST = 10; // число: племя и каста cMitemObj, doing призрака
const SPHERES = 5; // число: сфер magicRes
const D = 100; // число: урон заклинанием для сверки сопротивления

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
/** Сохранить, прочесть, записать снова: не падает, байты совпадают; возвращает прочитанное. */
function roundTrip(s: GameState): GameState {
  const b = saveGame(s);
  const back = loadGame(b);
  expect(same(writeSave(readSave(b)), b)).toBe(true);
  return back;
}
const menIn = (s: GameState) => s.save.game.realm.provinces.items.flatMap(p => p.men.flatMap(l => (l ? menOf(l) : [])));
const manAfter = (s: GameState, m: Man) => menIn(s).find(x => x.index === m.index && x.tribe === m.tribe)!;

const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province]!;
const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const onGround = (f: Field) => (prov(f).men[ITEMS_TRIBE]?.singles ?? []).filter(o => o.caste === CASTE_MITEM && o.doing !== GHOST && o.mitem?.item);

describe('замечание 65: magicRes — short со знаком в .tsg', () => {
  it('медальон антимагии: подобрал (100) → бросил (−100) — партия сохраняется, после загрузки −100 и урон заклинанием тот же', () => {
    const f = field();
    const foe = put(f, 'Swordsman', 40, 40, 1);
    foe.items = [{ type: MEDALION, flag: 0, handle: 0 }];
    foe.cur[0] = 0; manDie(cOf(f), foe);
    const sw = put(f, 'Swordsman', 50, 46, 0);
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: onGround(f)[0]!.index }]);
    for (let i = 0; i < 400 && !sw.items.length; i++) frame(f); // число: кадров на подход
    expect([sw.items.map(i => [i.type, i.flag]), sw.magicRes]).toEqual([[[MEDALION, 1]], Array(SPHERES).fill(100)]);
    expect(manAfter(roundTrip(f.s), sw).magicRes).toEqual(Array(SPHERES).fill(100));
    frame(f, [{ type: 'dropItem', tribe: 0, province: f.province, man: sw.index, slot: 0 }]);
    expect([sw.items, sw.magicRes]).toEqual([[], Array(SPHERES).fill(-100)]);
    const before = sw.magicRes.map(r => resisted(D, r));
    const back = manAfter(roundTrip(f.s), sw);
    expect(back.magicRes).toEqual(Array(SPHERES).fill(-100));
    expect(back.magicRes.map(r => resisted(D, r))).toEqual(before);
    expect(before).toEqual(Array(SPHERES).fill(D)); // −100 ≡ 0 (short < 0 → 0)
  });

  it('байты 0xff9c в файле читаются как −100 (не 65436 → 100 %) и пишутся обратно теми же', () => {
    const s = start();
    const m = menIn(s)[0]!;
    m.magicRes = [-100, -80, -1, 0x7fff, -0x8000];
    const b = saveGame(s);
    const back = manAfter(loadGame(b), m);
    expect(back.magicRes).toEqual([-100, -80, -1, 0x7fff, -0x8000]);
    expect(back.magicRes.map(r => resisted(D, r))).toEqual([D, D, D, 0, D]);
    m.magicRes = [0xff9c, 0xffb0, 0xffff, 0x7fff, 0x8000]; // те же short беззнаковыми — те же байты
    expect(same(saveGame(s), b)).toBe(true);
    m.magicRes = [0x10000, 0, 0, 0, 0];
    expect(() => saveGame(s)).toThrow(/outside \[-32768, 65535\]/);
  });

  it.each([['Soul2', SOUL, 26, -80], ['Nature2', NATURE, 20, -70]] as const)('%s: по окончании magicRes := %i — партия сохраняется, читается тем же', (_n, sph, no, off) => {
    const f = arena();
    f.s.save.game.tribes[0].mana = [10000, 10000, 10000, 10000, 10000]; // число: маны с запасом
    const pr = priestAt(f, sph, 40, 60);
    pr.magicRes = [50, 50, 50, 50, 50]; // число: родное (как в сверке эталона magic-oracle-nature-soul)
    const r = rig(f);
    make(f, r, pr, no);
    runSpell(f, r, 1000); // число: кадров с запасом
    expect(pr.magicRes).toEqual(Array(SPHERES).fill(off));
    const back = manAfter(roundTrip(f.s), pr);
    expect(back.magicRes).toEqual(Array(SPHERES).fill(off));
    expect(back.magicRes.map(x => resisted(D, x))).toEqual(pr.magicRes.map(x => resisted(D, x)));
  });
});

// ------------------------------------------------------------------ критерий 5: партия сохраняется на любом такте миссии дракона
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
const tick = (s: GameState, w: World, commands: Command[] = [], dt = 0) => stepInPlace(s, { dtUs: dt, commands }, mods(), P, w);

describe('критерий 5: миссия дракона (М6) — saveGame на каждом такте не падает и читается обратно', () => {
  it.each([['dragon-m6', 120], ['dragon-m6-crowd', 400], ['dragon-m6-ring', 120], ['dragon-m6-alone', 120]] as const)(
    '%s: %i кадров; у одного — медальон антимагии, бросает его на 10-м кадре', async (id, frames) => {
      const { s, world } = await open(id);
      const bearer = menOf(s.save.game.realm.provinces.items[PROV].men[0]).find(m => !m.items.length)!;
      bearer.items = [{ type: MEDALION, flag: 1, handle: bearer.index }]; bearer.magicRes = Array(SPHERES).fill(100); // как надетый
      roundTrip(s);
      tick(s, world, [{ type: 'enterProvince', province: PROV }]);
      roundTrip(s);
      let dropped = false;
      for (let f = 0; f < frames; f++) {
        const drop: Command[] = f === 10 ? [{ type: 'dropItem', tribe: 0, province: PROV, man: bearer.index, slot: 0 }] : []; // число: кадр броска
        tick(s, world, drop, PROVINCE_FRAME_US);
        if (f === 10) dropped = !bearer.items.length;
        roundTrip(s);
      }
      expect(dropped || bearer.cur[0] === 0).toBe(true); // бросил (или сгорел раньше — тогда предмет и так на земле)
    }, 300_000);
});
