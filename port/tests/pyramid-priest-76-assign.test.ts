// Этап 76, критерий 3 (вторая половина): «+» MIB и приказ «в здание» назначают ровно тех, кого назначает оригинал, — по всем типам
// построек (готовая и стройка) и всем кастам. Таблица оригинала выписана из кода (stages/76-pyramid-priest/out/research.md §5а),
// независимо от данных порта:
//   кто назначается вообще — cProvince::vslot60 0x81d4140: работник (vslot59, класс cWorker: 8, 14, 15, 19, 20, 25, 29, 30 и
//     жрецы 0, 21–24 — «базы: cWorker@+0» в cMan_*.c);
//   кого берёт постройка — cBuilding::AssignMan (vslot9 0x81b5ca0, у шахт cMineBuilding::vslot9 0x81bd920 → он же): раб — при
//     свободном месте; «мастер» (vtable+0x58 = vslot20) и строитель на стройке — при месте (мастер вытесняет раба); прочие — нет;
//   мастер (vslot20) — cBuilding 0x81be600 → 0x2a (нет); cProdBuilding 0x81be0e0 → +0x17c из конструктора FUN_081bde70(…, каста):
//     Farm1/2/3, Ranch, Boathouse — 0xf, Hut — 0x13, Goldsmith1 — 0xe (cBld_*.c, cBldReg_Farm2/3.c); cMineBuilding 0x81bdd60 → 0x14;
//     cBld_Jaguarlair 0x8281d80 → 0x1d; cBld_Lamal 0x82841d0 → 0x1e; cPyramidBuilding 0x81bc570 → изучаемая каста (жрец сферы).
// MIB «+» (cVOBldMIB::Notify 0x80e1f70) — тот же AssignMan для касты кнопки; кнопки — касты MIB постройки.
import { describe, expect, it } from 'vitest';
import {
  addManToList, BUILDING_TYPES, CASTES, createManObject, manIndexAllocator, resolveModules, stepInPlace,
  type Command, type GameEvent, type GameState, type Man,
} from '../src/core/index.ts';
import { assign, roomOf } from '../src/economy/index.ts';
import { panelCommand } from '../src/app/economy-panels.ts';
import { mibCastes } from '../src/view/panels/province/palace.ts';
import { REGISTRY } from '../src/registry.ts';
import { hall, hallIndex, selap, start, typeId } from './lib/economy.ts';

const mods = () => resolveModules('economy=original', REGISTRY);
const run = (s: GameState, ...commands: Command[]): GameEvent[] => stepInPlace(s, { dtUs: 0, commands }, mods(), selap());
const NONE = 0x2a; // число: каста '*'
const SLAVE = 25, BUILDER = 8; // число: касты Slave, Builder (CASTES)
/** Работники оригинала: классы-наследники cWorker (cMan_*.c «базы: cWorker@+0»). */
const ORIG_WORKERS = new Set([8, 14, 15, 19, 20, 25, 29, 30, 0, 21, 22, 23, 24]); // число: касты (CASTES)
/** Мастер постройки у оригинала (vslot20), по имени типа; нет в таблице — 0x2a. */
const ORIG_MASTER: Record<string, number> = { // число: касты из конструкторов и vslot20 (шапка файла)
  Farm1: 15, Farm2: 15, Farm3: 15, Ranch: 15, Boathouse: 15, Hut: 19, Goldsmith1: 14,
  Quarry: 20, GoldMine: 20, JadeMine: 20, Jaguarlair: 29, Lamal: 30,
  PyramidA1: 24, Pyrama2: 24, Pyramb1: 23, Pyramb2: 23, Pyramc1: 0, Pyramc2: 0, Pyramd1: 21, Pyramd2: 21, Pyrame1: 22, Pyrame2: 22,
};

type Mode = 'готовая' | 'стройка' | 'шахта без запаса';
/** Своя провинция 25, новая постройка `type` и «консольный» человек касты `caste`. Тип, что команда build не ставит (шахты,
 *  дорожные камни, постройки карты), — копия постройки карты этого типа (своя, пустая); стройкой такой не бывает — null. */
function scene(type: number, mode: Mode, caste: number | null) {
  const s = start(), i = hallIndex(s), p = hall(s);
  const ev = run(s, { type: 'build', tribe: 0, province: i, building: type, x: 1, y: 1 });
  let b = p.buildings.at(-1)!;
  if (ev.some(e => e.type === 'unhandled')) {
    if (mode === 'стройка') return null;
    const all = s.save.game.realm.provinces.items.flatMap(q => q.buildings);
    const map = all.find(x => x.type === type); // постройка карты этого типа (шахта, камень дороги, логово чудовищ…)
    if (!map) return null;
    b = { ...structuredClone(map), tribe: 0, index: Math.max(...all.map(x => x.index)) + 1, assignedMen: map.assignedMen.map(() => 0),
      menInside: 0, workers: [] };
    p.buildings.push(b);
  }
  if (mode !== 'стройка') { b.underConstruction = 0; b.stage = 2; b.needLeft = b.needLeft.map(() => 0); }
  if (mode === 'шахта без запаса') b.deposit = 0; // cMine +0x188 = 0
  let m: Man | null = null;
  if (caste !== null) {
    m = createManObject(caste, 0, manIndexAllocator(s.save)(), s.save.game.tribes[0].unkRect, selap(), s.rng.main);
    addManToList(p.men[0], m);
  }
  return { s, i, p, b, m };
}

/** Оригинал: назначит ли пустая постройка человека касты c. */
function origAccepts(typeName: string, ready: boolean, c: number, room: number, emptyMine = false): boolean {
  if (!ORIG_WORKERS.has(c) || emptyMine) return false; // cMineBuilding::vslot9: +0x188 == 0 → 0
  const master = ORIG_MASTER[typeName] ?? NONE;
  if (c === master || (!ready && c === BUILDER)) return room > 0;
  return c === SLAVE && room > 0;
}

const HUMAN_CASTES = CASTES.map((n, c) => (n ? c : -1)).filter(c => c >= 0);

const MINES = ['Quarry', 'GoldMine', 'JadeMine'];

describe('этап 76, критерий 3: кого назначает постройка — порт против таблицы оригинала (все типы × все касты)', () => {
  for (let t = 0; t < BUILDING_TYPES.length; t++) {
    const name = BUILDING_TYPES[t];
    const modes: Mode[] = MINES.includes(name) ? ['готовая', 'шахта без запаса'] : ['готовая', 'стройка'];
    for (const mode of modes) {
      it(`${name} (${mode}): приказ «в здание» (vslot60 → AssignMan) и «+» MIB`, () => {
        const probe = scene(t, mode, null);
        if (!probe) return; // стройкой не бывает (не ставится командой build)
        const room = roomOf(t, selap());
        const done = !probe.b.underConstruction; // лагерь (Tent) стройкой не бывает: newCamp — сразу готов
        const empty = mode === 'шахта без запаса';
        const got: number[] = [], want: number[] = [];
        for (const c of HUMAN_CASTES) {
          const sc = scene(t, mode, c)!;
          if (origAccepts(name, done, c, room, empty)) want.push(c);
          if (assign(sc.p, sc.m!, sc.b, selap())) {
            got.push(c);
            expect(sc.m!.workBuilding, `${name} ${CASTES[c]}`).toBe(sc.b.index);
            expect(sc.b.assignedMen[c], `${name} ${CASTES[c]}`).toBe(1);
          }
        }
        expect(got, `${name} ${mode}: назначены`).toEqual(want);
        // «+» MIB: каждая кнопка касты назначает того же, кого назначил бы AssignMan
        for (const c of mibCastes(probe.p, probe.b, new Map()).filter(x => x !== NONE)) {
          const sc = scene(t, mode, c)!;
          run(sc.s, ...panelCommand({ type: 'assignMen', tribe: 0, province: sc.i, building: sc.b.index, caste: c, add: true }, sc.s, mods()));
          expect(sc.b.assignedMen[c], `${name} «+» ${CASTES[c]}`).toBe(origAccepts(name, done, c, room, empty) ? 1 : 0); // свободный этой касты — первый по списку
        }
      });
    }
  }
});
