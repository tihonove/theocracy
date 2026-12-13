// Этап 61, спайк: сверка своего декодера MP2 с ffmpeg (s16le). Запуск из port/:
//   node ../stages/61-video/src/compare-audio.ts [ролик.mpg …]
// Печатает: отсчётов (наш / ffmpeg), макс. |разница| в единицах int16, доля отсчётов с разницей > 1, SNR, скорость.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { homedir } from 'node:os';
import { PsDemuxer } from '../../../port/src/platform/video/mpeg-ps.ts';
import { Mp2Decoder, toS16 } from '../../../port/src/platform/video/mp2-audio.ts';

const RAW = resolve(homedir(), 'workspace/theocracy/raw/video');

export function compareAudio(file: string) {
  const ref = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a:0', '-f', 's16le', '-'], { maxBuffer: 1 << 30 });
  const r = new Int16Array(ref.buffer, ref.byteOffset, ref.byteLength >> 1);
  const data = readFileSync(file);
  const dm = new PsDemuxer(), dec = new Mp2Decoder();
  let n = 0, maxd = 0, over1 = 0, sig = 0, err = 0, ms = 0, firstPts: number | undefined;
  for (let o = 0; o < data.length; o += 65536)
    for (const pk of dm.push(data.subarray(o, o + 65536))) if (pk.stream === 0xc0) {
      firstPts ??= pk.pts;
      const t0 = performance.now();
      const out = dec.push(pk.data);
      ms += performance.now() - t0;
      for (const c of out) {
        const nch = c.channels.length;
        for (let i = 0; i < c.channels[0].length; i++, n++)
          for (let ch = 0; ch < nch; ch++) {
            const k = n * nch + ch;
            if (k >= r.length) continue;
            const v = toS16(c.channels[ch][i]), d = Math.abs(v - r[k]);
            if (d > maxd) maxd = d;
            if (d > 1) over1++;
            sig += r[k] * r[k]; err += d * d;
          }
      }
    }
  const h = dec.header!;
  return {
    file: basename(file), sampleRate: h.sampleRate, bitrate: h.bitrate, mode: h.mode, frames: dec.frames,
    samples: n, ffmpegSamples: r.length / h.channels, maxDiff: maxd, over1, snrDb: +(10 * Math.log10(sig / (err || 1))).toFixed(1),
    firstPtsSec: firstPts! / 90000, decodeSec: +(ms / 1000).toFixed(2), xRealtime: +((n / h.sampleRate) / (ms / 1000)).toFixed(0),
  };
}

if (import.meta.main) {
  const list = process.argv.slice(2).length ? process.argv.slice(2) : ['intro.mpg'];
  for (const f of list) {
    const p = f.includes('/') ? f : resolve(RAW, f);
    if (!existsSync(p)) { console.log(`нет ${p}`); continue; }
    console.log(JSON.stringify(compareAudio(p)));
  }
}
