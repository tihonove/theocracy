// Виды оболочки для лаборатории: «стартовый экран» и «заставка Prophecy» — кадр 800×600 по адресу (такты × dt).
// Чистый код (node и браузер): лаборатория (src/lab/views.ts) выводит кадр на canvas, тесты считают его в node.
// Состояние партии из каталога этим видам не нужно (экраны до загрузки партии): адрес задаёт только время.

import type { Frame, FileSource } from '../view/index.ts';
import { MENU_PROPHECY } from '../view/index.ts';
import { AppSession } from './session.ts';

export type ShellLabView = 'menu' | 'intro';

/** Прогон оболочки для вида лаборатории: открыть, привести к экрану, догонять такты. */
export class ShellLabRun {
  readonly app: AppSession;
  ticks = 0;
  private constructor(app: AppSession) { this.app = app; }

  /** menu — меню сразу после старта (курсор в 0,0, как кадр menu эталона); intro — клик по Prophecy (60, 261, как
   *  сценарий prophecy этапа 0), затем время идёт. */
  static async open(files: FileSource, view: ShellLabView): Promise<ShellLabRun> {
    const app = await AppSession.open(files);
    if (view === 'intro') {
      const b = app.lay.menu.buttons.find(x => x.id === MENU_PROPHECY)!;
      const x = 60, y = 261; // число: клик сценария prophecy этапа 0 (out/scenarios/prophecy.txt)
      if (x < b.rect.x || y < b.rect.y || x >= b.rect.x + b.rect.w || y >= b.rect.y + b.rect.h) throw new Error('клик мимо Prophecy');
      app.input({ kind: 'move', x, y });
      app.tick(0); // кадр между перемещением и нажатием (фокус кнопки — раз в кадр, см. input/buttons.ts)
      app.input({ kind: 'down', x, y, button: 0 });
      app.input({ kind: 'up', x, y, button: 0 });
      await app.settled();
    }
    return new ShellLabRun(app);
  }

  /** Догнать до t тактов по dt мкс; кадр. */
  frameAt(t: number, dtUs: number): Frame {
    for (; this.ticks < t; this.ticks++) this.app.tick(dtUs);
    return this.app.render();
  }
}

/** Кадр вида за один вызов (тесты, «кадр считается в node»). */
export async function shellLabFrame(files: FileSource, view: ShellLabView, t = 0, dtUs = 0): Promise<Frame> {
  return (await ShellLabRun.open(files, view)).frameAt(t, dtUs);
}
