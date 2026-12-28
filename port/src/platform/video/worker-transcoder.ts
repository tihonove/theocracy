// Только браузер (этап 61): перекодировщик очереди (шов Transcoder, ./queue.ts) — один ролик в отдельном воркере
// (./transcode-worker.ts: свой декодер MPEG-1/MP2 → WebCodecs → свой WebM). Воркер на ролик: по окончании или отмене
// завершается (память декодера отдаётся сразу). Кластеры WebM приходят по мере готовности, итог — один Blob.
// Покрывается Playwright (tests/e2e/build-user-video61.spec.ts, video61-import-perf.spec.ts).

import { canTranscode } from './transcode.ts';
import { TransientError, type Transcoder } from './queue.ts';

interface Msg {
  type: 'plan' | 'unsupported' | 'chunk' | 'progress' | 'done' | 'error';
  plan?: { video: { codec: string } };
  data?: Uint8Array;
  sec?: number;
  head?: Uint8Array;
  tail?: Uint8Array;
  result?: { durationMs: number; width: number; height: number };
  message?: string;
}

/** Умеет ли браузер кодировать (WebCodecs VP8/VP9) — проверка на странице, без воркера. */
export async function browserCanTranscode(): Promise<boolean> {
  try { return !!await canTranscode(); } catch { return false; }
}

export function workerTranscoder(): Transcoder {
  return job => new Promise((ok, fail) => {
    const w = new Worker(new URL('./transcode-worker.ts', import.meta.url), { type: 'module' });
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let codec = '';
    const end = () => { w.terminate(); job.signal.removeEventListener('abort', onAbort); };
    const onAbort = () => { end(); fail(new Error('aborted')); };
    if (job.signal.aborted) { onAbort(); return; }
    job.signal.addEventListener('abort', onAbort);
    w.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data;
      switch (m.type) {
        case 'plan': codec = m.plan?.video.codec ?? ''; break;
        case 'chunk': chunks.push(m.data as Uint8Array<ArrayBuffer>); break;
        case 'progress': if (job.seconds && m.sec !== undefined) job.onProgress(m.sec / job.seconds); break;
        case 'done': {
          end();
          const r = m.result!;
          ok({ webm: new Blob([m.head as Uint8Array<ArrayBuffer>, ...chunks, m.tail as Uint8Array<ArrayBuffer>], { type: 'video/webm' }),
            durationMs: r.durationMs, width: r.width, height: r.height, codec });
          break;
        }
        case 'unsupported': end(); fail(new TransientError('this browser cannot encode video')); break;
        case 'error': end(); fail(new Error(String(m.message ?? 'worker error').split('\n')[0])); break;
      }
    };
    // ошибка самого воркера (скрипт не загрузился, страница уходит) — не беда ролика: он подождёт следующего раза
    w.onerror = e => { e.preventDefault(); end(); fail(new TransientError(e.message || 'the worker did not start')); };
    w.postMessage({ file: job.source });
  });
}
