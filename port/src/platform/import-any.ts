// «Принеси что угодно» одним действием (этап 59): файлы пользователя (папка, zip, образ .iso / .mdf+.mds / .bin+.cue,
// setup.exe) → цепочка источников (source.ts, expandSource) → файлы игры (importUpload, мягкая сверка) → музыка из того
// же образа (importMusic) → записи реестра наборов (sets.ts). Этап 61: ролики `movie/*.mpg` с любого уровня цепочки — фоном
// (video/import.ts: копирование исходников, затем очередь перекодирования); импорт игры их не ждёт. Место — заранее (estimate) и при записи (QuotaError).
// Чистый код: в node — с хранилищами в памяти (тесты), в браузере — IndexedDB (lab/boot.ts).

import { describeChain, expandSource, type ExpandResult, type SourceEntry, type Unpacker } from './source.ts';
import { importUpload, type GameManifest, type UploadReport } from './upload.ts';
import type { FileStore } from './store.ts';
import { isGameSound, isMusicFile, isTrackFile, type MusicFile, type MusicImportReport } from './music-import.ts';
import type { UserMusic } from './music-open.ts';
import { ensureSpace, isQuotaError, type StorageProbe } from './quota.ts';
import { gameSetRecord, musicSetRecord, type SetRecord, type SetRegistry } from './sets.ts';
import { findVideoSources, videoFoundText, type VideoCopyReport, type VideoSource } from './video/import.ts';

export interface ImportAnyProgress {
  stage: 'expand' | 'game' | 'music';
  message: string;
  done?: number;
  total?: number;
}

export interface ImportAnyDeps {
  manifest: GameManifest;
  store: FileStore;
  /** Загрузчик музыки (режим user); нет — музыка не импортируется. */
  music?: UserMusic | null;
  sets?: SetRegistry;
  storage?: StorageProbe;
  unpackers?: readonly Unpacker[];
  onProgress?: (p: ImportAnyProgress) => void;
  /** Этап 61: библиотека роликов (копирование исходников + очередь); нет — ролики не импортируются. */
  videos?: VideoImportTarget | null;
}

/** Куда класть ролики (video/library-core.ts, VideoLibraryHandle). */
export interface VideoImportTarget {
  readonly canEncode: boolean;
  importSources(files: readonly VideoSource[], opts?: { storage?: StorageProbe }): Promise<VideoCopyReport>;
}

export interface ImportAnyResult {
  expand: ExpandResult;
  /** Отчёт по файлам игры; null — файлов игры в выбранном не нашлось (или не записались: gameError). */
  game: UploadReport | null;
  /** Почему файлов игры нет / не записались (по-русски). */
  gameError: string | null;
  /** Этап 102: файлы игры не записались — не хватило места в хранилище браузера (QuotaError); лаунчер говорит «что делать». */
  gameQuota?: boolean;
  music: MusicImportReport | null;
  /** Строка о музыке: что подхватилось, «музыки в образе нет» и т. п. */
  musicNote: string;
  /** Этап 61: найденные ролики. */
  videoSources: VideoSource[];
  /** Копирование роликов идёт фоном (импорт его не ждёт); null — не копируются. Не отклоняется. */
  videos: Promise<VideoCopyReport> | null;
  /** Строка о роликах сразу после импорта («найдено …, копирую фоном», «роликов нет», «браузер не умеет кодировать»). */
  videoNote: string;
}

const KIND_OF_TOP = (es: readonly SourceEntry[]): string => {
  const tops = [...new Set(es.map(e => e.path.split('/')[0]))];
  return tops.length <= 3 ? tops.join(', ') : `${tops.slice(0, 3).join(', ')} and ${tops.length - 3} more`; // число: имён в строке
};

/** Понятное сообщение «файлов игры не нашлось» с причинами из failures. */
export function notFoundMessage(r: ExpandResult): string {
  const why = r.failures.map(f => `${f.kind} (${f.name.split('/').pop()}): ${f.message}`);
  return 'No Theocracy game files were found in your selection. Use the installed game folder (the one with data/ inside), a zip of it, ' +
    'a disc image (.iso, .mdf + .mds, .bin + .cue) or setup.exe from the disc.' + (why.length ? ` Could not open: ${why.join('; ')}.` : '');
}

/** Частичная находка, которую не пишем: где, сколько обязательных, каких нет (первые). */
function partialNote(p: NonNullable<ExpandResult['partial']>, m: GameManifest): string {
  const pre = p.root ? p.root.toLowerCase() + '/' : '';
  const have = new Set(p.entries.map(e => e.path.toLowerCase()).filter(l => l.startsWith(pre)).map(l => m.byLower.get(l.slice(pre.length))));
  const missing = [...m.required].filter(x => !have.has(x));
  const SHOW = 5; // число: путей в сообщении
  return `Only some of the game files were found (${p.origin === 'files as is' ? 'in your selection' : p.origin}${p.root ? `, “${p.root}”` : ''}): ` +
    `${m.required.size - missing.length} of ${m.required.size} required; missing, for example: ${missing.slice(0, SHOW).join(', ')}` +
    `${missing.length > SHOW ? ` and ${missing.length - SHOW} more` : ''}. Nothing was saved — files imported earlier are untouched.`;
}

const SECTOR = 2352; // число: байт в секторе CD-DA

/** Сколько места займёт музыка: дорожки образа (секторы) или сами файлы дорожек. */
function musicNeed(files: readonly MusicFile[], r: ExpandResult, music: UserMusic): number {
  const isImage = (n: string) => /\.(mdf|bin|img)$/i.test(n);
  const audio = r.tracks.filter(t => t.audio);
  const image = files.some(f => isImage(f.name))
    ? (audio.length ? audio.reduce((a, t) => a + t.sectors * SECTOR, 0) : music.manifest.json.tracks.reduce((a, t) => a + t.sectors * SECTOR, 0))
    : 0;
  return image + files.filter(f => !isImage(f.name) && !/\.(mds|cue)$/i.test(f.name)).reduce((a, f) => a + f.blob.size, 0);
}

/** Строка о результате музыки. */
function musicLine(rep: MusicImportReport): string {
  const took = rep.accepted.filter(a => !a.kept);
  if (!took.length) return `the music was not imported: ${[...rep.rejected.map(x => `${x.name}: ${x.why}`), ...rep.errors].join('; ') || 'no tracks found'}`;
  const ok = took.filter(a => a.status === 'ok').length;
  return `music imported: ${took.length === 1 ? 'track' : 'tracks'} ${took.map(a => a.track).join(', ')}; exact matches: ${ok}` +
    (rep.errors.length ? `; errors: ${rep.errors.join('; ')}` : '');
}

export async function importAny(entries: readonly SourceEntry[], d: ImportAnyDeps): Promise<ImportAnyResult> {
  const say = (p: ImportAnyProgress) => d.onProgress?.(p);
  const levels: { entries: readonly SourceEntry[]; origin: string; zip: boolean }[] = [];
  const r = await expandSource(entries, d.manifest, { unpackers: d.unpackers, onProgress: p => say({ stage: 'expand', message: p.message }),
    onLevel: (es, chain) => levels.push({ entries: es, origin: chain.length ? describeChain(chain) : 'files', zip: chain.length > 0 && chain.every(c => c.kind === 'zip') }) });
  // Писать в хранилище — только найденный каталог игры или частичный каталог верхнего уровня (папка / zip пользователя:
  // неполную папку можно докладывать второй загрузкой). Частичная находка внутри образа или инсталлятора, который не
  // раскрылся (битый диск, Addon/data), в хранилище и реестр не пишется — только сообщение, чего не хватает.
  const p = r.partial;
  const level = r.found ? { entries: r.entries, origin: r.origin }
    : p && p.chain.every(s => s.kind === 'zip') ? p : null;
  let game: UploadReport | null = null, gameError: string | null = null, gameQuota = false;
  if (level) {
    const origin = level.origin === 'files as is' ? 'files' : level.origin;
    try {
      game = await importUpload(level.entries, d.manifest, d.store,
        p => say({ stage: 'game', message: p.path ? `game files: ${p.done} of ${p.total} — ${p.path}` : `game files: ${p.done} of ${p.total}`, done: p.done, total: p.total }),
        { storage: d.storage, origin });
      // часть игры (zip с частью файлов): отчёт скажет, чего нет; что не открылось — сюда
      if (!r.found && r.failures.length) gameError = notFoundMessage(r);
    } catch (e) {
      if (!isQuotaError(e)) throw e;
      gameError = (e as Error).message;
      gameQuota = true;
    }
    const meta = await d.store.getMeta();
    if (d.sets && meta && meta.manifestId === d.manifest.id && Object.keys(meta.status).length)
      await d.sets.record(gameSetRecord(d.manifest, meta, { kind: origin, name: KIND_OF_TOP(entries) }));
  } else gameError = notFoundMessage(r) + (p ? ' ' + partialNote(p, d.manifest) : '');

  // музыка: файлы образа из цепочки; игра нашлась на верхнем уровне (папка + образ рядом) — сами файлы пользователя
  let music: MusicImportReport | null = null, musicNote = '';
  // (или только музыка); образ, который не открылся (испорчен), музыкой не считается. Отдельные дорожки (WAV/FLAC/OGG),
  // выбранные вместе с образом, — берутся всегда.
  const loose = r.chain.length === 0 && r.failures.length === 0;
  const files: MusicFile[] = [...r.music];
  const taken = new Set(files.map(f => f.blob));
  // этап 106: звуки самой игры (<корень>/data/sounds/**/horn2.wav) — не дорожки, хотя номер в имени есть
  for (const e of entries) if (e.blob && !taken.has(e.blob) && !isGameSound(e.path) && (loose ? isMusicFile(e.path) : isTrackFile(e.path))) { files.push({ name: e.path, blob: e.blob }); taken.add(e.blob); }
  // этап 106: дорожки внутри zip — копия игры из Steam: рядом с data/ лежат music/Track02…08.flac; хранятся сжатыми, как были
  const unread: string[] = [];
  if (d.music) for (const l of levels) if (l.zip) for (const e of l.entries) if (!e.blob && isTrackFile(e.path) && !isGameSound(e.path)) {
    try { files.push({ name: e.path, blob: new Blob([await e.read() as Uint8Array<ArrayBuffer>]) }); }
    catch (x) { unread.push(`${e.path}: ${x instanceof Error ? x.message : String(x)}`); }
  }
  if (!d.music) musicNote = files.length ? 'music: this build has no music list, so music is not imported' : '';
  else if (!files.length) {
    const iso = r.chain.some(s => s.kind === 'iso9660') && !r.tracks.some(t => t.audio);
    musicNote = unread.length ? `could not read the music: ${unread.join('; ')}` : iso ? 'no music in the image (an .iso has only the data track) — the game runs without it; you can add tracks 2–8 separately under “Music”' : '';
  } else {
    try {
      await ensureSpace(d.storage, 'music', musicNeed(files, r, d.music));
      music = await d.music.add(files, p => say({ stage: 'music', message: p.name ? `music: ${p.done} of ${p.total} — ${p.name}` : `music: ${p.done} of ${p.total}`, done: p.done, total: p.total }));
      musicNote = musicLine(music);
      if (unread.length) musicNote += `; could not read: ${unread.join('; ')}`;
      if (music.errors.some(x => /quota/i.test(x))) musicNote += ' — out of browser storage space';
    } catch (e) {
      if (!isQuotaError(e)) throw e;
      musicNote = `the music was not saved: ${(e as Error).message}`;
    }
    if (d.sets) {
      const rec: SetRecord | null = await musicSetRecord(d.music.manifest, d.music.store, { kind: r.music.length ? r.origin.split(' → ')[0] : 'files', name: KIND_OF_TOP(entries) });
      if (rec && rec.files) await d.sets.record(rec);
    }
  }
  // ролики: фоном, после игры и музыки (чтение образа не делится с импортом игры)
  const videoSources = findVideoSources(levels);
  let videos: Promise<VideoCopyReport> | null = null, videoNote = '';
  if (!videoSources.length) videoNote = game || r.chain.length ? 'no movies in your selection (no movie/ folder) — the game runs without them' : '';
  else if (!d.videos) videoNote = '';
  else if (!d.videos.canEncode) videoNote = 'movies: this browser cannot encode video — the game runs without them';
  else {
    videoNote = `movies: ${videoFoundText(videoSources)} — copying to browser storage in the background, no need to wait`; // этап 97: и уроки туториала
    videos = d.videos.importSources(videoSources, { storage: d.storage })
      .catch(e => ({ copied: [], kept: [], same: [], errors: [e instanceof Error ? e.message : String(e)] }));
  }
  return { expand: r, game, gameError, gameQuota, music, musicNote, videoSources, videos, videoNote };
}
