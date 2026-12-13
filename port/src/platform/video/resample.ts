// Этап 61: детерминированный ресэмплер (оконный sinc, окно Блэкмана) — запасной путь, если кодировщик Opus
// в браузере не принимает 44100 Гц и нужно 48000. Потоковый: push(каналы) → каналы; flush() — хвост с нулями.

const TAPS = 16; // нулей sinc с каждой стороны

export class Resampler {
  private hist: Float32Array[];
  private base = 0; // глобальный номер отсчёта hist[0]
  private outN = 0; // сколько отсчётов выдано
  private total = 0; // сколько отсчётов пришло
  private cutoff: number;
  readonly inRate: number; readonly outRate: number;
  constructor(inRate: number, outRate: number, channels: number) {
    this.inRate = inRate; this.outRate = outRate;
    this.hist = Array.from({ length: channels }, () => new Float32Array(0));
    this.cutoff = Math.min(1, outRate / inRate) * 0.97;
  }

  push(input: Float32Array[]): Float32Array[] {
    this.hist = this.hist.map((h, c) => { const r = new Float32Array(h.length + input[c].length); r.set(h); r.set(input[c], h.length); return r; });
    this.total += input[0].length;
    return this.run(false);
  }
  flush(): Float32Array[] { return this.run(true); }

  private run(final: boolean): Float32Array[] {
    const { inRate, outRate, cutoff } = this;
    const lastOut = final ? Math.ceil(this.total * outRate / inRate) : Infinity;
    const res: number[][] = this.hist.map(() => []);
    for (;;) {
      const n = this.outN;
      if (n >= lastOut) break;
      const centerNum = n * inRate; // центр = centerNum / outRate (в отсчётах входа)
      const ci = Math.floor(centerNum / outRate);
      if (!final && ci + TAPS >= this.base + this.hist[0].length) break;
      const frac = (centerNum - ci * outRate) / outRate;
      for (let c = 0; c < this.hist.length; c++) {
        const h = this.hist[c];
        let s = 0;
        for (let k = -TAPS + 1; k <= TAPS; k++) {
          const idx = ci + k - this.base;
          if (idx < 0 || idx >= h.length) continue;
          const x = k - frac; // расстояние от центра
          s += h[idx] * kernel(x, cutoff);
        }
        res[c].push(s);
      }
      this.outN++;
    }
    // отбросить вход, который больше не понадобится
    const keepFrom = Math.floor(this.outN * inRate / outRate) - TAPS;
    const drop = Math.max(0, Math.min(keepFrom - this.base, this.hist[0].length));
    if (drop > 0) { this.hist = this.hist.map(h => h.slice(drop)); this.base += drop; }
    return res.map(r => Float32Array.from(r));
  }
}

function kernel(x: number, fc: number): number {
  if (x <= -TAPS || x >= TAPS) return 0;
  const w = 0.42 + 0.5 * Math.cos(Math.PI * x / TAPS) + 0.08 * Math.cos(2 * Math.PI * x / TAPS);
  const t = Math.PI * fc * x;
  return fc * (x === 0 ? 1 : Math.sin(t) / t) * w;
}
