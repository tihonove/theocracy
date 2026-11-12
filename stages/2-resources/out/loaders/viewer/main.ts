// Просмотрщик ресурсов Theocracy (уровень 4): список файлов из out/resources-report.tsv, показ по формату загрузчиками
// из src/, рядом — кадр эталона (для опорных — с рамкой и сверкой), пометки человека «ок / подозрительно» → out/marks.json.
import { measure } from '../src/reader.ts';
import { lookup } from '../src/registry.ts';
import { parseMhwanh, type Mhwanh } from '../src/formats/mhwanh.ts';
import type { Sprite } from '../src/formats/sprite.ts';
import type { Mft } from '../src/formats/mft.ts';
import type { GameMap } from '../src/formats/map.ts';
import { wavChannel, type Wav } from '../src/formats/wav.ts';
import type { Sdb } from '../src/formats/sdb.ts';
import type { SaveState } from '../src/formats/initdat.ts';
import type { Section } from '../src/formats/savestate/sreader.ts';
import { latin1, type TextFile } from '../src/formats/rsa4096.ts';
import { frameToRgba, indexedToRgba, mhwanhToRgba, spriteSheet, type Rgba } from '../src/render.ts';
import { textToRgba } from '../src/text.ts';
import { REFS, compareFrame, type RefSpec } from '../src/refs.ts';
import { decodePngBrowser } from './png.ts';

type Row = Record<string, string>;
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const h = (tag: string, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(k);
  return e;
};

// ---------------------------------------------------------------- данные
export const fileUrl = (p: string) => p.startsWith('/mnt/cdrom/') ? '/cd/' + p.slice('/mnt/cdrom/'.length) : '/game/' + p;
const cache = new Map<string, Promise<Uint8Array>>();
export function fetchBytes(p: string): Promise<Uint8Array> {
  if (!cache.has(p)) cache.set(p, fetch(fileUrl(p)).then(async r => {
    if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  }));
  return cache.get(p)!;
}

let rows: Row[] = [];
let marks: Record<string, { mark: string; comment?: string; at: string }> = {};
let current: string | null = null;
const refsByFile = new Map<string, RefSpec[]>();
for (const r of REFS) { const l = refsByFile.get(r.file) ?? []; l.push(r); refsByFile.set(r.file, l); }

async function loadAll() {
  const [tsv, m, frames] = await Promise.all([
    fetch('/api/report').then(r => r.text()), fetch('/api/marks').then(r => r.json()), fetch('/api/frames').then(r => r.json()) as Promise<string[]>,
  ]);
  const [head, ...lines] = tsv.trimEnd().split('\n');
  const cols = head.split('\t');
  rows = lines.map(l => { const t = l.split('\t'); return Object.fromEntries(cols.map((c, i) => [c, t[i] ?? ''])); });
  marks = m;
  fillSelect($('#f-format'), rows.map(r => r['формат']));
  fillSelect($('#f-status'), rows.map(r => r['ур3_статус']));
  const fs = $<HTMLSelectElement>('#frame-select');
  fs.append(h('option', { value: '' }, frames.length ? '— выбрать кадр —' : 'кадров нет: src/refs/make.ts'));
  for (const f of frames) fs.append(h('option', { value: f.replace(/\.png$/, '') }, f.replace(/\.png$/, '')));
  renderList();
  const want = decodeURIComponent(location.hash.slice(1));
  if (want) show(want);
}

function fillSelect(sel: HTMLElement, vals: string[]) {
  const counts = new Map<string, number>();
  for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1);
  for (const [v, n] of [...counts].sort()) sel.append(h('option', { value: v }, `${v} (${n})`));
}

// ---------------------------------------------------------------- список
const LIMIT = 600;
function filtered(): Row[] {
  const q = $<HTMLInputElement>('#q').value.trim().toLowerCase();
  const fmt = $<HTMLSelectElement>('#f-format').value, st = $<HTMLSelectElement>('#f-status').value;
  const or = $<HTMLSelectElement>('#f-oracle').value, mk = $<HTMLSelectElement>('#f-mark').value;
  const onlyRefs = $<HTMLInputElement>('#f-refs').checked;
  return rows.filter(r => (!q || r['путь'].toLowerCase().includes(q)) && (!fmt || r['формат'] === fmt) && (!st || r['ур3_статус'] === st)
    && (!or || r['открыт_в_эталоне'] === or) && (!mk || (marks[r['путь']]?.mark ?? '—') === mk) && (!onlyRefs || refsByFile.has(r['путь'])));
}

function renderList() {
  const list = $('#list'), f = filtered();
  list.replaceChildren();
  for (const r of f.slice(0, LIMIT)) {
    const p = r['путь'], m = marks[p]?.mark;
    const meta = [r['формат'], r['ур3_статус'] === 'не используется' ? 'не исп.' : r['ур3_статус'], r['открыт_в_эталоне'] === 'да' ? '✅' : '', refsByFile.has(p) ? '◎' : '', m === 'ок' ? '👍' : m ? '⚠' : ''].filter(Boolean).join(' ');
    const row = h('div', { class: 'row' + (p === current ? ' sel' : ''), 'data-path': p, title: `${p}\nур1 ${r['ур1']} · ур2 ${r['ур2']} · ур3 ${r['ур3_статус']} · ур4 ${r['ур4']}\n${r['итог']}` },
      h('span', { class: 'p' }, p), h('span', { class: 'm' }, meta));
    row.onclick = () => show(p);
    list.append(row);
  }
  if (f.length > LIMIT) list.append(h('div', { class: 'more' }, `… и ещё ${f.length - LIMIT} — уточните фильтр`));
  $('#count').textContent = `${f.length} из ${rows.length}`;
}
for (const id of ['#q', '#f-format', '#f-status', '#f-oracle', '#f-mark', '#f-refs']) $(id).addEventListener('input', renderList);

// ---------------------------------------------------------------- холсты
export function toCanvas(img: Rgba, scale = 1): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, img.width); c.height = Math.max(1, img.height);
  if (img.width && img.height) c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0);
  c.style.width = c.width * scale + 'px';
  c.dataset.scale = String(scale);
  return c;
}
function scaleSel(onChange: (s: number) => void, def = 1) {
  const s = h('select', {}, ...[1, 2, 3, 4, 6].map(n => h('option', n === def ? { value: String(n), selected: '' } : { value: String(n) }, `×${n}`))) as HTMLSelectElement;
  s.onchange = () => onChange(Number(s.value));
  return s;
}
function palSwatch(pal: Uint8Array) {
  const d = h('div', { class: 'pal' });
  for (let i = 0; i < pal.length / 3; i++) d.append(h('span', { title: `${i}: ${pal[i * 3]},${pal[i * 3 + 1]},${pal[i * 3 + 2]}`, style: `background: rgb(${pal[i * 3]},${pal[i * 3 + 1]},${pal[i * 3 + 2]})` }));
  return d;
}
function table(head: string[], body: (string | number)[][], max = 500) {
  const t = h('table', {}, h('tr', {}, ...head.map(x => h('th', {}, x))));
  for (const r of body.slice(0, max)) t.append(h('tr', {}, ...r.map(x => h('td', {}, String(x)))));
  if (body.length > max) t.append(h('tr', {}, h('td', { colspan: String(head.length) }, `… ещё ${body.length - max}`)));
  return t;
}
/** JSON без больших массивов (байты → «Uint8Array(n)», длинные списки обрезаются). */
function brief(v: unknown, depth = 0): unknown {
  if (v instanceof Uint8Array || v instanceof Uint16Array || v instanceof Int32Array || v instanceof Float32Array) return `${v.constructor.name}(${v.length})`;
  if (Array.isArray(v)) { const a = v.slice(0, 100).map(x => brief(x, depth + 1)); if (v.length > 100) a.push(`… ещё ${v.length - 100}`); return a; }
  if (v && typeof v === 'object') { if (depth > 6) return '{…}'; return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, brief(x, depth + 1)])); }
  return v;
}
const pre = (s: string) => h('pre', {}, s);
function hex(b: Uint8Array, max = 4096) {
  const out: string[] = [];
  for (let o = 0; o < Math.min(b.length, max); o += 16) {
    const s = b.subarray(o, o + 16);
    out.push(o.toString(16).padStart(8, '0') + '  ' + [...s].map(x => x.toString(16).padStart(2, '0')).join(' ').padEnd(48) + '  ' + [...s].map(x => x >= 32 && x < 127 ? String.fromCharCode(x) : '.').join(''));
  }
  if (b.length > max) out.push(`… ещё ${b.length - max} байт`);
  return pre(out.join('\n'));
}

// ---------------------------------------------------------------- виды по формату
const view = () => $('#view');
const SCREEN_PAL = 'data/8/pointer.raw'; // палитра экрана игры (cScreen::SetPalette) — для спрайтов без своей палитры

function viewMhwanh(m: Mhwanh) {
  let scale = m.width > 400 ? 1 : 2, key = false;
  const holder = h('div');
  const draw = () => holder.replaceChildren(toCanvas(mhwanhToRgba(m, m.palette, key ? 0 : null), scale));
  const k = h('input', { type: 'checkbox' }) as HTMLInputElement; k.onchange = () => { key = k.checked; draw(); };
  view().append(h('div', { class: 'meta' }, `mhwanh v${m.version}: ${m.width}×${m.height}, цветов ${m.colors}, dpi ${m.hdpi}/${m.vdpi}, гамма ${m.gamma}`),
    h('div', { class: 'ctrl' }, 'масштаб ', scaleSel(s => { scale = s; draw(); }, scale), h('label', {}, k, ' индекс 0 прозрачный (цветовой ключ)')),
    holder, h('div', { class: 'meta' }, 'палитра:'), palSwatch(m.palette));
  draw();
}

async function viewSprite(s: Sprite) {
  const opts: [string, string][] = s.palettes.map((_, i) => [`own:${i}`, `своя ${i}`]);
  opts.push([`file:${SCREEN_PAL}`, 'экрана (8/pointer.raw)'], ['grey', 'серая (Palette16 по умолчанию)'], ['file:', 'из файла mhwanh…']);
  const sel = h('select', {}, ...opts.map(([v, t]) => h('option', { value: v }, t))) as HTMLSelectElement;
  if (!s.palettes.length) sel.value = `file:${SCREEN_PAL}`;
  const palPath = h('input', { placeholder: 'data/…raw', size: '24' }) as HTMLInputElement;
  let scale = 2, cols = 8, fi = 0, timer = 0, fps = 10;
  const sheet = h('div'), anim = h('div'), info = h('div', { class: 'meta' });
  const frameNo = h('input', { type: 'range', min: '0', max: String(Math.max(0, s.frames.length - 1)), value: '0' }) as HTMLInputElement;
  const getPal = async (): Promise<Uint8Array> => {
    const v = sel.value;
    if (v.startsWith('own:')) return s.palettes[Number(v.slice(4))];
    if (v === 'grey') { const g = new Uint8Array(768); for (let i = 0; i < 256; i++) g[i * 3] = g[i * 3 + 1] = g[i * 3 + 2] = i; return g; }
    const p = v.slice(5) || palPath.value.trim();
    return parseMhwanh(await fetchBytes(p)).palette;
  };
  let pal: Uint8Array = new Uint8Array(768);
  const drawFrame = () => {
    const f = s.frames[fi];
    if (!f) return;
    anim.replaceChildren(toCanvas(frameToRgba(f, pal), scale * 2));
    info.textContent = `кадр ${fi}: ${f.width}×${f.height}, привязка ${f.x},${f.y}, ${f.compressed ? 'C1' : 'без сжатия'}${f.c1 && f.c1 !== 'exact' ? ', ' + f.c1 : ''}, байт ${f.length}`;
    frameNo.value = String(fi);
  };
  const draw = async () => {
    try { pal = await getPal(); } catch (e) { sheet.replaceChildren(h('div', { class: 'err' }, String(e))); return; }
    sheet.replaceChildren(toCanvas(spriteSheet(s, pal, cols), scale));
    drawFrame();
  };
  const play = h('button', {}, '▶') as HTMLButtonElement;
  play.onclick = () => {
    if (timer) { clearInterval(timer); timer = 0; play.textContent = '▶'; return; }
    play.textContent = '■';
    timer = window.setInterval(() => { if (!view().contains(anim)) { clearInterval(timer); return; } fi = (fi + 1) % s.frames.length; drawFrame(); }, 1000 / fps);
  };
  frameNo.oninput = () => { fi = Number(frameNo.value); drawFrame(); };
  const colsIn = h('input', { type: 'number', min: '1', max: '64', value: '8', style: 'width:4em' }) as HTMLInputElement;
  colsIn.onchange = () => { cols = Number(colsIn.value) || 8; draw(); };
  const fpsIn = h('input', { type: 'number', min: '1', max: '60', value: '10', style: 'width:4em' }) as HTMLInputElement;
  fpsIn.onchange = () => { fps = Number(fpsIn.value) || 10; if (timer) { play.click(); play.click(); } };
  sel.onchange = draw; palPath.onchange = draw;
  view().append(
    h('div', { class: 'meta' }, `спрайт ${s.kind}: кадров ${s.frames.length}, тип ${s.bmType} (${s.bmType === 8 ? 'C1' : 'без сжатия'}), палитр ${s.palettes.length}${s.palettes.length ? '' : ' — своей нет, игра берёт палитру экрана (8/pointer.raw), см. formats.md'}`),
    h('div', { class: 'ctrl' }, 'палитра ', sel, palPath, ' масштаб ', scaleSel(v => { scale = v; draw(); }, 2), ' колонок ', colsIn),
    h('div', { class: 'ctrl' }, play, frameNo, ' кадр/с ', fpsIn), info, anim, h('h3', {}, 'Все кадры (лист)'), sheet);
  await draw();
}

function viewMft(m: Mft) {
  let scale = 2, pi = 0, text = 'Prophecy 1419/07/04 Halls of Freedom';
  const out = h('div'), glyphs = h('div', { style: 'display:flex;flex-wrap:wrap;gap:4px' });
  const draw = () => {
    out.replaceChildren(toCanvas(textToRgba(m, text, pi, 6), scale));
    glyphs.replaceChildren(...m.glyphs.filter(g => g).map(g => h('div', { title: `код ${g!.code} (${String.fromCharCode(g!.code)}) ${g!.width}×${g!.height}`, style: 'text-align:center;font-size:10px' },
      toCanvas(indexedToRgba(g!.pixels, g!.width, g!.height, m.palettes[pi], 0), scale), h('br'), String(g!.code))));
  };
  const inp = h('input', { value: text, size: '40' }) as HTMLInputElement; inp.oninput = () => { text = inp.value; draw(); };
  const ps = h('select', {}, ...m.palettes.map((_, i) => h('option', { value: String(i) }, `палитра ${i}`))) as HTMLSelectElement;
  ps.onchange = () => { pi = Number(ps.value); draw(); };
  view().append(h('div', { class: 'meta' }, `шрифт MVOSFONT v${m.version}: глифов ${m.glyphs.filter(Boolean).length}, палитр ${m.palettes.length}; пробел — шаг 6 пикс. (❓ в шрифте глифа нет)`),
    h('div', { class: 'ctrl' }, 'проба ', inp, ps, ' масштаб ', scaleSel(s => { scale = s; draw(); }, 2)), out, h('h3', {}, 'Глифы'), glyphs);
  draw();
}

const TERRAIN_COLORS = ['#000', '#444', '#3b7d2a', '#8c7a4b', '#1f4fa0', '#6b8f3a', '#a89060', '#2e5e1e', '#7a6a5a', '#c0b080', '#5a8ab0', '#905030'];
function viewMap(m: GameMap) {
  let field: 'terrain' | 'tile' | 'unknown3' | 'unknown8' | 'unknown9' = 'terrain', cell = 6, objs = true;
  const c = document.createElement('canvas');
  const draw = () => {
    const W = m.gridWidth, H = m.gridHeight;
    c.width = W * cell + cell; c.height = H * (cell / 2) + cell;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    let max = 1;
    for (const x of m.cells) max = Math.max(max, x[field]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = m.cells[y * W + x][field];
      g.fillStyle = field === 'terrain' ? (TERRAIN_COLORS[v] ?? '#f0f') : `hsl(${(v * 47) % 360} 60% ${25 + 50 * v / max}%)`;
      // шахматная (изометрическая ❓) сетка: нечётные строки сдвинуты на полклетки, шаг строк — полклетки
      g.fillRect(x * cell + (y & 1 ? cell / 2 : 0), y * cell / 2, cell, cell / 2 + 1);
    }
    g.strokeStyle = '#ff0'; g.strokeRect(6 * cell, 3 * cell, (W - 12) * cell, (H - 12) * cell / 2);
    if (objs) {
      // координаты объектов — в единицах карты ❓; масштаб подобран по размеру сетки
      const mx = Math.max(1, ...m.objects.map(o => o.x)), my = Math.max(1, ...m.objects.map(o => o.y));
      g.fillStyle = '#f00';
      for (const o of m.objects) g.fillRect(6 * cell + o.x / mx * (W - 12) * cell - 1, 3 * cell + o.y / my * (H - 12) * cell / 2 - 1, 3, 3);
    }
  };
  const fs = h('select', {}, ...['terrain', 'tile', 'unknown3', 'unknown8', 'unknown9'].map(f => h('option', { value: f }, f))) as HTMLSelectElement;
  fs.onchange = () => { field = fs.value as typeof field; draw(); };
  const ob = h('input', { type: 'checkbox', checked: '' }) as HTMLInputElement; ob.onchange = () => { objs = ob.checked; draw(); };
  const cs = h('select', {}, ...[2, 4, 6, 8, 12].map(n => h('option', n === 6 ? { value: String(n), selected: '' } : { value: String(n) }, `клетка ${n}`))) as HTMLSelectElement;
  cs.onchange = () => { cell = Number(cs.value); draw(); };
  const hist = new Map<number, number>(); for (const x of m.cells) hist.set(x.terrain, (hist.get(x.terrain) ?? 0) + 1);
  view().append(h('div', { class: 'meta' }, `карта MP${m.version}: ${m.width}×${m.height} (с рамкой ${m.gridWidth}×${m.gridHeight}), объектов ${m.objects.length}, цепочек ${m.chains.length}. Схема: клетка по полю, нечётные строки со сдвигом; жёлтая рамка — без рамки 6 клеток; красные точки — объекты (масштаб ❓)`),
    h('div', { class: 'ctrl' }, 'поле ', fs, cs, h('label', {}, ob, ' объекты')), c,
    h('h3', {}, 'terrain: клеток'), table(['terrain', 'клеток'], [...hist].sort((a, b) => a[0] - b[0])),
    h('h3', {}, 'Объекты'), table(['type', 'x', 'y', 'flagB', 'flagD', 'param'], m.objects.map(o => [o.type, o.x, o.y, o.flagB, o.flagD, o.param])),
    h('h3', {}, 'Цепочки'), pre(JSON.stringify(brief(m.chains), null, 1)));
  draw();
}

function viewWav(w: Wav, bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([bytes.slice()], { type: 'audio/wav' }));
  const c = document.createElement('canvas'); c.width = 700; c.height = 120; c.style.background = 'none';
  const g = c.getContext('2d')!, d = wavChannel(w, 0);
  g.strokeStyle = '#2a5db0'; g.beginPath();
  for (let x = 0; x < c.width; x++) {
    const a = Math.floor(x * d.length / c.width), b = Math.max(a + 1, Math.floor((x + 1) * d.length / c.width));
    let lo = 1, hi = -1; for (let i = a; i < b && i < d.length; i++) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); }
    g.moveTo(x, 60 - hi * 58); g.lineTo(x, 60 - lo * 58);
  }
  g.stroke();
  const f = w.fmt;
  view().append(h('div', { class: 'meta' }, `WAVE PCM: ${f.sampleRate} Гц, ${f.bitsPerSample} бит, каналов ${f.channels}, отсчётов ${w.frames} (${(w.frames / f.sampleRate).toFixed(2)} с), раскладка движка ${w.engineLayout ? 'да' : 'нет'}`),
    h('audio', { controls: '', src: url }), h('br'), c,
    h('h3', {}, 'Чанки'), table(['id', 'смещение', 'размер'], w.chunks.map(x => [x.id, x.offset, x.size])),
    (w.info.length || w.adtl.length || w.cues.length) ? pre(JSON.stringify(brief({ info: w.info, adtl: w.adtl, cues: w.cues }), null, 1)) : '');
}

function viewSdb(s: Sdb) {
  const q = h('input', { placeholder: 'фильтр по ключу/тексту', size: '30' }) as HTMLInputElement;
  const holder = h('div');
  const draw = () => {
    const v = q.value.toLowerCase();
    holder.replaceChildren(table(['ключ', 'флаги', 'текст'], s.entries.filter(e => !v || e.key.toLowerCase().includes(v) || e.text.toLowerCase().includes(v)).map(e => [e.key, e.flags, e.text]), 1000));
  };
  q.oninput = draw;
  view().append(h('div', { class: 'meta' }, `база строк: ${s.count} записей (ключ и текст — XOR 0x2A)`), q, holder);
  draw();
}

function sectionTree(secs: Section[]): HTMLElement {
  const d = h('div');
  for (const s of secs) {
    const label = `${s.name} — 0x${s.offset.toString(16)}, ${s.length} байт${s.count !== undefined ? `, записей ${s.count}` : ''}${s.fn ? ` (${s.fn})` : ''}`;
    d.append(s.children?.length ? h('details', {}, h('summary', {}, label), sectionTree(s.children)) : h('div', { style: 'margin-left:12px' }, label));
  }
  return d;
}
function viewSave(s: SaveState) {
  view().append(h('div', { class: 'meta' }, `сохранение «theosg42»: заголовок «${s.titleText.replace(/[^\x20-\x7e]/g, '·')}»; байты потока: ${JSON.stringify(s.stats)}`),
    h('h3', {}, 'Дерево секций'), sectionTree(s.sections), h('h3', {}, 'Разобранное (кратко)'), pre(JSON.stringify(brief(s.game), null, 1).slice(0, 200000)));
}

function viewText(v: TextFile & Record<string, unknown>, fmt: string) {
  const { data, encrypted, nested, ...rest } = v;
  const struct = Object.fromEntries(Object.entries(rest).filter(([k]) => k !== 'lines'));
  view().append(h('div', { class: 'meta' }, `${fmt}: ${encrypted ? 'RSA4096 (XOR), расшифровано' : 'открытый текст'}${nested ? ', внутри снова RSA4096 ❓' : ''}, ${data.length} байт`),
    Object.keys(struct).length ? h('div', {}, h('h3', {}, 'Структура'), pre(JSON.stringify(brief(struct), null, 1))) : '',
    h('h3', {}, 'Текст'), pre(latin1(data)));
}

// ---------------------------------------------------------------- пометки
function marksBox(path: string) {
  const cur = marks[path];
  const box = h('div', { class: 'marks' });
  const status = h('span', { class: 'hint' }, cur ? `пометка: ${cur.mark}${cur.comment ? ' — ' + cur.comment : ''} (${cur.at})` : 'пометки нет');
  const comment = h('textarea', { placeholder: 'комментарий (необязательно)' }) as HTMLTextAreaElement;
  comment.value = cur?.comment ?? '';
  const send = async (mark: string | null) => {
    const r = await fetch('/api/marks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, mark, comment: comment.value }) });
    const j = await r.json();
    if (!r.ok) { status.textContent = 'ошибка: ' + j.error; status.className = 'err'; return; }
    marks = j;
    box.replaceWith(marksBox(path));
    renderList();
  };
  const b = (t: string, m: string | null, cls = '') => { const e = h('button', { class: cls, 'data-mark': m ?? '' }, t); e.onclick = () => send(m); return e; };
  box.append(h('b', {}, 'Глазами (уровень 4): '), b('ок', 'ок', cur?.mark === 'ок' ? 'on' : ''), ' ', b('подозрительно', 'подозрительно', cur?.mark === 'подозрительно' ? 'on' : ''), ' ', b('снять', null), ' ', status, comment);
  return box;
}

// ---------------------------------------------------------------- показ файла
async function show(path: string) {
  current = path;
  history.replaceState(null, '', '#' + encodeURIComponent(path));
  for (const e of document.querySelectorAll('#list .row')) {
    const on = (e as HTMLElement).dataset.path === path;
    e.classList.toggle('sel', on);
    if (on) e.scrollIntoView({ block: 'nearest' });
  }
  const row = rows.find(r => r['путь'] === path);
  const v = view();
  v.replaceChildren(h('h2', {}, path));
  if (row) v.append(h('div', { class: 'meta' }, `формат ${row['формат']} · ${row['размер']} байт · ур1 ${row['ур1']} · ур2 ${row['ур2']} · ур3 ${row['ур3_статус']}${row['открыт_в_эталоне'] === 'да' ? ' (открыт в эталоне)' : ''} · ур4 ${row['ур4']}`),
    h('div', { class: 'meta' }, `${row['причина']}${row['что_используется'] ? ' · ' + row['что_используется'] : ''} · итог: ${row['итог']}`));
  v.append(marksBox(path));
  showRefs(path);
  let bytes: Uint8Array;
  try { bytes = await fetchBytes(path); } catch (e) { v.append(h('div', { class: 'err' }, String(e))); return; }
  if (current !== path) return;
  const entry = lookup(path.replace(/^\/mnt\/cdrom\//, ''));
  if (!entry || entry.kind !== 'loader') { v.append(h('div', { class: 'meta' }, entry ? `не нужен: ${entry.reason}` : 'загрузчика нет — hex'), hex(bytes)); return; }
  let value: unknown;
  try {
    const m = measure(bytes, entry.read);
    value = m.value;
    if (m.coverage.uncovered) v.append(h('div', { class: 'err' }, `не учтено ${m.coverage.uncovered} байт`));
  } catch (e) { v.append(h('div', { class: 'err' }, `ошибка разбора: ${(e as Error).message}`), hex(bytes)); return; }
  try {
    switch (entry.format) {
      case 'mhwanh': viewMhwanh(value as Mhwanh); break;
      case 'sprite': await viewSprite(value as Sprite); break;
      case 'mft': viewMft(value as Mft); break;
      case 'map': viewMap(value as GameMap); break;
      case 'wav': viewWav(value as Wav, bytes); break;
      case 'sdb': viewSdb(value as Sdb); break;
      case 'savestate': viewSave(value as SaveState); break;
      default:
        if (value && typeof value === 'object' && 'data' in value && 'encrypted' in value) viewText(value as TextFile & Record<string, unknown>, entry.format);
        else v.append(h('div', { class: 'meta' }, entry.format), pre(JSON.stringify(brief(value), null, 1)), h('h3', {}, 'Байты'), hex(bytes, 1024));
    }
  } catch (e) { v.append(h('div', { class: 'err' }, `ошибка показа: ${(e as Error).message}`)); }
}

// ---------------------------------------------------------------- кадр эталона
const frameCache = new Map<string, Promise<Rgba>>();
function loadFrame(name: string): Promise<Rgba> {
  if (!frameCache.has(name)) frameCache.set(name, fetch(`/refs/frames/${name}.png`).then(async r => {
    if (!r.ok) throw new Error(`нет кадра ${name} (HTTP ${r.status}): node stages/2-resources/src/refs/make.ts`);
    return decodePngBrowser(new Uint8Array(await r.arrayBuffer()));
  }));
  return frameCache.get(name)!;
}

async function drawFrame(name: string, boxes: RefSpec[] = []) {
  const c = $<HTMLCanvasElement>('#frame'), info = $('#ref-info');
  if (!name) { c.width = 0; info.replaceChildren(); return; }
  let fr: Rgba;
  try { fr = await loadFrame(name); } catch (e) { info.replaceChildren(h('div', { class: 'err' }, String(e))); return; }
  c.width = fr.width; c.height = fr.height;
  const g = c.getContext('2d')!;
  g.putImageData(new ImageData(new Uint8ClampedArray(fr.rgba), fr.width, fr.height), 0, 0);
  info.replaceChildren();
  if (!boxes.length) return;
  // сверка в браузере: те же функции, что в tests/refs.test.ts (все записи кадра — ради перекрытий)
  const specs = REFS.filter(r => r.frame === name);
  const files = [...new Set(specs.flatMap(s => [s.file, typeof s.palette === 'string' ? s.palette : '', s.maskBy?.file ?? '', s.kind === 'text' ? 'data/locale/english.sdb' : '']).filter(Boolean))];
  const data = new Map(await Promise.all(files.map(async f => [f, await fetchBytes(f)] as const)));
  const res = compareFrame(fr, specs, p => data.get(p)!);
  for (const b of boxes) {
    const r = res.find(x => x.spec.id === b.id)!;
    g.strokeStyle = r.result.matched === r.result.total ? '#0f0' : '#f00'; g.lineWidth = 2;
    g.strokeRect(b.x - 1, b.y - 1, r.img.width + 2, r.img.height + 2);
    info.append(h('div', {}, `${r.result.matched === r.result.total ? '✅' : '❌'} ${b.id}: ${b.what} — @${b.x},${b.y} ${r.img.width}×${r.img.height}, совпало ${r.result.matched} из ${r.result.total}`
      + (r.occluded ? `, закрыто другими ${r.occluded}` : '') + (b.holes?.length ? `; не сравнивается: ${b.holes.map(x => x.why).join('; ')}` : '') + (b.maskBy ? `; ${b.maskBy.why}` : '')));
  }
}

function showRefs(path: string) {
  const refs = refsByFile.get(path) ?? [];
  const fs = $<HTMLSelectElement>('#frame-select');
  if (refs.length) { fs.value = refs[0].frame; drawFrame(refs[0].frame, refs.filter(r => r.frame === refs[0].frame)); }
  else if (fs.value) drawFrame(fs.value);
}
$<HTMLSelectElement>('#frame-select').onchange = () => {
  const name = $<HTMLSelectElement>('#frame-select').value;
  drawFrame(name, (current ? refsByFile.get(current) ?? [] : []).filter(r => r.frame === name));
};

window.addEventListener('hashchange', () => { const p = decodeURIComponent(location.hash.slice(1)); if (p && p !== current) show(p); });
loadAll().catch(e => { view().replaceChildren(h('div', { class: 'err' }, `не загрузилось: ${e}`)); });
