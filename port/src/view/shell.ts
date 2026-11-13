// Вид оболочки: что на экране по состоянию оболочки (меню, заставка, игра-заглушка) + курсор. Чистый код.
// Состояние оболочки живёт в приложении (src/app/shell.ts); вид читает только то, что описано в ShellView,
// и ничего не меняет.

import { blit, fill, type Frame } from './frame.ts';
import { introLayout, introResources, INTRO_TEXT_KEY, paintIntro, type IntroLayout, type ScrollState } from './intro.ts';
import { menuLayout, menuResources, paintMenu, type MenuLayout } from './menu.ts';
import { LOCALE_SDB, type Resources } from './resources.ts';
import { putText } from './text.ts';
import { paintRealm, paintRealmPointer, realmButtonRects, realmResources, type RealmView } from './realm/realm.ts';
import { paintSaveLoad, saveLoadLayout, saveLoadResources, type SaveLoadLayout, type SaveLoadView } from './saveload/saveload.ts';
import { paintProvinceScreen, type ProvinceScreen } from './province/screen.ts';

export const POINTER_ARROW = 'data/pointer/arrow.spn';
export const STUB_FONT = 'data/fonts/play.mft';

/** realm — экран Realm; load / save — экраны «Load Game» / «Save Game» (кусок Б). */
export type ScreenId = 'menu' | 'intro' | 'game' | 'realm' | 'load' | 'save';

export interface ShellView {
  screen: ScreenId;
  pointer: { x: number; y: number };
  /** Анимация курсора cSprClick: кадр спрайта и счётчик вызовов (см. cursorProcess). */
  cursor: CursorAnim;
  /** Нажатая кнопка (её текст сдвинут). */
  pressed: string | null;
  /** Свиток заставки. */
  scroll: ScrollState;
  /** Экран игры (заглушка до кусков Realm/провинция): какая провинция открыта. */
  game: { province: number | null; date: string } | null;
  /** Экран Realm (из состояния ядра — realmViewOf). */
  realm?: RealmView | null;
  /** Экраны сохранения и загрузки. */
  saveLoad?: SaveLoadView | null;
  /** Экран провинции (кусок В): что рисовать и MANA_GRADIENT для кувшинов маны. Нет — заглушка экрана игры. */
  province?: { screen: ProvinceScreen; manaGradient: number; full?: (f: Frame) => void } | null;
  /** Поверх экрана, под курсором (этап 14: окна Realm); pointer — свой курсор вместо обычного (true — нарисован). */
  overlay?: { paint?: (f: Frame) => void; pointer?: (f: Frame, x: number, y: number) => boolean } | null;
}

/** Все ресурсы оболочки (для предзагрузки). Строки нужны раньше — путь текста заставки берётся из .sdb. */
export async function loadShellResources(res: Resources): Promise<void> {
  await res.load([LOCALE_SDB, POINTER_ARROW, STUB_FONT, ...menuResources()]);
  await res.load(introResources(res.str(INTRO_TEXT_KEY)));
  await res.load([...realmResources(), ...saveLoadResources()]);
}

export interface ShellLayouts {
  menu: MenuLayout; intro: IntroLayout;
  /** Кнопки верхней полосы Realm (прямоугольник — по картинке). */
  realm: { id: string; rect: { x: number; y: number; w: number; h: number } }[];
  saveLoad: SaveLoadLayout;
  /** Кнопки верхней полосы провинции (ставит приложение, когда картинки полосы загружены — при входе в провинцию). */
  provinceBar?: { id: string; rect: { x: number; y: number; w: number; h: number } }[];
}

export function shellLayouts(res: Resources): ShellLayouts {
  return { menu: menuLayout(res), intro: introLayout(res), realm: realmButtonRects(res), saveLoad: saveLoadLayout(res) };
}

// Курсор меню и заставки — cScreen::SetPointer(DAT_086455e0): объект cSprClick (libmvos) над data/pointer/arrow.spn
// (создаётся в _other/08170000: cData_AnimBitmap(&DAT_08645640, "data/pointer/arrow.spn"), vtable_cSprClick).
//   cSprClick::Process 0x8ba70 (каждый кадр экрана): общий счётчик вызовов +1; каждый 3-й вызов — если кнопка мыши
//     нажата, кадр +1 (не дальше последнего), иначе −1 (не меньше 0); счётчик → 0.
//   cSprClick::Init 0x8bb20: кнопка нажата — последний кадр, иначе 0.
//   cSprClick::Paint 0x8c530: кадр спрайта (PutAnimBitmap_I, своя палитра 0) в позиции мыши + {x, y} кадра.
// ✅ кадры эталона menu (кнопка отпущена — кадр 0 в 0,0) и pressed/left (держим кнопку 0.6 с — кадр 4).

export interface CursorAnim { frame: number; phase: number }

const PROCESS_EVERY = 2; // число: cSprClick::Process — «if (2 < ++счётчик)»

export function cursorInit(buttonDown: boolean, frames: number): CursorAnim {
  return { frame: buttonDown ? frames - 1 : 0, phase: 0 };
}

export function cursorProcess(c: CursorAnim, buttonDown: boolean, frames: number): CursorAnim {
  const phase = c.phase + 1;
  if (phase <= PROCESS_EVERY) return { frame: c.frame, phase };
  let frame = c.frame;
  if (!buttonDown) { if (frame !== 0) frame--; } else if (frame < frames - 1) frame++;
  return { frame, phase: 0 };
}

export const cursorFrames = (res: Resources): number => res.sprite(POINTER_ARROW).sprite.frames.length;

export function paintPointer(f: Frame, res: Resources, x: number, y: number, frame = 0): void {
  const s = res.sprite(POINTER_ARROW), fr = s.sprite.frames[frame] ?? s.sprite.frames[0];
  blit(f, fr, x + fr.x, y + fr.y, s.pal[0], 'key');
}

/** Экран игры до кусков Realm/провинции: чёрный фон и надпись (заглушка, допущение stages/6-shell/out/assumptions.md; в оригинале — провинция). */
export function paintGameStub(f: Frame, res: Resources, g: NonNullable<ShellView['game']>): void {
  fill(f, 0);
  const font = res.font(STUB_FONT);
  const where = g.province === null ? 'Realm' : `Province ${g.province}`;
  putText(f, font, `${where}   ${g.date}`, 40, 40); // число: место надписи заглушки (своё, assumptions.md этапа 6)
}

export function renderShell(f: Frame, res: Resources, lay: ShellLayouts, ui: ShellView): void {
  switch (ui.screen) {
    case 'menu': paintMenu(f, res, lay.menu, ui.pressed); break;
    case 'intro': paintIntro(f, res, lay.intro, ui.scroll, ui.pressed); break;
    case 'game':
      if (ui.province?.full) ui.province.full(f); // экран поверх провинции (Province Info, этап 14)
      else if (ui.province) paintProvinceScreen(f, res, ui.province.screen, { MANA_GRADIENT: ui.province.manaGradient });
      else paintGameStub(f, res, ui.game ?? { province: null, date: '' });
      break;
    case 'realm': if (ui.realm) paintRealm(f, res, ui.realm); else fill(f, 0); break;
    case 'load': case 'save': if (ui.saveLoad) paintSaveLoad(f, res, lay.saveLoad, ui.saveLoad); else fill(f, 0); break;
  }
  ui.overlay?.paint?.(f);
  if (ui.overlay?.pointer?.(f, ui.pointer.x, ui.pointer.y)) return;
  // курсор: в Realm и на экранах сохранения — move.spn (cSprClick DAT_086456a0 ✅ кадры), в меню/заставке — стрелка
  if (ui.screen === 'realm' || ui.screen === 'load' || ui.screen === 'save' || (ui.screen === 'game' && ui.province)) paintRealmPointer(f, res, ui.pointer.x, ui.pointer.y, ui.cursor.frame);
  else paintPointer(f, res, ui.pointer.x, ui.pointer.y, ui.cursor.frame);
}
