// Этап 3, ячейка C2: опорные картинки этапа 2 и спрайты SPR\0/SPR2/SPR3 против СВЕЖИХ кадров эталона.
//
//   node src/c-refs.ts [--out КАТАЛОГ] [КАТАЛОГ_c-full [КАТАЛОГ_c-load [КАТАЛОГ_c-mana]]]
//     (по умолчанию — последние work/0-oracle/runs/c-full-*, c-load-*, c-mana-*;
//      --out — куда писать c-refs.tsv и склейки refs/*.png; по умолчанию out/parts и work/3-cross-check/c/refs —
//      так делают проверки на прогонах манифеста; свежие прогоны (c-check --fresh) пишут в work/, репозиторий не трогают)
//
// Кадры — из прогона `0-oracle/out/run menu prophecy intro province march work grow realm panels save play console`
// (его делает src/c-files --fresh). Ресурсы декодируются загрузчиками этапа 2 (parseMhwanh, parseSprite, parseMft, parseSdb,
// textToRgba); перевод в экран (RGB565 → RGB888 ⌊v·255/31⌋, ⌊v·255/63⌋), маски, перекрытия и сравнение — свои, здесь.
// Часть A: 26 записей refs.md этапа 2 на тех же местах (места взяты из refs.ts этапа 2 как данные), доля точно совпавших пикселей.
//   Анимированные объекты (ANIMATED: раб, птица) на месте записи совпадают, только если снимок попал в ту же фазу анимации
//   (discrepancies.md#d-39). Для них: сначала место и кадр записи; не совпало — поиск ВСЕХ кадров анимации спрайта (той же палитрой)
//   на ТОМ ЖЕ кадре эталона: раб (стоит) — в окрестности ±12 пикс. места записи, птица (летает) — по всему кадру; засчитывается
//   только 100 % пикселей кадра анимации (≥ MIN_STRONG непрозрачных). Не найден — FAIL. Что это доказывает: формат и палитра
//   спрайта верны и объект нарисован (раб — у места записи); положение птицы не проверяется. Статичные записи — 100 % на месте.
// Часть B: SPR3 (банки маны), SPR\0 (заклинание nature1), SPR2 (apointer) — свой поиск места на всех кадрах прогона.
// Пишет out/parts/c-refs.tsv и work/3-cross-check/c/refs/*.png (склейки). Последняя строка — PASS/FAIL.
// PASS: все 26 записей A — 100 % (с объяснёнными масками; анимированные — в какой-то фазе, см. выше), A2 — 100 %, SPR3 — найдено хоть одно место 100 %.
// SPR\0 здесь только справочно (заклинание в c-full не произносится); на кадре он сверен src/d-check.py (parts/d.md).

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const L = '../../2-resources/out/loaders/src/';
const { parseMhwanh } = await import(L + 'formats/mhwanh.ts');
const { parseSprite } = await import(L + 'formats/sprite.ts');
const { parseMft } = await import(L + 'formats/mft.ts');
const { parseSdb, sdbText } = await import(L + 'formats/sdb.ts');
const { textToRgba } = await import(L + 'text.ts');
const { REFS } = await import(L + 'refs.ts');
const { readGameFile } = await import(L + 'node/gamedata.ts');
const { readPng } = await import(L + 'node/pngread.ts');
const { encodePng } = await import(L + 'node/png.ts');

type Img = { width: number; height: number; rgba: Uint8Array };
const MAIN = join(homedir(), 'workspace/theocracy');
const RUNS = join(MAIN, 'work/0-oracle/runs');
const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const outDir = oi >= 0 ? args.splice(oi, 2)[1] : '';
const WORK = outDir ? join(outDir, 'refs') : join(MAIN, 'work/3-cross-check/c/refs');
const OUT = outDir || new URL('../out/parts/', import.meta.url).pathname;
mkdirSync(WORK, { recursive: true });
// анимированные записи refs.md: объект меняет кадр анимации и/или место со временем (причина — в примечании таблицы)
// radius — где искать на ТОМ ЖЕ кадре: число — окрестность ±radius пикс. от места записи (объект стоит на месте, меняется
// только фаза); null — весь кадр (объект перемещается). На других кадрах прогона не ищем.
const ANIMATED: Record<string, { why: string; radius: number | null }> = {
  slave: { why: 'раб стоит, но фаза slave_stand меняется со временем', radius: 12 },
  bird: { why: 'птица летает: фаза и место зависят от момента снимка', radius: null },
};
const MIN_STRONG = 50; // опознание поиском засчитывается, только если в кадре спрайта ≥ 50 непрозрачных пикселей

// последний УСПЕШНЫЙ прогон с префиксом (result.json ok=true; упавшие пропускаются)
function latestOk(prefix: string): string | undefined {
  const c = readdirSync(RUNS).filter(d => d.startsWith(prefix + '-')).map(d => join(RUNS, d))
    .filter(d => { try { return JSON.parse(readFileSync(join(d, 'result.json'), 'utf8')).ok === true; } catch { return false; } })
    .sort((a, b) => statSync(join(a, 'result.json')).mtimeMs - statSync(join(b, 'result.json')).mtimeMs);
  return c[c.length - 1];
}
let run = args[0] || latestOk('c-full');
if (!run || !existsSync(join(run, 'menu.png'))) { console.log('нет прогона c-full (сделать: src/c-files --fresh)'); console.log('FAIL'); process.exit(1); }
console.log('Прогон:', run);

// --- своё приведение к экрану ---
const e5 = (c: number) => Math.floor((c >> 3) * 255 / 31), e6 = (c: number) => Math.floor((c >> 2) * 255 / 63);
function indexed(px: Uint8Array, w: number, h: number, pal: Uint8Array, key: number | null): Img {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const c = px[i]; if (key !== null && c === key) continue;
    rgba[i * 4] = e5(pal[c * 3]); rgba[i * 4 + 1] = e6(pal[c * 3 + 1]); rgba[i * 4 + 2] = e5(pal[c * 3 + 2]); rgba[i * 4 + 3] = 255;
  }
  return { width: w, height: h, rgba };
}
function to565(img: Img): Img {
  const r = new Uint8Array(img.rgba);
  for (let i = 0; i < r.length; i += 4) if (r[i + 3]) { r[i] = e5(r[i]); r[i + 1] = e6(r[i + 1]); r[i + 2] = e5(r[i + 2]); }
  return { ...img, rgba: r };
}
const pngs = new Map<string, Img>();
const frame = (name: string): Img => { if (!pngs.has(name)) pngs.set(name, readPng(join(run, name + '.png'))); return pngs.get(name) as Img; };

// --- часть A ---
const sdb = parseSdb(readGameFile('data/locale/english.sdb'));
function render(s: any): Img {
  if (s.kind === 'image') { const m = parseMhwanh(readGameFile(s.file)); return indexed(m.pixels, m.width, m.height, m.palette, s.key ?? null); }
  if (s.kind === 'sprite') {
    const sp = parseSprite(readGameFile(s.file));
    const pal = typeof s.palette === 'string' ? parseMhwanh(readGameFile(s.palette)).palette : sp.palettes[s.palette ?? 0];
    const f = sp.frames[s.spriteFrame ?? 0];
    return indexed(f.pixels, f.width, f.height, pal, 0);
  }
  const font = parseMft(readGameFile(s.file));
  const text = s.text.startsWith('sdb:') ? sdbText(sdb, s.text.slice(4)) : s.text;
  const img = to565(textToRgba(font, text, s.textPalette ?? 0));
  if (s.clipRows !== undefined) img.rgba.fill(0, s.clipRows * img.width * 4);
  return img;
}
// маска «сравнивать только где realm.raw = index дальше margin от прочего» — через префиксные суммы
function maskBy(img: Img, m: any) {
  const mm = parseMhwanh(readGameFile(m.file)), w = mm.width, h = mm.height, d = m.margin ?? 0;
  const ps = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    ps[(y + 1) * (w + 1) + x + 1] = (mm.pixels[y * w + x] !== m.index ? 1 : 0) + ps[y * (w + 1) + x + 1] + ps[(y + 1) * (w + 1) + x] - ps[y * (w + 1) + x];
  let cut = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - d), x1 = Math.min(w, x + d + 1), y0 = Math.max(0, y - d), y1 = Math.min(h, y + d + 1);
    const bad = ps[y1 * (w + 1) + x1] - ps[y0 * (w + 1) + x1] - ps[y1 * (w + 1) + x0] + ps[y0 * (w + 1) + x0];
    if (bad && img.rgba[(y * w + x) * 4 + 3]) { img.rgba[(y * w + x) * 4 + 3] = 0; cut++; }
  }
  return cut;
}
function compare(fr: Img, img: Img, X: number, Y: number, skip?: (fx: number, fy: number) => boolean) {
  let total = 0, matched = 0, skipped = 0, outside = 0;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const s = (y * img.width + x) * 4; if (!img.rgba[s + 3]) continue;
    const fx = X + x, fy = Y + y;
    if (fx < 0 || fy < 0 || fx >= fr.width || fy >= fr.height) { outside++; continue; }
    if (skip && skip(fx, fy)) { skipped++; continue; }
    const d = (fy * fr.width + fx) * 4; total++;
    if (fr.rgba[d] === img.rgba[s] && fr.rgba[d + 1] === img.rgba[s + 1] && fr.rgba[d + 2] === img.rgba[s + 2]) matched++;
  }
  return { total, matched, skipped, outside };
}
function diffPng(fr: Img, img: Img, X: number, Y: number, path: string) {
  const w = img.width, h = img.height, out = new Uint8Array(w * 3 * h * 4);
  const put = (x: number, y: number, r: number, g: number, b: number) => { const o = (y * w * 3 + x) * 4; out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x) * 4, fx = X + x, fy = Y + y, inside = fx >= 0 && fy >= 0 && fx < fr.width && fy < fr.height;
    const d = (fy * fr.width + fx) * 4;
    if (img.rgba[s + 3]) put(x, y, img.rgba[s], img.rgba[s + 1], img.rgba[s + 2]); else put(x, y, 40, 0, 40);
    if (inside) put(w + x, y, fr.rgba[d], fr.rgba[d + 1], fr.rgba[d + 2]);
    if (!img.rgba[s + 3] || !inside) put(2 * w + x, y, 0, 0, 60);
    else if (fr.rgba[d] === img.rgba[s] && fr.rgba[d + 1] === img.rgba[s + 1] && fr.rgba[d + 2] === img.rgba[s + 2]) put(2 * w + x, y, 110, 110, 110);
    else put(2 * w + x, y, 255, 0, 0);
  }
  writeFileSync(path, encodePng({ width: w * 3, height: h, rgba: out }));
}

// все места, где картинка совпадает на 100 % (каждый непрозрачный пиксель внутри кадра и равен)
function search100(fr: Img, img: Img, box: { x0: number; y0: number; x1: number; y1: number } | null = null) {
  const opaque: number[] = [];
  for (let i = 0; i < img.width * img.height; i++) if (img.rgba[i * 4 + 3]) opaque.push(i);
  const hits: [number, number][] = [];
  if (!opaque.length) return { hits, total: 0 };
  const X0 = box ? Math.max(0, box.x0) : 0, Y0 = box ? Math.max(0, box.y0) : 0;
  const X1 = box ? Math.min(fr.width - img.width, box.x1) : fr.width - img.width, Y1 = box ? Math.min(fr.height - img.height, box.y1) : fr.height - img.height;
  for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
    let ok = true;
    for (const i of opaque) {
      const d = ((Y + ((i / img.width) | 0)) * fr.width + X + i % img.width) * 4, s = i * 4;
      if (fr.rgba[d] !== img.rgba[s] || fr.rgba[d + 1] !== img.rgba[s + 1] || fr.rgba[d + 2] !== img.rgba[s + 2]) { ok = false; break; }
    }
    if (ok) hits.push([X, Y]);
  }
  return { hits, total: opaque.length };
}
function spriteFrames(s: any): Img[] {
  const sp = parseSprite(readGameFile(s.file));
  const pal = typeof s.palette === 'string' ? parseMhwanh(readGameFile(s.palette)).palette : sp.palettes[s.palette ?? 0];
  return sp.frames.map((f: any) => indexed(f.pixels, f.width, f.height, pal, 0));
}
let animFail = 0;
function animatedRow(s: any, fname: string, fr: Img, img: Img, skip: (fx: number, fy: number) => boolean) {
  const A = ANIMATED[s.id];
  const at = compare(fr, img, s.x, s.y, skip);
  const base = ['A', s.id, s.file, s.subtype];
  const pct = (m: number, t: number) => (100 * m / Math.max(1, t)).toFixed(2) + '%';
  const where = A.radius === null ? 'по всему кадру' : `в окрестности ±${A.radius} пикс. места записи`;
  if (at.total > 0 && at.matched === at.total) {
    rows.push([...base, fname, `${s.x},${s.y} ${img.width}×${img.height}`, String(at.matched), String(at.total), pct(at.matched, at.total),
      String(at.skipped + at.outside), `анимирован: ${A.why}; на месте и в фазе записи (${s.spriteFrame ?? 0})`]);
    return;
  }
  // все фазы спрайта на ТОМ ЖЕ кадре: окрестность места записи (radius) или весь кадр (null); берём ближайшее к месту записи
  const frames = spriteFrames(s);
  const box = A.radius === null ? null : { x0: s.x - A.radius, y0: s.y - A.radius, x1: s.x + A.radius, y1: s.y + A.radius };
  let best: { fi: number; x: number; y: number; d: number; total: number } | null = null;
  for (let fi = 0; fi < frames.length; fi++) {
    const r = search100(fr, frames[fi], box);
    if (r.total < MIN_STRONG) continue;
    for (const [x, y] of r.hits) {
      const d = Math.hypot(x - s.x, y - s.y);
      if (!best || d < best.d) best = { fi, x, y, d, total: r.total };
    }
  }
  if (best) {
    const { fi, x, y, d } = best;
    diffPng(fr, frames[fi], x, y, join(WORK, `A-${s.id}-found.png`));
    rows.push([...base, fname, `${x},${y} кадр ${fi} ${frames[fi].width}×${frames[fi].height}`, String(best.total), String(best.total), '100.00%', '0',
      `анимирован: ${A.why}; на месте записи (фаза ${s.spriteFrame ?? 0}) ${at.matched}/${at.total}; найден поиском всех ${frames.length} фаз ${where}: ` +
      `фаза ${fi}, ${Math.round(d)} пикс. от места записи`]);
    console.log(`  ${s.id}: на месте ${at.matched}/${at.total}; фаза ${fi} найдена ${where} @${x},${y} (100 %, ${best.total} пикс., ${Math.round(d)} пикс. от места записи)`);
    return;
  }
  animFail++;
  diffPng(fr, img, s.x, s.y, join(WORK, `A-${s.id}.png`));
  rows.push([...base, fname, `${s.x},${s.y} ${img.width}×${img.height}`, String(at.matched), String(at.total), pct(at.matched, at.total),
    String(at.skipped + at.outside), `анимирован: ${A.why}; НЕ найден ни в одной из ${frames.length} фаз ${where} кадра ${fname}`]);
  console.log(`  ${s.id}: на месте ${at.matched}/${at.total}; НЕ найден ни в одной из ${frames.length} фаз ${where} кадра ${fname}`);
}

const shots = readdirSync(run).filter(f => f.endsWith('.png') && !f.startsWith('wait_frame') && f !== 'error.png').map(f => f.slice(0, -4)).sort();
const rows: string[][] = [['часть', 'id', 'ресурс', 'подвид', 'кадр', 'место', 'совпало', 'сравнено', 'доля', 'исключено', 'примечание']];
let fail = 0;
const byFrame = new Map<string, any[]>();
for (const s of REFS) { if (!byFrame.has(s.frame)) byFrame.set(s.frame, []); byFrame.get(s.frame).push(s); }
for (const [fname, specs] of byFrame) {
  const fr = frame(fname);
  const imgs = specs.map(render);
  const notes = specs.map(() => [] as string[]);
  specs.forEach((s, k) => { if (s.maskBy) notes[k].push(`маска ${s.maskBy.file}=${s.maskBy.index}±${s.maskBy.margin}: −${maskBy(imgs[k], s.maskBy)}`); });
  // кто последним рисует пиксель кадра (порядок REFS = порядок рисования)
  const top = new Int16Array(fr.width * fr.height).fill(-1);
  imgs.forEach((img, k) => { for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const fx = specs[k].x + x, fy = specs[k].y + y;
    if (img.rgba[(y * img.width + x) * 4 + 3] && fx >= 0 && fy >= 0 && fx < fr.width && fy < fr.height) top[fy * fr.width + fx] = k; } });
  let covM = 0, covT = 0;
  specs.forEach((s, k) => {
    if (ANIMATED[s.id]) { animatedRow(s, fname, fr, imgs[k], (fx, fy) => top[fy * fr.width + fx] !== k); return; }
    const raw = compare(fr, imgs[k], s.x, s.y, (fx, fy) => top[fy * fr.width + fx] !== k);
    // дыры этапа 2 (тень воина у храма) — считаем и без них, и с ними
    let holeNote = '';
    let r = raw;
    if (s.holes?.length) {
      const inHole = (fx: number, fy: number) => s.holes.some((h: any) => fx - s.x >= h.x && fx - s.x < h.x + h.w && fy - s.y >= h.y && fy - s.y < h.y + h.h);
      r = compare(fr, imgs[k], s.x, s.y, (fx, fy) => top[fy * fr.width + fx] !== k || inHole(fx, fy));
      holeNote = `без дыры этапа 2: ${raw.matched}/${raw.total}; дыра: ${s.holes.map((h: any) => h.why).join('; ')}`;
    }
    covM += r.matched; covT += r.total;
    const ok = r.matched === r.total && r.total > 0;
    if (!ok) fail++;
    if (!ok || s.id === 'temple') diffPng(fr, imgs[k], s.x, s.y, join(WORK, `A-${s.id}.png`));
    rows.push(['A', s.id, s.file, s.subtype, fname, `${s.x},${s.y} ${imgs[k].width}×${imgs[k].height}`, String(r.matched), String(r.total),
      (100 * r.matched / Math.max(1, r.total)).toFixed(2) + '%', String(r.skipped + r.outside), [...notes[k], holeNote].filter(Boolean).join('; ')]);
  });
  console.log(`кадр ${fname}: записей ${specs.length}, пикселей совпало ${covM} из ${covT}`);
}

// --- часть A2: те же записи «realm» на ДРУГИХ кадрах Realm (другая дата, после стройки, после загрузки сохранения) ---
// Курсор (760,300) и рамка неподвижны; карта перекрашивается только на суше (маска). Ожидаем 100 %.
{
  const loadRun = args[1] || latestOk('c-load');
  const others: [string, string][] = [[run, 'grow-realm'], [run, 'saved'], [run, 'realm-paused']];
  if (loadRun) others.push([loadRun, 'loaded']);
  const specs = REFS.filter((s: any) => s.frame === 'realm');
  for (const [dir, name] of others) {
    if (!existsSync(join(dir, name + '.png'))) { console.log(`A2: нет кадра ${dir}/${name}.png`); fail++; continue; }
    const fr = readPng(join(dir, name + '.png'));
    const imgs = specs.map(render);
    specs.forEach((s: any, k: number) => { if (s.maskBy) maskBy(imgs[k], s.maskBy); });
    const top = new Int16Array(fr.width * fr.height).fill(-1);
    imgs.forEach((img, k) => { for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
      const fx = specs[k].x + x, fy = specs[k].y + y;
      if (img.rgba[(y * img.width + x) * 4 + 3] && fx >= 0 && fy >= 0 && fx < fr.width && fy < fr.height) top[fy * fr.width + fx] = k; } });
    let m = 0, t = 0;
    specs.forEach((s: any, k: number) => {
      const r = compare(fr, imgs[k], s.x, s.y, (fx, fy) => top[fy * fr.width + fx] !== k);
      m += r.matched; t += r.total;
      const ok = r.matched === r.total;
      if (!ok) { fail++; diffPng(fr, imgs[k], s.x, s.y, join(WORK, `A2-${name}-${s.id}.png`)); }
      rows.push(['A2', s.id, s.file, s.subtype, `${dir.split('/').pop()}/${name}`, `${s.x},${s.y}`, String(r.matched), String(r.total),
        (100 * r.matched / Math.max(1, r.total)).toFixed(2) + '%', String(r.skipped + r.outside), 'другой кадр Realm']);
    });
    console.log(`A2 ${dir.split('/').pop()}/${name}: записей ${specs.length}, совпало ${m} из ${t}`);
  }
}

// --- часть B: поиск спрайта на кадрах ---
function search(fr: Img, img: Img, minRatio: number) {
  const opaque: number[] = [];
  for (let i = 0; i < img.width * img.height; i++) if (img.rgba[i * 4 + 3]) opaque.push(i);
  if (!opaque.length) return null;
  const need = Math.ceil(opaque.length * minRatio);
  let best: { x: number; y: number; m: number } | null = null;
  for (let Y = -img.height + 1; Y < fr.height; Y++) for (let X = -img.width + 1; X < fr.width; X++) {
    let m = 0, miss = 0, cnt = 0;
    for (const i of opaque) {
      const fx = X + i % img.width, fy = Y + ((i / img.width) | 0);
      if (fx < 0 || fy < 0 || fx >= fr.width || fy >= fr.height) { miss++; if (opaque.length - miss < need) break; continue; }
      const d = (fy * fr.width + fx) * 4, s = i * 4; cnt++;
      if (fr.rgba[d] === img.rgba[s] && fr.rgba[d + 1] === img.rgba[s + 1] && fr.rgba[d + 2] === img.rgba[s + 2]) m++;
      else if (++miss > opaque.length - need) break;
    }
    if (opaque.length - miss >= need && m >= need && (!best || m > best.m)) best = { x: X, y: Y, m };
  }
  return best && { ...best, total: opaque.length };
}
// прогон с наполненной маной: 0-oracle/out/run menu prophecy province src/c-scen/c-mana.txt --id c-mana (делает src/c-check --fresh)
const manaRun = args[2] || latestOk('c-mana') || '';
console.log('Прогон с маной:', manaRun || 'нет');
const pointerPal = parseMhwanh(readGameFile('data/8/pointer.raw')).palette;
type Cand = { file: string; kind: string; pals: [string, Uint8Array][]; frames?: number[]; min: number; must: boolean; frameNames?: string[] };
const cands: Cand[] = [
  ...['k', 'l', 'p', 's', 'z'].map(n => ({ file: `data/panel/manajug/${n}.sp0`, kind: 'SPR3', pals: [] as [string, Uint8Array][], min: 1, must: true,
    frameNames: [`${manaRun}|sp-realm`, `${manaRun}|sp-select`, 'grow-realm', 'realm-paused', 'saved'] })),
  { file: 'data/spell/nature1.sp0', kind: 'SPR0', pals: [['spell/nature1.raw', parseMhwanh(readGameFile('data/spell/nature1.raw')).palette], ['8/pointer.raw', pointerPal]], min: 1, must: false },
  { file: 'data/8/apointer.sp1', kind: 'SPR2', pals: [['8/pointer.raw', pointerPal]], min: 1, must: false },
];
const bResults: Record<string, boolean> = {};
// опознание по поиску засчитывается, только если в кадре спрайта ≥ MIN_STRONG непрозрачных пикселей (малые кадры совпадают случайно)
for (const c of cands) {
  const sp = parseSprite(readGameFile(c.file));
  const pals: [string, Uint8Array][] = c.pals.length ? c.pals : sp.palettes.map((p: Uint8Array, i: number) => [`своя ${i}`, p] as [string, Uint8Array]);
  const found: string[] = [];
  for (const fn of c.frameNames ?? shots) {
    const [fdir, fname] = fn.includes('|') ? fn.split('|') : [run, fn];
    if (!existsSync(join(fdir, fname + '.png'))) { console.log(`  нет кадра ${fdir}/${fname}.png`); continue; }
    const fr = fdir === run ? frame(fname) : readPng(join(fdir, fname + '.png'));
    sp.frames.forEach((f: any, fi: number) => {
      if (f.pixels.filter((p: number) => p).length < 8) return; // кадры из 1–7 пикселей не опознаются надёжно
      for (const [pn, pal] of pals) {
        const img = indexed(f.pixels, f.width, f.height, pal, 0);
        const b = search(fr, img, c.min);
        if (b) {
          found.push(`${fname}:кадр ${fi}@${b.x},${b.y} ${b.m}/${b.total} (${pn})`);
          const ok = b.m === b.total, weak = b.total < MIN_STRONG;
          rows.push(['B', c.file.split('/').pop(), c.file, c.kind + ', палитра ' + pn, (fdir === run ? '' : fdir.split('/').pop() + '/') + fname, `${b.x},${b.y} кадр ${fi} ${f.width}×${f.height}`,
            String(b.m), String(b.total), (100 * b.m / b.total).toFixed(2) + '%', '0', (ok ? 'найден поиском по всему кадру' : 'частичное совпадение') + (weak ? `; СЛАБО: < ${MIN_STRONG} пикс., не в зачёт` : '')]);
          if (found.length <= 3) diffPng(fr, img, b.x, b.y, join(WORK, `B-${c.file.split('/').pop()}-${fname}-${fi}.png`));
          if (ok && !weak) bResults[c.file] = true;
        }
      }
    });
  }
  console.log(`${c.kind} ${c.file}: ${found.length ? found.slice(0, 8).join('; ') + (found.length > 8 ? ` … всего ${found.length}` : '') : 'на кадрах не найден'}`);
  if (!found.length) rows.push(['B', c.file.split('/').pop(), c.file, c.kind, '—', '—', '0', '0', '—', '0', `не найден ни на одном кадре прогона (${(c.frameNames ?? shots).length} кадров)`]);
  if (c.must && !bResults[c.file]) bResults[c.file] = false;
}

writeFileSync(join(OUT, 'c-refs.tsv'), rows.map(r => r.join('\t')).join('\n') + '\n');
const aRows = rows.filter(r => r[0] === 'A');
console.log(`Часть A: записей ${aRows.length}, на 100 %: ${aRows.filter(r => r[6] === r[7]).length}` +
  ` (анимированных ${Object.keys(ANIMATED).length}: на месте ${aRows.filter(r => ANIMATED[r[1]] && r[10].includes('на месте и в фазе')).length}, найдено поиском ${aRows.filter(r => ANIMATED[r[1]] && r[10].includes('найден поиском')).length})`);
for (const [f, ok] of Object.entries(bResults)) console.log(`Часть B: ${f}: ${ok ? 'найден на 100 %' : 'НЕ найден на 100 %'}`);
for (const c of cands) if (!c.must && !bResults[c.file])
  console.log(c.kind === 'SPR0'
    ? `(справка) ${c.kind} ${c.file}: на кадрах c-full/c-mana нет (заклинание в них не произносится); SPR\\0 сверен на кадрах заклинаний — src/d-check.py, parts/d.md`
    : `(справка) ${c.kind} ${c.file}: игра его не открывает (C-5), на кадрах нет надёжного (≥ ${MIN_STRONG} пикс.) совпадения — ожидаемо`);
const bFail = Object.entries(bResults).filter(([f, ok]) => !ok && cands.find(c => c.file === f)?.must).length;
console.log(`Таблица: ${join(OUT, 'c-refs.tsv')}; склейки: ${WORK}`);
const ok = fail === 0 && bFail === 0 && animFail === 0;
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
