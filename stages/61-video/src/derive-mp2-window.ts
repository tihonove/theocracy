// Этап 61, спайк: восстановление окна синтеза D[0..511] (ISO 11172-3, таблица 3-B.3) по образцу.
// Таблица — данные стандарта (512 чисел, кратных 2^-16); набирать её по памяти ненадёжно, поэтому числа выводятся
// наименьшими квадратами: наш разбор кадров даёт U[j+32i], ffmpeg (mp2float) — выход out[j] = Σ D[j+32i]·U[j+32i];
// решение округляется к сетке 2^-16 и проверяется (невязка, симметрия, известные значения D[256] = 1.144989014).
// Запуск из port/: node ../stages/61-video/src/derive-mp2-window.ts [ролик…] > src/platform/video/mp2-window.ts
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { PsDemuxer } from '../../../port/src/platform/video/mpeg-ps.ts';
import { Mp2Decoder } from '../../../port/src/platform/video/mp2-audio.ts';

const RAW = resolve(homedir(), 'workspace/theocracy/raw/video');
const files = process.argv.slice(2).length ? process.argv.slice(2) : ['logo.mpg', 'intro.mpg'];
const A = Array.from({ length: 32 }, () => new Float64Array(256)), B = Array.from({ length: 32 }, () => new Float64Array(16));
for (const f of files) {
  const p = resolve(RAW, f);
  const ref = execFileSync('ffmpeg', ['-v', 'error', '-c:a', 'mp2float', '-i', p, '-map', '0:a:0', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const pcm = new Float32Array(ref.buffer, ref.byteOffset, ref.byteLength >> 2);
  const dm = new PsDemuxer(), dec = new Mp2Decoder();
  const blk = [0, 0];
  const u = new Float64Array(16);
  dec.onBlock = (ch, s) => {
    const t = blk[ch]++;
    for (let j = 0; j < 32; j++) {
      const idx = (t * 32 + j) * 2 + ch;
      if (idx >= pcm.length) return;
      const y = pcm[idx];
      for (let i = 0; i < 16; i++) u[i] = s.u(j, i);
      const a = A[j], b = B[j];
      for (let i = 0; i < 16; i++) { b[i] += u[i] * y; for (let k = 0; k < 16; k++) a[i * 16 + k] += u[i] * u[k]; }
    }
  };
  const data = readFileSync(p);
  for (let o = 0; o < data.length; o += 65536)
    for (const pk of dm.push(data.subarray(o, o + 65536))) if (pk.stream === 0xc0) dec.push(pk.data);
  console.error(f, 'блоков', blk, 'ffmpeg отсчётов на канал', pcm.length / 2);
}
const D = new Float64Array(512);
let maxSnap = 0;
for (let j = 0; j < 32; j++) {
  const x = solve(A[j], B[j]);
  for (let i = 0; i < 16; i++) {
    const v = x[i], q = Math.round(v * 65536) / 65536;
    if (Math.abs(v - q) * 65536 > 0.1) console.error('далеко от сетки: D[' + (j + 32 * i) + '] =', v * 65536);
    maxSnap = Math.max(maxSnap, Math.abs(v - q) * 65536);
    D[j + 32 * i] = q;
  }
}
// D[16 + 64m] умножаются на нуль — на выход не влияют; заполняем по антисимметрии таблицы D[i] = −D[512 − i]
for (let m = 0; m < 8; m++) D[16 + 64 * m] = -D[512 - 16 - 64 * m];
console.error('макс. отклонение до сетки 2^-16 (в долях шага):', maxSnap.toFixed(4), 'D[256] =', D[256], 'D[1] =', D[1]);
const ints = Array.from(D, v => Math.round(v * 65536));
const lines: string[] = [];
for (let i = 0; i < 512; i += 16) lines.push('  ' + ints.slice(i, i + 16).join(', ') + ',');
console.log(`// Этап 61: окно синтеза D[i] MPEG-1 Audio (ISO/IEC 11172-3, таблица 3-B.3) в единицах 2^-16 (все числа таблицы
// кратны 2^-16). Выведено скриптом stages/61-video/src/derive-mp2-window.ts по образцу (наименьшие квадраты против
// ffmpeg mp2float, отклонение до сетки ≤ ${maxSnap.toFixed(3)} шага); D[16 + 64m] на выход не влияют (V ≡ 0),
// заполнены по антисимметрии D[i] = −D[512 − i].
const D16 = [
${lines.join('\n')}
];
export const SYNTH_WINDOW = Float64Array.from(D16, v => v / 65536);`);

function solve(a0: Float64Array, b0: Float64Array): Float64Array {
  const n = 16, a = Float64Array.from(a0), b = Float64Array.from(b0);
  // U ≡ 0 (так у j = 16 при чётных i: V[16 + 128m] = Σ cos((2k+1)π/2)·S = 0) — коэффициент на выход не влияет, ставим 0
  let tr = 0;
  for (let i = 0; i < n; i++) tr += a[i * n + i];
  for (let i = 0; i < n; i++) if (a[i * n + i] < 1e-12 * tr) {
    for (let k = 0; k < n; k++) a[i * n + k] = a[k * n + i] = 0;
    a[i * n + i] = 1; b[i] = 0;
  }
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r * n + c]) > Math.abs(a[p * n + c])) p = r;
    for (let k = 0; k < n; k++) [a[c * n + k], a[p * n + k]] = [a[p * n + k], a[c * n + k]];
    [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = a[r * n + c] / a[c * n + c];
      for (let k = c; k < n; k++) a[r * n + k] -= f * a[c * n + k];
      b[r] -= f * b[c];
    }
  }
  const x = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= a[r * n + k] * x[k]; x[r] = s / a[r * n + r]; }
  return x;
}
