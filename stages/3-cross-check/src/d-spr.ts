// Этап 3, часть D: спрайт заклинания формата SPR\0 на кадре эталона — попиксельно против загрузчика этапа 2.
//
//   node src/d-spr.ts <ресурс.sp0> <кадр.png>[,<кадр.png>…] [--bg ФОН.png] [--box x0,y0,x1,y1] [--min 0.9] [--diff ПРЕФИКС]
//
// Декод — parseSprite / parseMhwanh этапа 2 (stages/2-resources/out/loaders). Всё остальное — своё, в целых RGB565
// (кадр эталона — RGB565, PNG хранит ⌊v·255/31⌋ / ⌊v·255/63⌋, обращается без потерь).
// Палитры: одноимённый .raw (formats.md этапа 2) и палитра экрана 8/pointer.raw; цвет палитры → RGB565 отсечением (r>>3, g>>2, b>>3).
// Режимы смешения (блиттеры libmvos, псевдокод этапа 1 `cGD_LFB16.c`):
//   copy — пиксель спрайта как есть (LFB16_PutBitmap8C1_AMask);
//   add  — насыщающее сложение по каналам с фоном (LFB16_PutBitmap8C1_Add): min(31, b+s), min(63, …), min(31, …).
// Для add нужен фон: кадр того же места без эффекта (--bg). Сравниваются только пиксели, где фон «устойчив»: в --bg и во
// всех кадрах из --stable (через запятую) он одинаков (иначе там двигался юнит). Поиск места — в окне --box.
// Печатает лучшее место по каждому кадру спрайта; PASS — хоть один кадр спрайта (≥ 50 непрозрачных пикс., из них ≥ 50
// сравнимых) совпал на 100 % сравнимых пикселей. --top — печатать только лучшее на кадр эталона; --mincmp N — минимум сравнимых.
import { writeFileSync } from 'node:fs';
const L = '../../2-resources/out/loaders/src/';
const { parseMhwanh } = await import(L + 'formats/mhwanh.ts');
const { parseSprite } = await import(L + 'formats/sprite.ts');
const { readGameFile } = await import(L + 'node/gamedata.ts');
const { readPng } = await import(L + 'node/pngread.ts');
const { encodePng } = await import(L + 'node/png.ts');

const argv = process.argv.slice(2);
const opt = (k: string, d = '') => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const bgPath = opt('--bg'), box = opt('--box', '0,0,800,600').split(',').map(Number), minR = Number(opt('--min', '0.9'));
const diffPrefix = opt('--diff'), stable = opt('--stable'), only = opt('--frames'), palOnly = opt('--pal');
const top = argv.includes('--top'); if (top) argv.splice(argv.indexOf('--top'), 1);
const minCmp = Number(opt('--mincmp', '50'));
const [res, framesArg] = argv;
if (!res || !framesArg) { console.log('usage: см. шапку'); console.log('FAIL'); process.exit(1); }
const MIN_STRONG = 50;

// PNG (8 бит) → 565
const inv5 = new Int16Array(256).fill(-1), inv6 = new Int16Array(256).fill(-1);
for (let v = 0; v < 32; v++) inv5[Math.floor(v * 255 / 31)] = v;
for (let v = 0; v < 64; v++) inv6[Math.floor(v * 255 / 63)] = v;
type F565 = { w: number; h: number; r: Int16Array; g: Int16Array; b: Int16Array };
function load565(p: string): F565 {
  const im = readPng(p); const n = im.width * im.height;
  const r = new Int16Array(n), g = new Int16Array(n), b = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    r[i] = inv5[im.rgba[i * 4]]; g[i] = inv6[im.rgba[i * 4 + 1]]; b[i] = inv5[im.rgba[i * 4 + 2]];
    if (r[i] < 0 || g[i] < 0 || b[i] < 0) throw new Error(`${p}: пиксель ${i} не RGB565`);
  }
  return { w: im.width, h: im.height, r, g, b };
}
const e8 = (v: number, bits: number) => bits === 5 ? Math.floor(v * 255 / 31) : Math.floor(v * 255 / 63);

const sp = parseSprite(readGameFile(res));
console.log(`${res}: ${sp.kind}, кадров ${sp.frames.length}`);
const pals: [string, Uint8Array][] = [];
const own = res.replace(/\.sp0$/, '.raw');
try { pals.push([own.replace('data/', ''), parseMhwanh(readGameFile(own)).palette]); } catch { console.log(`нет ${own}`); }
pals.push(['8/pointer.raw', parseMhwanh(readGameFile('data/8/pointer.raw')).palette]);
const bg = bgPath ? load565(bgPath) : null;
const stab = stable ? stable.split(',').map(load565) : [];
const mode = bg ? 'add' : 'copy';
console.log(`режим ${mode}${bg ? ', фон ' + bgPath.split('/').slice(-2).join('/') : ''}; окно ${box.join(',')}; порог поиска ${minR}`);

let ok = false, nd = 0;
const results: string[] = [];
for (const fpath of framesArg.split(',')) {
  const fr = load565(fpath);
  const W = fr.w;
  const stableAt = (k: number) => !bg || stab.every(s => s.r[k] === bg.r[k] && s.g[k] === bg.g[k] && s.b[k] === bg.b[k]);
  const fname = fpath.split('/').slice(-2).join('/');
  let topBest: any = null;
  sp.frames.forEach((f: any, fi: number) => {
    if (only && !only.split(',').map(Number).includes(fi)) return;
    const op: number[] = [];
    for (let i = 0; i < f.width * f.height; i++) if (f.pixels[i]) op.push(i);
    if (op.length < MIN_STRONG) return;
    for (const [pn, pal] of pals) {
      if (palOnly && pn !== palOnly) continue;
      const sr = new Int16Array(256), sg = new Int16Array(256), sb = new Int16Array(256);
      for (let c = 0; c < 256; c++) { sr[c] = pal[c * 3] >> 3; sg[c] = pal[c * 3 + 1] >> 2; sb[c] = pal[c * 3 + 2] >> 3; }
      let best: any = null;
      for (let Y = box[1] - f.height; Y < box[3]; Y++) for (let X = box[0] - f.width; X < box[2]; X++) {
        let m = 0, cmp = 0, miss = 0;
        const allow = Math.floor(op.length * (1 - minR));
        for (const i of op) {
          const fx = X + i % f.width, fy = Y + ((i / f.width) | 0);
          if (fx < 0 || fy < 0 || fx >= W || fy >= fr.h) { if (++miss > allow) break; continue; }
          const k = fy * W + fx;
          if (!stableAt(k)) continue;
          const c = f.pixels[i];
          let er = sr[c], eg = sg[c], eb = sb[c];
          if (bg) { er = Math.min(31, er + bg.r[k]); eg = Math.min(63, eg + bg.g[k]); eb = Math.min(31, eb + bg.b[k]); }
          cmp++;
          if (fr.r[k] === er && fr.g[k] === eg && fr.b[k] === eb) m++;
          else if (++miss > allow) break;
        }
        if (miss <= allow && cmp >= Math.max(MIN_STRONG, minCmp) && (!best || m / cmp > best.m / best.cmp || (m / cmp === best.m / best.cmp && cmp > best.cmp))) best = { X, Y, m, cmp };
      }
      if (!best) continue;
      const full = best.m === best.cmp;
      if (full) ok = true;
      const line = `${fname}: кадр спрайта ${fi} (${f.width}×${f.height}, ${op.length} пикс.) палитра ${pn} @${best.X},${best.Y}: ` +
        `${best.m}/${best.cmp} сравнимых = ${(100 * best.m / best.cmp).toFixed(2)} %${full ? '  ← 100 %' : ''} (неустойчивый фон/вне кадра: ${op.length - best.cmp})`;
      if (top) { if (!topBest || best.m / best.cmp > topBest.r || (best.m / best.cmp === topBest.r && best.cmp > topBest.cmp)) topBest = { r: best.m / best.cmp, cmp: best.cmp, line }; }
      else console.log('  ' + line);
      results.push(line);
      if (diffPrefix && nd++ < 8) {
        // склейка: спрайт (как нарисовался бы) | кадр | разница (серый — совпало, красный — нет, синий — не сравнивалось)
        const w = f.width, h = f.height, out = new Uint8Array(w * 3 * h * 4);
        const put = (x: number, y: number, r: number, g: number, b: number) => { const o = (y * w * 3 + x) * 4; out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255; };
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x, fx = best.X + x, fy = best.Y + y, inside = fx >= 0 && fy >= 0 && fx < W && fy < fr.h, k = fy * W + fx;
          const c = f.pixels[i];
          let er = sr[c], eg = sg[c], eb = sb[c];
          if (bg && inside) { er = Math.min(31, er + bg.r[k]); eg = Math.min(63, eg + bg.g[k]); eb = Math.min(31, eb + bg.b[k]); }
          if (c && inside) put(x, y, e8(er, 5), e8(eg, 6), e8(eb, 5)); else put(x, y, 40, 0, 40);
          if (inside) put(w + x, y, e8(fr.r[k], 5), e8(fr.g[k], 6), e8(fr.b[k], 5));
          if (!c || !inside || !stableAt(k)) put(2 * w + x, y, 0, 0, 60);
          else if (fr.r[k] === er && fr.g[k] === eg && fr.b[k] === eb) put(2 * w + x, y, 110, 110, 110);
          else put(2 * w + x, y, 255, 0, 0);
        }
        writeFileSync(`${diffPrefix}-${fpath.split('/').pop()!.replace('.png', '')}-${fi}.png`, encodePng({ width: w * 3, height: h, rgba: out }));
      }
    }
  });
  if (top) console.log('  ' + (topBest ? topBest.line : `${fname}: не найден`));
}
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
