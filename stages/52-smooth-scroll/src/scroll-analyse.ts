// Этап 52: разбор строк замера прокрутки (по строке на вызов rAF страницы /play.html) — общий для спека
// port/tests/e2e/scroll52-timing.spec.ts и пересчёта сырых файлов (reanalyse.ts).
/** Строка вызова rAF: ts — метка rAF (мс), work — весь вызов цикла main.ts, tick / ver / render / put — части (мс; остальное —
 *  frameToRgba и сравнение пикселей), cx/cy — камера после вызова, pf — кадров провинции, viewId — вид. */
export type Row = [ts: number, work: number, tick: number, ver: number, render: number, put: number, cx: number, cy: number, pf: number, viewId: number];

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
const r2 = (x: number) => Math.round(x * 100) / 100;
export const stat = (a: number[]) => ({ n: a.length, median: r2(q(a, 0.5)), p95: r2(q(a, 0.95)), max: r2(a.length ? Math.max(...a) : NaN), mean: r2(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)) });
const CLAMP_PX = 200; // число: шаг больше — это ввод камеры (0, 0) в границы вида, а не прокрутка (шаг прокрутки ≤ 49)

export function analyse(rows: Row[]) {
  const iv = rows.slice(1).map((r, i) => r[0] - rows[i][0]);
  const all = rows.slice(1).map((r, i) => ({ x: r[6] - rows[i][6], y: r[7] - rows[i][7], dt: r[0] - rows[i][0] }));
  const steps = all.filter(s => Math.abs(s.x) <= CLAMP_PX && Math.abs(s.y) <= CLAMP_PX);
  const nzI = steps.map((s, i) => (s.x || s.y ? i : -1)).filter(i => i >= 0);
  const a = nzI[0] ?? 0, b = nzI.at(-1) ?? 0;
  const span = steps.slice(a, b + 1), sec = span.reduce((t, s) => t + s.dt, 0) / 1000;
  const hist = new Map<string, number>();
  for (const s of span) hist.set(`${s.x},${s.y}`, (hist.get(`${s.x},${s.y}`) ?? 0) + 1);
  // установившаяся скорость: между первым и последним шагом самого частого ненулевого значения (без разгона и затухания)
  const mode = [...hist].filter(([k]) => k !== '0,0').sort((x, y) => y[1] - x[1])[0]?.[0];
  const mI = span.map((s, i) => (`${s.x},${s.y}` === mode ? i : -1)).filter(i => i >= 0);
  let steady: { x: number; y: number; ms: number } | null = null;
  if (mI.length >= 3) {
    const seg = span.slice(mI[0] + 1, mI.at(-1)! + 1), ms = seg.reduce((t, s) => t + s.dt, 0);
    steady = { x: Math.round(seg.reduce((t, s) => t + s.x, 0) / ms * 1000), y: Math.round(seg.reduce((t, s) => t + s.y, 0) / ms * 1000), ms: r2(ms) };
  }
  let gap = 0, cur = 0; // самый длинный промежуток без движения камеры внутри прокрутки
  for (const s of span) { if (s.x || s.y) { gap = Math.max(gap, cur + s.dt); cur = 0; } else cur += s.dt; }
  const rendered = rows.filter(r => r[4] > 0);
  return {
    rafCalls: rows.length, rafIntervalMs: stat(iv),
    frameMs: stat(rows.map(r => r[1])), // весь вызов цикла main.ts: tick + frameVersion + render + frameToRgba + putImageData
    frameOnRenderMs: stat(rendered.map(r => r[1])),
    tickMs: stat(rows.map(r => r[2])), tickOnRenderMs: stat(rendered.map(r => r[2])),
    frameVersionMs: stat(rows.map(r => r[3])), renderMs: stat(rendered.map(r => r[4])), putImageDataMs: stat(rows.filter(r => r[5] > 0).map(r => r[5])),
    rgbaAndRestMs: stat(rendered.map(r => r[1] - r[2] - r[3] - r[4] - r[5])),
    renders: rendered.length, provFrames: rows.at(-1)![8] - rows[0][8],
    scroll: {
      movingSpanMs: r2(sec * 1000), rafInSpan: span.length, zeroStepRaf: span.filter(s => !s.x && !s.y).length,
      stepHist: Object.fromEntries([...hist].sort((x, y) => y[1] - x[1])),
      speedPxPerSec: sec > 0 ? { x: Math.round(span.reduce((t, s) => t + s.x, 0) / sec), y: Math.round(span.reduce((t, s) => t + s.y, 0) / sec) } : null,
      steadyPxPerSec: steady, maxStillGapMs: r2(gap),
      camStart: [rows[0][6], rows[0][7]], camEnd: [rows.at(-1)![6], rows.at(-1)![7]],
    },
  };
}
