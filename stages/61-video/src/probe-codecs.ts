// Спайк этапа 61: какие кодировщики WebCodecs и типы <video>/MediaRecorder есть в браузерах Playwright.
// Запуск из port/: node ../stages/61-video/src/probe-codecs.ts  → таблица JSON в stdout.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { BrowserType } from '@playwright/test';
// пакеты — из port/node_modules (этап держит скрипты у себя, зависимости — у порта)
const req = createRequire(resolve(import.meta.dirname, '../../../port/package.json'));
const { chromium, firefox, webkit } = req('@playwright/test') as typeof import('@playwright/test');

const probe = async () => {
  const W = 608, H = 300, fps = 24;
  const out: Record<string, unknown> = { secure: isSecureContext };
  out.VideoEncoder = typeof VideoEncoder !== 'undefined';
  out.AudioEncoder = typeof AudioEncoder !== 'undefined';
  out.VideoDecoder = typeof VideoDecoder !== 'undefined';
  out.MediaRecorder = typeof MediaRecorder !== 'undefined';
  const v: Record<string, unknown> = {};
  for (const codec of ['vp8', 'vp09.00.10.08', 'av01.0.04M.08', 'avc1.42001f', 'avc1.4d401f']) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width: W, height: H, framerate: fps, bitrate: 1_200_000 });
      v[codec] = r.supported;
    } catch (e) { v[codec] = 'err: ' + String(e); }
  }
  out.video = v;
  const a: Record<string, unknown> = {};
  for (const codec of ['opus', 'mp4a.40.2', 'vorbis', 'flac'])
    for (const sampleRate of [44100, 48000]) {
      try {
        const r = await AudioEncoder.isConfigSupported({ codec, sampleRate, numberOfChannels: 2, bitrate: 128_000 });
        a[`${codec}@${sampleRate}`] = r.supported;
      } catch (e) { a[`${codec}@${sampleRate}`] = 'err: ' + String(e).slice(0, 60); }
    }
  out.audio = a;
  const el = document.createElement('video');
  const c: Record<string, string> = {};
  for (const t of ['video/webm; codecs="vp8, opus"', 'video/webm; codecs="vp9, opus"', 'video/webm; codecs="vp8, vorbis"',
    'video/webm; codecs="av01.0.04M.08, opus"', 'video/mp4; codecs="avc1.42001f, mp4a.40.2"', 'video/mp4; codecs="avc1.42001f, opus"',
    'video/mpeg', 'video/mp2p'])
    c[t] = el.canPlayType(t);
  out.canPlay = c;
  if (typeof MediaRecorder !== 'undefined') {
    const m: Record<string, boolean> = {};
    for (const t of ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4'])
      m[t] = MediaRecorder.isTypeSupported(t);
    out.recorder = m;
  }
  out.ua = navigator.userAgent;
  // WebCodecs в воркере
  out.worker = await new Promise(res => {
    const src = `postMessage({ve: typeof VideoEncoder !== 'undefined', ae: typeof AudioEncoder !== 'undefined', vf: typeof VideoFrame !== 'undefined', ad: typeof AudioData !== 'undefined'})`;
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = e => res(e.data); w.onerror = e => res('err ' + e.message);
    setTimeout(() => res('timeout'), 5000);
  });
  return out;
};

const all: Record<string, unknown> = {};
for (const [name, bt] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]] as [string, BrowserType][]) {
  const b = await bt.launch();
  try {
    const page = await b.newPage();
    await page.route('http://localhost:5192/**', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>p</title>' }));
    await page.goto('http://localhost:5192/probe.html');
    all[name] = await page.evaluate(`(${probe.toString()})()`);
  } catch (e) { all[name] = 'error: ' + String(e); }
  await b.close();
}
console.log(JSON.stringify(all, null, 1));
