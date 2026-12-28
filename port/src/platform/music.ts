// Шов «источник музыки» (этап 22) — необязательный набор того же шва, что файлы игры (files.ts): «список дорожек +
// чтение дорожки по номеру». Музыка оригинала — дорожки CD-DA 2–8; нет музыки — источник пуст, это не ошибка.
// Реализации: память (тесты), сервер по адресу и манифесту (здесь); принесённые пользователем (файлы дорожек, образ
// .mdf/.mds, .bin/.cue; хранение в IndexedDB) — ./music-import.ts, ./music-idb.ts. Проигрыватель — ./webmusic.ts.
// Манифест музыки — stages/22-music/out/music-manifest.json (строит port/scripts/gen-music.ts из raw/audio).

import type { LocalCopy } from './cache.ts';

// ---------------------------------------------------------------- манифест

export interface MusicManifestTrack {
  track: number;
  /** Стереоотсчётов 44100 Гц (= байт PCM / 4). */
  samples: number;
  /** Секторов CD (= байт PCM / 2352). */
  sectors: number;
  /** sha256 и MD5 PCM дорожки (16 LE стерео, без заголовка WAV): sha256 — сверка WAV и образа, MD5 — FLAC (STREAMINFO). */
  pcmSha256: string;
  pcmMd5: string;
  /** Где дорожка в известном образе диска (`image`): LBA и смещение в .mdf — образ без .mds режется по ним. */
  lba: number;
  imageOffset: number;
  /** Сжатый файл на сервере (относительно каталога музыки), его размер и sha256. */
  file: string;
  size: number;
  sha256: string;
}

export interface MusicManifestJson {
  format: 1;
  /** Версия манифеста в сборке (node/site-manifest.ts); нет — sha256 текста. */
  id?: string;
  source?: string;
  /** Чем сжато для сервера. */
  codec: { name: string; container: string; bitrateKbps: number; encoder: string };
  pcm: { rate: number; channels: number; bits: number };
  /** Известный образ (.mdf): размер и длина сектора — для разрезки без .mds. */
  image?: { name: string; size: number; sectorSize: number };
  tracks: MusicManifestTrack[];
}

export interface MusicManifest {
  /** Версия (sha256 исходного текста); хранилище с другой версией считается пустым. */
  readonly id: string;
  readonly json: MusicManifestJson;
  readonly byTrack: ReadonlyMap<number, MusicManifestTrack>;
}

export const MUSIC_MANIFEST_FILE = 'music-manifest.json';
/** Каталог музыки на сервере (дев-сервер и preview, ./node/music-plugin.ts). */
export const MUSIC_URL = '/music/';

export async function parseMusicManifest(text: string): Promise<MusicManifest> {
  const json = JSON.parse(text) as MusicManifestJson;
  if (json.format !== 1 || !Array.isArray(json.tracks)) throw new Error('music list: unknown format');
  const byTrack = new Map(json.tracks.map(t => [t.track, t]));
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return { id: json.id ?? [...d].map(b => b.toString(16).padStart(2, '0')).join(''), json, byTrack };
}

// ---------------------------------------------------------------- источник

/** Дорожка для проигрывателя: адрес (http или blob:) и тип; `release` — освободить blob-адрес. */
export interface MusicTrackRef { url: string; type: string; release(): void }

export interface MusicSource {
  /** Откуда музыка: для отчётов и лаборатории. */
  readonly origin: string;
  /** Номера доступных дорожек (по возрастанию); пусто — музыки нет. */
  tracks(): readonly number[];
  has(track: number): boolean;
  /** Данные дорожки (сжатые или WAV — как лежат); нет — MusicTrackMissing. */
  read(track: number): Promise<Blob>;
  /** Адрес для <audio>: сервер — прямой (потоково, Range), остальные — blob:. Нет — MusicTrackMissing. */
  open(track: number): Promise<MusicTrackRef>;
}

export class MusicTrackMissing extends Error {
  readonly track: number;
  constructor(track: number, origin: string) {
    super(`No music track ${track} (${origin})`);
    this.name = 'MusicTrackMissing';
    this.track = track;
  }
}

/** Пустой источник: музыки нет (`why` — почему, для отчёта). */
export function noMusic(why = 'no music'): MusicSource {
  return {
    origin: why,
    tracks: () => [],
    has: () => false,
    read: async t => { throw new MusicTrackMissing(t, why); },
    open: async t => { throw new MusicTrackMissing(t, why); },
  };
}

/** blob: адрес дорожки (URL.createObjectURL — браузер и node). */
export function blobRef(b: Blob, type: string): MusicTrackRef {
  const u = URL.createObjectURL(b);
  return { url: u, type, release: () => URL.revokeObjectURL(u) };
}

/** Источник в памяти (тесты, node): номер → данные и тип. */
export function memoryMusic(tracks: Record<number, { data: Uint8Array | Blob; type?: string }>, origin = 'memory'): MusicSource {
  const map = new Map(Object.entries(tracks).map(([k, v]) => [Number(k), v]));
  const list = [...map.keys()].sort((a, b) => a - b);
  const get = (t: number) => {
    const e = map.get(t);
    if (!e) throw new MusicTrackMissing(t, origin);
    const type = e.type ?? 'audio/wav';
    return { blob: e.data instanceof Blob ? e.data : new Blob([e.data as Uint8Array<ArrayBuffer>], { type }), type };
  };
  return {
    origin,
    tracks: () => list,
    has: t => map.has(t),
    read: async t => get(t).blob,
    open: async t => { const g = get(t); return blobRef(g.blob, g.type); },
  };
}

// ---------------------------------------------------------------- сервер

export interface MusicServerOptions {
  /** Каталог музыки на сервере, с «/» в конце (`/music/`). */
  base: string;
  fetch?: typeof fetch;
  /** Этап 56: локальная копия (./cache.ts): дорожка качается целиком один раз, дальше играет из копии (blob:). */
  cache?: LocalCopy;
}

/** Тип сжатых дорожек по контейнеру манифеста. */
export const mimeOf = (file: string): string =>
  /\.(opus|ogg|oga)$/i.test(file) ? 'audio/ogg' : /\.flac$/i.test(file) ? 'audio/flac' : /\.wav$/i.test(file) ? 'audio/wav' : 'application/octet-stream';

/**
 * Музыка с сервера: манифест `<base>music-manifest.json` (плагин отдаёт только дорожки, чьи файлы есть). Нет манифеста
 * (404), сеть недоступна, манифест пуст — «музыки нет» (пустой источник с причиной), не ошибка.
 */
export async function serverMusic(opts: MusicServerOptions): Promise<{ source: MusicSource; manifest: MusicManifest | null }> {
  const f = opts.fetch ?? fetch;
  const base = opts.base.endsWith('/') ? opts.base : opts.base + '/';
  let manifest: MusicManifest;
  try {
    const res = await f(base + MUSIC_MANIFEST_FILE, opts.cache ? { cache: 'no-cache' } : undefined);
    if (!res.ok) return { source: noMusic(`cannot load ${base}${MUSIC_MANIFEST_FILE} — HTTP ${res.status}`), manifest: null };
    manifest = await parseMusicManifest(await res.text());
  } catch (e) {
    return { source: noMusic(`cannot load the music: ${e instanceof Error ? e.message : String(e)}`), manifest: null };
  }
  const origin = `server ${base}`;
  const list = [...manifest.byTrack.keys()].sort((a, b) => a - b);
  const url = (t: number) => {
    const e = manifest.byTrack.get(t);
    if (!e) throw new MusicTrackMissing(t, origin);
    return { url: base + e.file.split('/').map(encodeURIComponent).join('/'), type: mimeOf(e.file), file: e.file, sha256: e.sha256 };
  };
  const cache = opts.cache;
  cache?.prune(base, new Map(manifest.json.tracks.map(t => [t.file, t.sha256])));
  // с копией: дорожка — из копии; нет — целиком с сервера (кладётся в копию); сеть подвела — прямой адрес, как без копии
  const local = async (t: number): Promise<Uint8Array | null> => {
    const u = url(t);
    const kept = await cache!.get(base + u.file, u.sha256);
    if (kept) return kept;
    const res = await f(u.url);
    if (!res.ok) throw new MusicTrackMissing(t, `${origin}, HTTP ${res.status}`);
    const b = new Uint8Array(await res.arrayBuffer());
    cache!.put(base + u.file, u.sha256, b);
    return b;
  };
  return {
    manifest,
    source: {
      origin,
      tracks: () => list,
      has: t => manifest.byTrack.has(t),
      async read(t) {
        const u = url(t);
        if (cache) return new Blob([(await local(t))! as Uint8Array<ArrayBuffer>], { type: u.type });
        const res = await f(u.url);
        if (!res.ok) throw new MusicTrackMissing(t, `${origin}, HTTP ${res.status}`);
        return new Blob([await res.arrayBuffer()], { type: u.type });
      },
      async open(t) {
        const u = url(t);
        if (cache) {
          const b = await local(t).catch(() => null);
          if (b) return blobRef(new Blob([b as Uint8Array<ArrayBuffer>], { type: u.type }), u.type);
        }
        return { url: u.url, type: u.type, release: () => {} };
      },
    },
  };
}
