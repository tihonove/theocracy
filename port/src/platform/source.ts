// Цепочка «контейнер → контейнер → файлы» (этап 59): что бы ни дал пользователь — папку, zip, образ диска (.iso,
// .mdf+.mds, .bin+.cue), инсталлятор — найти в нём каталог игры и отдать записи для importUpload (upload.ts).
//   Распознаватели (Unpacker) — реестр: каждый по списку записей решает, что он умеет раскрыть (claim), и раскрывает
//   (open) во вложенные записи. Новый вид источника — ещё один распознаватель в списке, остальное не меняется.
//   Раскрытие — в глубину, с пределом глубины и числа раскрытых контейнеров. На каждом уровне сначала проверяется,
//   нет ли тут уже каталога игры (корень — findRoot по путям манифеста, покрывает обязательные файлы); есть — берётся он,
//   инсталлятор не распаковывается. Иначе — распознаватели по порядку (дешёвые контейнеры раньше инсталляторов).
//   Попутно собирается разметка дорожек образа и сами файлы образа — для музыки (importMusic, music-import.ts).

import { normPath } from './files.ts';
import { dataTrackFrom, detectDataTrack, logicalSource, type DataTrack } from './cd-sectors.ts';
import { readIso } from './iso9660.ts';
import { cueLayout, ImageError, parseCue, parseMds, type ImageTrack } from './music-image.ts';
import type { MusicFile } from './music-import.ts';
import { findRoot, type GameManifest, type UploadEntry } from './upload.ts';
import { readWise } from './wise.ts';
import { blobSource, bytesSource, readZip, type RandomAccess } from './zip.ts';
import { count } from './count.ts';

// ---------------------------------------------------------------- записи

/** Запись источника: путь, чтение целиком; по возможности — размер, чтение кусками, исходный Blob. */
export interface SourceEntry extends UploadEntry {
  readonly size?: number;
  /** Чтение кусками (файл пользователя, файл в образе) — образы и инсталляторы не грузятся в память целиком. */
  access?(): RandomAccess;
  /** Исходный файл пользователя (для музыки: дорожки — срезы образа). */
  readonly blob?: Blob;
}

/** Чтение записи кусками: access(), Blob или (последнее средство) прочитанное целиком. */
export async function entryAccess(e: SourceEntry): Promise<RandomAccess> {
  if (e.access) return e.access();
  if (e.blob) return blobSource(e.blob);
  return bytesSource(await e.read());
}

/** Файлы пользователя (<input type=file>, drag&drop) как записи: путь — webkitRelativePath или имя. zip не раскрывается. */
export function sourceEntriesFromFiles(files: Iterable<File | { name: string; blob: Blob }>): SourceEntry[] {
  return [...files].map(f => {
    const blob = f instanceof Blob ? f : f.blob;
    const path = normPath((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
    return { path, size: blob.size, blob, access: () => blobSource(blob), read: async () => new Uint8Array(await blob.arrayBuffer()) };
  });
}

// ---------------------------------------------------------------- распознаватели

/** Что распознаватель взялся раскрыть: имя (для цепочки) и записи (образ + разметка — вместе). */
export interface Claim { readonly name: string; readonly entries: readonly SourceEntry[] }

export interface Unpacked {
  entries: SourceEntry[];
  /** Уточнение вида для цепочки («mdf+mds», «bin+cue»). */
  kind?: string;
  /** Разметка дорожек образа и файлы образа для музыки. */
  tracks?: ImageTrack[];
  music?: MusicFile[];
}

export interface UnpackContext {
  /** Все записи уровня (соседи: файлы образа по именам из .cue). */
  readonly entries: readonly SourceEntry[];
  progress(message: string): void;
}

export interface Unpacker {
  /** Вид контейнера: «zip», «iso9660», «образ CD», «Wise». */
  readonly kind: string;
  /** Порядок: меньше — раньше (дешёвые контейнеры — раньше инсталляторов). */
  readonly order: number;
  claim(entries: readonly SourceEntry[]): Claim[];
  open(claim: Claim, ctx: UnpackContext): Promise<Unpacked>;
}

const ext = (p: string) => /\.([^./]+)$/.exec(p)?.[1].toLowerCase() ?? '';
const baseName = (p: string) => p.split('/').pop()!;
const stem = (p: string) => baseName(p).replace(/\.[^.]*$/, '').toLowerCase();
const dirOf = (p: string) => p.slice(0, p.length - baseName(p).length);

export const zipUnpacker: Unpacker = {
  kind: 'zip', order: 10,
  claim: es => es.filter(e => ext(e.path) === 'zip').map(e => ({ name: e.path, entries: [e] })),
  async open(c) {
    const z = await readZip(await entryAccess(c.entries[0]));
    return { entries: z.map(e => ({ path: normPath(e.path), size: e.size, read: () => e.read() })) };
  },
};

/**
 * Чтение с упреждением: мелкие чтения подряд (каталоги ISO, файлы инсталлятора) берутся из последнего прочитанного куска.
 * Этап 59, замер: .iso пользователя — Blob, каждое чтение Blob в браузере — отдельный запрос (у .mdf упреждение даёт
 * logicalSource). Отдаётся копия (slice): вид на общий кусок, попав в IndexedDB, сохранил бы весь кусок.
 */
export function readAhead(src: RandomAccess, chunk = READ_AHEAD): RandomAccess {
  let at = -1, buf: Uint8Array = new Uint8Array(0);
  return {
    size: src.size,
    async read(o, n) {
      const end = Math.min(src.size, o + n);
      if (o >= at && end <= at + buf.length) return buf.slice(o - at, end - at);
      if (n >= chunk) return src.read(o, n);
      buf = await src.read(o, chunk);
      at = o;
      return buf.slice(0, Math.min(n, buf.length));
    },
  };
}
const READ_AHEAD = 1 << 20; // число: 1 МБ — как пачка секторов logicalSource

export const isoUnpacker: Unpacker = {
  kind: 'iso9660', order: 30,
  claim: es => es.filter(e => ext(e.path) === 'iso').map(e => ({ name: e.path, entries: [e] })),
  async open(c, ctx) {
    const v = await readIso(readAhead(await entryAccess(c.entries[0])));
    ctx.progress(`${c.name}: ISO 9660${v.joliet ? ' (Joliet)' : ''}, “${v.label}”, ${count(v.files.length, 'file')}${v.truncated ? ', truncated image' : ''}`);
    return { entries: v.files.map(f => ({ path: f.path, size: f.size, access: () => f.access(), read: () => f.read() })) };
  },
};

const RAW_EXT = new Set(['mdf', 'bin', 'img']);

/**
 * Сырой образ CD: .mds + .mdf (то же имя или единственный .mdf рядом), .cue + файлы по именам из него, .mdf/.bin/.img
 * без разметки (по синхрогруппе). Результат — одна запись «<имя>.iso» (дорожка данных секторами по 2048) для
 * isoUnpacker, плюс разметка дорожек и файлы образа (музыка).
 */
export const rawImageUnpacker: Unpacker = {
  kind: 'CD image', order: 20,
  claim(es) {
    const out: Claim[] = [], used = new Set<SourceEntry>();
    const images = es.filter(e => RAW_EXT.has(ext(e.path)));
    const pick = (dir: string, want: string, exts: string[]) => {
      const cand = images.filter(e => dirOf(e.path) === dir && exts.includes(ext(e.path)) && !used.has(e));
      return cand.find(e => baseName(e.path).toLowerCase() === want.toLowerCase())
        ?? cand.find(e => stem(e.path) === stem(want)) ?? (cand.length === 1 ? cand[0] : undefined);
    };
    for (const lay of es.filter(e => ext(e.path) === 'mds')) {
      const img = pick(dirOf(lay.path), stem(lay.path) + '.mdf', ['mdf']);
      if (img) { used.add(img); out.push({ name: img.path, entries: [img, lay] }); }
    }
    for (const cue of es.filter(e => ext(e.path) === 'cue')) out.push({ name: cue.path, entries: [cue] });
    // .bin/.img при .cue в том же каталоге — его; остальные — сами по себе
    const cueDirs = new Set(es.filter(e => ext(e.path) === 'cue').map(e => dirOf(e.path)));
    for (const img of images) if (!used.has(img) && !(cueDirs.has(dirOf(img.path)) && ext(img.path) !== 'mdf')) out.push({ name: img.path, entries: [img] });
    return out;
  },
  async open(c, ctx) {
    const [first, second] = c.entries;
    let tracks: ImageTrack[] = [], image = first, kind: string, music: SourceEntry[], dt: DataTrack;
    if (ext(first.path) === 'cue') {
      // .cue: файлы образа — рядом, по имени из FILE (без учёта регистра)
      const cue = parseCue(new TextDecoder().decode(await first.read()));
      const files = new Map<string, SourceEntry>();
      for (const fn of new Set(cue.map(t => t.file))) {
        const want = (dirOf(first.path) + normPath(fn)).toLowerCase();
        const f = ctx.entries.find(e => e.path.toLowerCase() === want);
        if (!f) throw new ImageError(`${first.path}: image file “${fn}” is missing`);
        files.set(fn, f);
      }
      tracks = cueLayout(cue, new Map([...files].map(([k, v]) => [k, v.size ?? 0])));
      const data = tracks.find(t => !t.audio);
      if (!data) throw new ImageError(`${first.path}: no data track in the image`);
      image = files.get(data.file)!;
      dt = await dataTrackFrom(await entryAccess(image), data, first.path);
      kind = 'bin+cue';
      music = [first, ...files.values()];
    } else if (second) {
      const raw = await entryAccess(image);
      tracks = parseMds(await second.read(), image.path, raw.size);
      const data = tracks.find(t => !t.audio);
      if (!data) throw new ImageError(`${second.path}: no data track in the image`);
      dt = await dataTrackFrom(raw, data, second.path);
      kind = 'mdf+mds';
      music = [image, second];
    } else {
      dt = await detectDataTrack(await entryAccess(image), image.path);
      kind = ext(image.path);
      music = [image];
    }
    const src = logicalSource(await entryAccess(image), dt);
    ctx.progress(`${c.name}: data track — ${dt.sectors} sectors of ${dt.sectorSize}${dt.mode ? `, Mode ${dt.mode}` : ''}` +
      (tracks.length ? `, ${count(tracks.filter(t => t.audio).length, 'audio track')}` : ''));
    const name = `${image.path.replace(/\.[^./]*$/, '')} (data track).iso`;
    // музыка — только из файлов пользователя (Blob): дорожки играются срезами образа
    const mf = music.every(e => e.blob) ? music.map(e => ({ name: e.path, blob: e.blob! })) : [];
    return { entries: [{ path: name, size: src.size, access: () => src, read: () => src.read(0, src.size) }], kind, tracks, music: mf };
  },
};

/** Wise-инсталлятор: .exe, сначала с «setup» в имени, потом крупные. */
export const wiseUnpacker: Unpacker = {
  kind: 'Wise', order: 50,
  claim: es => es.filter(e => ext(e.path) === 'exe')
    .sort((a, b) => Number(/setup/i.test(baseName(b.path))) - Number(/setup/i.test(baseName(a.path))) || (b.size ?? 0) - (a.size ?? 0))
    .map(e => ({ name: e.path, entries: [e] })),
  async open(c, ctx) {
    const w = await readWise(await entryAccess(c.entries[0]));
    ctx.progress(`${c.name}: Wise installer, ${count(w.files.length, 'file')}`);
    return { entries: w.files.map(f => ({ path: f.path, size: f.size, read: () => f.read() })) };
  },
};

/** Распознаватели по умолчанию. Свой вид источника — `[...DEFAULT_UNPACKERS, мой]`. */
export const DEFAULT_UNPACKERS: readonly Unpacker[] = [zipUnpacker, rawImageUnpacker, isoUnpacker, wiseUnpacker];

// ---------------------------------------------------------------- цепочка

export interface ChainStep { kind: string; name: string }

/** «mdf+mds (THEOCRACY_DISC2.mdf) → iso9660 → Wise (setup.EXE)». */
export function describeChain(chain: readonly ChainStep[]): string {
  return chain.length ? chain.map(s => `${s.kind} (${baseName(s.name)})`).join(' → ') : 'files as is';
}

/**
 * Каталог игры среди путей: корень по манифесту (findRoot) и доля обязательных файлов под ним не меньше `share`
 * (без обязательных в манифесте — хоть один файл). Иначе null. Так «Addon/data» на диске (чужие файлы data/…)
 * не принимается за игру.
 */
export function gameRootIn(paths: readonly string[], m: GameManifest, share = 0.5): string | null {
  const root = findRoot(paths, m);
  if (root === null) return null;
  if (!m.required.size) return root;
  const pre = root ? root.toLowerCase() + '/' : '';
  const have = new Set<string>();
  for (const p of paths) {
    const l = normPath(p).toLowerCase();
    if (!l.startsWith(pre)) continue;
    const canon = m.byLower.get(l.slice(pre.length));
    if (canon && m.required.has(canon)) have.add(canon);
  }
  return have.size >= share * m.required.size ? root : null;
}

export interface ExpandProgress { depth: number; message: string }

export interface ExpandOptions {
  unpackers?: readonly Unpacker[];
  /** Глубина вложенности контейнеров (образ → ISO → инсталлятор — 3). */
  maxDepth?: number;
  /** Сколько контейнеров раскрыть всего (защита от архивов-бомб и сотни .exe). */
  maxOpen?: number;
  /** Доля обязательных файлов, при которой каталог считается каталогом игры. */
  share?: number;
  onProgress?: (p: ExpandProgress) => void;
  /** Этап 61: каждый пройденный уровень (записи и цепочка до него) — ролики лежат в образе рядом с инсталлятором. */
  onLevel?: (entries: readonly SourceEntry[], chain: readonly ChainStep[]) => void;
}

export interface ExpandResult {
  /** Нашёлся каталог игры. */
  found: boolean;
  /** Записи уровня, где он нашёлся (для importUpload); не нашёлся — исходные записи. */
  entries: SourceEntry[];
  /** Корень игры среди путей entries ('' — сами пути). */
  root: string | null;
  /** Цепочка контейнеров до каталога игры. */
  chain: ChainStep[];
  /** describeChain(chain). */
  origin: string;
  /** Разметка дорожек образа на этой цепочке (у .iso — пусто) и файлы образа для importMusic. */
  tracks: ImageTrack[];
  music: MusicFile[];
  /** Что не удалось раскрыть (чужой .exe, битый образ) — для отчёта. */
  failures: { kind: string; name: string; message: string }[];
  /** Не нашлось (found: false), но где-то были файлы манифеста (часть игры, Addon/data) — лучший такой уровень: больше
   *  обязательных, затем больше путей манифеста. Для честного отчёта «чего не хватает» (этап 59, мягкая сверка). */
  partial: { entries: SourceEntry[]; root: string; chain: ChainStep[]; origin: string; required: number } | null;
}

/** Сколько путей манифеста (и обязательных) под корнем findRoot. */
function coverage(paths: readonly string[], m: GameManifest): { root: string; required: number; matched: number } | null {
  const root = findRoot(paths, m);
  if (root === null) return null;
  const pre = root ? root.toLowerCase() + '/' : '';
  let required = 0, matched = 0;
  for (const p of paths) {
    const l = normPath(p).toLowerCase();
    if (!l.startsWith(pre)) continue;
    const canon = m.byLower.get(l.slice(pre.length));
    if (!canon) continue;
    matched++;
    if (m.required.has(canon)) required++;
  }
  return { root, required, matched };
}

/** Раскрыть то, что дал пользователь, до каталога игры. Не нашлось — found: false и причины в failures. */
export async function expandSource(entries: readonly SourceEntry[], m: GameManifest, opts: ExpandOptions = {}): Promise<ExpandResult> {
  const unpackers = [...(opts.unpackers ?? DEFAULT_UNPACKERS)].sort((a, b) => a.order - b.order);
  const maxDepth = opts.maxDepth ?? 6, maxOpen = opts.maxOpen ?? 32, share = opts.share ?? 0.5;
  const failures: ExpandResult['failures'] = [];
  let opened = 0;
  type Found = Omit<ExpandResult, 'failures' | 'origin' | 'found' | 'partial'>;
  let best: (ExpandResult['partial'] & { matched: number }) | null = null;

  const visit = async (es: SourceEntry[], depth: number, chain: ChainStep[], tracks: ImageTrack[], music: MusicFile[]): Promise<Found | null> => {
    opts.onLevel?.(es, chain);
    const root = gameRootIn(es.map(e => e.path), m, share);
    if (root !== null) return { entries: es, root, chain, tracks, music };
    const cov = coverage(es.map(e => e.path), m);
    if (cov && (!best || cov.required > best.required || (cov.required === best.required && cov.matched > best.matched)))
      best = { entries: es, root: cov.root, chain, origin: describeChain(chain), required: cov.required, matched: cov.matched };
    if (depth >= maxDepth) return null;
    for (const u of unpackers) {
      for (const c of u.claim(es)) {
        if (opened >= maxOpen) { failures.push({ kind: u.kind, name: c.name, message: `already opened ${maxOpen} containers — not searching further` }); return null; }
        opened++;
        const ctx: UnpackContext = { entries: es, progress: message => opts.onProgress?.({ depth, message }) };
        ctx.progress(`${u.kind}: opening ${c.name}`);
        let r: Unpacked;
        try { r = await u.open(c, ctx); } catch (e) {
          failures.push({ kind: u.kind, name: c.name, message: e instanceof Error ? e.message : String(e) });
          continue;
        }
        const step = { kind: r.kind ?? u.kind, name: c.name };
        const found = await visit(r.entries, depth + 1, [...chain, step], r.tracks?.length ? r.tracks : tracks, [...music, ...r.music ?? []]);
        if (found) return found;
      }
    }
    return null;
  };
  const f = await visit([...entries], 0, [], [], []);
  const r = f ?? { entries: [...entries], root: null, chain: [], tracks: [], music: [] };
  const b = best as (NonNullable<ExpandResult['partial']> & { matched: number }) | null; // присваивается в замыкании visit
  const partial = f || !b ? null : { entries: b.entries, root: b.root, chain: b.chain, origin: b.origin, required: b.required };
  return { found: !!f, ...r, origin: describeChain(r.chain), failures, partial };
}
