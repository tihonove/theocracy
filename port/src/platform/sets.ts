// Реестр наборов (этап 59): что лежит в хранилище браузера — файлы игры, музыка, (позже) ролики. Запись о наборе: вид,
// откуда (вид источника / цепочка, имя), версия манифеста, сколько файлов и байт, совпадение с эталоном, дата.
// API: список, записать, удалить (удаляет и файлы набора — через «владельца» вида, и запись).
// Хранилище записей — шов SetIndex: память (тесты) и IndexedDB (sets-idb.ts). Сами файлы — в прежних базах
// (theocracy-game-files, theocracy-music): реестр их не переносит, а описывает. Сейчас набор вида — один (id = вид).

import type { FileStore, StoreMeta } from './store.ts';
import { withoutGameSounds, type MusicStore } from './music-import.ts';
import type { GameManifest } from './upload.ts';
import type { MusicManifest } from './music.ts';
import { storedBytes, type ClipRecord } from './video/store.ts';

export type SetKind = 'game' | 'music' | 'video';

export interface SetMatch {
  /** Совпали с эталоном (sha256 / PCM). */
  same: number;
  /** Есть, но другая версия (не совпал sha256). */
  other: number;
  /** Нет из манифеста. */
  missing: number;
  /** Сверено без побитного совпадения (музыка с потерями). */
  approx?: number;
}

export interface SetRecord {
  readonly id: string;
  readonly kind: SetKind;
  /** Откуда: вид источника (цепочка «mdf+mds (…) → iso9660 (…) → Wise (…)» или «папка», «zip»…) и имя выбранного. */
  source: { kind: string; name: string };
  /** id манифеста, с которым сверяли. */
  manifestId: string;
  files: number;
  /** Байт в хранилище; null — не знаем (запись достроена по старому хранилищу). */
  bytes: number | null;
  match: SetMatch;
  /** Все обязательные на месте (игра стартует); у роликов — все перекодированы. */
  complete: boolean;
  /** Ролики (этап 61): сколько готово к показу (перекодировано). */
  ready?: number;
  /** ISO-время записи. */
  date: string;
}

/** Хранилище записей. */
export interface SetIndex {
  readonly kind: string;
  all(): Promise<SetRecord[]>;
  get(id: string): Promise<SetRecord | undefined>;
  put(r: SetRecord): Promise<void>;
  delete(id: string): Promise<void>;
}

export function memorySetIndex(): SetIndex {
  const m = new Map<string, SetRecord>();
  return {
    kind: 'memory',
    all: async () => [...m.values()].map(r => structuredClone(r)),
    get: async id => { const r = m.get(id); return r && structuredClone(r); },
    async put(r) { m.set(r.id, structuredClone(r)); },
    async delete(id) { m.delete(id); },
  };
}

/** Кто держит файлы набора данного вида: «стереть файлы». */
export interface SetOwner { clear(): Promise<void> }

export interface SetRegistry {
  list(): Promise<SetRecord[]>;
  get(id: string): Promise<SetRecord | undefined>;
  record(r: SetRecord): Promise<void>;
  /** Удалить набор: файлы (владелец вида) и запись. Записи нет, а владелец есть — файлы стираются всё равно. */
  remove(id: string): Promise<void>;
}

const EARLIER = 'earlier import';
/** Свои слова в источнике набора, записанного до этапа 106 («файлы», «прежняя загрузка», «(дорожка данных)», «образ CD», «сервер»), —
 *  по-английски; имена файлов игрока в нём же — как есть. */
const OLD_WORDS: readonly [RegExp, string][] = [
  [/^\u0444\u0430\u0439\u043b\u044b$/, 'files'],
  [/^\u043f\u0440\u0435\u0436\u043d\u044f\u044f \u0437\u0430\u0433\u0440\u0443\u0437\u043a\u0430$/, EARLIER],
  [/\(\u0434\u043e\u0440\u043e\u0436\u043a\u0430 \u0434\u0430\u043d\u043d\u044b\u0445\)/, '(data track)'],
  [/^\u043e\u0431\u0440\u0430\u0437 CD(?= \(|$)/, 'CD image'],
  [/^\u0441\u0435\u0440\u0432\u0435\u0440$/, 'server'],
];
const english = (r: SetRecord): SetRecord => ({ ...r, source: { ...r.source, kind: OLD_WORDS.reduce((k, [ru, en]) => k.replace(ru, en), r.source.kind) } });

export function setRegistry(index: SetIndex, owners: Partial<Record<SetKind, SetOwner>>): SetRegistry {
  return {
    list: async () => (await index.all()).map(english).sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id)),
    get: async id => { const r = await index.get(id); return r && english(r); },
    record: r => index.put(r),
    async remove(id) {
      const r = await index.get(id);
      const owner = owners[(r?.kind ?? id) as SetKind];
      await owner?.clear();
      await index.delete(id);
    },
  };
}

// ---------------------------------------------------------------- записи по хранилищам

export const GAME_SET_ID = 'game', MUSIC_SET_ID = 'music', VIDEO_SET_ID = 'video';

const now = () => new Date().toISOString();

/** Запись набора «файлы игры» по мете хранилища (sizes — если известны). */
export function gameSetRecord(m: GameManifest, meta: StoreMeta, source: SetRecord['source'], date = now()): SetRecord {
  let same = 0, other = 0, missing = 0, complete = true;
  for (const e of m.entries) {
    const s = meta.status[e.path];
    if (s === 'ok') same++; else if (s === 'bad') other++; else { missing++; if (m.required.has(e.path)) complete = false; }
  }
  const sizes = meta.sizes;
  const paths = Object.keys(meta.status);
  const bytes = sizes && paths.every(p => p in sizes) ? paths.reduce((a, p) => a + sizes[p], 0) : null;
  return { id: GAME_SET_ID, kind: 'game', source, manifestId: m.id, files: paths.length, bytes, match: { same, other, missing }, complete, date };
}

/** Запись набора «музыка» по мете хранилища музыки; байты — размеры Blob дорожек. */
export async function musicSetRecord(m: MusicManifest, store: MusicStore, source: SetRecord['source'], date = now()): Promise<SetRecord | null> {
  const meta = withoutGameSounds(await store.getMeta());
  if (!meta || meta.manifestId !== m.id) return null;
  let same = 0, other = 0, approx = 0, bytes = 0;
  const tracks = Object.keys(meta.tracks).map(Number);
  for (const t of tracks) {
    const s = meta.tracks[t].status;
    if (s === 'ok') same++; else if (s === 'approx') approx++; else other++;
    bytes += (await store.get(t))?.size ?? 0;
  }
  const missing = m.json.tracks.filter(t => !(t.track in meta.tracks)).length;
  return { id: MUSIC_SET_ID, kind: 'music', source, manifestId: m.id, files: tracks.length, bytes, match: { same, other, missing, approx },
    complete: missing === 0 && other === 0, date };
}

/**
 * Запись набора «ролики» (этап 61) по записям хранилища роликов: файлов — роликов в хранилище (кроме ошибочных), байт —
 * исходники ждущих + WebM готовых, сверка — по sha256 исходника, готово — перекодированные. Роликов нет — null.
 */
export function videoSetRecord(manifestId: string, total: number, recs: readonly ClipRecord[], source: SetRecord['source'], date = now()): SetRecord | null {
  const ok = recs.filter(r => r.state !== 'error');
  if (!recs.length) return null;
  const same = ok.filter(r => r.match === 'same').length, ready = ok.filter(r => r.state === 'ready').length;
  return { id: VIDEO_SET_ID, kind: 'video', source, manifestId, files: ok.length, bytes: storedBytes(recs),
    match: { same, other: ok.length - same, missing: Math.max(0, total - ok.length) }, complete: ready === total, ready, date };
}

/** Прежнее хранилище (до этапа 59) без записи в реестре — достроить запись («прежняя загрузка», байты неизвестны). */
export async function backfillGame(reg: SetRegistry, m: GameManifest, store: FileStore): Promise<SetRecord | null> {
  const have = await reg.get(GAME_SET_ID);
  if (have && have.manifestId === m.id) return have;
  const meta = await store.getMeta();
  if (!meta || meta.manifestId !== m.id || !Object.keys(meta.status).length) return have ?? null;
  const r = gameSetRecord(m, meta, { kind: EARLIER, name: meta.root || '.' });
  await reg.record(r);
  return r;
}

export async function backfillMusic(reg: SetRegistry, m: MusicManifest, store: MusicStore): Promise<SetRecord | null> {
  const have = await reg.get(MUSIC_SET_ID);
  if (have && have.manifestId === m.id) return have;
  const r = await musicSetRecord(m, store, { kind: EARLIER, name: 'music' });
  if (r && r.files) { await reg.record(r); return r; }
  return have ?? null;
}

const KIND_NAME: Record<SetKind, string> = { game: 'game', music: 'music', video: 'movies' };

/** Одна строка-сводка: «наборы: игра — 7193 файла, 412 МБ (как эталон 7193); музыка — 7 дорожек, 220 МБ». */
export function setsLine(rs: readonly SetRecord[], fmt: (n: number) => string): string {
  if (!rs.length) return 'stored: nothing';
  return 'stored: ' + rs.map(r => {
    const m = r.match;
    const parts = [`${m.same} exact`];
    if (m.approx) parts.push(`${m.approx} matched by length`);
    if (m.other) parts.push(`${m.other} from another version`);
    if (r.kind !== 'game' && m.missing) parts.push(`${m.missing} missing`);
    if (r.kind === 'video' && r.ready !== undefined) parts.push(`${r.ready} of ${r.files} ready`);
    return `${KIND_NAME[r.kind]} — ${r.files} file${r.files === 1 ? '' : 's'}, ${r.bytes === null ? 'size unknown' : fmt(r.bytes)} (${parts.join(', ')}; ${r.source.kind})`;
  }).join('; ');
}
