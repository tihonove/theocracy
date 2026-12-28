// Музыка, принесённая пользователем (этап 22): файлы дорожек WAV/FLAC/Ogg и образ диска (.mdf+.mds, .mdf без .mds по
// таблице манифеста, .bin+.cue) → какая это дорожка → сверка с манифестом музыки → хранилище (MusicStore) → MusicSource.
//   Какая дорожка: по содержимому (точное число отсчётов WAV/FLAC, длительность Ogg ±0,25 с; у образа — номер в TOC),
//   не нашлось — по номеру в имени («track02», «02 - …», «Track 2»).
//   Сверка: WAV и образ — sha256 PCM (точно, = raw/audio); FLAC — MD5 PCM из STREAMINFO и число отсчётов (без декодирования;
//   MD5 записывает кодировщик); Ogg (с потерями) — только длительность, «не сверено побитно».
//   Хранение: Blob как есть (WAV/FLAC/Ogg — исходный файл; дорожка образа — заголовок WAV + срез образа); Blob в IndexedDB
//   браузер держит на диске, в куче — только PCM одной дорожки на время sha256 (≤ 51 МБ).

import { blobRef, MusicTrackMissing, type MusicManifest, type MusicManifestTrack, type MusicSource } from './music.ts';
import { CDDA, CDDA_FRAME, isPcm16, parseFlac, parseOgg, parseWav, trackFromName, wavHeader } from './music-formats.ts';
import { cueLayout, ImageError, parseCue, parseMds, trackPcm, type ImageTrack } from './music-image.ts';
import { count } from './count.ts';

// ---------------------------------------------------------------- хранилище

/** ok — совпало побитно; approx — с потерями, совпала длительность (не сверено побитно); bad — не совпало (играет всё равно). */
export type TrackStatus = 'ok' | 'approx' | 'bad';
export type VerifyMethod = 'sha256' | 'md5' | 'duration' | 'none';

export interface StoredTrack {
  status: TrackStatus;
  method: VerifyMethod;
  /** Из какого файла (для отчёта). */
  from: string;
  /** MIME для <audio>. */
  type: string;
  /** Почему не совпало / не сверено. */
  why?: string;
}

export interface MusicStoreMeta {
  /** id манифеста музыки, с которым сверяли; другой — хранилище считается пустым. */
  manifestId: string;
  tracks: Record<number, StoredTrack>;
}

export interface MusicStore {
  readonly kind: string;
  get(track: number): Promise<Blob | undefined>;
  put(track: number, data: Blob): Promise<void>;
  getMeta(): Promise<MusicStoreMeta | undefined>;
  setMeta(meta: MusicStoreMeta): Promise<void>;
  clear(): Promise<void>;
}

export function memoryMusicStore(): MusicStore {
  const blobs = new Map<number, Blob>();
  let meta: MusicStoreMeta | undefined;
  return {
    kind: 'memory',
    get: async t => blobs.get(t),
    async put(t, b) { blobs.set(t, b); },
    getMeta: async () => meta && structuredClone(meta),
    async setMeta(m) { meta = structuredClone(m); },
    async clear() { blobs.clear(); meta = undefined; },
  };
}

// ---------------------------------------------------------------- что принёс пользователь

/** Файл загрузки: имя (можно с путём) и данные. `File` подходит как есть. */
export interface MusicFile { readonly name: string; readonly blob: Blob }

export const filesAsMusic = (fs: Iterable<File>): MusicFile[] =>
  [...fs].map(f => ({ name: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, blob: f }));

const ext = (n: string) => /\.([^./\\]+)$/.exec(n)?.[1].toLowerCase() ?? '';
const stem = (n: string) => n.replace(/\\/g, '/').split('/').pop()!.replace(/\.[^.]*$/, '').toLowerCase();
const base = (n: string) => n.replace(/\\/g, '/').split('/').pop()!.toLowerCase();

const TRACK_EXT = new Set(['wav', 'flac', 'ogg', 'oga', 'opus']);
const IMAGE_EXT = new Set(['mdf', 'bin', 'img']);
const LAYOUT_EXT = new Set(['mds', 'cue']);
/** Файл, который загрузчик музыки может принять (для фильтра выбора файлов). */
/** Отдельный файл дорожки (не образ и не разметка). */
export const isTrackFile = (name: string): boolean => TRACK_EXT.has(ext(name));
export const isMusicFile = (name: string): boolean => { const e = ext(name); return TRACK_EXT.has(e) || IMAGE_EXT.has(e) || LAYOUT_EXT.has(e); };
/** Этап 106: звук игры (каталог data/sounds/), а не дорожка CD — в папке установленной игры их полторы сотни .wav. */
export const isGameSound = (path: string): boolean => /(^|[\\/])data[\\/]sounds[\\/]/i.test(path);
/** Мета без звуков игры, принятых за дорожки импортом папки до этапа 106 (хранилище игрока лечится само). */
export function withoutGameSounds(meta: MusicStoreMeta | undefined): MusicStoreMeta | undefined {
  return meta && { ...meta, tracks: Object.fromEntries(Object.entries(meta.tracks).filter(([, t]) => t.status !== 'bad' || !isGameSound(t.from))) };
}
export const MUSIC_ACCEPT = '.wav,.flac,.ogg,.oga,.opus,.mdf,.mds,.bin,.img,.cue';

/** Допуск длительности для Ogg (с потерями): ближайшие по длине дорожки диска различаются на 1,33 с (3 и 6). */
export const OGG_TOLERANCE_S = 0.25;
const HEAD = 1 << 18, TAIL = 1 << 16; // сколько читать с начала (заголовки, ID3) и с конца (последняя страница Ogg)

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
async function sha256Blob(b: Blob): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()));
  return [...d].map(x => x.toString(16).padStart(2, '0')).join('');
}

interface Verdict { status: TrackStatus; method: VerifyMethod; why?: string }
interface Candidate { track: number | null; name: string; data: Blob; type: string; verify(e: MusicManifestTrack): Promise<Verdict> }

const RANK: Record<TrackStatus, number> = { bad: 0, approx: 1, ok: 2 };

/** Дорожка манифеста по числу отсчётов (точно) или длительности (± допуск, ближайшая). */
function byLength(m: MusicManifest, samples: number | null, seconds: number | null): number | null {
  let best: number | null = null, d = Infinity;
  for (const t of m.json.tracks) {
    if (samples !== null && t.samples === samples) return t.track;
    if (seconds !== null) { const x = Math.abs(t.samples / m.json.pcm.rate - seconds); if (x <= OGG_TOLERANCE_S && x < d) { d = x; best = t.track; } }
  }
  return best;
}
const named = (m: MusicManifest, name: string) => { const n = trackFromName(name); return n !== null && m.byTrack.has(n) ? n : null; };

/** PCM CD-DA → вердикт по sha256. */
async function verifyPcm(pcm: Blob, e: MusicManifestTrack): Promise<Verdict> {
  if (pcm.size !== e.samples * CDDA_FRAME) return { status: 'bad', method: 'sha256', why: `length ${count(pcm.size / CDDA_FRAME, 'sample')}, expected ${e.samples}` };
  return await sha256Blob(pcm) === e.pcmSha256 ? { status: 'ok', method: 'sha256' } : { status: 'bad', method: 'sha256', why: 'PCM sha256 mismatch' };
}

async function wavCandidate(f: MusicFile, m: MusicManifest): Promise<Candidate> {
  const w = parseWav(await bytes(f.blob.slice(0, HEAD)), f.blob.size);
  const cd = w && isPcm16(w) && w.rate === CDDA.rate && w.channels === CDDA.channels;
  const pcm = w ? f.blob.slice(w.dataOffset, w.dataOffset + w.dataSize) : null;
  return {
    track: (cd ? byLength(m, w.dataSize / CDDA_FRAME, null) : null) ?? named(m, f.name), name: f.name, data: f.blob, type: 'audio/wav',
    verify: async e => !w ? { status: 'bad', method: 'none', why: 'could not parse the WAV header' }
      : !cd ? { status: 'bad', method: 'none', why: `not CD-DA: ${w.rate} Hz, ${w.bits} bits, ${count(w.channels, 'channel')}` } : verifyPcm(pcm!, e),
  };
}

async function flacCandidate(f: MusicFile, m: MusicManifest): Promise<Candidate> {
  const fl = parseFlac(await bytes(f.blob.slice(0, HEAD)));
  const cd = fl && fl.rate === CDDA.rate && fl.channels === CDDA.channels && fl.bits === CDDA.bits;
  return {
    track: (cd ? byLength(m, fl.samples, null) : null) ?? named(m, f.name), name: f.name, data: f.blob, type: 'audio/flac',
    async verify(e) {
      if (!fl) return { status: 'bad', method: 'none', why: 'could not parse the FLAC STREAMINFO' };
      if (!cd) return { status: 'bad', method: 'none', why: `not CD-DA: ${fl.rate} Hz, ${fl.bits} bits, ${count(fl.channels, 'channel')}` };
      if (fl.samples !== e.samples) return { status: 'bad', method: 'md5', why: `length ${count(fl.samples, 'sample')}, expected ${e.samples}` };
      if (/^0+$/.test(fl.md5)) return { status: 'approx', method: 'duration', why: 'the FLAC has no MD5 — only the length matches' };
      return fl.md5 === e.pcmMd5 ? { status: 'ok', method: 'md5' } : { status: 'bad', method: 'md5', why: 'PCM MD5 (STREAMINFO) mismatch' };
    },
  };
}

async function oggCandidate(f: MusicFile, m: MusicManifest): Promise<Candidate> {
  const o = parseOgg(await bytes(f.blob.slice(0, HEAD)), await bytes(f.blob.slice(Math.max(0, f.blob.size - TAIL))));
  return {
    track: (o ? byLength(m, null, o.seconds) : null) ?? named(m, f.name), name: f.name, data: f.blob, type: 'audio/ogg',
    async verify(e) {
      if (!o) return { status: 'bad', method: 'none', why: 'not Ogg Opus/Vorbis' };
      const want = e.samples / m.json.pcm.rate, d = o.seconds - want;
      return Math.abs(d) <= OGG_TOLERANCE_S
        ? { status: 'approx', method: 'duration', why: `${o.codec}, lossy — not compared bit by bit` }
        : { status: 'bad', method: 'duration', why: `duration ${o.seconds.toFixed(2)} s, expected ${want.toFixed(2)} s` };
    },
  };
}

function imageCandidates(image: MusicFile, tracks: readonly ImageTrack[], m: MusicManifest, via: string): Candidate[] {
  return tracks.filter(t => t.audio && m.byTrack.has(t.track)).map(t => {
    const pcm = trackPcm(image.blob, t);
    return { track: t.track, name: `${image.name} (${via}, track ${t.track})`, data: new Blob([wavHeader(pcm.size) as Uint8Array<ArrayBuffer>, pcm], { type: 'audio/wav' }),
      type: 'audio/wav', verify: e => verifyPcm(pcm, e) };
  });
}

/** Известный образ без разметки: таблица дорожек из манифеста (смещения в .mdf, секторы). */
const knownLayout = (m: MusicManifest, file: string): ImageTrack[] =>
  m.json.tracks.filter(t => t.imageOffset >= 0).map(t => ({ track: t.track, audio: true, file, offset: t.imageOffset, sectors: t.sectors, sectorSize: m.json.image!.sectorSize }));

// ---------------------------------------------------------------- отчёт

export interface TrackReport { track: number; status: TrackStatus | 'missing'; method?: VerifyMethod; from?: string; why?: string }

export interface MusicReport {
  /** По хранилищу: каждая дорожка манифеста. */
  tracks: TrackReport[];
  ok: number[];
  /** Приняты без побитной сверки (с потерями). */
  approx: number[];
  mismatched: number[];
  missing: number[];
  /** Все дорожки на месте и сверены (ok или approx). */
  complete: boolean;
}

export interface MusicImportReport extends MusicReport {
  /** Эта загрузка: что принято (дорожка ← файл, вердикт). */
  accepted: { track: number; status: TrackStatus; method: VerifyMethod; from: string; why?: string; kept?: boolean }[];
  /** Файлы, в которых не нашлось дорожки (или образ без разметки). */
  rejected: { name: string; why: string }[];
  /** Не музыка (другие расширения). */
  ignored: string[];
  errors: string[];
}

/** « (таблица манифеста, дорожка N)» и «, дорожка N)» в имени источника — записано до этапа 106 (сайт был по-русски). */
const OLD_TABLE = / \(\u0442\u0430\u0431\u043b\u0438\u0446\u0430 \u043c\u0430\u043d\u0438\u0444\u0435\u0441\u0442\u0430(?=, )/;
const OLD_TRACK = /, \u0434\u043e\u0440\u043e\u0436\u043a\u0430 (?=\d+\)$)/;

export function musicReport(m: MusicManifest, meta?: MusicStoreMeta): MusicReport {
  const have = meta && meta.manifestId === m.id ? meta.tracks : {};
  const tracks: TrackReport[] = m.json.tracks.map(t => {
    const s = have[t.track];
    return s ? { track: t.track, status: s.status, method: s.method, from: s.from.replace(OLD_TABLE, ' (track list').replace(OLD_TRACK, ', track '), why: s.why } : { track: t.track, status: 'missing' };
  });
  const of = (st: TrackReport['status']) => tracks.filter(t => t.status === st).map(t => t.track);
  const r = { tracks, ok: of('ok'), approx: of('approx'), mismatched: of('bad'), missing: of('missing') };
  return { ...r, complete: r.missing.length === 0 && r.mismatched.length === 0 };
}

export interface MusicImportProgress { done: number; total: number; name: string }

/**
 * Принять загрузку: найти дорожки (файлы и образы), сверить, сложить в хранилище. Загрузки копятся; дорожка в хранилище
 * заменяется, только если новая сверена не хуже (ok > approx > bad).
 */
export async function importMusic(files: readonly MusicFile[], m: MusicManifest, store: MusicStore,
  onProgress?: (p: MusicImportProgress) => void): Promise<MusicImportReport> {
  const old = await store.getMeta();
  if (old && old.manifestId !== m.id) await store.clear();
  const tracks: MusicStoreMeta['tracks'] = old && old.manifestId === m.id ? { ...old.tracks } : {};
  const rejected: MusicImportReport['rejected'] = [], ignored: string[] = [], errors: string[] = [];
  const cands: Candidate[] = [];
  const guard = async (name: string, f: () => Promise<void>) => {
    try { await f(); } catch (e) { errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`); }
  };

  // образы: .mds → .mdf (то же имя или единственный), .cue → файлы по именам; остальные .mdf/.bin — по манифесту
  const images = files.filter(f => IMAGE_EXT.has(ext(f.name)));
  const used = new Set<MusicFile>();
  const pickImage = (want: string, exts: string[]) => {
    const same = images.filter(f => base(f.name) === want.toLowerCase());
    if (same.length) return same[0];
    const byStem = images.filter(f => stem(f.name) === stem(want) && exts.includes(ext(f.name)));
    if (byStem.length) return byStem[0];
    const any = images.filter(f => exts.includes(ext(f.name)) && !used.has(f));
    return any.length === 1 ? any[0] : undefined;
  };
  for (const lay of files.filter(f => LAYOUT_EXT.has(ext(f.name)))) await guard(lay.name, async () => {
    if (ext(lay.name) === 'mds') {
      const img = pickImage(stem(lay.name) + '.mdf', ['mdf']);
      if (!img) { rejected.push({ name: lay.name, why: 'the .mdf that goes with this file is missing' }); return; }
      used.add(img);
      cands.push(...imageCandidates(img, parseMds(await bytes(lay.blob), img.name, img.blob.size), m, base(lay.name)));
    } else {
      const cue = parseCue(new TextDecoder().decode(await bytes(lay.blob)));
      const named2 = new Map<string, MusicFile>();
      for (const fn of new Set(cue.map(t => t.file))) {
        const img = pickImage(base(fn), ['bin', 'img']);
        if (!img) throw new ImageError(`image file “${fn}” is missing`);
        used.add(img); named2.set(fn, img);
      }
      const layout = cueLayout(cue, new Map([...named2].map(([k, v]) => [k, v.blob.size])));
      for (const [fn, img] of named2) cands.push(...imageCandidates(img, layout.filter(t => t.file === fn), m, base(lay.name)));
    }
  });
  for (const img of images.filter(f => !used.has(f))) {
    if (m.json.image && img.blob.size === m.json.image.size) cands.push(...imageCandidates(img, knownLayout(m, img.name), m, 'track list'));
    else rejected.push({ name: img.name, why: 'an image without .mds/.cue, and its size does not match the known disc' });
  }
  // отдельные файлы дорожек
  for (const f of files) {
    const e = ext(f.name);
    if (IMAGE_EXT.has(e) || LAYOUT_EXT.has(e)) continue;
    if (!TRACK_EXT.has(e)) { ignored.push(f.name); continue; }
    await guard(f.name, async () => { cands.push(await (e === 'wav' ? wavCandidate(f, m) : e === 'flac' ? flacCandidate(f, m) : oggCandidate(f, m))); });
  }

  const accepted: MusicImportReport['accepted'] = [];
  let done = 0;
  for (const c of cands) {
    onProgress?.({ done: done++, total: cands.length, name: c.name });
    if (c.track === null) { rejected.push({ name: c.name, why: 'unrecognised track: neither its length nor the number in its name matches tracks 2–8' }); continue; }
    const e = m.byTrack.get(c.track)!;
    await guard(c.name, async () => {
      const v = await c.verify(e);
      const prev = tracks[c.track!];
      const kept = !!prev && RANK[prev.status] > RANK[v.status];
      accepted.push({ track: c.track!, ...v, from: c.name, ...(kept ? { kept } : {}) });
      if (kept) return;
      await store.put(c.track!, c.data);
      tracks[c.track!] = { ...v, from: c.name, type: c.type };
    });
  }
  onProgress?.({ done, total: cands.length, name: '' });
  const meta: MusicStoreMeta = { manifestId: m.id, tracks };
  await store.setMeta(meta);
  return { ...musicReport(m, meta), accepted, rejected, ignored, errors };
}

/** Музыка из хранилища как MusicSource (все сохранённые дорожки, в т. ч. несовпавшие — играют). */
export function storedMusic(store: MusicStore, meta: MusicStoreMeta): MusicSource {
  const list = Object.keys(meta.tracks).map(Number).sort((a, b) => a - b);
  const origin = `your music (${store.kind})`;
  const get = async (t: number) => {
    const b = meta.tracks[t] ? await store.get(t) : undefined;
    if (!b) throw new MusicTrackMissing(t, origin);
    return b;
  };
  return {
    origin,
    tracks: () => list,
    has: t => t in meta.tracks,
    read: get,
    open: async t => blobRef(await get(t), meta.tracks[t].type),
  };
}
