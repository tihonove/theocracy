// Состояния каталога этапа 69, замечание 37 (stages/69-hotkeys/out/research-circles.md): «когда выделяешь командира отряда,
// более тусклым кругляшком подсвечиваются члены его отряда». Новая партия (startNewGame), своя 25 (ближний вид, камера init.dat): отряды
// собраны правкой списков — состав как после рамки и G записи эталона x69-circles (stages/69-hotkeys/src/circles_oracle.py:
// отряд A — командир 1612, B — 756; состав — по полю +0xc в памяти эталона ✅);
// клетки — как в init.dat (в эталоне после G члены сходятся к командиру — их клетки в tests/data/feedback-69-circles.json,
// здесь не переносятся). Выделение — бит 0x80 поля +0xf8 (SelectedMen.Add 0x81c053b; Man.unkF8, пишется в .tsg); в
// лаборатории вид province с selmen=f8. Модуль `states` — слой sim: знает только ядро.
import { menOf, startNewGame, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const SELECTED = 0x80; // число: бит «выделен» поля +0xf8 (SelectedMen.Add 0x81c053b)
/** Отряды записи эталона x69-circles после G (поле +0xc в памяти эталона; tests/data/feedback-69-circles.json, кадр lead-a ✅):
 *  командир → члены. Рамка A захватила и соседей (рамка людей FUN_080992d0 шире клетки), 772 потом ушёл в отряд B. */
export const FB69_SQUADS: Readonly<Record<number, readonly number[]>> = {
  1612: [764, 767, 771, 774, 785, 786, 787, 788, 789, 1621, 1624], // число: номера людей — отряд A эталона
  756: [759, 761, 766, 772, 775, 790, 791, 792, 1609, 1618, 1622], // число: номера людей — отряд B эталона
};
export const FB69_A = 1612, FB69_B = 756; // число: командиры отрядов A и B (Comm1, circles_oracle.py GROUP_A/GROUP_B)
export const FB69_ALONE = 768; // число: Spearman_Hero — командир без отряда (circles_oracle.py ALONE)

/** Свести одиночек `members` в отряд командира `leader` (списки провинции племени 0). */
function squad(p: Province, leader: number, members: readonly number[]): void {
  const l = p.men[TRIBE], g = l.groups.find(x => x.leader.index === leader);
  if (!g) throw new Error(`fb69: нет командира ${leader}`);
  const take = members.map(i => l.singles.find(m => m.index === i) ?? (() => { throw new Error(`fb69: ${i} не одиночка`); })());
  l.singles = l.singles.filter(m => !take.includes(m));
  g.members.push(...take);
}
function build(start: GameState, leaders: readonly number[], selected: readonly number[]): GameState {
  const s = startNewGame(start); // новая партия (как Ok заставки): playerTribe 0 и прочее — иначе Realm не пускает в 25
  const p = s.save.game.realm.provinces.items[HOME];
  for (const l of leaders) squad(p, l, FB69_SQUADS[l]);
  const sel = new Set(selected);
  for (const m of menOf(p.men[TRIBE]) as Man[]) if (sel.has(m.index)) m.unkF8 |= SELECTED;
  return s;
}

const look = 'Смотреть: view=province&selmen=f8 (ближний вид 25, выделены люди с битом 0x80 +0xf8); v=1 — дальний; ' +
  'игра: «сохранить .tsg» → /play.html Load → 25 → щелчок по командиру.';

export const FB69_STATES: readonly BuiltState[] = [
  {
    id: 'fb69-squad',
    title: 'Отряд командира 1612 (11 членов), командир выделен — у членов тусклые кружки (замечание 37)',
    description: `Новая партия, 25: одиночки ${FB69_SQUADS[FB69_A].join(', ')} — в отряде Comm1 1612 (как отряд A эталона x69-circles после G). ` +
      'Выделен командир: под ним select.raw, под членами — тот же рисунок полупрозрачно (cMan::Paint 0x8099c00, cGD +0x20 ✅ кадр ' +
      'lead-a записи x69-circles). ' + look,
    build: s => build(s, [FB69_A], [FB69_A]),
  },
  {
    id: 'fb69-two-squads',
    title: 'Два отряда (1612 и 756), оба командира выделены — тусклые кружки у членов обоих (замечание 37)',
    description: 'Как fb69-squad и ещё отряд Comm1 756 (члены ' + FB69_SQUADS[FB69_B].join(', ') + ' — отряд B эталона). Оба командира ' +
      'выделены (рамка вокруг обоих отрядов: подчинённые с выделенным командиром в набор не добавляются, FUN_081c03f0) — 📖 (кадр ' +
      'two не снят; по одному командиру — ✅ кадры lead-a и g-after). ' + look,
    build: s => build(s, [FB69_A, FB69_B], [FB69_A, FB69_B]),
  },
  {
    id: 'fb69-alone',
    title: 'Командир без отряда (Spearman_Hero 768) выделен — только его кружок; отряды 1612 и 756 рядом без кружков (замечание 37)',
    description: 'Отряды A и B как в fb69-two-squads, выделен один командир 768 без членов: кружок только под ним (📖; кадр alone не снят). ' + look,
    build: s => build(s, [FB69_A, FB69_B], [FB69_ALONE]),
  },
  {
    id: 'fb69-member',
    title: 'Выделен член отряда 1612 (не командир) — свой яркий кружок только у него (замечание 37)',
    description: `Отряд A как в fb69-squad, выделен член ${FB69_SQUADS[FB69_A][5]}: у него свой кружок (cGD +0x30), у командира и прочих ` +
      'членов — ничего (✅ кадр member-a: выделен 786). ' + look,
    build: s => build(s, [FB69_A], [FB69_SQUADS[FB69_A][5]]),
  },
];
