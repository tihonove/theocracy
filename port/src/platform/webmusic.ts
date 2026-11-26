// Проигрыватель музыки (этап 22): дорожка CD по номеру из источника музыки (music.ts) → <audio>. Платформа: игры не
// знает — получает «играй дорожку N (с повтором)», «стоп», «пауза», «дальше», «громкость 0…255».
// Почему <audio>, а не decodeAudioData: дорожка 4–5 мин в Float32 стерео 44,1 кГц — ≈ 100 МБ кучи на дорожку; элемент
// читает потоково (сервер — Range, blob: — с диска IndexedDB), декодирует Opus/Ogg, FLAC, WAV сам. Громкость — через
// WebAudio (MediaElementSource → Gain), если дан контекст (iOS не даёт менять element.volume), иначе element.volume.
// Автозапуск: до первого жеста play() только запоминает дорожку; unlock() (щелчок/клавиша) создаёт элемент и контекст
// и запускает запомненное с начала (как CD, который «играл» молча — позиция до жеста не считается — stages/22-music/out/assumptions-source.md).
// Нет дорожки в источнике — play ничего не играет, onMissing(дорожка, причина) — игра скажет «музыки нет» (один раз — сама).

import type { MusicSource, MusicTrackRef } from './music.ts';

/** Часть HTMLAudioElement, которой пользуется проигрыватель (в тестах — подделка). */
export interface MediaLike {
  src: string;
  loop: boolean;
  volume: number;
  currentTime: number;
  readonly duration: number;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
  onended: (() => void) | null;
  onerror: (() => void) | null;
}
export interface MusicNode { connect(dst: unknown): unknown }
export interface MusicGain extends MusicNode { readonly gain: { value: number } }
/** Часть AudioContext (можно тот же, что у микшера эффектов, webaudio.ts). */
export interface MusicCtx {
  readonly destination: unknown;
  createMediaElementSource(el: MediaLike): MusicNode;
  createGain(): MusicGain;
  resume(): Promise<void>;
}

/** Интерфейс проигрывателя для логики музыки (структурный; форма — по ioctl CD оригинала, уточняет логика этапа 22). */
export interface MusicPlayer {
  play(track: number, loop: boolean): void;
  stop(): void;
  pause(): void;
  resume(): void;
  /** 0…MUSIC_VOL_MAX. */
  volume(v: number): void;
}

/** Состояние как у CDROMSUBCHNL: играет / пауза / доиграла / стоп / ничего не было / ошибка (нет дорожки, не декодируется). */
export type MusicStatus = 'none' | 'playing' | 'paused' | 'completed' | 'stopped' | 'error';

export interface MusicState {
  status: MusicStatus;
  track: number | null;
  loop: boolean;
  /** Позиция и длина, с (0 — неизвестно). */
  position: number;
  duration: number;
  volume: number;
  unlocked: boolean;
  /** Дорожки, которых не нашлось (play звали, а играть нечего). */
  missing: number[];
  origin: string;
}

export interface WebMusicPlayer extends MusicPlayer {
  /** Первый жест пользователя: создать элемент (и контекст) и запустить запомненное. */
  unlock(): void;
  readonly unlocked: boolean;
  state(): MusicState;
  /** Сменить источник (после загрузки музыки пользователем); играющее останавливается. */
  setSource(s: MusicSource): void;
  /** Открытие дорожки в работе (тесты). */
  settled(): Promise<void>;
}

export interface WebMusicOptions {
  source: MusicSource;
  /** Браузер: () => new Audio(). */
  media(): MediaLike;
  /** Контекст WebAudio для громкости (необязательно; можно общий с микшером эффектов). */
  context?(): MusicCtx;
  /** Громкость 0…MUSIC_VOL_MAX → множитель 0…1 (по умолчанию линейно). */
  gainOf?(v: number): number;
  /** Нет дорожки / не играется. */
  onMissing?(track: number, why: string): void;
  /** Дорожка без повтора доиграла до конца. */
  onEnded?(track: number): void;
}

/** Предел громкости (как Soundfx этапа 21 — 0…255; уточняет логика по CDROMVOLCTRL). */
export const MUSIC_VOL_MAX = 255;

export function webMusicPlayer(o: WebMusicOptions): WebMusicPlayer {
  let source = o.source;
  let el: MediaLike | null = null;
  let gain: MusicGain | null = null;
  let ref: MusicTrackRef | null = null;
  let status: MusicStatus = 'none', track: number | null = null, loop = false, vol = MUSIC_VOL_MAX, gen = 0;
  let unlocked = false;
  const missing = new Set<number>();
  let pending: Promise<unknown> = Promise.resolve();
  const gainOf = o.gainOf ?? (v => v / MUSIC_VOL_MAX);

  const applyVolume = () => {
    const g = gainOf(Math.max(0, Math.min(MUSIC_VOL_MAX, vol)));
    if (gain) gain.gain.value = g; else if (el) el.volume = g;
  };
  const release = () => { ref?.release(); ref = null; };
  const fail = (t: number, why: string) => { status = 'error'; missing.add(t); o.onMissing?.(t, why); };
  const msg = (e: unknown) => e instanceof Error ? e.message : String(e);

  function element(): MediaLike {
    if (el) return el;
    const e = o.media();
    e.onended = () => { if (status === 'playing' && track !== null) { status = 'completed'; o.onEnded?.(track); } };
    e.onerror = () => { if (track !== null && (status === 'playing' || status === 'paused')) { release(); fail(track, `${source.origin}: дорожка не играется`); } };
    if (o.context) {
      const c = o.context();
      gain = c.createGain();
      c.createMediaElementSource(e).connect(gain);
      gain.connect(c.destination);
      void c.resume().catch(() => {});
    }
    el = e;
    applyVolume();
    return e;
  }

  function halt(): void {
    gen++;
    release();
    if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
  }

  /** Открыть дорожку и запустить (после unlock). Пауза до готовности — откроется, но не заиграет. */
  function start(): void {
    const id = ++gen, t = track!;
    const e = element();
    release();
    pending = Promise.all([pending, source.open(t).then(r => {
      if (id !== gen) { r.release(); return; }
      ref = r;
      e.src = r.url;
      e.loop = loop;
      e.currentTime = 0;
      if (status === 'playing') return e.play().catch(err => { if (id === gen) fail(t, msg(err)); });
    }).catch(err => { if (id === gen) fail(t, msg(err)); })]);
  }

  return {
    get unlocked() { return unlocked; },
    unlock() {
      if (unlocked) return;
      unlocked = true;
      element();
      if (track !== null && (status === 'playing' || status === 'paused')) start();
    },
    play(t, lp) {
      halt();
      track = t; loop = lp;
      if (!source.has(t)) { fail(t, source.origin); return; }
      status = 'playing';
      if (unlocked) start();
    },
    stop() { halt(); status = 'stopped'; track = null; },
    pause() {
      if (status !== 'playing') return;
      status = 'paused';
      el?.pause();
    },
    resume() {
      if (status !== 'paused') return;
      status = 'playing';
      if (el && ref) { const id = gen, t = track!; el.play().catch(err => { if (id === gen) fail(t, msg(err)); }); }
    },
    volume(v) { vol = v; applyVolume(); },
    setSource(s) { halt(); source = s; status = 'stopped'; track = null; missing.clear(); },
    state: () => ({
      status, track, loop, volume: vol, unlocked, missing: [...missing].sort((a, b) => a - b), origin: source.origin,
      position: el && ref ? el.currentTime : 0,
      duration: el && ref && Number.isFinite(el.duration) ? el.duration : 0,
    }),
    settled: () => pending.then(() => {}),
  };
}

/** Браузер: проигрыватель на <audio> и (если есть) общем AudioContext. */
export function browserMusicPlayer(source: MusicSource, opts: Omit<WebMusicOptions, 'source' | 'media'> = {}): WebMusicPlayer {
  return webMusicPlayer({ source, media: () => new Audio() as unknown as MediaLike, ...opts });
}
