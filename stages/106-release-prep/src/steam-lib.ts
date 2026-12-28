// Этап 106: проверка копии игры (из Steam или любой другой) — сверка с манифестом этапа 0, разбор «важно ли порту», музыка и ролики,
// импорт кодом порта. Команда — check-steam.ts. Раскрытие (папка, zip, образ, инсталлятор), корень и мягкая сверка — модули порта
// (port/src/platform), те же, что в браузере: отчёт говорит то, что сделает порт. Утилит и зависимостей не нужно (7z/rar/tar — см. unpackForeign).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, openAsBlob, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { normPath, parseManifest, type ManifestEntry } from '../../../port/src/platform/files.ts';
import { importAny } from '../../../port/src/platform/import-any.ts';
import { memoryMusicStore } from '../../../port/src/platform/music-import.ts';
import { userMusic } from '../../../port/src/platform/music-open.ts';
import type { MusicManifest } from '../../../port/src/platform/music.ts';
import { entryAccess, sourceEntriesFromFiles, type SourceEntry } from '../../../port/src/platform/source.ts';
import { memoryStore, type FileStore } from '../../../port/src/platform/store.ts';
import { ALL_VIDEO_CLIPS, videoMatch, videoNameOf } from '../../../port/src/platform/video/manifest.ts';
import { readZip } from '../../../port/src/platform/zip.ts';
import type { GameManifest } from '../../../port/src/platform/upload.ts';

export class InputError extends Error {}

export interface Refs {
  /** Все файлы установки этапа 0 (manifest-install.sha256) — и программы, и data/. */
  install: ManifestEntry[];
  /** Файлы дисков (manifest-disc2.sha256) — узнать «другой» файл по содержимому. */
  disc: ManifestEntry[];
  /** Манифест сборки «принеси свои» — с обязательными. */
  game: GameManifest;
  music: MusicManifest | null;
}

// ---------------------------------------------------------------- что важно порту

export type Role = 'required' | 'optional' | 'unused' | 'program' | 'user' | 'media' | 'other';
export const ROLE_RU: Record<Role, string> = {
  required: 'обязательный для Prophecy', optional: 'нужен порту, но не обязателен (звуки, справка, титры, туториал, анимации карт)',
  unused: 'данные, которых порт не требует (сценарии, мультиплеер, другие языки и прочее)', program: 'программа, лаунчер, библиотеки, защита',
  user: 'сохранения и настройки', media: 'музыка, ролики, образы', other: 'прочее',
};
const AUDIO = /\.(wav|flac|ogg|oga|opus|mp3|m4a|aac|wma|ape|wv)$/i;
const VIDEO = /\.(mpg|mpeg|m1v|mp4|m4v|avi|wmv|webm|mkv|ogv|bik|smk|mov)$/i;
const IMAGE = /\.(iso|mdf|mds|bin|cue|img|ccd|sub|nrg|inst|ins|gog)$/i;

/** Роль файла по пути от корня игры. */
export function roleOf(path: string, required: ReadonlySet<string>): Role {
  const p = normPath(path).toLowerCase();
  if (required.has(p)) return 'required';
  if (/^data\/(sounds|help|credits|tutorial)\/|^data\/.*\.anim$/.test(p)) return 'optional';
  if (/^data\//.test(p)) return 'unused';
  if (/(^|\/)save\/|\.(tsg|log|ini|cfg|sav)$|(^|\/)(\.?gamesettings|servers\.txt)$/.test(p)) return 'user';
  if (AUDIO.test(p) || VIDEO.test(p) || IMAGE.test(p)) return 'media';
  if (/\.(exe|dll|icd|sys|com|bat|cmd|vdf|acf|msi|reg|asi|manifest|pdb|config|hlsl|fx|spv|cso)$|(^|\/)(steam_appid\.txt|goggame[^/]*|splsh\d+\.bmp|_temp\/.*|_commonredist\/.*|green)$/.test(p)) return 'program';
  return 'other';
}

/** Путь без личного: диск, «Users/<имя>», «home/<имя>» убраны. */
export function cleanPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\/\/\?\//, '').replace(/^[a-z]:\/*/i, '')
    .replace(/(^|\/)(users|home|documents and settings|userdata)\/[^/]+/gi, '$1…');
}
const cleanText = (s: string) => s.replace(/([a-z]:)?[\\/]+(users|home|documents and settings)[\\/]+[^\\/\s]+/gi, '…');

// ---------------------------------------------------------------- вход

export type Input =
  | { kind: 'files'; what: string; entries: SourceEntry[]; /** что отдать браузеру: папка или файл */ browser: string }
  | { kind: 'list'; what: string; list: HashItem[] };
export interface HashItem { path: string; sha256: string; size?: number }

/** Список sha256 текстом: «<hash>[ *]<путь>» (sha256sum), «<hash>⇥<размер>⇥<путь>» (steam.md), csv Export-Csv, вывод Get-FileHash. */
export function parseHashList(text: string): HashItem[] {
  const out: HashItem[] = [];
  for (const line of text.replace(/^\ufeff/, '').split(/\r?\n/)) {
    const m = /^(.*?)([0-9a-f]{64})(?![0-9a-f])(.*)$/i.exec(line);
    if (!m) continue;
    let rest = m[3].replace(/^[\s"',;]+/, '').replace(/[\s"',;]+$/, '');
    const s = /^\s*(\d+)\t(.+)$/.exec(m[3].replace(/^\t/, ''));
    if (s) rest = s[2].trim();
    rest = rest.replace(/^\*/, '');
    if (rest) out.push({ sha256: m[2].toLowerCase(), path: normPath(rest), ...(s ? { size: Number(s[1]) } : {}) });
  }
  return out;
}
/** Текст с учётом BOM: PowerShell 5.1 пишет «>» и Out-File в UTF-16LE. */
export function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  return new TextDecoder('utf-8').decode(b);
}
const readList = (file: string): HashItem[] | null => {
  if (!/\.(txt|csv|tsv|sha256|sha256sum|sum)$/i.test(file) || statSync(file).size > 64 << 20) return null; // число: список — не больше 64 МБ
  const l = parseHashList(decodeText(readFileSync(file)));
  return l.length ? l : null;
};

/** Файлы каталога (по символьным ссылкам тоже, без петель). */
function walk(dir: string, rel = '', seen = new Set<string>()): { rel: string; abs: string }[] {
  const real = realpathSync(dir);
  if (seen.has(real)) return [];
  const next = new Set(seen).add(real);
  return readdirSync(dir).sort().flatMap(n => {
    const abs = join(dir, n), r = rel ? `${rel}/${n}` : n;
    const st = statSync(abs, { throwIfNoEntry: false });
    return !st ? [] : st.isDirectory() ? walk(abs, r, next) : st.isFile() ? [{ rel: r, abs }] : [];
  });
}
const entriesOf = async (files: { rel: string; abs: string }[]): Promise<SourceEntry[]> =>
  sourceEntriesFromFiles(await Promise.all(files.map(async f => ({ name: f.rel, blob: await openAsBlob(f.abs) }))));

const FOREIGN = /\.(7z|rar|tar|tgz|tbz2?|txz|tar\.(gz|bz2|xz|zst))$/i;
const hasTool = (t: string) => !spawnSync(t, ['--help'], { stdio: 'ignore' }).error;

/** 7z / rar / tar порт не открывает — распаковать утилитой системы в новый каталог под `work`; нет утилиты — понятная ошибка. */
export function unpackForeign(file: string, work: string, has: (tool: string) => boolean = hasTool): string {
  const tar = !/\.(7z|rar)$/i.test(file), rar = /\.rar$/i.test(file);
  const tools: [string, (out: string) => string[]][] = [
    ...(tar ? [['tar', (o: string) => ['-xf', file, '-C', o]] as [string, (o: string) => string[]]] : []),
    ...['7z', '7zz', '7za'].map(t => [t, (o: string) => ['x', '-y', `-o${o}`, file]] as [string, (o: string) => string[]]),
    ['bsdtar', o => ['-xf', file, '-C', o]],
    ...(rar ? [['unrar', (o: string) => ['x', '-y', file, o + '/']] as [string, (o: string) => string[]]] : []),
  ];
  const t = tools.find(([n]) => has(n));
  if (!t) throw new InputError(`${basename(file)}: нечем распаковать (нет ${tools.map(x => x[0]).join(', ')}). ` +
    `Поставьте: sudo apt install ${rar ? 'unrar' : '7zip'} — или пришлите папку / zip.`);
  mkdirSync(work, { recursive: true });
  const out = mkdtempSync(join(work, 'unpacked-'));
  const r = spawnSync(t[0], t[1](out), { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new InputError(`${basename(file)}: ${t[0]} не распаковал (код ${r.status}): ${(r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' ')}`);
  return out;
}

/** Открыть вход: папка, архив или список. `temp` — каталоги, которые вызывающий удалит. */
export async function openInput(path: string, work: string, temp: string[]): Promise<Input> {
  const abs = resolve(path);
  if (!existsSync(abs)) throw new InputError(`Нет «${path}». Положите копию игры (папку, zip или список sha256) — см. stages/106-release-prep/out/steam.md.`);
  if (statSync(abs).isFile()) {
    const list = readList(abs);
    if (list) return { kind: 'list', what: `список sha256 «${basename(abs)}»`, list };
    if (FOREIGN.test(abs)) {
      const dir = unpackForeign(abs, work, undefined);
      temp.push(dir);
      return { kind: 'files', what: `архив «${basename(abs)}» (распакован: порт сам открывает только zip)`, entries: await entriesOf(walk(dir)), browser: dir };
    }
    return { kind: 'files', what: `файл «${basename(abs)}»`, entries: await entriesOf([{ rel: basename(abs), abs }]), browser: abs };
  }
  const files = walk(abs);
  if (!files.length) throw new InputError(`Папка «${path}» пуста. Что положить — stages/106-release-prep/out/steam.md.`);
  // в папке только архив / только список (как «положите в ~/steam-game/»)
  const top = files.filter(f => !f.rel.includes('/'));
  if (top.length === files.length) {
    const foreign = top.filter(f => FOREIGN.test(f.rel)), lists = top.map(f => ({ f, l: readList(f.abs) })).filter(x => x.l);
    if (foreign.length === 1) return openInput(foreign[0].abs, work, temp);
    if (foreign.length > 1) throw new InputError(`В папке несколько архивов (${foreign.map(f => f.rel).join(', ')}) — укажите один.`);
    if (lists.length && lists.length === top.length) return { kind: 'list', what: `список sha256 «${lists.map(x => x.f.rel).join('», «')}»`, list: lists.flatMap(x => x.l!) };
  }
  return { kind: 'files', what: `папка «${basename(abs)}» (файлов ${files.length})`, entries: await entriesOf(files), browser: abs };
}

// ---------------------------------------------------------------- сверка

export interface FileNote { path: string; role: Role; note?: string }
export interface MediaNote { path: string; type: string; size: number | null; port: string }
export interface Compare {
  /** Последний каталог корня игры ('' — сама папка); null — не найден. */
  root: string | null;
  same: number; total: number; requiredTotal: number; requiredSame: number;
  missing: FileNote[]; changed: FileNote[]; extra: FileNote[]; renamed: number;
  /** Файлы рядом с корнем игры, вне его. */
  outside: number;
}

/** Корень среди путей: каталог, под которым больше всего путей манифеста (без регистра). */
export function rootOf(paths: readonly string[], byLower: ReadonlyMap<string, unknown>): string | null {
  const votes = new Map<string, number>();
  for (const p of paths) {
    const parts = p.split('/');
    for (let k = 0; k < parts.length; k++) {
      const rel = parts.slice(k).join('/').toLowerCase();
      if (rel.startsWith('data/') && byLower.has(rel)) { const pre = parts.slice(0, k).join('/'); votes.set(pre, (votes.get(pre) ?? 0) + 1); }
    }
  }
  return [...votes].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0] ?? null;
}

export function compare(items: readonly HashItem[], refs: Refs): Compare {
  const ref = new Map(refs.install.map(e => [e.path.toLowerCase(), e]));
  const required = new Set([...refs.game.required].map(p => p.toLowerCase()));
  const root = rootOf(items.map(i => i.path), ref);
  const base: Compare = { root: root === null ? null : root.split('/').pop()!, same: 0, total: ref.size, requiredTotal: required.size, requiredSame: 0,
    missing: [], changed: [], extra: [], renamed: 0, outside: 0 };
  const pre = root ? root.toLowerCase() + '/' : '';
  const got = new Map<string, HashItem & { rel: string }>(), bySha = new Map<string, string>();
  if (root !== null) for (const i of items) {
    if (!i.path.toLowerCase().startsWith(pre)) { base.outside++; continue; }
    const rel = i.path.slice(pre.length);
    got.set(rel.toLowerCase(), { ...i, rel });
    bySha.set(i.sha256, rel);
  }
  const known = new Map<string, string>();
  for (const e of [...refs.disc.map(d => ({ ...d, path: `CD2: ${d.path}` })), ...refs.install]) known.set(e.sha256, e.path);
  for (const [l, e] of ref) {
    const g = got.get(l), role = roleOf(e.path, required);
    if (!g) {
      const moved = bySha.get(e.sha256);
      base.missing.push({ path: e.path, role, ...(moved ? { note: `тот же файл лежит как ${moved}` } : {}) });
      continue;
    }
    if (g.rel !== e.path) base.renamed++;
    if (g.sha256 === e.sha256) { base.same++; if (role === 'required') base.requiredSame++; continue; }
    const as = known.get(g.sha256);
    base.changed.push({ path: e.path, role, note: g.size === 0 ? 'пустой файл' : as ? `содержимое как у ${as}` : undefined });
  }
  for (const [l, g] of got) if (!ref.has(l)) {
    const as = known.get(g.sha256);
    base.extra.push({ path: g.rel, role: roleOf(g.rel, required), ...(as ? { note: `содержимое как у ${as}` } : {}) });
  }
  return base;
}

// ---------------------------------------------------------------- музыка, ролики, версия

const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
/** Тип медиафайла по началу (сигнатура); null — не узнан. */
export function sniff(b: Uint8Array): string | null {
  const a4 = ascii(b, 0, 4);
  if (a4 === 'OggS') return 'звук Ogg';
  if (a4 === 'fLaC') return 'звук FLAC';
  if (a4.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2 && b.length > 2 && (b[2] & 0xf0) !== 0xf0)) return 'звук MP3';
  if (a4 === 'RIFF') return ascii(b, 8, 4) === 'WAVE' ? 'звук WAV' : ascii(b, 8, 4) === 'AVI ' ? 'видео AVI' : null;
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && (b[3] === 0xba || b[3] === 0xb3)) return 'видео MPEG';
  if (a4.startsWith('BIK') || a4.startsWith('KB2')) return 'видео Bink';
  if (a4 === 'SMK2' || a4 === 'SMK4') return 'видео Smacker';
  if (ascii(b, 4, 4) === 'ftyp') return 'видео или звук MP4';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'видео WebM/Matroska';
  if (b[0] === 0 && b[1] === 0xff && b[10] === 0xff && b[11] === 0) return 'образ CD (сырой)';
  if (a4 === 'PK\x03\x04') return 'архив zip';
  if (a4 === '7z\xbc\xaf') return 'архив 7z';
  if (a4 === 'Rar!') return 'архив rar';
  return null;
}
const isMediaType = (t: string | null) => !!t && /^(звук|видео|образ|архив)/.test(t);
const SNIFF_MIN = 1 << 20; // число: файлы без медиарасширения смотрим от 1 МБ

function portSays(path: string, type: string, verdict: string | undefined): string {
  const name = videoNameOf(path);
  if (name) return `возьмёт как ролик «${name}»`;
  if (verdict) return verdict;
  if (/^видео|\.(mpg|mpeg|avi|bik|smk|mp4|wmv|ogv|webm)$/i.test(type) || VIDEO.test(path)) return 'не возьмёт: порт берёт только movie/<имя>.mpg с именами роликов оригинала';
  if (/MP3|MP4/.test(type) || /\.(mp3|m4a|aac|wma|ape|wv)$/i.test(path)) return 'не возьмёт: формат не поддержан (порт берёт WAV, FLAC, Ogg, образ диска)';
  if (/^архив/.test(type)) return 'посмотреть руками: архив внутри копии';
  return 'посмотреть руками';
}

export interface Version { language: string | null; locales: string[]; missionTexts: string[]; readme: string | null; exes: { path: string; built: string | null; version: string | null }[]; steam: string[] }

/** Дата сборки (PE TimeDateStamp) и FileVersion из ресурсов. */
export function peInfo(b: Uint8Array): { built: string | null; version: string | null } {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let built: string | null = null, version: string | null = null;
  if (b.length > 0x40 && ascii(b, 0, 2) === 'MZ') {
    const pe = v.getUint32(0x3c, true); // число: e_lfanew
    if (pe + 12 < b.length && ascii(b, pe, 2) === 'PE') built = new Date(v.getUint32(pe + 8, true) * 1000).toISOString().slice(0, 10);
  }
  const at = Buffer.from(b.buffer, b.byteOffset, b.byteLength).indexOf(Buffer.from('FileVersion\0', 'utf16le'));
  if (at >= 0) {
    const t = new TextDecoder('utf-16le').decode(b.slice(at + 24, at + 24 + 80)); // число: ключ 12 символов UTF-16, значение рядом
    version = /[0-9][0-9., ]*/.exec(t)?.[0].trim() ?? null;
  }
  return { built, version };
}

async function versionOf(level: readonly (SourceEntry & { rel: string })[]): Promise<Version> {
  const find = (re: RegExp) => level.filter(e => re.test(e.rel));
  const names = (re: RegExp) => [...new Set(level.map(e => re.exec(e.rel)?.[1]?.toLowerCase()).filter((x): x is string => !!x))].sort();
  const text = async (re: RegExp) => { const e = find(re)[0]; return e ? new TextDecoder('latin1').decode(await e.read()) : ''; };
  const exes: Version['exes'] = [];
  for (const e of find(/\.(exe|icd)$/i).slice(0, 20)) if ((e.size ?? 0) < 64 << 20) exes.push({ path: e.rel, ...peInfo(await e.read()) }); // число: не больше 20 программ до 64 МБ
  return {
    language: /^\s*language\s*=\s*(\S+)/im.exec(await text(/^mvos\.cfg$/i))?.[1] ?? null,
    locales: names(/^data\/locale\/([^/]+)\.sdb$/i), missionTexts: names(/^data\/mission\/text\/([^/]+)\//i),
    readme: /version\s+([\d.]+)[^\n]*(?:\n\s*([\d/.]+))?/i.exec(await text(/^readme\.txt$/i))?.slice(1).filter(Boolean).join(', ') ?? null,
    exes, steam: level.filter(e => /steam|goggame|galaxy/i.test(e.rel)).map(e => cleanPath(e.rel)).slice(0, 20),
  };
}

// ---------------------------------------------------------------- проверка целиком

export interface E2eResult { ok: boolean; steps: string[]; error?: string }
export interface Report {
  format: 1;
  date: string;
  input: string;
  mode: 'files' | 'list';
  /** Как раскрывалось: «файлы как есть», «zip (…)» … */
  origin: string;
  compare: Compare;
  /** Повреждённые zip — смотрим, только если игра не нашлась. */
  damaged?: string[];
  version: Version | null;
  music: { found: MediaNote[]; accepted: { track: number; status: string; from: string }[]; note: string; effects: number };
  video: { found: MediaNote[]; port: string[]; missing: string[]; other: string[]; note: string };
  images: MediaNote[];
  /** Импорт кодом порта в node (те же модули, что в браузере). */
  port: { complete: boolean; missingRequired: number; errors: string[]; message: string | null } | null;
  e2e: E2eResult | 'off' | 'skipped';
  verdict: { ok: boolean; lines: string[] };
}

/** Хранилище, которое файлы не держит: импорт сверяет и забывает (копия — сотни МБ). */
function sinkStore(): FileStore { return { ...memoryStore(), putMany: async () => {} }; }
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** Начинается как zip, но оглавления нет или оно битое: чаще всего архив скачан не до конца. */
async function brokenZips(entries: readonly SourceEntry[]): Promise<string[]> {
  const out: string[] = [];
  for (const e of entries) {
    const a = await entryAccess(e);
    if (sniff(await a.read(0, 64)) !== 'архив zip') continue; // число: байт заголовка
    try { await readZip(a); } catch (x) { out.push(`Архив «${cleanPath(e.path)}» повреждён или скопирован не до конца (${(x as Error).message}) — соберите или скопируйте его заново.`); }
  }
  return out;
}

/** Отчёт без e2e (его дописывает check-steam.ts, затем judge). */
export async function inspect(input: Input, refs: Refs, log: (s: string) => void = () => {}): Promise<Report> {
  const base = { format: 1 as const, date: new Date().toISOString().slice(0, 10), input: input.what, e2e: 'off' as const, verdict: { ok: false, lines: [] } };
  if (input.kind === 'list') {
    const cmp = compare(input.list, refs);
    const media = input.list.filter(i => !/(^|\/)data\//i.test(i.path) && (AUDIO.test(i.path) || VIDEO.test(i.path) || IMAGE.test(i.path)))
      .map(i => ({ path: cleanPath(i.path), type: 'по имени', size: i.size ?? null, port: portSays(i.path, '', /\.(wav|flac|ogg|oga|opus)$/i.test(i.path) ? 'формат порту подходит; дорожку узнает только по самому файлу' : undefined), sha: i.sha256 }));
    const clips = input.list.map(i => ({ name: videoNameOf(i.path), i })).filter(x => x.name);
    const other = clips.filter(x => ALL_VIDEO_CLIPS.find(c => c.name === x.name)!.sha256 !== x.i.sha256).map(x => x.name!);
    const strip = (l: typeof media): MediaNote[] => l.map(({ sha: _, ...m }) => m);
    return judge({ ...base, mode: 'list', origin: 'список', compare: cmp, version: null, port: null, e2e: 'skipped',
      music: { found: strip(media.filter(m => AUDIO.test(m.path))), accepted: [], note: 'по списку музыка не проверяется', effects: input.list.filter(i => /(^|\/)data\/sounds\//i.test(i.path)).length },
      video: { found: strip(media.filter(m => VIDEO.test(m.path))), port: clips.map(x => x.name!), missing: ALL_VIDEO_CLIPS.map(c => c.name).filter(n => !clips.some(x => x.name === n)), other, note: '' },
      images: strip(media.filter(m => IMAGE.test(m.path))) });
  }
  // импорт кодом порта: раскрытие, корень, сверка, музыка, ролики
  log('раскрываю и импортирую кодом порта…');
  const levels: SourceEntry[][] = [[...input.entries]];
  const mstore = memoryMusicStore();
  const seen: { name: string; match: string }[] = [];
  const r = await importAny(input.entries, { manifest: refs.game, store: sinkStore(), music: refs.music ? userMusic(refs.music, mstore) : null,
    videos: { canEncode: true, async importSources(fs) {
      for (const f of fs) seen.push({ name: f.name, match: videoMatch(f.name, f.size, sha(await f.entry.read())) });
      return { copied: [], kept: [], same: [], errors: [] };
    } } });
  await r.videos;
  if (r.expand.chain.length) levels.push(r.expand.entries);
  const level = r.expand.found ? r.expand.entries : r.expand.partial?.entries ?? input.entries;
  log(`сверяю sha256: файлов ${level.length}…`);
  const items: HashItem[] = [], errors: string[] = [...r.game?.errors ?? []];
  for (const e of level) {
    // читаются целиком только файлы до 256 МБ; образы и крупные ролики — кусками
    try {
      const a = await entryAccess(e), h = createHash('sha256'), step = 32 << 20; // число: кусок 32 МБ
      for (let o = 0; o < a.size; o += step) h.update(await a.read(o, Math.min(step, a.size - o)));
      items.push({ path: normPath(e.path), sha256: h.digest('hex'), size: a.size });
    } catch (x) { errors.push(`${e.path}: ${(x as Error).message}`); }
  }
  const cmp = compare(items, refs);
  const damaged = cmp.root === null ? await brokenZips(input.entries) : [];
  const root = rootOf(items.map(i => i.path), new Map(refs.install.map(e => [e.path.toLowerCase(), e])));
  const pre = root ? root + '/' : '';
  const rel = (p: string) => (p.toLowerCase().startsWith(pre.toLowerCase()) ? p.slice(pre.length) : cleanPath(p));
  // медиа: на всех уровнях, вне data/ (звуки игры — отдельным числом); крупные файлы без расширения — по сигнатуре
  const media: (MediaNote & { e: SourceEntry })[] = [];
  const paths = new Set<string>();
  for (const l of levels) for (const e of l) {
    const p = rel(normPath(e.path));
    if (paths.has(p) || /(^|\/)data\//i.test(p)) continue;
    paths.add(p);
    const byName = AUDIO.test(p) || VIDEO.test(p) || IMAGE.test(p);
    if (!byName && ((e.size ?? 0) < SNIFF_MIN || /\.(exe|dll|icd)$/i.test(p))) continue;
    let type: string | null = null;
    try { type = sniff(await (await entryAccess(e)).read(0, 64)); } catch { /* не читается — по имени */ } // число: байт заголовка
    if (byName || isMediaType(type)) media.push({ path: p, type: type ?? 'по имени', size: e.size ?? null, port: '', e });
  }
  const loose = media.filter(m => /\.(wav|flac|ogg|oga|opus)$/i.test(m.path));
  const accepted = new Map((r.music?.accepted ?? []).map(a => [rel(normPath(a.from)), a]));
  // дорожки файлами внутри образа порт не берёт (папка и zip — берёт): проверить, взял бы он их из папки
  const inner = refs.music && loose.some(m => !m.e.blob)
    ? await userMusic(refs.music, memoryMusicStore()).add(await Promise.all(loose.filter(m => !m.e.blob).map(async m => ({ name: m.path, blob: new Blob([await m.e.read() as Uint8Array<ArrayBuffer>]) })))) : null;
  const innerBy = new Map((inner?.accepted ?? []).map(a => [a.from, a]));
  const opened = new Set(r.expand.chain.map(c => rel(normPath(c.name)))), disc = r.expand.tracks.length > 0;
  for (const m of media) {
    if (opened.has(m.path) || (disc && m.e.blob && IMAGE.test(m.path))) { m.port = 'порт раскрывает его сам'; continue; }
    const a = accepted.get(m.path), i = innerBy.get(m.path), no = r.music?.rejected.find(x => rel(normPath(x.name)) === m.path);
    m.port = portSays(m.path, m.type, a ? `возьмёт как дорожку ${a.track} (${a.status === 'ok' ? 'совпала с диском' : a.status === 'approx' ? 'совпала по длине' : `другая запись: ${a.why ?? ''}`})`
      : i ? `подошла бы как дорожка ${i.track}, но из образа порт файлы музыки не берёт — принести папкой или отдельно в «Музыка»`
      : no ? `не возьмёт: ${no.why}` : undefined);
  }
  const strip = (l: typeof media): MediaNote[] => l.map(({ e: _, ...m }) => m);
  const of = (re: RegExp, type: RegExp) => strip(media.filter(m => type.test(m.type) || (m.type === 'по имени' && re.test(m.path))));
  const levelRel = level.filter(e => root !== null && normPath(e.path).toLowerCase().startsWith(pre.toLowerCase())).map(e => Object.assign(Object.create(e) as SourceEntry, { rel: normPath(e.path).slice(pre.length) }) as SourceEntry & { rel: string });
  return judge({ ...base, mode: 'files', origin: cleanText(r.expand.found ? r.expand.origin : r.expand.partial?.origin ?? r.expand.origin), compare: cmp, damaged, version: root === null ? null : await versionOf(levelRel),
    music: { found: of(AUDIO, /^звук/), accepted: (r.music?.accepted ?? []).map(a => ({ track: a.track, status: a.status, from: rel(normPath(a.from)) })).sort((a, b) => a.track - b.track),
      note: cleanText(r.musicNote), effects: level.filter(e => /(^|\/)data\/sounds\//i.test(e.path)).length },
    video: { found: of(VIDEO, /^видео/), port: seen.map(s => s.name), missing: ALL_VIDEO_CLIPS.map(c => c.name).filter(n => !seen.some(s => s.name === n)),
      other: seen.filter(s => s.match === 'other').map(s => s.name), note: cleanText(r.videoNote) },
    images: of(IMAGE, /^(образ|архив)/),
    port: { complete: !!r.game?.complete, missingRequired: r.game?.required.missing.length ?? refs.game.required.size, errors: errors.map(cleanText), message: r.gameError ? cleanText(r.gameError) : null } });
}

/** Итог по сверке, импорту и e2e. */
export function judge(r: Report): Report {
  const c = r.compare, lines: string[] = [], miss = c.missing.filter(f => f.role === 'required').length, diff = c.changed.filter(f => f.role === 'required').length;
  let ok = true;
  const no = (s: string) => { ok = false; lines.push(s); };
  if (c.root === null) { no('Файлов игры не нашлось: ни одного пути data/… из манифеста.'); lines.push(...r.damaged ?? []); }
  else if (miss) no(`Не хватает обязательных файлов: ${miss} из ${c.requiredTotal} — порт игру не запустит.`);
  else if (r.port && !r.port.complete) no(`Порт копию не принял: ${r.port.message ?? r.port.errors[0] ?? `не хватает обязательных: ${r.port.missingRequired}`}`);
  else lines.push(diff ? `Все обязательные файлы на месте, но ${diff} из ${c.requiredTotal} — другой версии: порт их примет, поведение может отличаться.`
    : `Все обязательные файлы на месте и совпали с CD-версией: ${c.requiredSame} из ${c.requiredTotal}.`);
  if (c.changed.some(f => f.path.toLowerCase() === 'data/selap.txt')) lines.push('Изменён data/selap.txt — это числа баланса: игра в порте пойдёт по числам этой копии.');
  if (r.port?.errors.length) lines.push(`Не прочиталось файлов: ${r.port.errors.length} (список ниже).`);
  if (r.mode === 'list') lines.push('Проверен только список sha256: импорт, музыка и игра не проверялись — нужны сами файлы.');
  else if (r.e2e === 'off') lines.push('Игра в браузере не проверялась (--no-e2e).');
  else if (r.e2e === 'skipped') lines.push('Игра в браузере не проверялась: сверка уже не прошла.');
  else if (r.e2e.ok) lines.push('Браузер: импорт, главный экран, Prophecy, первые сутки, сохранение, загрузка, музыка и ролики (если есть) — прошли.');
  else no(`Браузер: проверка не прошла — ${r.e2e.error ?? 'см. вывод Playwright'}.`);
  return { ...r, verdict: { ok, lines } };
}

// ---------------------------------------------------------------- Markdown

const SHOW = 40; // число: строк в списке отчёта; целиком — в JSON
const esc = (s: string) => s.replace(/\|/g, '\\|');
const size = (n: number | null) => (n === null ? '?' : n < 1 << 20 ? `${(n / 1024).toFixed(0)} КБ` : `${(n / (1 << 20)).toFixed(1)} МБ`);
function files(title: string, l: readonly FileNote[]): string[] {
  if (!l.length) return [`**${title}:** нет.`, ''];
  const out = [`**${title}: ${l.length}**`, ''];
  for (const role of Object.keys(ROLE_RU) as Role[]) {
    const g = l.filter(f => f.role === role);
    if (!g.length) continue;
    out.push(`- ${ROLE_RU[role]} — ${g.length}${role === 'required' ? ' **(важно)**' : ''}`);
    for (const f of g.slice(0, SHOW)) out.push(`  - \`${cleanPath(f.path)}\`${f.note ? ` — ${f.note}` : ''}`);
    if (g.length > SHOW) out.push(`  - … и ещё ${g.length - SHOW} (в JSON)`);
  }
  return [...out, ''];
}
const mediaTable = (l: readonly MediaNote[]): string[] => !l.length ? [] : ['| Файл | Что это | Размер | Порт |', '|---|---|---|---|',
  ...l.slice(0, SHOW).map(m => `| \`${esc(cleanPath(m.path))}\` | ${m.type} | ${size(m.size)} | ${esc(m.port)} |`), ...(l.length > SHOW ? [`| … и ещё ${l.length - SHOW} (в JSON) | | | |`] : []), ''];

export function markdown(r: Report, label: string): string {
  const c = r.compare, v = r.version;
  return [`# Проверка копии игры: ${label}`, '', `${r.date}, ${r.input}. Скрипт — \`stages/106-release-prep/src/check-steam.ts\`.`, '',
    `## Итог: ${r.verdict.ok ? 'годится для порта' : 'НЕ годится для порта'}`, '', ...r.verdict.lines.map(l => `- ${l}`), '',
    '## Сверка с CD-версией (манифест этапа 0)', '',
    `- Корень игры: ${c.root === null ? 'не найден' : c.root ? `папка «${c.root}»` : 'сама папка (архив)'}; раскрытие: ${r.origin}.`,
    `- Совпало файлов: ${c.same} из ${c.total}; обязательных для Prophecy: ${c.requiredSame} из ${c.requiredTotal}.`,
    `- Другой регистр имён: ${c.renamed} (порту не мешает). Файлов вне корня игры: ${c.outside}.`, '',
    ...files('Не хватает', c.missing), ...files('Изменены', c.changed), ...files('Лишние', c.extra),
    ...(v ? ['## Версия и язык', '', `- Язык в \`mvos.cfg\`: ${v.language ?? 'не указан'}; строки: ${v.locales.join(', ') || 'нет'}; тексты миссий: ${v.missionTexts.join(', ') || 'нет'}. Порт показывает английский.`,
      `- ReadMe: ${v.readme ? `версия ${v.readme}` : 'версии не видно'}.`,
      ...v.exes.map(e => `- \`${cleanPath(e.path)}\`: собран ${e.built ?? '?'}, версия файла ${e.version ?? 'не указана'}.`), ...(v.steam.length ? [`- Следы магазина: ${v.steam.map(s => `\`${s}\``).join(', ')}.`] : []), ''] : []),
    '## Музыка', '', r.music.accepted.length ? `Порт возьмёт дорожки: ${r.music.accepted.map(a => `${a.track} (${a.status === 'ok' ? 'совпала' : a.status === 'approx' ? 'по длине' : 'другая'})`).join(', ')} из 2–8.` : 'Порт из этой копии музыку не возьмёт; игра идёт без неё.',
    ...(r.music.note ? [`Строка порта: «${r.music.note}».`] : []), `Звуков игры (\`data/sounds\`): ${r.music.effects}.`, '', ...mediaTable(r.music.found),
    '## Ролики', '', `Порт возьмёт: ${r.video.port.length} из ${ALL_VIDEO_CLIPS.length}${r.video.other.length ? `, другой версии: ${r.video.other.join(', ')}` : ''}. ${r.video.missing.length ? `Нет: ${r.video.missing.join(', ')}.` : ''}`, '', ...mediaTable(r.video.found),
    ...(r.images.length ? ['## Образы и архивы внутри', '', ...mediaTable(r.images)] : []),
    ...(r.port?.errors.length ? ['## Ошибки чтения', '', ...r.port.errors.slice(0, SHOW).map(e => `- ${e}`), ''] : []),
    '## Проверка в браузере', '', ...(typeof r.e2e === 'string' ? ['Не запускалась.'] : [...r.e2e.steps.map(s => `- ${s}`), ...(r.e2e.error ? [`- **Ошибка:** ${cleanText(r.e2e.error)}`] : [])]), '',
  ].join('\n');
}

export { parseManifest };
