// Этап 61: проигрыватель роликов — элемент <video> поверх кадра игры (слово человека: средствами браузера, не рисованием в
// canvas). Только браузер (DOM); логика без DOM — video-cues.ts (место ролика, пропуск, громкость), связка со страницей —
// main.ts, лаборатория — video-lab.ts. Ролики даёт шов platform/video/library.ts (VideoLibrary.get → WebM или undefined).
//
//   play(имя) → 'ended' | 'skipped' | 'absent' | 'error':
//     absent — ролика нет (get → undefined или бросил): сразу, слой не показывается (оригинал пропускает молча ✅);
//     error  — <video> не смог (error, отказ play() не из-за автозапуска) или сторож: время ролика не двигалось
//              VIDEO_WATCH.stallMs (video-cues.ts StallWatch) — слой снят, игра идёт; причина — в outcomes[].why;
//     skipped — skip() (отпускание Escape, main.ts); ended — доиграл.
//   Слой: чёрный, курсора нет (cursor: none); классический режим — ровно на элемент кадра (canvas 800×600, как его
//   отмасштабировала страница), ролик — 1:1 в пикселях кадра 800×600 по центру (этап 63; масштаб — только тот, что у самого
//   кадра на странице); веб-режим — на всё окно
//   (position: fixed внутри обёртки кадра: в полном экране обёртка — сам полноэкранный элемент), ролик вписан с пропорциями.
//   Автозапуск: браузер не даёт звука без жеста — ролик идёт без звука, первый жест (щелчок, клавиша) звук включает.
//   Blob URL освобождается по окончании.
//   Этап 62 (замечание 29): чёрный слой живёт отдельно от ролика — «занавес». play() кладёт его (если ещё нет) и по окончании
//   снимает только <video>, слой остаётся; снимает его release(). Страница (video-page.ts) держит занавес, пока очередь роликов
//   не пуста (cover() — и пока следующий ролик ищется), и снимает после последнего: между роликами подряд кадра игры не видно.
//   Этап 97: ролик урока туториала — с субтитрами (play(…, subs)): <canvas> полосы (0, 420, 640, 60) экрана ролика 640×480 над
//   <video>; текст — по currentTime ролика, полоса перерисовывается при смене текста (кадр страницы). Место — movieScreenRects:
//   классика — экран ролика 1:1 в пикселях кадра по центру, веб — весь экран ролика вписан в окно.
import { noVideos, type VideoLibrary } from '../platform/video/library.ts';
import { classicVideoRect, movieScreenRects, StallWatch, VIDEO_WATCH, webVideoRect, type Rect } from './video-cues.ts';
import { frameToRgba } from '../view/frame.ts';
import { SUBTITLE_RECT, type SubtitleStrip } from '../view/tutorial/subtitles.ts';

export type VideoOutcome = 'ended' | 'skipped' | 'absent' | 'error';

export interface VideoHost {
  /** Куда класть слой: обёртка кадра (#game) — она уходит в полный экран. */
  parent: HTMLElement;
  /** classic — слой на элемент кадра; web — на всё окно. */
  mode: 'classic' | 'web';
  /** Элемент кадра игры (canvas #screen): классический слой ложится ровно на него. */
  frameEl: HTMLElement;
  /** Громкость ролика 0…1 (movieVolume от мастера микшера страницы); читается при старте и каждый кадр. */
  volume(): number;
}

/** Состояние для тестов (window.__theo.video). */
export interface VideoInfo {
  name: string | null; phase: 'idle' | 'loading' | 'playing'; muted: boolean; volume: number;
  layer: Rect | null; video: Rect | null; covered: boolean; size: { w: number; h: number } | null; outcomes: { name: string; outcome: VideoOutcome; why?: string }[];
  /** Этап 97: субтитры урока — текст на экране и место полосы (нет — null). */
  subtitle?: string | null; subtitles?: Rect | null;
}

const px = (v: number) => `${Math.round(v * 100) / 100}px`; // число: сотые доли пикселя

export class VideoPlayer {
  private readonly lib: VideoLibrary;
  private readonly host: VideoHost;
  private layer: HTMLDivElement | null = null;
  private video: HTMLVideoElement | null = null;
  private finish: ((o: VideoOutcome) => void) | null = null;
  private name: string | null = null;
  private phase: VideoInfo['phase'] = 'idle';
  private readonly outcomes: VideoInfo['outcomes'] = [];
  private placed = '';
  /** Отпускание Escape, пока ролик ищется: у оригинала оно лежит в очереди событий и цикл ролика читает его первым. */
  private skipPending = false;
  /** Этап 97: субтитры текущего ролика и их полоса на странице. */
  private subs: SubtitleStrip | null = null;
  private subsEl: HTMLCanvasElement | null = null;

  constructor(lib: VideoLibrary = noVideos, host: VideoHost) { this.lib = lib; this.host = host; }

  /** Ролик запрошен и ещё не кончился (в том числе пока библиотека ищет файл). */
  get active(): boolean { return this.phase !== 'idle'; }
  /** Слой показан (ролик найден). */
  get showing(): boolean { return this.phase === 'playing'; }
  /** Чёрный слой (занавес) на странице — с роликом или между роликами. */
  get covered(): boolean { return this.layer !== null; }

  /** Занавес: чёрный слой поверх кадра без ролика (ролик ищется, между роликами очереди). Уже есть — ничего. */
  cover(): void {
    if (this.layer) return;
    const layer = document.createElement('div');
    layer.id = 'video-layer';
    layer.style.cssText = 'background:#000;cursor:none;z-index:1000;overflow:hidden;' +
      (this.host.mode === 'web' ? 'position:fixed;left:0;top:0;width:100%;height:100%;' : 'position:absolute;');
    this.host.parent.append(layer);
    this.layer = layer; this.placed = '';
    window.addEventListener('resize', this.onResize);
    document.addEventListener('fullscreenchange', this.onResize);
    this.place();
  }

  /** Снять занавес (после последнего ролика очереди). Ролик идёт — не снимается. */
  release(): void {
    if (!this.layer || this.video) return;
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('fullscreenchange', this.onResize);
    this.layer.remove();
    this.layer = null; this.placed = '';
  }

  private readonly onResize = (): void => this.place();

  /** Проиграть ролик. `onShow` — ролик найден и слой показан (музыка CD — стоп). Не бросает. */
  async play(name: string, onShow?: () => void, subs: SubtitleStrip | null = null): Promise<VideoOutcome> {
    if (this.active) return 'error'; // один ролик за раз (очередь — у вызывающего)
    this.name = name; this.phase = 'loading'; this.skipPending = false;
    let blob: Blob | undefined;
    try { blob = await this.lib.get(name); } catch { blob = undefined; }
    if (!blob) return this.done(name, 'absent');
    if (this.skipPending) { try { onShow?.(); } catch { /* — */ } return this.done(name, 'skipped'); } // экран открыт, CD стоп, Escape из очереди
    const url = URL.createObjectURL(blob);
    this.cover(); // занавес — до ролика: пока <video> не показал первый кадр, под ним чёрное, не игра
    const layer = this.layer!, video = document.createElement('video');
    video.id = 'video';
    video.style.cssText = 'position:absolute;display:block;max-width:none;background:#000;';
    video.playsInline = true; video.preload = 'auto'; video.controls = false; video.disablePictureInPicture = true;
    video.volume = this.vol();
    layer.append(video);
    if (subs) { // этап 97: полоса субтитров — свой canvas в пикселях экрана ролика
      const c = document.createElement('canvas');
      c.id = 'video-subtitles';
      c.width = SUBTITLE_RECT.w; c.height = SUBTITLE_RECT.h;
      c.style.cssText = 'position:absolute;display:block;image-rendering:pixelated;pointer-events:none;';
      layer.append(c);
      this.subs = subs; this.subsEl = c;
      this.paintSubs();
    }
    this.video = video; this.placed = '';
    this.phase = 'playing';
    this.place();
    const unmute = () => { if (video.muted) video.muted = false; }; // жест пользователя — звук можно (ролик не пропускается)
    for (const ev of ['mousedown', 'keydown', 'touchstart']) window.addEventListener(ev, unmute, { capture: true });
    try { onShow?.(); } catch { /* сбой вызывающего не должен оставить слой */ }
    let why: string | undefined;
    let watchTimer: ReturnType<typeof setInterval> | undefined;
    const outcome = await new Promise<VideoOutcome>(resolve => {
      this.finish = resolve;
      video.addEventListener('loadedmetadata', () => this.place());
      video.addEventListener('ended', () => resolve('ended'));
      video.addEventListener('error', () => { why ??= `error ${video.error?.code ?? ''}`.trim(); resolve('error'); });
      // сторож: время не идёт (ролик «играет», но стоит; застрял посреди) — пропуск как ошибка, игра не виснет
      const watch = new StallWatch();
      watchTimer = setInterval(() => {
        if (watch.check(performance.now(), video.currentTime, document.hidden || video.ended)) { why ??= 'stalled'; resolve('error'); }
      }, VIDEO_WATCH.pollMs);
      video.src = url;
      const start = () => video.play();
      start().catch((e: unknown) => {
        if ((e as { name?: string } | null)?.name !== 'NotAllowedError') { if (!video.error) { why ??= `play: ${String((e as { name?: string } | null)?.name ?? e)}`; resolve('error'); } return; } // error — придёт событием
        video.muted = true; // автозапуск со звуком запрещён — без звука до первого жеста
        start().catch(() => { why ??= 'play muted'; resolve('error'); });
      });
    });
    this.finish = null;
    clearInterval(watchTimer);
    for (const ev of ['mousedown', 'keydown', 'touchstart']) window.removeEventListener(ev, unmute, { capture: true });
    video.pause();
    video.removeAttribute('src');
    try { video.load(); } catch { /* уже снят */ }
    video.remove(); // занавес остаётся: снимает его release() (страница — после последнего ролика очереди)
    this.subsEl?.remove(); this.subs = null; this.subsEl = null;
    URL.revokeObjectURL(url);
    this.video = null; this.placed = '';
    return this.done(name, outcome, outcome === 'error' ? why : undefined);
  }

  /** Пропустить ролик (отпускание Escape). true — пропущен (или будет, как только найдётся: ещё ищется); нет ролика — false. */
  skip(): boolean {
    if (this.phase === 'loading') { this.skipPending = true; return true; }
    if (!this.showing || !this.finish) return false;
    this.finish('skipped');
    return true;
  }

  /** Кадр страницы: громкость (ползунок Soundfx мог сдвинуться) и место (размер кадра мог смениться без resize). */
  frame(): void {
    this.paintSubs();
    if (this.video) {
      const v = this.vol();
      if (Math.abs(this.video.volume - v) > 1e-6) this.video.volume = v; // число: допуск сравнения громкости
    }
    this.place();
  }

  info(): VideoInfo {
    const v = this.video, l = this.layer;
    const r = (e: HTMLElement | null): Rect | null => { if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
    return { name: this.name, phase: this.phase, muted: !!v?.muted, volume: v?.volume ?? 0, layer: r(l), video: r(v), covered: l !== null,
      size: v && v.videoWidth ? { w: v.videoWidth, h: v.videoHeight } : null, outcomes: [...this.outcomes], subtitle: this.subtitle(), subtitles: r(this.subsEl) };
  }

  /** Этап 97: текст субтитров на экране (тесты: window.__theo.video); нет субтитров — null. */
  subtitle(): string | null { return this.subs?.text ?? null; }

  /** Этап 97: полоса субтитров по времени ролика — перерисовать, если сменился текст. */
  private paintSubs(): void {
    const s = this.subs, c = this.subsEl;
    if (!s || !c || !s.at(this.video ? this.video.currentTime : 0)) return;
    const ctx = c.getContext('2d');
    ctx?.putImageData(new ImageData(frameToRgba(s.frame, new Uint8ClampedArray(new ArrayBuffer(s.frame.width * s.frame.height * 4))) as Uint8ClampedArray<ArrayBuffer>, s.frame.width, s.frame.height), 0, 0); // число: 4 байта RGBA
  }

  /** Текущее время ролика (с), нет — −1. */
  currentTime(): number { return this.video ? this.video.currentTime : -1; }

  private vol(): number { const v = this.host.volume(); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0; }

  private done(name: string, o: VideoOutcome, why?: string): VideoOutcome {
    this.outcomes.push(why === undefined ? { name, outcome: o } : { name, outcome: o, why });
    this.phase = 'idle'; this.name = null;
    return o;
  }

  /** Слой и ролик по месту. */
  private place(): void {
    const l = this.layer, v = this.video;
    if (!l) return;
    let box: Rect;
    if (this.host.mode === 'classic') {
      const f = this.host.frameEl;
      box = { x: f.offsetLeft, y: f.offsetTop, w: f.offsetWidth, h: f.offsetHeight };
    } else box = { x: 0, y: 0, w: l.clientWidth, h: l.clientHeight };
    const vw = v?.videoWidth ?? 0, vh = v?.videoHeight ?? 0;
    const inner: Rect = { x: 0, y: 0, w: box.w, h: box.h };
    const m = this.subs && vw && vh ? movieScreenRects(this.host.mode, inner, vw, vh, SUBTITLE_RECT) : null; // этап 97: экран ролика урока
    const r = m ? m.video : vw && vh ? (this.host.mode === 'classic' ? classicVideoRect(inner, vw, vh) : webVideoRect(inner, vw, vh)) : { x: 0, y: 0, w: 0, h: 0 };
    const key = `${box.x},${box.y},${box.w},${box.h}|${r.x},${r.y},${r.w},${r.h}|${m ? 1 : 0}`;
    if (key === this.placed) return;
    this.placed = key;
    if (this.host.mode === 'classic') Object.assign(l.style, { left: px(box.x), top: px(box.y), width: px(box.w), height: px(box.h) });
    if (v) Object.assign(v.style, { left: px(r.x), top: px(r.y), width: px(r.w), height: px(r.h) });
    if (m && this.subsEl) Object.assign(this.subsEl.style, { left: px(m.strip.x), top: px(m.strip.y), width: px(m.strip.w), height: px(m.strip.h) });
  }
}
