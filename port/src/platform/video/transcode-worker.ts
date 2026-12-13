// Этап 61: воркер перекодирования ролика (страница не висит). Сообщение: { url } или { file: Blob }, плюс опции.
// Ответы: { type: 'plan', plan } | { type: 'unsupported' } | { type: 'chunk', data } | { type: 'progress', sec, frames }
//         | { type: 'done', head, tail, result, ms } | { type: 'error', message }.
import { canTranscode, chunksOf, transcodeMpeg, type TranscodeOptions } from './transcode.ts';

interface Req { url?: string; file?: Blob; prefer?: 'vp8' | 'vp9'; videoBitrate?: number; audioBitrate?: number; bitrateMode?: VideoEncoderBitrateMode }
const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

self.onmessage = async (e: MessageEvent<Req>) => {
  const q = e.data;
  try {
    const plan = await canTranscode(608, 300, 24, q.prefer);
    if (!plan) { post({ type: 'unsupported' }); return; }
    post({ type: 'plan', plan });
    const stream = q.file ? q.file.stream() : (await fetch(q.url!)).body!;
    const t0 = performance.now();
    const opts: TranscodeOptions = { bitrateMode: q.bitrateMode, videoBitrate: q.videoBitrate, audioBitrate: q.audioBitrate, onProgress: p => post({ type: 'progress', ...p }) };
    for (const k of ['videoBitrate', 'audioBitrate', 'bitrateMode'] as const) if (opts[k] === undefined) delete opts[k];
    const result = await transcodeMpeg(chunksOf(stream), plan, c => post({ type: 'chunk', data: c }, [c.buffer]), opts);
    post({ type: 'done', head: result.head, tail: result.tail, result: { ...result, head: undefined, tail: undefined }, ms: performance.now() - t0 });
  } catch (err) {
    post({ type: 'error', message: String(err instanceof Error ? err.stack ?? err.message : err) });
  }
};
