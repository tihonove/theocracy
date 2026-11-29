// Состояния каталога этапа 36, замечание 16 (stages/36-feedback-6/out/feedback-b.md): «пошли толпой в одну точку, сразу
// вышел из провинции — стоят в одной клетке, как один человек». Собраны КОМАНДАМИ из новой партии (вход в 25 и выход —
// прогон ядра со всеми модулями игры, env.play), затем правкой полей — итог выхода так, как его даёт оригинал:
// cMan::ChangeToEmuMode 0x80965a0 переносит идущего (mode 0) в клетку цели, а щелчок внутри рамки выделенных даёт всем одну
// цель (FUN_081c0fb0) — все в одной клетке ✅ b36-inside-esc эталона. Сборка без карт провинций: расходятся люди при входе
// (cProvince FUN_081ca040 → FUN_081cd500) — в лаборатории (адрес с enterProvince) и на странице игры.
// Модуль `states` — слой sim: знает только ядро.
import { createRunner, menOf, readSave, saveGame, startNewGame, subcellBits, type Command, type GameState, type Man, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
/** Рамка march эталона ((25, 185)–(310, 375) на экране новой партии) — 41 человек, Man.index ✅ b36-inside-esc. */
export const FB36_MARCH = [768, 1612, 756, 775, 778, 779, 780, 781, 1609, 1621, 774, 785, 786, 787, 788, 764, 767, 771, 776, 757, // число: Man.index (эталон)
  789, 791, 792, 1618, 1619, 1620, 1622, 1624, 760, 765, 769, 770, 772, 759, 761, 766, 773, 777, 790, 1638, 1639]; // число: Man.index (эталон)
/** Клетка людей под правым щелчком (200, 300) внутри рамки — цель всех ✅ b36-inside-esc (подклетка 10). */
export const FB36_CELL = { x: 117, y: 227 }; // число: клетка цели у эталона
const PLACED = 3; // число: +0xfc — «стоит» (ChangeToEmuMode)

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 36: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
    this.do({ type: 'enterProvince', province: HOME }).do({ type: 'leaveProvince' }); // заставка Ok → 25 → Escape
  }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  /** Люди `ids` — в клетке `at`, как после ChangeToEmuMode: место, подклетка (+0xf8), +0xfc 3, +0x100 0. */
  stack(ids: readonly number[], at: { x: number; y: number }): this {
    for (const m of menOf(this.s.save.game.realm.provinces.items[HOME].men[0]).filter((x: Man) => ids.includes(x.index))) {
      m.x = at.x; m.y = at.y; m.unkF8 = (m.unkF8 & 0xf0) | subcellBits(at.x, at.y); // число: старшие биты +0xf8 — не подклетка
      m.voidPosReason = PLACED; m.unk100 = 0;
    }
    return this;
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

export const FB36B_STATES: readonly BuiltState[] = [
  {
    id: 'fb36-stacked',
    title: '41 человек в одной клетке, Realm (строка 16: шли в одну точку и сразу выход)',
    description: 'Новая партия → 25 → Realm; 41 человек рамки march (войско слева от дворца) — в клетке (117, 227), как у ' +
      'эталона b36-inside-esc после «рамка, правый щелчок внутри рамки (200, 300), через 0,5 с Escape» ✅ (cMan::ChangeToEmuMode: ' +
      'идущий — в клетку цели; цель у всех одна — щелчок внутри рамки выделенных, FUN_081c0fb0). При входе оригинал ставит людей ' +
      'по очереди (FUN_081ca040 → FUN_081cd500): занята клетка — ближайшая свободная; 41 из 41 — как у эталона b36-inside-reenter. ' +
      'До правки этапа 36 порт оставлял всех в одной клетке («как один юнит»). Смотреть: view=play&cmd=enterProvince:province=25.',
    build(s, env) { return new Run(s, env).stack(FB36_MARCH, FB36_CELL).done; },
  },
  {
    id: 'fb36-stacked-pair',
    title: 'двое в одной клетке, Realm (строка 16, малый случай)',
    description: 'Новая партия → 25 → Realm; двое из рамки march (768 и 1612) — в клетке (117, 227). При входе первый по ' +
      'списку племени (командир отряда 768) остаётся, второй — в ближайшую свободную клетку (FUN_081cd500 → FUN_08151160) 📖. ' +
      'Смотреть: view=play&cmd=enterProvince:province=25.',
    build(s, env) { return new Run(s, env).stack(FB36_MARCH.slice(0, 2), FB36_CELL).done; }, // число: двое
  },
];
