// Этап 61: ролики — логика без DOM (проигрыватель — video-player.ts, связка со страницей — main.ts, очередь в партии —
// AppSession и окна миссий app/missions/windows.ts). Разбор оригинала — stages/61-video/out/research.md (§ — разделы там).
//
// Как у оригинала (FUN_0817bbe0, research.md §1.1) и как здесь:
//   • какой ролик и когда (§1.2, §2): старт программы — ubi_logo → logo → intro до меню (один раз за запуск страницы); новая
//     партия Prophecy — josda, затем заставка (после Load не играет ✅); М3 / М6 по сроку (missionStarted, early 0) — scroll /
//     dragon ДО окна брифинга; успех М7 — armory ПОСЛЕ окна успеха; успех М8 — tworings ДО окна успеха (в журнале порта окно
//     раньше события — ролик переставляется перед ним); первая высадка испанцев — spain ПОСЛЕ окна; победа — end между Ok окна
//     YOU WIN и титрами. Всё это — вид: события ядра уже есть, симуляция не меняется;
//   • ролика нет — пропуск молча, без задержки (§1.1 п. 2 ✅); партия во время ролика стоит (п. 8 📖), ввод теряется (п. 6 📖);
//   • пропуск — только отпускание Escape (п. 6 ✅); мышь, пробел, Enter — нет;
//   • экран 640×480, кадр по центру без масштаба, вокруг чёрное (п. 3–4 ✅); в порте: классический режим — ролик 1:1 в пикселях
//     кадра 800×600 по центру кадра, вокруг чёрное на весь кадр (этап 63, замечание 31: «не растягивать»; до него — экран 640×480,
//     растянутый на кадр ×1,25), веб-режим — ролик вписан в окно (решение менеджера этапа 61, out/player.md);
//   • звук ролика — канал микшера cVolume(100, 100) из 256 под мастером Soundfx (п. 9 📖 ❓);
//   • музыка CD: ролик найден — стоп (режим 4), после ролика её включает следующий экран (п. 10 ✅).
import type { GameEvent } from '../core/index.ts';
import { SCREEN_H, SCREEN_W } from '../view/frame.ts';

/** Ролики старта программы (cApplication::Start: 0x81446da, 0x814470d, 0x8144740 ✅ v61-movies-1). */
export const START_VIDEOS = ['ubi_logo', 'logo', 'intro'] as const;
/** Новая партия Prophecy (cScenarioCampaign::vslot1 0x822980d ✅). */
export const PROPHECY_VIDEO = 'josda';
/** Победа: окно YOU WIN → ролик → титры (cMissionHandler::vslot4 0x8217cb2 ✅ порядок). */
export const WIN_VIDEO = 'end';

/** Все ролики Prophecy (research.md §2: 10 файлов). */
export const PROPHECY_VIDEOS = [...START_VIDEOS, PROPHECY_VIDEO, 'spain', 'scroll', 'dragon', 'armory', 'tworings', WIN_VIDEO] as const;

/** Экран ролика оригинала (OpenDisplay 640×480, research.md §1.1 п. 3). Порт место ролика по нему не считает (этап 63: в
 *  классике ролик 1:1 в пикселях кадра 800×600 — classicVideoRect); остаётся справкой и для тестов. */
export const MOVIE_SCREEN = { w: 640, h: 480 } as const; // число: OpenDisplay 640×480 (libmvos, research.md §1.1 п. 3)
/** Канал микшера ролика: cVolume(100, 100) из 256 (research.md §1.1 п. 9 📖). */
export const MOVIE_CHANNEL = { volume: 100, max: 256 } as const; // число: cVolume(100, 100) канала SMPEG; предел громкости канала cSoundChannel_SoftwareMix
/** eKeyCode Escape (cKeyboard::GetKey, код 1) — порт: KeyboardEvent.key. */
const ESCAPE_KEY = 'Escape';

/** Ролик из события партии: имя и, у tworings, «перед окном миссии n» (окно успеха М8 в журнале порта — раньше события). */
export interface VideoCue { name: string; beforeWindowOf?: number }

const RESULT_SUCCESS = 1; // число: исход миссии «успех» (missionResult.result, formulas.md этапа 12)
const M = { scroll: 3, dragon: 6, armory: 7, tworings: 8 } as const; // число: номера миссий (research.md §1.2)

/** Событие ядра → ролик (null — не ролик). */
export function videoCueOf(e: GameEvent): VideoCue | null {
  switch (e.type) {
    case 'missionStarted':
      if (e.early) return null; // вход раньше срока — Start без ролика (research.md §1.2: «не вход раньше срока»)
      if (e.mission === M.scroll) return { name: 'scroll' };
      if (e.mission === M.dragon) return { name: 'dragon' };
      return null;
    case 'missionResult':
      if (e.silent || e.result !== RESULT_SUCCESS) return null;
      if (e.mission === M.armory) return { name: 'armory' };
      if (e.mission === M.tworings) return { name: 'tworings', beforeWindowOf: M.tworings };
      return null;
    case 'spainLanding':
      return e.first ? { name: 'spain' } : null;
    default:
      return null;
  }
}

/** Ролик в очереди окон миссий. */
export interface VideoRequest { video: string }
export const isVideoRequest = (x: unknown): x is VideoRequest => typeof x === 'object' && x !== null && typeof (x as VideoRequest).video === 'string';

/** Поставить ролик в очередь окон: в конец, или (beforeWindowOf) перед последним ещё не открытым окном той миссии.
 *  `open` — сколько первых записей очереди уже открыто/грузится (их не обгоняем). */
export function insertVideo<T>(queue: (T | VideoRequest)[], cue: VideoCue, open: number): void {
  const req: VideoRequest = { video: cue.name };
  if (cue.beforeWindowOf !== undefined) {
    for (let i = queue.length - 1; i >= open; i--) {
      const q = queue[i] as { mission?: unknown };
      if (!isVideoRequest(q) && q.mission === cue.beforeWindowOf) { queue.splice(i, 0, req); return; }
    }
  }
  queue.push(req);
}

/** Очередь роликов оболочки (вне окон миссий: старт программы, josda, end). Ставятся только ролики, которые есть (`has` —
 *  известные странице готовые ролики); has = null (тесты, лаборатория, страница без роликов) — не ставятся вовсе: путь
 *  «ролика нет» не добавляет ни кадра и не теряет ввод. */
export class VideoCues {
  has: ((name: string) => boolean) | null = null;
  /** Этап 97: ролик нужен, а не готов (урок туториала) — попросить библиотеку перекодировать его следующим; null — некого. */
  want: ((name: string) => void) | null = null;
  queue: string[] = [];
  /** Ролик найден и идёт (музыка CD — стоп). */
  playing = false;
  cue(...names: string[]): void { const h = this.has; if (h) this.queue.push(...names.filter(n => h(n))); }
}

/** Этап 62 (замечание 29): занавес — чёрный слой проигрывателя без ролика. `now` — ролик, который должен идти (голова очереди,
 *  AppSession.videoNow), `active` — проигрыватель занят (ищет или играет). Очередь не пуста — слой держать (cover: и пока ролик
 *  ищется, и между роликами — кадр игры не проглядывает); пуста и ролик кончился — снять (release); пуста, а ролик ещё идёт —
 *  не трогать (keep: снимется по его окончании). */
export function curtainOf(now: string | null, active: boolean): 'cover' | 'release' | 'keep' {
  if (now !== null) return 'cover';
  return active ? 'keep' : 'release';
}

// ---------------------------------------------------------------- пропуск

/** Пропуск: только отпускание Escape (keyup). Нажатие и прочие клавиши — ничего (теряются). */
export const skipKey = (e: { type: string; key: string }): boolean => e.type === 'keyup' && e.key === ESCAPE_KEY;

/** Пропуск синтезом (браузер снял захват / полный экран по Esc, keyup не отдал — pointer-lock.ts lockPoll): засчитать, если
 *  за `windowMs` до него не было пропуска настоящим отпусканием (то же нажатие — один ролик). */
export function synthSkipAllowed(lastSkipAt: number | null, now: number, windowMs: number): boolean {
  return lastSkipAt === null || now - lastSkipAt > windowMs;
}

// ---------------------------------------------------------------- место на странице

export interface Rect { x: number; y: number; w: number; h: number }

/** Классический режим (этап 63, замечание 31): ролик vw×vh без масштаба относительно кадра игры — пиксель ролика = пиксель
 *  кадра SCREEN_W×SCREEN_H (800×600), по центру кадра. `frame` — элемент кадра на странице (CSS-пикс.): страница масштабирует
 *  кадр — ролик масштабируется ровно вместе с ним (по каждой оси — как кадр), не больше. */
export function classicVideoRect(frame: Rect, vw: number, vh: number): Rect {
  const sx = frame.w / SCREEN_W, sy = frame.h / SCREEN_H;
  const w = vw * sx, h = vh * sy;
  return { x: frame.x + (frame.w - w) / 2, y: frame.y + (frame.h - h) / 2, w, h }; // число: половина — по центру
}

/** Веб-режим: ролик vw×vh вписан в область `box` (окно или полный экран) с сохранением пропорций, по центру. */
export function webVideoRect(box: Rect, vw: number, vh: number): Rect {
  if (vw <= 0 || vh <= 0) return { ...box };
  const byW = box.w * vh <= box.h * vw; // упирается в ширину — она точно box.w (без ошибки округления), иначе высота
  const w = byW ? box.w : vw * box.h / vh, h = byW ? vh * box.w / vw : box.h;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }; // число: половина — по центру
}

/** Этап 97: экран ролика урока туториала — 640×480 оригинала (MOVIE_SCREEN) с роликом по центру и полосой субтитров `strip`
 *  (место на экране ролика). Классический режим — экран 1:1 в пикселях кадра 800×600 по центру (ролик — ровно там же, где
 *  classicVideoRect), веб-режим — весь экран ролика вписан в `box` (ролик 352×240 — в своей доле экрана, как у оригинала).
 *  `box` — для классики элемент кадра, для веба — окно. */
export function movieScreenRects(mode: 'classic' | 'web', box: Rect, vw: number, vh: number, strip: Rect): { video: Rect; strip: Rect } {
  const s = mode === 'classic' ? classicVideoRect(box, MOVIE_SCREEN.w, MOVIE_SCREEN.h) : webVideoRect(box, MOVIE_SCREEN.w, MOVIE_SCREEN.h);
  const sx = s.w / MOVIE_SCREEN.w, sy = s.h / MOVIE_SCREEN.h;
  return {
    video: { x: s.x + (MOVIE_SCREEN.w - vw) / 2 * sx, y: s.y + (MOVIE_SCREEN.h - vh) / 2 * sy, w: vw * sx, h: vh * sy }, // число: половина — по центру
    strip: { x: s.x + strip.x * sx, y: s.y + strip.y * sy, w: strip.w * sx, h: strip.h * sy },
  };
}

/** Громкость ролика 0…1: канал 100/256 под мастер-усилением микшера порта (Soundfx, уже с ½ ConvertSW и «без звука»). */
export const movieVolume = (masterGain: number): number => Math.max(0, Math.min(1, masterGain * MOVIE_CHANNEL.volume / MOVIE_CHANNEL.max));

// ---------------------------------------------------------------- сторож

/** Сторож проигрывателя (свой, у оригинала нет — платформа): время ролика не двигалось столько мс реального времени (после
 *  play() или посреди ролика) — ролик пропускается как ошибка, игра идёт. Случай: WebKit Playwright под Linux — ролик без
 *  звука (muted) после перекодирования в той же странице «играет», но время стоит (stages/61-video/out/research.md §6). */
export const VIDEO_WATCH = {
  stallMs: 6000, // число: мс — своё; ролик из хранилища стартует за доли секунды, 6 с — с запасом на слабую машину
  pollMs: 250, // число: мс — как часто сторож смотрит время ролика
} as const;

/** Сторож без DOM: `check(now, t, paused)` — true, если время ролика `t` не менялось `limitMs` (часы не идут, пока
 *  `paused` — страница скрыта: браузер мог остановить ролик сам). */
export class StallWatch {
  private last = Number.NaN;
  private since = 0;
  readonly limitMs: number;
  constructor(limitMs: number = VIDEO_WATCH.stallMs) { this.limitMs = limitMs; }
  check(now: number, t: number, paused = false): boolean {
    if (paused || t !== this.last) { this.last = t; this.since = now; return false; }
    return now - this.since >= this.limitMs;
  }
}

/** Параметр адреса: `?novideo` — без роликов. */
export const NO_VIDEO_PARAM = 'novideo';
export const videosOff = (search: string): boolean => new URLSearchParams(search).has(NO_VIDEO_PARAM);
