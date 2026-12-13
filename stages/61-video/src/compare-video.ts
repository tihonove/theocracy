// Этап 61, спайк: сверка своего декодера MPEG-1 видео с ffmpeg (только скрипт; ffmpeg — не рантайм).
// Запуск из port/: node ../stages/61-video/src/compare-video.ts [ролик.mpg …]  (по умолчанию intro.mpg)
// Печатает: число кадров (наш / ffmpeg), PSNR Y/Cb/Cr средний и минимальный, по типам кадров, макс. отклонение, скорость.
import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readSync, statSync, unlinkSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { homedir } from 'node:os';
import { PsDemuxer } from '../../../port/src/platform/video/mpeg-ps.ts';
import { Mpeg1VideoDecoder, type VideoFrameOut } from '../../../port/src/platform/video/mpeg1-video.ts';

const RAW = resolve(homedir(), 'workspace/theocracy/raw/video');
const WORK = resolve(homedir(), 'workspace/theocracy/work/61-video');
mkdirSync(WORK, { recursive: true });

function psnr(a: Uint8Array, b: Uint8Array, ao: number, bo: number, n: number): [number, number] {
  let se = 0, mx = 0;
  for (let i = 0; i < n; i++) { const d = a[ao + i] - b[bo + i]; se += d * d; if (Math.abs(d) > mx) mx = Math.abs(d); }
  return [se === 0 ? 99 : 10 * Math.log10(255 * 255 * n / se), mx];
}

export function compareFile(file: string) {
  const ref = resolve(WORK, basename(file, '.mpg') + '.yuv');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-map', '0:v:0', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', ref]);
  const fd = openSync(file, 'r');
  const size = statSync(file).size;
  const dm = new PsDemuxer(), dec = new Mpeg1VideoDecoder();
  const frames: VideoFrameOut[] = [];
  let decodeMs = 0;
  const chunk = new Uint8Array(65536);
  const stats = { n: 0, sumY: 0, sumC: 0, minY: 99, minC: 99, minAt: -1, maxDiff: 0, byType: {} as Record<number, { n: number; sum: number }> };
  const rfd = openSync(ref, 'r');
  const rsize = statSync(ref).size;
  let fsz = 0;
  const check = (f: VideoFrameOut) => {
    fsz = f.data.length;
    const rb = new Uint8Array(fsz);
    if (readSync(rfd, rb, 0, fsz, f.index * fsz) < fsz) return;
    const ys = f.width * f.height;
    const [py, my] = psnr(f.data, rb, 0, 0, ys);
    const [pc, mc] = psnr(f.data, rb, ys, ys, fsz - ys);
    stats.n++; stats.sumY += py; stats.sumC += pc;
    if (py < stats.minY) { stats.minY = py; stats.minAt = f.index; }
    stats.minC = Math.min(stats.minC, pc);
    stats.maxDiff = Math.max(stats.maxDiff, my, mc);
    const t = (stats.byType[f.type] ??= { n: 0, sum: 0 }); t.n++; t.sum += py;
  };
  for (let pos = 0; pos < size;) {
    const n = readSync(fd, chunk, 0, chunk.length, pos);
    pos += n;
    for (const p of dm.push(chunk.subarray(0, n))) if (p.stream === 0xe0) {
      const t0 = performance.now();
      const out = dec.push(p.data);
      decodeMs += performance.now() - t0;
      for (const f of out) { check(f); frames.push({ ...f, data: new Uint8Array(0) }); }
    }
  }
  const t0 = performance.now();
  for (const f of dec.flush()) { check(f); frames.push(f); }
  decodeMs += performance.now() - t0;
  closeSync(fd); closeSync(rfd);
  const refFrames = fsz ? rsize / fsz : 0;
  unlinkSync(ref);
  return {
    file: basename(file), seq: dec.seq, frames: frames.length, ffmpegFrames: refFrames, skippedB: dec.skippedB,
    psnrY: +(stats.sumY / stats.n).toFixed(2), psnrC: +(stats.sumC / stats.n).toFixed(2),
    minY: +stats.minY.toFixed(2), minAt: stats.minAt, minC: +stats.minC.toFixed(2), maxDiff: stats.maxDiff,
    byType: Object.fromEntries(Object.entries(stats.byType).map(([k, v]) => ['IPB'[+k - 1], { n: v.n, psnrY: +(v.sum / v.n).toFixed(2) }])),
    decodeSec: +(decodeMs / 1000).toFixed(2), fps: +(frames.length / (decodeMs / 1000)).toFixed(1),
  };
}

if (import.meta.main) {
  const files = process.argv.slice(2);
  const list = files.length ? files : ['intro.mpg'];
  for (const f of list) {
    const p = f.includes('/') ? f : resolve(RAW, f);
    if (!existsSync(p)) { console.log(`нет ${p}`); continue; }
    console.log(JSON.stringify(compareFile(p)));
  }
}
