// Этап 61: ролики на странице игры (/play.html) — связка AppSession (очередь: videoNow / videoStarted / videoDone) с
// проигрывателем <video> (video-player.ts) и вводом страницы (main.ts). Логика без DOM — video-cues.ts.
//
//   • библиотека роликов — playVideoLibrary: `?novideo` — без роликов; тестовый крючок window.__theoVideoLibrary (e2e
//     подставляет свою); иначе — библиотека платформы (ТОЧКА ПОДКЛЮЧЕНИЯ ниже). В очередь ставятся только готовые ролики
//     (опрос библиотеки при старте и по её сигналу «готово»): ролика нет — ни кадра задержки, ввод не теряется;
//   • старт страницы — ubi_logo → logo → intro до меню (один раз за запуск страницы, как у оригинала за запуск программы);
//   • ввод во время ролика: нажатия игре не идут (и их отпускания); пропуск — отпускание Escape (skipKey); Escape, который
//     браузер забрал себе (выход из полного экрана / захвата без keyup — pointer-lock.ts синтезирует его), — тоже пропуск,
//     но не второй за одно нажатие (synthSkipAllowed);
//   • этап 62 (замечание 29): чёрный слой — пока очередь роликов не пуста (curtainOf): между роликами подряд игры не видно.
import { noVideos, type VideoLibrary } from '../platform/video/library.ts';
import { pageVideos } from '../lab/boot.ts';
import type { AppSession } from './session.ts';
import { VideoPlayer, type VideoHost } from './video-player.ts';
import { curtainOf, PROPHECY_VIDEOS, skipKey, START_VIDEOS, synthSkipAllowed, videosOff } from './video-cues.ts';
import { LOCK } from './web-mode.ts';
import { TUTORIAL_VIDEOS } from './tutorial.ts';

const REFRESH_MS = 5000; // число: мс — опрос готовых роликов, если библиотека не сообщает о готовности сама (своё)

/** Библиотека роликов страницы. */
export async function playVideoLibrary(search: string): Promise<VideoLibrary> {
  if (videosOff(search)) return noVideos;
  const hook = (globalThis as { __theoVideoLibrary?: VideoLibrary }).__theoVideoLibrary;
  if (hook) return hook; // e2e: tests/e2e/video61-game.spec.ts
  // ТОЧКА ПОДКЛЮЧЕНИЯ библиотеки платформы (lab/boot.ts pageVideos → platform/video/open.ts: импорт роликов из образа /
  // папки / zip, с дев-сервера в локальном режиме, перекодирование фоном). Нет IndexedDB — роликов нет.
  return (await pageVideos().catch(() => null)) ?? noVideos;
}

export interface VideoPage {
  readonly player: VideoPlayer;
  /** Готовые ролики, известные странице (тесты). */
  known(): string[];
  /** Каждый кадр rAF (до app.tick): очередь → проигрыватель, громкость и место слоя. */
  frame(): void;
  /** Ввод страницы во время ролика: true — забрано (игре не идёт). */
  keyDown(e: { code: string; key: string }): boolean;
  keyUp(e: { code: string; key: string; type: string }, now: number): boolean;
  mouseDown(button: number): boolean;
  mouseUp(button: number): boolean;
  /** Escape, синтезированный захватом курсора / полным экраном (lockPoll): true — забран роликом. */
  synthEscape(now: number): boolean;
}

/** Включить ролики на странице: какие ролики готовы (известны — только их и ставят в очередь: ролика нет — ни кадра
 *  задержки), стартовые ролики, проигрыватель. Библиотека пустая (noVideos) — null: страница как до этапа. */
export async function bootVideoPage(app: AppSession, lib: VideoLibrary, host: VideoHost): Promise<VideoPage | null> {
  if (lib === noVideos) return null;
  const known = new Set<string>();
  const refresh = () => Promise.all([...PROPHECY_VIDEOS, ...TUTORIAL_VIDEOS].filter(n => !known.has(n)).map(async n => { // этап 97: и уроки
    // ready — без побочных действий: get библиотеки платформы просит неготовый ролик следующим, и опрос всех 10 при открытии
    // ставил бы последний опрошенный (end, 84 с) перед заставками старта
    try { if (lib.ready ? await lib.ready(n) : await lib.get(n)) known.add(n); } catch { /* нет — нет */ }
  }));
  await refresh();
  const sub = (lib as { subscribe?(f: () => void): () => void }).subscribe; // библиотека платформы: «что-то готово»
  if (sub) sub.call(lib, () => void refresh()); else setInterval(() => void refresh(), REFRESH_MS);
  app.enableVideos(n => known.has(n), n => { void lib.get(n).then(b => { if (b) known.add(n); }).catch(() => {}); }); // этап 97: урок не готов — get просит его следующим
  app.videos.cue(...START_VIDEOS);
  const player = new VideoPlayer(lib, host);
  const keys = new Set<string>(), buttons = new Set<number>();
  let lastSkip: number | null = null;
  const busy = () => player.active || app.videoNow() !== null;
  // следующий ролик — сразу по окончании прошлого (пропавший — без кадров между ними). Этап 62 (замечание 29): занавес (чёрный
  // слой) — пока очередь не пуста, в том числе пока ролик ищется и между роликами; снимается после последнего (curtainOf)
  const pump = (): void => {
    const name = app.videoNow(), c = curtainOf(name, player.active);
    if (c === 'cover') player.cover(); else if (c === 'release') player.release();
    if (name === null || player.active) return;
    void player.play(name, () => app.videoStarted(), app.videoSubtitles(name)).then(() => { app.videoDone(); pump(); }); // этап 97: субтитры урока
  };
  return {
    player,
    known: () => [...known],
    frame() { pump(); player.frame(); },
    keyDown(e) {
      if (!busy()) return false;
      keys.add(e.code);
      return true;
    },
    keyUp(e, now) {
      if (skipKey(e) && busy()) { keys.delete(e.code); if (player.skip()) lastSkip = now; return true; }
      return keys.delete(e.code); // нажатие было во время ролика — отпускание тоже не игре
    },
    mouseDown(b) { if (!busy()) return false; buttons.add(b); return true; },
    mouseUp(b) { return buttons.delete(b); },
    synthEscape(now) {
      if (!busy()) return false;
      // синтез приходит не раньше окна после потери — отсечка дубля настоящего отпускания: два окна
      if (player.active && synthSkipAllowed(lastSkip, now, 2 * LOCK.escWindowMs) && player.skip()) lastSkip = now; // число: два окна LOCK
      return true;
    },
  };
}
