// Состояния каталога этапа 69, «остальные клавиши» (stages/69-hotkeys/out/hotkeys.md): новая партия, провинция 25, у людей
// подняты биты наборов +0xfa (как после Ctrl + цифра — FUN_081bf900): клавиша 1 выделяет набор 0, 2 — набор 1 (FUN_081e2330:
// Clear + набор). Дальше — клавиши: F9…F12, «=», «-» (кнопки панели строя), Tab / Return / f (камера к выделенным), h (без
// кнопки — у одного не-бойца). Правка полей (биты, отряд), а не команды: каталог собирается без карт провинций.
// Модуль `states` — слой sim: знает только ядро. Смотреть: view=play с модулями игры, Load / вход в 25, клавиши 1 / 2, затем клавиша.
import { CASTES, menOf, readSave, saveGame, startNewGame, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';
import { TEAM_HERO, TEAM_STATES } from './team.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy (init.dat ✅)
const PLAYER = 0; // число: племя игрока Prophecy
const caste = (n: string): number => CASTES.indexOf(n);
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[HOME];
const own = (s: GameState) => p25(s).men[PLAYER]!;
const byIndex = (s: GameState, i: number): Man => menOf(own(s)).find(m => m.index === i)!;
const singlesOf = (s: GameState, name: string): Man[] => own(s).singles.filter(m => m.casteField === caste(name) && m.cur[0] > 0);
const mark = (men: readonly Man[], k: number) => { for (const m of men) m.unkFa |= 1 << k; }; // число: бит набора k (+0xfa)
const finish = (s: GameState): GameState => { s.save = readSave(saveGame(s)); return s; };
const team = (id: string) => TEAM_STATES.find(b => b.id === id)!;

/** Набор Tab / Return / f: по одному человеку разных каст — в разных местах провинции (свой выбор). */
export function hk69Spread(s: GameState): number[] {
  return ['Slave', 'Spy', 'Archer', 'Spearman'].map(n => singlesOf(s, n)[0]!.index); // число: 4 касты одиночек 25 (свой выбор)
}
/** Наборы h: один раб (панель одного — кнопки holdpos нет, FUN_080c74b0: только у бойца) и 3 раба + шпион (панель группы —
 *  кнопка есть всегда, FUN_080cdb10). */
export function hk69Civil(s: GameState): { one: number[]; group: number[] } {
  const slaves = singlesOf(s, 'Slave');
  return { one: [slaves[0]!.index], group: [...slaves.slice(1, 4), ...singlesOf(s, 'Spy').slice(0, 1)].map(m => m.index) }; // число: 3 раба + шпион (свой выбор)
}

export const HK69_STATES: readonly BuiltState[] = [
  {
    id: 'hk69-formation',
    title: 'Клавиши строя: F9…F12, «=», «-» — герой ведёт строй 12 копейщиков',
    description: `Новая партия; как team-hero-turned (герой ${TEAM_HERO} ведёт строй 12 копейщиков, поворот +0x1bd = 3), набор 0 ` +
      '(клавиша 1) — герой. В 25: 1 → панель одного с панелью строя (FUN_080de8d0) → F9…F12 — строй 0…3 (+0x1bc, «труба» 0x2f), ' +
      '«=» / «-» — поворот вправо / влево (0x31 / 0x32). Клавиши — горячие клавиши переключателей и кнопок j / b ' +
      '(+0xbc = 0x2e…0x31, 0x44, 0x43); действуют и при скрытой боковой панели.',
    build(start: GameState) {
      const s = team('team-hero-turned').build(startNewGame(start));
      mark([byIndex(s, TEAM_HERO)], 0);
      return finish(s);
    },
  },
  {
    id: 'hk69-tab',
    title: 'Tab / Return: камера по выделенным (раб, шпион, лучник, копейщик)',
    description: 'Новая партия; набор 0 (клавиша 1) — по одному рабу, шпиону, лучнику и копейщику провинции 25. В 25: 1 → Tab — ' +
      'камера к следующему выделенному (FUN_081bfe80: счётчик +1, по кругу), Ctrl + Tab — к предыдущему (FUN_081bffc0), Return — ' +
      'к текущему (FUN_081bfd00); скорость прокрутки FUN_081e74d0.',
    build(start: GameState) {
      const s = startNewGame(start);
      mark(hk69Spread(s).map(i => byIndex(s, i)), 0);
      return finish(s);
    },
  },
  {
    id: 'hk69-focus',
    title: 'f: камера к среднему выделенных; никого — к выбранной постройке',
    description: 'Новая партия; набор 0 (клавиша 1) — те же четверо, что в hk69-tab, набор 1 (2) — один раб. В 25: 1 → f — камера ' +
      'к средней клетке выделенных (FUN_081c4790); щелчок по своей постройке (выделение людей снято) → f — к постройке ' +
      '(x·3, ((w + h) >> 2) + y)·3; FUN_081e2330 case 0x11).',
    build(start: GameState) {
      const s = startNewGame(start);
      const set = hk69Spread(s);
      mark(set.map(i => byIndex(s, i)), 0); mark([byIndex(s, set[0]!)], 1);
      return finish(s);
    },
  },
  {
    id: 'hk69-hold',
    title: 'h без кнопки: один раб (кнопки holdpos нет) и группа 3 раба + шпион (кнопка есть)',
    description: 'Новая партия; набор 0 (клавиша 1) — один раб: у панели одного не-бойца кнопки holdpos нет (FUN_080c74b0), h — ' +
      'только обработчик карты (FUN_081e2330 case 0x13: «труба» 0x16 всем выделенным). Набор 1 (2) — 3 раба и шпион: у панели ' +
      'группы кнопка есть всегда (FUN_080cdb10), h жмёт её (cVOCommandPanel::Notify 0x11) и обработчик карты — две «трубы» 0x16. ' +
      'Итог — «охранять» (FUN_081c3640 → FUN_080a8ed0(1), userCmd 0xf).',
    build(start: GameState) {
      const s = startNewGame(start);
      const c = hk69Civil(s);
      mark(c.one.map(i => byIndex(s, i)), 0); mark(c.group.map(i => byIndex(s, i)), 1);
      return finish(s);
    },
  },
];
