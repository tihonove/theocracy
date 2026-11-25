// Микшер WebAudio (этап 21): каналы серверов звука → голоса WebAudio. Платформа: игры не знает — получает «сервер, канал,
// файл, громкости»; сэмплы читает через шов файлов игры (read) и разбирает переданным декодером (wav — загрузчик этапа 2,
// подставляет приложение). Устройство оригинала (libmvos, stages/21-sound/out/sound-code.md §1) 📖:
//   - микшер 22050 Гц стерео (cSoundCard_Linux); голос — cSoundChannel_SoftwareMix: громкости L, R ≤ 256, новая громкость
//     «сползает» на 1 за выходной отсчёт (+0x3a/+0x3c → +0x3e/+0x40) — здесь линейная рампа длиной |Δ| отсчётов;
//   - сведение cMixer::Do Σ(s·vol)>>8, ConvertSW: clamp16(sum/2)·master>>8 — мастер-усиление master/256 · 1/2;
//   - сэмпл читается лениво при первом Play (cData_Sample::Load) — здесь тоже: первый play файла грузит его, звук стартует,
//     когда сэмпл готов (если канал к тому времени не занят другим).
// Автозапуск: браузер не даёт звуку начаться до жеста пользователя — контекст создаётся в unlock() (первый щелчок/клавиша);
// до этого вызовы микшера только запоминают громкость мастера. «Без звука» — setMuted.

/** Часть AudioContext, которой пользуется микшер (в тестах — подделка). */
export interface AudioCtx {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: unknown;
  createBuffer(channels: number, length: number, rate: number): AudioBuf;
  createBufferSource(): AudioSrc;
  createGain(): AudioGain;
  createChannelSplitter(n: number): AudioNodeLike;
  createChannelMerger(n: number): AudioNodeLike;
  resume(): Promise<void>;
  /** Состояние контекста браузера ('suspended' до жеста, 'running'); у подделки может не быть. */
  readonly state?: string;
}
export interface AudioNodeLike { connect(dst: unknown, out?: number, input?: number): unknown; disconnect(): void }
export interface AudioParamLike { value: number; setValueAtTime(v: number, t: number): unknown; linearRampToValueAtTime(v: number, t: number): unknown; cancelScheduledValues(t: number): unknown }
export interface AudioGain extends AudioNodeLike { readonly gain: AudioParamLike }
export interface AudioBuf { readonly duration: number; getChannelData(ch: number): Float32Array }
export interface AudioSrc extends AudioNodeLike { buffer: AudioBuf | null; loop: boolean; onended: (() => void) | null; start(t?: number): void; stop(t?: number): void }

/** Разобранный сэмпл: частота и данные каналов (−1…1). */
export interface DecodedSample { rate: number; channels: Float32Array[] }

export interface WebAudioOptions {
  /** Создать контекст (браузер: () => new AudioContext({ sampleRate: 22050 })). */
  context(): AudioCtx;
  /** Прочитать файл игры. */
  read(path: string): Promise<Uint8Array>;
  /** Разобрать wav. */
  decode(bytes: Uint8Array): DecodedSample;
}

export const MIX_RATE = 22050; // число: частота микшера оригинала (cSoundCard_Linux, README)
const VOL_MAX = 256; // число: предел громкости канала (cSoundChannel_SoftwareMix::SetVolume)
const MASTER_HALF = 2; // число: ConvertSW — sum/2

interface Voice { src: AudioSrc | null; split: AudioNodeLike; gl: AudioGain; gr: AudioGain; merge: AudioNodeLike; L: number; R: number; want: number }

export interface WebAudioMixer {
  play(srv: number, ch: number, file: string, L: number, R: number, loop: boolean): void;
  volume(srv: number, ch: number, L: number, R: number): void;
  stop(srv: number, ch: number): void;
  master(fx: number): void;
  /** Первый жест пользователя: создать/возобновить контекст (autoplay). */
  unlock(): void;
  /** Без звука (мастер 0) / снова со звуком. */
  setMuted(m: boolean): void;
  readonly unlocked: boolean;
  /** Длина загруженного сэмпла, мкс (null — ещё не загружен). */
  lengthUs(file: string): number | null;
  /** Загрузки сэмплов в работе (тесты). */
  settled(): Promise<void>;
  /** Для проверки страницы (Playwright): состояние контекста ('none' — ещё не создан), мастер Soundfx и усиление, сколько
   *  голосов звучит сейчас и сколько сэмплов запущено всего. */
  stats(): { state: string; fx: number; gain: number; playing: number; started: number };
}

export function webAudioMixer(o: WebAudioOptions): WebAudioMixer {
  let ctx: AudioCtx | null = null;
  let out: AudioGain | null = null;
  let fx = 0, muted = false, gen = 0;
  const voices = new Map<string, Voice>();
  const buffers = new Map<string, AudioBuf>();
  const lengths = new Map<string, number>();
  const loading = new Map<string, Promise<AudioBuf | null>>();
  let pending: Promise<unknown> = Promise.resolve();
  let started = 0;

  const masterGain = () => (muted ? 0 : fx / VOL_MAX / MASTER_HALF);
  const clampVol = (v: number) => Math.max(0, Math.min(VOL_MAX, v)) / VOL_MAX;

  function voice(srv: number, ch: number): Voice | null {
    if (!ctx || !out) return null;
    const key = `${srv}:${ch}`;
    let v = voices.get(key);
    if (!v) {
      const split = ctx.createChannelSplitter(2), merge = ctx.createChannelMerger(2), gl = ctx.createGain(), gr = ctx.createGain(); // число: стерео
      split.connect(gl, 0); split.connect(gr, 1);
      gl.connect(merge, 0, 0); gr.connect(merge, 0, 1);
      merge.connect(out);
      v = { src: null, split, gl, gr, merge, L: 0, R: 0, want: 0 };
      voices.set(key, v);
    }
    return v;
  }

  /** Громкость голоса: сползание на 1 за отсчёт — рампа длиной |Δ| / 22050 с. */
  function setGain(v: Voice, L: number, R: number, now: boolean): void {
    const t = ctx!.currentTime;
    for (const [g, from, to] of [[v.gl, v.L, L], [v.gr, v.R, R]] as const) {
      g.gain.cancelScheduledValues(t);
      if (now) g.gain.setValueAtTime(clampVol(to), t);
      else { g.gain.setValueAtTime(clampVol(from), t); g.gain.linearRampToValueAtTime(clampVol(to), t + Math.abs(Math.min(to, VOL_MAX) - Math.min(from, VOL_MAX)) / MIX_RATE); }
    }
    v.L = L; v.R = R;
  }

  function stopSrc(v: Voice): void {
    if (!v.src) return;
    v.src.onended = null;
    try { v.src.stop(); } catch { /* уже кончился */ }
    v.src.disconnect();
    v.src = null;
  }

  /** Сэмпл → буфер контекста (стерео: моно дублируется в оба канала). */
  function load(file: string): Promise<AudioBuf | null> {
    let p = loading.get(file);
    if (!p) {
      p = o.read(file).then(bytes => {
        const d = o.decode(bytes);
        const n = d.channels[0]?.length ?? 0;
        const b = ctx!.createBuffer(2, Math.max(1, n), d.rate); // число: стерео
        b.getChannelData(0).set(d.channels[0] ?? []);
        b.getChannelData(1).set(d.channels[1] ?? d.channels[0] ?? []);
        buffers.set(file, b);
        lengths.set(file, Math.round((n / d.rate) * 1e6)); // число: мкс в секунде
        return b;
      }).catch(() => null);
      loading.set(file, p);
    }
    return p;
  }

  function start(v: Voice, b: AudioBuf, loop: boolean): void {
    const s = ctx!.createBufferSource();
    s.buffer = b; s.loop = loop;
    s.connect(v.split);
    s.onended = () => { if (v.src === s) { s.disconnect(); v.src = null; } };
    s.start();
    v.src = s;
    started++;
  }

  return {
    get unlocked() { return !!ctx; },
    unlock() {
      if (!ctx) {
        ctx = o.context();
        out = ctx.createGain();
        out.gain.value = masterGain();
        out.connect(ctx.destination);
      }
      void ctx.resume().catch(() => {});
    },
    setMuted(m) { muted = m; if (out) out.gain.value = masterGain(); },
    master(v) { fx = v; if (out) out.gain.value = masterGain(); },
    play(srv, ch, file, L, R, loop) {
      const v = voice(srv, ch);
      if (!v) return;
      stopSrc(v);
      setGain(v, L, R, true);
      const id = ++gen;
      v.want = id;
      const b = buffers.get(file);
      if (b) { start(v, b, loop); return; }
      pending = Promise.all([pending, load(file).then(x => { if (x && v.want === id && !v.src) start(v, x, loop); })]);
    },
    volume(srv, ch, L, R) { const v = voice(srv, ch); if (v) setGain(v, L, R, false); },
    stop(srv, ch) { const v = voice(srv, ch); if (v) { v.want = 0; stopSrc(v); } },
    lengthUs: file => lengths.get(file) ?? null,
    settled: () => pending.then(() => {}),
    stats: () => ({ state: ctx ? ctx.state ?? 'unknown' : 'none', fx, gain: masterGain(), playing: [...voices.values()].filter(v => v.src).length, started }),
  };
}
