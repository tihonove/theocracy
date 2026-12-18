// Этап 75, критерий 1 (✅): разбор sound.log эталона (out/run … --soundlog: строка ev=tick на каждый cScreen::BeginRefresh,
// поля f — кадр, day — дата Realm, ms — мс от старта игры). По окнам: кадров/с, суток/с, суток за кадр, мс между сутками.
//   node stages/75-realm-speed/src/oracle-soundlog.ts <sound.log> [окно_мс=500]
import { readFileSync } from 'node:fs';
const [file, winS] = process.argv.slice(2); const WIN = Number(winS ?? 500);
const rows = readFileSync(file, 'utf8').split('\n').filter(l => l.includes('ev=tick')).map(l => {
  const g = (k: string) => Number(new RegExp(`(?:^| )${k}=(-?\\d+)`).exec(l)?.[1] ?? NaN); return { f: g('f'), day: g('day'), ms: g('ms') }; })
  .filter(r => r.day >= 0);
type W = { t0: number; frames: number; days: number; hist: Record<number, number>; gaps: number[] };
const wins: W[] = []; let cur: W | null = null, lastDayMs = NaN;
for (let i = 1; i < rows.length; i++) {
  const r = rows[i], p = rows[i - 1], k = Math.floor(r.ms / WIN);
  if (!cur || cur.t0 !== k * WIN) { cur = { t0: k * WIN, frames: 0, days: 0, hist: {}, gaps: [] }; wins.push(cur); }
  const d = r.day - p.day; cur.frames += r.f - p.f; cur.days += d; cur.hist[d] = (cur.hist[d] ?? 0) + 1;
  if (d > 0) { if (!Number.isNaN(lastDayMs)) cur.gaps.push(r.ms - lastDayMs); lastDayMs = r.ms; }
}
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
for (const w of wins) if (w.days || w.frames) console.log(`${(w.t0 / 1000).toFixed(1)} с: кадров ${Math.round(w.frames * 1000 / WIN)}/с, суток ${(w.days * 1000 / WIN).toFixed(1)}/с, суток за кадр ${JSON.stringify(w.hist)}, мс между сутками мед ${med(w.gaps)} мин ${Math.min(...w.gaps)} макс ${Math.max(...w.gaps)}`);
// Итог «без пауз»: только промежутки между кадрами с сутками короче 300 мс (время не заперто) — суток / их время.
const RUN_GAP = 300; // число: мс — дольше считается паузой (запирание, окно)
let days = 0, ms = 0, frames = 0, prev: { f: number; ms: number } | null = null;
const per: number[] = [];
for (let i = 1; i < rows.length; i++) {
  const d = rows[i].day - rows[i - 1].day;
  if (d <= 0) continue;
  if (prev && rows[i].ms - prev.ms < RUN_GAP) { days += d; ms += rows[i].ms - prev.ms; frames += rows[i].f - prev.f; per.push(d); }
  prev = rows[i];
}
const h: Record<number, number> = {}; for (const d of per) h[d] = (h[d] ?? 0) + 1;
console.log(`без пауз: суток ${days} за ${ms} мс = ${(days * 1000 / ms).toFixed(1)}/с, кадров ${(frames * 1000 / ms).toFixed(0)}/с, суток в кадре с сутками ${JSON.stringify(h)}`);
