// Этап 62, замечание 29: между роликами подряд — чёрный экран. Логика без DOM: занавес (чёрный слой проигрывателя) держится,
// пока очередь роликов не пуста (curtainOf, src/app/video-cues.ts), а очередь оболочки и окон миссий между роликами подряд
// не пустеет ни на миг (AppSession.videoNow после videoDone — сразу следующий). Страница — tests/e2e/feedback-62-29-game.spec.ts.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { MissionWindows } from '../src/app/missions/windows.ts';
import { curtainOf, insertVideo, START_VIDEOS } from '../src/app/video-cues.ts';
import { diskFiles } from '../src/platform/node/disk.ts';

describe('curtainOf: занавес по очереди и проигрывателю', () => {
  it.each([
    [null, false, 'release'], // очередь пуста, ролик кончился — снять
    [null, true, 'keep'], // очередь пуста, ролик ещё идёт — снимется по окончании
    ['logo', false, 'cover'], // следующий ролик ещё не взят проигрывателем (ищется) — чёрное
    ['logo', true, 'cover'], // ролик идёт
  ] as const)('now=%s active=%s → %s', (now, active, want) => {
    expect(curtainOf(now, active)).toBe(want);
  });
});

/** Цепочка «как страница»: после каждого ролика — что делать с занавесом. */
function chain(now: () => string | null, done: () => void): { order: string[]; curtain: string[] } {
  const order: string[] = [], curtain: string[] = [];
  for (let v = now(); v !== null; v = now()) {
    order.push(v);
    curtain.push(curtainOf(v, true));
    done();
    curtain.push(curtainOf(now(), false)); // ролик кончился: следующий есть — держать, нет — снять
  }
  return { order, curtain };
}

describe('очереди: между роликами подряд голова очереди не пустеет', () => {
  it('старт: ubi_logo → logo → intro — занавес держится до конца intro, потом снимается', { timeout: 60_000 }, async () => {
    const app = await AppSession.open(diskFiles());
    app.enableVideos();
    app.videos.cue(...START_VIDEOS);
    const r = chain(() => app.videoNow(), () => { app.videoStarted(); app.videoDone(); });
    expect(r.order).toEqual(['ubi_logo', 'logo', 'intro']);
    expect(r.curtain).toEqual(['cover', 'cover', 'cover', 'cover', 'cover', 'release']);
  });

  it('окна миссий: два ролика подряд в очереди (scroll, spain) — без зазора; ролик → окно — занавес снят', () => {
    const w = new MissionWindows();
    w.videos = () => true;
    insertVideo(w.queue, { name: 'scroll' }, 0);
    insertVideo(w.queue, { name: 'spain' }, 0);
    w.queue.push({ mission: 3 } as never); // окно за роликами
    const r = chain(() => w.video, () => w.videoDone());
    expect(r.order).toEqual(['scroll', 'spain']);
    expect(r.curtain).toEqual(['cover', 'cover', 'cover', 'release']); // после spain — окно: слой снят, окно видно
  });
});
