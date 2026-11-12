// Автомат экранов оболочки: меню → заставка Prophecy → игра (пока заглушка). Чистый код (браузер и node).
//
// Состояние оболочки (ShellState) — сериализуемое (JSON), не часть GameState: текущий экран, курсор и его кадр,
// нажатая/взведённая кнопка, свиток заставки; позже — камера, выделение, открытая панель (куски Б–Г добавят поля).
// Вид (src/view) его только читает (ShellView), ввод (src/input) переводит события мыши/клавиш в «сработавшие кнопки»,
// здесь кнопки превращаются в действия: смену экрана и команды ядра (Action → AppSession, src/app/session.ts).
// Источник переходов — код оригинала:
//   меню FUN_0812e980 → cApplication::Start 0x8144650: id 1 «Single Player» → FUN_081457e0(2) (init.dat) → Realm-цикл
//     → cScenarioCampaign::vslot1 0x82297b0 → заставка MissionInfo_Show 0x820e7f0;
//   заставка: Ok → FUN_081fa470(realm, провинция №25) — сразу в провинцию; Back → флаг «игра идёт» = 0 → в меню;
//     Pause/Replay — свиток (cVOMissionInfo::Notify 0x8211ca0).
//   Остальные пункты меню в порте не работают (туториал, Chronicles, мультиплеер, Load, Help, Credits, Intro);
//   Exit — тоже ничего (в оригинале окно «Are you sure…» и выход из программы; вкладку браузера скрипт не закрывает — допущение,
//   stages/6-shell/out/assumptions.md).

import { buttonsFrame, buttonsIdle, buttonsInput, pressedOf, type ButtonsState, type InputEvent, type Region } from '../input/index.ts';
import {
  cursorInit, cursorProcess, MENU_PROPHECY, scrollPause, scrollReplay, scrollStart, scrollTick,
  type CursorAnim, type ScreenId, type ScrollState, type ShellLayouts, type ShellView,
} from '../view/index.ts';

/** Провинция, куда ведёт Ok заставки: FUN_082cc6b0(realm+0x1468, 0x19) в cScenarioCampaign::vslot1 — элемент 25 коллекции. */
export const PROPHECY_START_PROVINCE = 0x19; // число: индекс провинции из cScenarioCampaign::vslot1 0x82297b0

export interface ShellState {
  screen: ScreenId;
  pointer: { x: number; y: number };
  mouseDown: boolean;
  cursor: CursorAnim;
  buttons: ButtonsState;
  scroll: ScrollState;
  /** Игра: открыта ли провинция (экран игры — заглушка до кусков Realm/провинции). */
  province: number | null;
}

export type Action =
  | { type: 'startProphecy' }   // загрузить data/campaign/init.dat (FUN_081457e0(2))
  | { type: 'enterProvince'; province: number }
  | { type: 'quitGame' };      // Back на заставке: партия выброшена, в меню

export function createShell(cursorFrames: number): ShellState {
  return {
    screen: 'menu', pointer: { x: 0, y: 0 }, mouseDown: false, cursor: cursorInit(false, cursorFrames),
    buttons: buttonsIdle(), scroll: scrollStart(), province: null,
  };
}

/** Кнопки текущего экрана (для ввода). */
export function regionsOf(s: ShellState, lay: ShellLayouts): Region[] {
  const btns = s.screen === 'menu' ? lay.menu.buttons : s.screen === 'intro' ? lay.intro.buttons : [];
  return btns.map(b => ({ id: b.id, rect: b.rect, hotkey: b.hotkey, hotkeyQualifier: b.hotkeyQualifier }));
}

function goto(s: ShellState, screen: ScreenId, cursorFrames: number): ShellState {
  // новый экран — новые кнопки (взвод сброшен), курсор заново (SetPointer → cSprClick::Init)
  return { ...s, screen, buttons: { focus: null, armed: null }, cursor: cursorInit(s.mouseDown, cursorFrames) };
}

/** Событие ввода → новое состояние и действия. */
export function shellInput(s: ShellState, e: InputEvent, lay: ShellLayouts, cursorFrames: number): { state: ShellState; actions: Action[] } {
  let st: ShellState = { ...s };
  if (e.kind !== 'key') st.pointer = { x: e.x, y: e.y };
  if (e.kind === 'down') st.mouseDown = true;
  if (e.kind === 'up') st.mouseDown = false;
  const r = buttonsInput(s.buttons, e, regionsOf(s, lay));
  st.buttons = r.state;
  const actions: Action[] = [];
  for (const id of r.fired) {
    if (st.screen === 'menu') {
      if (id === MENU_PROPHECY) { st = goto(st, 'intro', cursorFrames); st.scroll = scrollStart(); actions.push({ type: 'startProphecy' }); }
    } else if (st.screen === 'intro') {
      if (id === 'ok') { st = goto(st, 'game', cursorFrames); st.province = PROPHECY_START_PROVINCE; actions.push({ type: 'enterProvince', province: PROPHECY_START_PROVINCE }); }
      else if (id === 'back') { st = goto(st, 'menu', cursorFrames); actions.push({ type: 'quitGame' }); }
      else if (id === 'pause') st.scroll = scrollPause(st.scroll);
      else if (id === 'replay') st.scroll = scrollReplay(st.scroll);
    }
  }
  return { state: st, actions };
}

/** Кадр экрана: курсор (cSprClick::Process), свиток заставки (cScrollTextVO::vslot2). */
export function shellFrame(s: ShellState, dtUs: number, lay: ShellLayouts, cursorFrames: number, scrollPeriodUs: number): ShellState {
  const st = { ...s, cursor: cursorProcess(s.cursor, s.mouseDown, cursorFrames), buttons: buttonsFrame(s.buttons, s.pointer.x, s.pointer.y, regionsOf(s, lay)) };
  if (s.screen === 'intro') st.scroll = scrollTick(s.scroll, dtUs, scrollPeriodUs, lay.intro.scrollEnd);
  return st;
}

/** Что рисует вид. */
export function shellView(s: ShellState, date: string): ShellView {
  return {
    screen: s.screen, pointer: s.pointer, cursor: s.cursor, pressed: pressedOf(s.buttons), scroll: s.scroll,
    game: s.screen === 'game' ? { province: s.province, date } : null,
  };
}
