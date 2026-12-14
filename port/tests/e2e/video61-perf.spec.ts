// Этап 61, спайк (замер, свой конфиг playwright.video61.config.ts): ролик .mpg → свой декодер (воркер) → WebCodecs → свой WebM → <video>: длительность, размер, звук,
// время идёт, перемотка, событие ended. Ролики — с диска (VIDEO_DIR), отдаются маршрутом Playwright; нет — пропуск.
import { expect, test } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const DIR = process.env.VIDEO_DIR ?? resolve(homedir(), 'workspace/theocracy/raw/video');
const CLIP = process.env.VIDEO61_CLIP ?? 'intro';
const file = resolve(DIR, `${CLIP}.mpg`);

test(`ролик ${CLIP}: .mpg → WebM → <video>`, async ({ page, context, browserName }) => {
  test.skip(!existsSync(file), `нет ${file}`);
  await context.route('**/video61/*.mpg', r => r.fulfill({ contentType: 'video/mpeg', body: readFileSync(file) }));
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`/video-spike.html?clip=${CLIP}${process.env.VIDEO61_CODEC ? '&codec=' + process.env.VIDEO61_CODEC : ''}${process.env.VIDEO61_VBR ? '&vbr=' + process.env.VIDEO61_VBR : ''}${process.env.VIDEO61_MODE ? '&mode=' + process.env.VIDEO61_MODE : ''}`);
  await page.waitForFunction(() => ['ready', 'unsupported', 'error'].includes((window as any).__spike.state), null, { timeout: 540_000, polling: 500 });
  const s = await page.evaluate(() => (window as any).__spike);
  console.log(browserName, JSON.stringify({ state: s.state, plan: s.plan, ms: s.ms, bytes: s.bytes, error: s.error?.slice(0, 300), result: s.result }));
  if (browserName !== 'chromium' && s.state === 'unsupported') return; // по критерию: пропуск без ошибки
  expect(s.error).toBeUndefined();
  expect(s.state).toBe('ready');
  if (process.env.VIDEO61_SAVE) { // сохранить WebM для проверки ffmpeg-ом (в work/, не в git)
    const b64 = await page.evaluate(async u => {
      const b = new Uint8Array(await (await fetch(u)).arrayBuffer());
      let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
      return btoa(s);
    }, s.url);
    writeFileSync(process.env.VIDEO61_SAVE, Buffer.from(b64, 'base64'));
  }
  const meta = await page.evaluate(async () => {
    const v = document.getElementById('v') as HTMLVideoElement;
    if (v.readyState < 1) await new Promise(r => v.addEventListener('loadedmetadata', r, { once: true }));
    return { duration: v.duration, w: v.videoWidth, h: v.videoHeight };
  });
  console.log(browserName, 'meta', JSON.stringify(meta));
  expect([meta.w, meta.h]).toEqual([s.result.width, s.result.height]);
  if (CLIP === 'intro') expect([meta.w, meta.h]).toEqual([608, 300]);
  expect(Math.abs(meta.duration - s.result.durationMs / 1000)).toBeLessThan(0.2);
  // играет: время идёт, звук декодируется (Chromium — webkitAudioDecodedByteCount)
  const play = await page.evaluate(async () => {
    const v = document.getElementById('v') as HTMLVideoElement;
    await v.play();
    const t0 = v.currentTime;
    await new Promise(r => setTimeout(r, 1500));
    return { t0, t1: v.currentTime, audioBytes: (v as any).webkitAudioDecodedByteCount, videoBytes: (v as any).webkitVideoDecodedByteCount, paused: v.paused };
  });
  console.log(browserName, 'play', JSON.stringify(play));
  expect(play.t1 - play.t0).toBeGreaterThan(0.5);
  if (browserName === 'chromium') expect(play.audioBytes).toBeGreaterThan(0);
  // перемотка в середину и к концу → ended
  const end = await page.evaluate(async () => {
    const v = document.getElementById('v') as HTMLVideoElement;
    const seek = (t: number) => new Promise<void>(r => { v.addEventListener('seeked', () => r(), { once: true }); v.currentTime = t; });
    await seek(v.duration / 2);
    const mid = v.currentTime;
    const ended = new Promise<string>(r => v.addEventListener('ended', () => r('ended'), { once: true }));
    await seek(Math.max(0, v.duration - 1.5));
    await v.play();
    const res = await Promise.race([ended, new Promise<string>(r => setTimeout(() => r('timeout'), 8000))]);
    // кадр после перемотки: canvas → средняя яркость (не чёрный)
    return { mid, res, cur: v.currentTime, dur: v.duration };
  });
  console.log(browserName, 'end', JSON.stringify(end));
  expect(Math.abs(end.mid - meta.duration / 2)).toBeLessThan(2.5);
  expect(end.res).toBe('ended');
  expect(errors).toEqual([]);
});
