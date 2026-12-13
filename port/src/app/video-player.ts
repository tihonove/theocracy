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
//   отмасштабировала страница), ролик — как на экране 640×480 оригинала, растянутом на кадр; веб-режим — на всё окно
//   (position: fixed внутри обёртки кадра: в полном экране обёртка — сам полноэкранный элемент), ролик вписан с пропорциями.
//   Автозапуск: браузер не даёт звука без жеста — ролик идёт без звука, первый жест (щелчок, клавиша) звук включает.
//   Blob URL освобождается по окончании.
import { noVideos, type VideoLibrary } from '../platform/video/library.ts';
import { classicVideoRect, StallWatch, VIDEO_WATCH, webVideoRect, type Rect } from './video-cues.ts';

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
  layer: Rect | null; video: Rect | null; size: { w: number; h: number } | null; outcomes: { name: string; outcome: VideoOutcome; why?: string }[];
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

  constructor(lib: VideoLibrary = noVideos, host: VideoHost) { this.lib = lib; this.host = host; }

  /** Ролик запрошен и ещё не кончился (в том числе пока библиотека ищет файл). */
  get active(): boolean { return this.phase !== 'idle'; }
  /** Слой показан (ролик найден). */
  get showing(): boolean { return this.phase === 'playing'; }

  /** Проиграть ролик. `onShow` — ролик найден и слой показан (музыка CD — стоп). Не бросает. */
  async play(name: string, onShow?: () => void): Promise<VideoOutcome> {
    if (this.active) return 'error'; // один ролик за раз (очередь — у вызывающего)
    this.name = name; this.phase = 'loading'; this.skipPending = false;
    let blob: Blob | undefined;
    try { blob = await this.lib.get(name); } catch { blob = undefined; }
    if (!blob) return this.done(name, 'absent');
    if (this.skipPending) { try { onShow?.(); } catch { /* — */ } return this.done(name, 'skipped'); } // экран открыт, CD стоп, Escape из очереди
    const url = URL.createObjectURL(blob);
    const layer = document.createElement('div'), video = document.createElement('video');
    layer.id = 'video-layer';
    layer.style.cssText = 'background:#000;cursor:none;z-index:1000;overflow:hidden;' +
      (this.host.mode === 'web' ? 'position:fixed;left:0;top:0;width:100%;height:100%;' : 'position:absolute;');
    video.id = 'video';
    video.style.cssText = 'position:absolute;display:block;max-width:none;background:#000;';
    video.playsInline = true; video.preload = 'auto'; video.controls = false; video.disablePictureInPicture = true;
    video.volume = this.vol();
    layer.append(video);
    this.host.parent.append(layer);
    this.layer = layer; this.video = video; this.placed = '';
    this.phase = 'playing';
    this.place();
    const onResize = () => this.place();
    const unmute = () => { if (video.muted) video.muted = false; }; // жест пользователя — звук можно (ролик не пропускается)
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onResize);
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
    window.removeEventListener('resize', onResize);
    document.removeEventListener('fullscreenchange', onResize);
    for (const ev of ['mousedown', 'keydown', 'touchstart']) window.removeEventListener(ev, unmute, { capture: true });
    video.pause();
    video.removeAttribute('src');
    try { video.load(); } catch { /* уже снят */ }
    layer.remove();
    URL.revokeObjectURL(url);
    this.layer = null; this.video = null;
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
    if (!this.video) return;
    const v = this.vol();
    if (Math.abs(this.video.volume - v) > 1e-6) this.video.volume = v; // число: допуск сравнения громкости
    this.place();
  }

  info(): VideoInfo {
    const v = this.video, l = this.layer;
    const r = (e: HTMLElement | null): Rect | null => { if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
    return { name: this.name, phase: this.phase, muted: !!v?.muted, volume: v?.volume ?? 0, layer: r(l), video: r(v),
      size: v && v.videoWidth ? { w: v.videoWidth, h: v.videoHeight } : null, outcomes: [...this.outcomes] };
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
    if (!l || !v) return;
    let box: Rect;
    if (this.host.mode === 'classic') {
      const f = this.host.frameEl;
      box = { x: f.offsetLeft, y: f.offsetTop, w: f.offsetWidth, h: f.offsetHeight };
    } else box = { x: 0, y: 0, w: l.clientWidth, h: l.clientHeight };
    const vw = v.videoWidth, vh = v.videoHeight;
    const inner: Rect = { x: 0, y: 0, w: box.w, h: box.h };
    const r = vw && vh ? (this.host.mode === 'classic' ? classicVideoRect(inner, vw, vh) : webVideoRect(inner, vw, vh)) : { x: 0, y: 0, w: 0, h: 0 };
    const key = `${box.x},${box.y},${box.w},${box.h}|${r.x},${r.y},${r.w},${r.h}`;
    if (key === this.placed) return;
    this.placed = key;
    if (this.host.mode === 'classic') Object.assign(l.style, { left: px(box.x), top: px(box.y), width: px(box.w), height: px(box.h) });
    Object.assign(v.style, { left: px(r.x), top: px(r.y), width: px(r.w), height: px(r.h) });
  }
}
