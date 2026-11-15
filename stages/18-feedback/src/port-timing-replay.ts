// Этап 18, замечание 1: «что было бы» на тех же вызовах rAF при разных правилах кадра провинции.
// Вход — сырые строки feedback-timing.spec.ts (THEO_WORK/18-feedback/port-timing/<режим>-<N>.json).
// Запуск (Node 25 сам снимает типы):  node stages/18-feedback/src/port-timing-replay.ts [каталог]
// Правила (кадр решается в вызове rAF, показывается в нём же; интервал — по меткам rAF, т. е. по vsync):
//   port      — как сейчас: dt = performance.now() в вызове, acc += dt; acc ≥ F → кадр, acc −= F; acc ≥ F → acc = 0
//   port-ts   — то же, но dt = разность меток rAF (время vsync, а не момента, когда JS дошёл до цикла)
//   nearest   — dt по меткам rAF; кадр, если момент кадра ближе к этому вызову, чем к следующему: acc + dt/2 ≥ F; остаток
//               (может быть < 0) переносится; отставание ≥ F после кадра — сброс, как сейчас
//   original  — буквально cProvince::Do: кадр, если с начала прошлого кадра прошло ≥ F, отсчёт — с этого вызова, остаток
//               не переносится (у оригинала sleep дотягивает до F точно; в браузере ждать можно только до vsync)
import { readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const F = 83333; // число: PROVINCE_FRAME_US (cProvince::Do 0x81da420, 0x14585)
const MAX_DT = 250000; // число: MAX_DT_US port/src/app/main.ts
type Row = number[]; // [ts, t0, t1, frames, acc, mx, my, tickMs, renderMs]
const dir = process.argv[2] ?? join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '18-feedback/port-timing');

type Rule = 'port' | 'port-ts' | 'nearest' | 'original';
function replay(rows: Row[], rule: Rule): number[] { // индексы вызовов с кадром провинции
  const out: number[] = [];
  let acc = 0, lastFrame = 0;
  for (let i = 1; i < rows.length; i++) {
    const us = (k: number, j: number) => Math.round(rows[j][k] * 1000);
    const dt = Math.min(MAX_DT, rule === 'port' ? us(1, i) - us(1, i - 1) : us(0, i) - us(0, i - 1));
    if (rule === 'original') {
      if (us(0, i) - lastFrame >= F) { out.push(i); lastFrame = us(0, i); }
      continue;
    }
    acc += dt;
    const go = rule === 'nearest' ? acc + (dt >> 1) >= F : acc >= F;
    if (!go) continue;
    acc -= F;
    if (acc >= F) acc = 0;
    out.push(i);
  }
  return out;
}

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
const r1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);

console.log('| прогон | правило | кадров/с | интервал, мс: среднее / медиана / мин / макс | по кадрам браузера (гистограмма) | ≠ ближайшего к 83,3 мс числа кадров браузера, % |');
console.log('|---|---|---|---|---|---|');
for (const f of readdirSync(dir).filter(n => n.endsWith('.json')).sort()) {
  const rows = (JSON.parse(readFileSync(join(dir, f), 'utf8')) as Row[]).filter(r => r[3] >= 0);
  const per = q(rows.slice(1).map((r, i) => r[0] - rows[i][0]), 0.5);
  const wall = (rows.at(-1)![0] - rows[0][0]) / 1000;
  for (const rule of ['port', 'port-ts', 'nearest', 'original'] as Rule[]) {
    const idx = replay(rows, rule);
    const iv = idx.slice(1).map((k, j) => rows[k][0] - rows[idx[j]][0]);
    const h: Record<number, number> = {};
    for (const x of iv) { const k = Math.round(x / per); h[k] = (h[k] ?? 0) + 1; }
    const off = iv.filter(x => Math.round(x / per) !== Math.round(F / 1000 / per)).length;
    console.log(`| ${f.replace('.json', '')} | ${rule} | ${r1(idx.length / wall)} | ${r1(iv.reduce((a, b) => a + b, 0) / iv.length)} / ${r1(q(iv, 0.5))} / ${r1(Math.min(...iv))} / ${r1(Math.max(...iv))} | ${Object.entries(h).map(([k, v]) => `${k}:${v}`).join(' ')} | ${r1(100 * off / iv.length)} |`);
  }
}
