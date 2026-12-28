// Этап 61: перекодирование ролика MPEG-1 (program stream: MPEG-1 видео + MP2) в WebM (VP8/VP9 + Opus) для <video>.
// Свои разборщик и декодеры → WebCodecs VideoEncoder/AudioEncoder → свой упаковщик WebM. Только браузер (или воркер):
// нужен WebCodecs. Если кодировщиков нет — canTranscode() даёт undefined, ролик пропускается без ошибки.
import { PsDemuxer, type PesPacket } from './mpeg-ps.ts';
import { Mpeg1VideoDecoder, type VideoFrameOut } from './mpeg1-video.ts';
import { Mp2Decoder, type PcmChunk } from './mp2-audio.ts';
import { Resampler } from './resample.ts';
import { opusHead, WebmMuxer, type WebmTracks } from './webm-mux.ts';

export interface TranscodePlan {
  video: { codec: string; webm: 'V_VP8' | 'V_VP9' };
  audio: { codec: 'opus'; sampleRate: number } | undefined; // sampleRate — частота входа кодировщика (44100 или 48000)
}
export interface TranscodeOptions {
  /** Предпочтение видеокодека: vp8 (по умолчанию) или vp9. */
  prefer?: 'vp8' | 'vp9';
  videoBitrate?: number; // бит/с
  bitrateMode?: VideoEncoderBitrateMode;
  audioBitrate?: number;
  keyEverySec?: number;
  /** Сколько кадров/пакетов держать в очереди кодировщика (обратное давление). */
  maxQueue?: number;
  onProgress?: (p: { sec: number; frames: number }) => void;
}
export interface TranscodeResult {
  head: Uint8Array; tail: Uint8Array; durationMs: number;
  width: number; height: number; frames: number; audioSamples: number;
  plan: TranscodePlan; bytes: number;
}

/** Сколько байт пакетов держать, пока не известно начало второго потока (ролик без звука — не ждать вечно). */
const HOLD_BYTES = 1 << 20;

export const DEFAULTS = { videoBitrate: 1_200_000, audioBitrate: 96_000, keyEverySec: 2, maxQueue: 8 };

const VIDEO_CODECS = { vp8: { codec: 'vp8', webm: 'V_VP8' as const }, vp9: { codec: 'vp09.00.10.08', webm: 'V_VP9' as const } };

/** Есть ли в этом окружении всё нужное; план кодеков или undefined (тогда ролики пропускаются). */
export async function canTranscode(width = 608, height = 300, fps = 24, prefer: 'vp8' | 'vp9' = 'vp8'): Promise<TranscodePlan | undefined> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return undefined;
  const order = prefer === 'vp9' ? [VIDEO_CODECS.vp9, VIDEO_CODECS.vp8] : [VIDEO_CODECS.vp8, VIDEO_CODECS.vp9];
  let video: TranscodePlan['video'] | undefined;
  for (const v of order) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec: v.codec, width, height, framerate: fps, bitrate: DEFAULTS.videoBitrate });
      if (r.supported) { video = v; break; }
    } catch { /* нет */ }
  }
  if (!video) return undefined;
  let audio: TranscodePlan['audio'];
  if (typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined')
    for (const sampleRate of [44100, 48000]) {
      try {
        const r = await AudioEncoder.isConfigSupported({ codec: 'opus', sampleRate, numberOfChannels: 2, bitrate: DEFAULTS.audioBitrate });
        if (r.supported) { audio = { codec: 'opus', sampleRate }; break; }
      } catch { /* нет */ }
    }
  return { video, audio };
}

/**
 * Перекодировать поток .mpg (куски байт) в WebM. Кластеры отдаются в onChunk по мере готовности; итог — head и tail:
 * файл = head + все куски onChunk по порядку + tail.
 */
export async function transcodeMpeg(source: AsyncIterable<Uint8Array>, plan: TranscodePlan, onChunk: (c: Uint8Array) => void,
  opts: TranscodeOptions = {}): Promise<TranscodeResult> {
  const o = { ...DEFAULTS, ...opts };
  const dm = new PsDemuxer(), vdec = new Mpeg1VideoDecoder(), adec = new Mp2Decoder();
  let vStartPts: number | undefined, aStartPts: number | undefined;
  let frames = 0, inSamples = 0, outSamples = 0, bytes = 0;
  let venc: VideoEncoder | undefined, aenc: AudioEncoder | undefined;
  let resampler: Resampler | undefined;
  let audioRate = 0, audioChannels = 2;
  let failure: unknown;
  // закодированное до появления упаковщика (нужен OpusHead из первого вывода кодировщика)
  const pending: (['v', Uint8Array, number, boolean] | ['a', Uint8Array, number])[] = [];
  let mux: WebmMuxer | undefined;
  let opusDesc: Uint8Array | undefined, audioMetaSeen = false, videoMetaSeen = false;
  let width = 0, height = 0, fpsNum = 24, fpsDen = 1;
  const hasAudioTrack = () => !!plan.audio && aStartPts !== undefined;

  const emit = (c: Uint8Array) => { bytes += c.length; onChunk(c); };
  const tryMux = (final: boolean) => {
    if (mux) return;
    if (!videoMetaSeen) return;
    if (hasAudioTrack() && !audioMetaSeen && !final) return;
    const tracks: WebmTracks = { video: { codec: plan.video.webm, width, height, frameDurationNs: 1e9 * fpsDen / fpsNum } };
    if (hasAudioTrack() && audioMetaSeen) {
      const head = opusDesc && opusDesc.length >= 19 ? opusDesc : opusHead(audioChannels, 312, audioRate);
      const preSkip = head[10] | (head[11] << 8);
      tracks.audio = { codec: 'A_OPUS', sampleRate: 48000, channels: audioChannels, codecPrivate: head,
        codecDelayNs: Math.round(preSkip / 48000 * 1e9), seekPreRollNs: 80_000_000 };
    }
    mux = new WebmMuxer(tracks, emit);
    for (const p of pending) if (p[0] === 'v') mux.addVideo(p[1], p[2], p[3]); else if (tracks.audio) mux.addAudio(p[1], p[2]);
    pending.length = 0;
  };
  const copy = (c: EncodedVideoChunk | EncodedAudioChunk) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); return b; };
  // общая база времени: раньше начавшийся поток — ноль (видео в роликах начинается на ~83 мс позже звука). Фиксируется
  // до первого кадра: пакеты копятся, пока не известны PTS начала обоих потоков (или не набралось HOLD_BYTES).
  let baseTs = 0;
  const base = () => baseTs;

  const startVideo = (f: VideoFrameOut) => {
    width = f.width; height = f.height;
    const seq = vdec.seq!;
    if (seq.rateNum) { fpsNum = seq.rateNum; fpsDen = seq.rateDen; }
    venc = new VideoEncoder({
      output: (chunk, meta) => {
        if (meta?.decoderConfig) videoMetaSeen = true;
        videoMetaSeen = true;
        const d = copy(chunk);
        tryMux(false);
        if (mux) mux.addVideo(d, chunk.timestamp, chunk.type === 'key'); else pending.push(['v', d, chunk.timestamp, chunk.type === 'key']);
      },
      error: e => { failure = e; },
    });
    venc.configure({ codec: plan.video.codec, width, height, framerate: fpsNum / fpsDen, bitrate: o.videoBitrate, bitrateMode: o.bitrateMode ?? 'variable', latencyMode: 'quality' });
  };
  const startAudio = (c: PcmChunk) => {
    if (!plan.audio) return;
    audioChannels = c.channels.length;
    audioRate = plan.audio.sampleRate;
    if (audioRate !== c.sampleRate) resampler = new Resampler(c.sampleRate, audioRate, audioChannels);
    aenc = new AudioEncoder({
      output: (chunk, meta) => {
        if (meta?.decoderConfig?.description) {
          const d = meta.decoderConfig.description;
          opusDesc = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice() : new Uint8Array(d).slice();
        }
        audioMetaSeen = true;
        const d = copy(chunk);
        tryMux(false);
        if (mux) mux.addAudio(d, chunk.timestamp); else pending.push(['a', d, chunk.timestamp]);
      },
      error: e => { failure = e; },
    });
    aenc.configure({ codec: 'opus', sampleRate: audioRate, numberOfChannels: audioChannels, bitrate: o.audioBitrate });
  };
  const wait = async (enc: VideoEncoder | AudioEncoder) => {
    while (enc.encodeQueueSize > o.maxQueue && !failure) await new Promise(r => enc.addEventListener('dequeue', r, { once: true }));
  };
  const videoFrame = async (f: VideoFrameOut) => {
    if (!venc) startVideo(f);
    const tsUs = Math.round(((vStartPts! - base()) / 90 + f.index * 1000 * fpsDen / fpsNum) * 1000);
    const vf = new VideoFrame(f.data, { format: 'I420', codedWidth: f.width, codedHeight: f.height, timestamp: tsUs, duration: Math.round(1e6 * fpsDen / fpsNum) });
    const key = f.index % Math.max(1, Math.round(o.keyEverySec * fpsNum / fpsDen)) === 0;
    venc!.encode(vf, { keyFrame: key });
    vf.close();
    frames++;
    await wait(venc!);
  };
  const audioChunk = async (c: PcmChunk) => {
    if (!plan.audio) return;
    if (!aenc) startAudio(c);
    inSamples += c.channels[0].length;
    const data = resampler ? resampler.push(c.channels) : c.channels;
    await encodeAudio(data);
  };
  const encodeAudio = async (data: Float32Array[]) => {
    const n = data[0].length;
    if (!n || !aenc) return;
    const planar = new Float32Array(n * data.length);
    data.forEach((ch, i) => planar.set(ch, i * n));
    const tsUs = Math.round(((aStartPts! - base()) / 90) * 1000 + outSamples * 1e6 / audioRate);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: audioRate, numberOfFrames: n, numberOfChannels: data.length, timestamp: tsUs, data: planar });
    aenc.encode(ad);
    ad.close();
    outSamples += n;
    await wait(aenc);
  };

  const process = async (p: PesPacket) => {
    if (p.stream === 0xe0) for (const f of vdec.push(p.data)) await videoFrame(f);
    else if (p.stream === 0xc0) for (const c of adec.push(p.data)) await audioChunk(c);
  };
  let held: PesPacket[] | undefined = [], heldBytes = 0;
  const release = async () => {
    const h = held!;
    held = undefined;
    vStartPts ??= 0;
    baseTs = Math.min(vStartPts, aStartPts ?? Infinity);
    for (const p of h) await process(p);
  };
  for await (const chunk of source) {
    if (failure) break;
    for (const p of dm.push(chunk)) {
      if (p.stream === 0xe0 && vStartPts === undefined && p.pts !== undefined) vStartPts = p.pts;
      if (p.stream === 0xc0 && aStartPts === undefined && p.pts !== undefined) aStartPts = p.pts;
      if (held) {
        held.push(p); heldBytes += p.data.length;
        if ((vStartPts !== undefined && aStartPts !== undefined) || heldBytes > HOLD_BYTES) await release();
      } else await process(p);
    }
    o.onProgress?.({ sec: frames * fpsDen / fpsNum, frames });
  }
  if (held) await release();
  for (const f of vdec.flush()) await videoFrame(f);
  if (resampler) await encodeAudio(resampler.flush());
  if (venc) { await venc.flush(); venc.close(); }
  if (aenc) { await aenc.flush(); aenc.close(); }
  if (failure) throw failure instanceof Error ? failure : new Error(String(failure));
  tryMux(true);
  if (!mux) throw new Error('movie: no video stream');
  const vEndMs = (vStartPts! - base()) / 90 + frames * 1000 * fpsDen / fpsNum;
  const aEndMs = aStartPts !== undefined ? (aStartPts - base()) / 90 + inSamples * 1000 / (adec.header?.sampleRate ?? 44100) : 0;
  const { head, tail, durationMs } = mux.finish(Math.max(vEndMs, aEndMs));
  return { head, tail, durationMs, width, height, frames, audioSamples: inSamples, plan, bytes: bytes + head.length + tail.length };
}

/** Поток байт из Blob/ReadableStream кусками. */
export async function* chunksOf(stream: ReadableStream<Uint8Array>): AsyncIterable<Uint8Array> {
  const r = stream.getReader();
  for (;;) {
    const { done, value } = await r.read();
    if (done) return;
    yield value;
  }
}
