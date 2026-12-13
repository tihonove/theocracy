// Этап 61, спайк: страница перекодирования ролика в воркере и проигрывания в <video> (video-spike.html; только дев).
// Состояние для Playwright — window.__spike.
interface SpikeState { state: string; plan?: unknown; chunks: number; bytes: number; ms?: number; result?: unknown; error?: string; url?: string }
const s: SpikeState = { state: 'idle', chunks: 0, bytes: 0 };
(window as unknown as { __spike: SpikeState }).__spike = s;
const log = document.getElementById('log')!;
const video = document.getElementById('v') as HTMLVideoElement;
const show = () => { log.textContent = JSON.stringify(s, null, 1); };

function run(src: { url?: string; file?: Blob }) {
  const qs = new URLSearchParams(location.search);
  const w = new Worker(new URL('../platform/video/transcode-worker.ts', import.meta.url), { type: 'module' });
  const parts: Uint8Array[] = [];
  Object.assign(s, { state: 'transcoding', chunks: 0, bytes: 0, error: undefined });
  w.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === 'unsupported') { s.state = 'unsupported'; w.terminate(); }
    else if (m.type === 'plan') s.plan = m.plan;
    else if (m.type === 'chunk') { parts.push(m.data); s.chunks++; s.bytes += m.data.length; }
    else if (m.type === 'progress') s.result = { sec: m.sec, frames: m.frames };
    else if (m.type === 'error') { s.state = 'error'; s.error = m.message; w.terminate(); }
    else if (m.type === 'done') {
      const blob = new Blob([m.head, ...parts, m.tail] as BlobPart[], { type: 'video/webm' });
      s.url = URL.createObjectURL(blob);
      s.ms = Math.round(m.ms); s.result = m.result; s.bytes = blob.size; s.state = 'ready';
      video.src = s.url;
      w.terminate();
    }
    show();
  };
  w.postMessage({ ...src, prefer: qs.get('codec') === 'vp9' ? 'vp9' : 'vp8', videoBitrate: qs.has('vbr') ? Number(qs.get('vbr')) : undefined,
    bitrateMode: (qs.get('mode') as VideoEncoderBitrateMode | null) ?? undefined });
}

const clip = new URLSearchParams(location.search).get('clip');
if (clip) run({ url: `/video61/${clip}.mpg` });
(document.getElementById('file') as HTMLInputElement).onchange = e => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (f) run({ file: f });
};
show();
