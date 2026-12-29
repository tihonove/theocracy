// Этап 59, часть Б: «принеси что угодно» одним действием (import-any.ts) на собранных в тесте образах — файлы игры + музыка +
// реестр наборов; мягкая сверка («другая версия» не мешает, нет обязательного — не стартует); место в хранилище (поддельное
// хранилище: estimate мал — отказ заранее; запись бросает QuotaExceededError — мета только с записанным); реестр наборов
// (память): запись, список, удаление (файлы и запись), достройка записи для старого хранилища; строки страницы.
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../../src/platform/files.ts';
import { memoryMusicStore, musicReport } from '../../src/platform/music-import.ts';
import { userMusic } from '../../src/platform/music-open.ts';
import { importAny, notFoundMessage } from '../../src/platform/import-any.ts';
import { sourceEntriesFromFiles } from '../../src/platform/source.ts';
import { memoryStore, type FileStore } from '../../src/platform/store.ts';
import { importUpload, parseGameManifest, type GameManifest, type GameManifestJson } from '../../src/platform/upload.ts';
import { browserStorage, ensureSpace, formatBytes, freeSpace, isQuotaError, QuotaError, storageLine, type StorageProbe } from '../../src/platform/quota.ts';
import {
  backfillGame, backfillMusic, GAME_SET_ID, gameSetRecord, memorySetIndex, MUSIC_SET_ID, musicSetRecord, setRegistry, setsLine,
} from '../../src/platform/sets.ts';
import { userFiles } from '../../src/platform/open.ts';
import { audioTracks, cat, enc, makeIso, makeMds, makeWise, peStub, rawData, rnd, type IsoInput } from '../lib/disc-write.ts';
import { makeZip } from '../lib/zip-write.ts';
import { AUDIO, flacHead, manifest as musicManifest, pcm, wav } from './music-lib.ts';

const GAME: Record<string, Uint8Array> = {
  'data/campaign/init.dat': rnd(3000, 1).map(x => x & 7), 'data/selap.txt': enc('SELAP'), 'data/8/Map.raw': rnd(500, 2),
  'data/extra/a.raw': enc('A'), 'mvos.cfg': enc('cfg'),
};
const REQUIRED = ['data/campaign/init.dat', 'data/selap.txt', 'data/8/Map.raw'];
async function gameManifest(): Promise<GameManifest> {
  const files: GameManifestJson['files'] = [];
  for (const [p, b] of Object.entries(GAME)) files.push([p, await sha256Hex(b), REQUIRED.includes(p) ? 1 : 0]);
  return parseGameManifest(JSON.stringify({ format: 1, source: 'тест', files } satisfies GameManifestJson));
}
const setupOf = (g: Record<string, Uint8Array>) => makeWise(Object.entries(g).map(([p, data]) => ({ target: '%MAINDIR%\\' + p.replace(/\//g, '\\'), data })));
const discOf = (g: Record<string, Uint8Array> = GAME): IsoInput[] => [
  { path: 'setup.EXE', data: setupOf(g) }, { path: 'Autorun.exe', data: peStub() }, { path: 'Addon/data/selap.txt', data: enc('другая версия') },
];
const iso = (g?: Record<string, Uint8Array>) => makeIso(discOf(g), { joliet: true, label: 'THEOCRACY' });
const blobOf = (b: Uint8Array) => new Blob([b as Uint8Array<ArrayBuffer>]);
const files = (fs: Record<string, Uint8Array>) => sourceEntriesFromFiles(Object.entries(fs).map(([name, b]) => ({ name, blob: blobOf(b) })));
function mdfDisc() {
  const i = iso(), n = i.length / 2048;
  const audio = [2, 3, 4].map(t => audioTracks([AUDIO[t]]).bytes);
  for (const [k, t] of [2, 3, 4].entries()) audio[k].set(pcm(t));
  return { mdf: cat(rawData(i), ...audio), mds: makeMds([{ audio: false, sectors: n }, ...[2, 3, 4].map(t => ({ audio: true, sectors: AUDIO[t] }))]) };
}
/** Поддельное хранилище: квота и занято заданы. */
const probe = (quota: number, usage = 0): StorageProbe => ({ estimate: async () => ({ usage, quota }), persist: async () => true, persisted: async () => false });

async function deps(extra: { storage?: StorageProbe; store?: FileStore } = {}) {
  const manifest = await gameManifest(), mm = await musicManifest();
  const store = extra.store ?? memoryStore(), mstore = memoryMusicStore();
  const music = userMusic(mm, mstore);
  const sets = setRegistry(memorySetIndex(), { game: store, music: mstore });
  return { manifest, store, music, mstore, sets, storage: extra.storage };
}

describe('importAny: образ → файлы игры + музыка одним действием', () => {
  it('.mdf + .mds: игра (как эталон), музыка — дорожки 2–4 побитно; реестр: игра и музыка; ход виден', async () => {
    const d = await deps({ storage: probe(1e9) });
    const { mdf, mds } = mdfDisc();
    const steps: string[] = [];
    const r = await importAny(files({ 'DISC.mdf': mdf, 'DISC.mds': mds }), { ...d, onProgress: p => steps.push(`${p.stage}:${p.message}`) });
    expect(r.gameError).toBeNull();
    expect(r.game).toMatchObject({ complete: true, exact: true, origin: 'mdf+mds (DISC.mdf) → iso9660 (DISC (data track).iso) → Wise (setup.EXE)' });
    expect(r.music?.ok).toEqual([2, 3, 4]);
    expect(r.musicNote).toMatch(/imported: tracks 2, 3, 4; exact matches: 3/);
    expect(steps.some(s => s.startsWith('expand:') && /Wise/.test(s))).toBe(true);
    expect(steps.some(s => /^game:game files: \d+ of 5/.test(s))).toBe(true);
    expect(steps.some(s => s.startsWith('music:'))).toBe(true);
    const list = await d.sets.list();
    expect(list.map(x => x.kind)).toEqual(['game', 'music']);
    const g = list[0];
    expect(g).toMatchObject({ id: GAME_SET_ID, manifestId: d.manifest.id, files: 5, complete: true, match: { same: 5, other: 0, missing: 0 } });
    expect(g.source.kind).toMatch(/^mdf\+mds/);
    expect(g.source.name).toBe('DISC.mdf, DISC.mds');
    expect(g.bytes).toBe(Object.values(GAME).reduce((a, b) => a + b.length, 0));
    expect(list[1]).toMatchObject({ id: MUSIC_SET_ID, kind: 'music', files: 3, match: { same: 3, other: 0 }, source: { kind: 'mdf+mds (DISC.mdf)' } });
    expect(list[1].bytes).toBeGreaterThan((AUDIO[2] + AUDIO[3] + AUDIO[4]) * 2352);
  });

  it('.iso: игра без музыки, без ошибки — строка «музыки в образе нет»', async () => {
    const d = await deps();
    const r = await importAny(files({ 'THEO.iso': iso() }), d);
    expect(r.gameError).toBeNull();
    expect(r.game?.complete).toBe(true);
    expect(r.music).toBeNull();
    expect(r.musicNote).toMatch(/no music in the image/);
    expect((await d.sets.list()).map(x => x.kind)).toEqual(['game']);
  });

  it('папка игры + рядом WAV-дорожка: игра с верхнего уровня, музыка — из файлов пользователя', async () => {
    const d = await deps();
    const installed = Object.fromEntries(Object.entries(GAME).map(([p, b]) => [`Theo/${p}`, b]));
    const w = wav(3);
    const es = sourceEntriesFromFiles([...Object.entries(installed).map(([name, b]) => ({ name, blob: blobOf(b) })), { name: 'Theo/music/track03.wav', blob: w.blob }]);
    const r = await importAny(es, d);
    expect(r.expand.chain).toEqual([]);
    expect(r.game?.complete).toBe(true);
    expect(r.music?.ok).toEqual([3]);
    expect((await d.sets.get(MUSIC_SET_ID))?.source.kind).toBe('files');
  });

  // этап 106: в папке установленной игры data/sounds/**/horn2.wav принимались за дорожки CD («другая», но играли)
  it('папка игры: звуки data/sounds — не музыка; принятые раньше из хранилища не играют', async () => {
    const d = await deps(), sound = 'Theo/data/sounds/men/horn2.wav';
    const es = files({ ...Object.fromEntries(Object.entries(GAME).map(([p, b]) => [`Theo/${p}`, b])), [sound]: new Uint8Array(await wav(3).blob.arrayBuffer()).slice(0, 5000) });
    const r = await importAny(es, d);
    expect(r.game?.complete).toBe(true);
    expect([r.music, r.musicNote]).toEqual([null, '']);
    await d.music.add([{ name: sound, blob: es.at(-1)!.blob! }]); // как до этапа 106
    expect(Object.keys((await d.mstore.getMeta())!.tracks)).toEqual(['2']);
    expect((await d.music.source()).tracks()).toEqual([]);
    expect((await d.music.report()).missing).toContain(2);
  });

  // этап 106: копия игры из Steam — музыка файлами music/Track02…08.flac рядом с data/, другой длины, чем дорожки CD
  it('музыка файлами рядом с data/: из zip и из папки — одинаково, номер по имени, хранится flac как был', async () => {
    const steam = (t: number) => flacHead({ samples: AUDIO[t] * 588 + 1000, md5: 'ab'.repeat(16) }); // число: 588 отсчётов в секторе
    const tree: Record<string, Uint8Array> = { ...Object.fromEntries(Object.entries(GAME).map(([p, b]) => [`Theocracy/${p}`, b])),
      'Theocracy/music/Track02.flac': steam(2), 'Theocracy/music/Track03.flac': steam(3), 'Theocracy/data/sounds/men/horn2.wav': enc('RIFF') };
    const zip = { 'Theocracy.zip': makeZip(Object.entries(tree).map(([path, data]) => ({ path, data }))) };
    for (const [what, input] of [['папка', tree], ['zip', zip]] as const) {
      const d = await deps(), r = await importAny(files(input), d);
      expect(r.game?.complete, what).toBe(true);
      expect(r.music!.accepted.map(a => [a.track, a.status, a.from]), what).toEqual([[2, 'bad', 'Theocracy/music/Track02.flac'], [3, 'bad', 'Theocracy/music/Track03.flac']]);
      const src = await d.music.source();
      expect(src.tracks(), what).toEqual([2, 3]);
      expect(new Uint8Array(await (await d.mstore.get(3))!.arrayBuffer()), what).toEqual(steam(3)); // не раскодирована
      expect((await d.mstore.getMeta())!.tracks[3].type).toBe('audio/flac');
    }
  });

  it('дорожка в zip не читается — игра и остальная музыка на месте, сказано', async () => {
    const song = new Uint8Array(await wav(3).blob.arrayBuffer()), d = await deps();
    const zip = makeZip([...Object.entries(GAME).map(([path, data]) => ({ path, data })), { path: 'music/track03.wav', data: song }, { path: 'music/track02.wav', data: song.map(x => x ^ 1), method: 0 }]);
    const at = Buffer.from(zip.buffer, zip.byteOffset, zip.length).indexOf('music/track02.wav') + 60; // число: внутрь данных записи — CRC не сойдётся
    zip[at] ^= 0xff;
    const r = await importAny(files({ 'g.zip': zip }), d);
    expect(r.game?.complete).toBe(true);
    expect(r.music!.accepted.map(a => a.track)).toEqual([3]);
    expect(r.musicNote).toContain('could not read: music/track02.wav');
  });

  it('.mdf без .mds — игра находится (разметка по синхрогруппе); музыка — по манифесту или понятная строка', async () => {
    const d = await deps();
    const { mdf } = mdfDisc();
    const r = await importAny(files({ 'DISC.mdf': mdf }), d);
    expect(r.game?.complete).toBe(true);
    expect(r.musicNote).toMatch(/the music was not imported: .*without .mds/);
  });

  it('другая версия (setup с подменённым файлом): игра стартует, предупреждение; нет обязательного — не стартует, понятно каких', async () => {
    const d = await deps();
    const other = await importAny(files({ 'v2.iso': iso({ ...GAME, 'data/selap.txt': enc('SELAP 1.1') }) }), d);
    expect(other.game).toMatchObject({ complete: true, exact: false, differs: ['data/selap.txt'] });
    expect((await d.sets.get(GAME_SET_ID))?.match).toEqual({ same: 4, other: 1, missing: 0 });

    const d2 = await deps();
    const { ['data/8/Map.raw']: _, ...noMap } = GAME;
    // без одного обязательного: доля обязательных под корнем 2/3 ≥ ½ — каталог игры найден, но неполный
    const cut = await importAny(files({ 'cut.iso': iso(noMap) }), d2);
    expect(cut.game).toMatchObject({ complete: false });
    expect(cut.game?.required.missing).toEqual(['data/8/Map.raw']);
    expect((await d2.sets.get(GAME_SET_ID))?.complete).toBe(false);
  });

  it('zip с частью файлов: каталог игры не найден по порогу, но отчёт — по лучшему уровню (чего не хватает)', async () => {
    const d = await deps();
    const zip = makeZip([{ path: 'part/data/selap.txt', data: GAME['data/selap.txt'] }, { path: 'part/readme.txt', data: enc('r') }]);
    const r = await importAny(files({ 'part.zip': zip }), d);
    expect(r.expand.found).toBe(false);
    expect(r.expand.partial).toMatchObject({ root: 'part', origin: 'zip (part.zip)', required: 1 });
    expect(r.gameError).toBeNull();
    expect(r.game).toMatchObject({ complete: false, root: 'part', origin: 'zip (part.zip)' });
    expect(r.game?.required.missing.length).toBe(2);
  });

  it('испорченный образ, чужой ISO, не тот exe — понятное сообщение по-русски, ничего не записано', async () => {
    const d = await deps();
    const foreign = makeIso([{ path: 'photos/cat.jpg', data: rnd(5000, 1) }, { path: 'tool.exe', data: peStub() }]);
    const r = await importAny(files({ 'other.iso': foreign }), d);
    expect(r.game).toBeNull();
    expect(r.gameError).toMatch(/^No Theocracy game files were found in your selection\..*Could not open: Wise \(TOOL\.EXE\): .*nothing follows the program/);
    const junk = await importAny(files({ 'junk.iso': rnd(100_000, 3) }), d);
    expect(junk.gameError).toMatch(/iso9660 \(junk\.iso\): .*not an ISO 9660 image/);
    const exe = await importAny(files({ 'setup.exe': cat(peStub(), rnd(5000, 9)) }), d);
    expect(exe.gameError).toMatch(/Wise \(setup\.exe\)/);
    const nothing = await importAny(files({ 'readme.txt': enc('x') }), d);
    expect(nothing.gameError).toBe(notFoundMessage(nothing.expand));
    expect(nothing.gameError).not.toMatch(/Could not open/);
    const { mdf, mds } = mdfDisc();
    const cut = await importAny(files({ 'DISC.mdf': mdf.subarray(0, 20 * 2352), 'DISC.mds': mds }), d);
    expect(cut.gameError).toMatch(/truncated/);
    expect(cut.music).toBeNull(); // испорченный образ — и музыка из него не берётся
    expect(await d.sets.list()).toEqual([]);
    expect(await d.store.getMeta()).toBeUndefined();
    // только музыка (WAV), игры нет: файлы игры — понятное сообщение, музыка принимается
    const onlyMusic = await importAny(sourceEntriesFromFiles([{ name: 'track02.wav', blob: wav(2).blob }]), d);
    expect(onlyMusic.gameError).toMatch(/No Theocracy game files were found/);
    expect(onlyMusic.music?.ok).toEqual([2]);
  });

  it('квота: estimate мал — отказ заранее с «нужно … свободно …», ничего не записано; музыка не влезла — игра записана', async () => {
    const d = await deps({ storage: probe(1000, 900) });
    const r = await importAny(files({ 'THEO.iso': iso() }), d);
    expect(r.game).toBeNull();
    expect(r.gameError).toMatch(/Not enough browser storage for the game files \(5\): 3\.4 KB needed, 100 B free/);
    expect(await d.store.getMeta()).toBeUndefined();
    expect(await d.sets.list()).toEqual([]);

    // игре хватает, музыке (секторы дорожек 2–4) — нет
    const d2 = await deps({ storage: probe(20_000) });
    const { mdf, mds } = mdfDisc();
    const r2 = await importAny(files({ 'DISC.mdf': mdf, 'DISC.mds': mds }), d2);
    expect(r2.game?.complete).toBe(true);
    expect(r2.music).toBeNull();
    expect(r2.musicNote).toMatch(/^the music was not saved: Not enough browser storage for music: 34 KB needed, 20 KB free/);
    expect((await d2.sets.list()).map(x => x.kind)).toEqual(['game']);
  });
});

describe('importUpload: квота при записи и уступка потока', () => {
  /** Хранилище, у которого место кончается после `room` байт: putMany бросает DOMException QuotaExceededError. */
  function tightStore(room: number): FileStore {
    const s = memoryStore();
    let used = 0;
    return { ...s, async putMany(fs) {
      const n = fs.reduce((a, [, b]) => a + b.length, 0);
      if (used + n > room) throw new DOMException('квота', 'QuotaExceededError');
      used += n;
      await s.putMany(fs);
    } };
  }
  it('QuotaExceededError посреди записи: QuotaError с понятным текстом; в мете — только записанное (порции по 64 файла)', async () => {
    const big: Record<string, Uint8Array> = {};
    const json: GameManifestJson = { format: 1, source: 't', files: [] };
    for (let i = 0; i < 150; i++) { const p = `data/f${String(i).padStart(3, '0')}.raw`; big[p] = rnd(100, i); json.files.push([p, await sha256Hex(big[p]), i < 10 ? 1 : 0]); }
    const m = await parseGameManifest(JSON.stringify(json));
    const store = tightStore(64 * 100 + 50); // первая порция (64 × 100 байт) влезает, вторая — нет
    const es = Object.entries(big).map(([path, b]) => ({ path, read: async () => b })); // без size — заранее не проверить
    const err = await importUpload(es, m, store, undefined, { storage: probe(1e9, 1e9 - 10) }).catch(e => e);
    expect(err).toBeInstanceOf(QuotaError);
    expect(isQuotaError(err)).toBe(true);
    expect((err as QuotaError).message).toMatch(/the game files \(64 of 150 saved\): at least 6\.3 KB needed, 10 B free/);
    const meta = (await store.getMeta())!;
    expect(Object.keys(meta.status).length).toBe(64);
    expect(await store.get('data/f064.raw')).toBeUndefined();
    // набор не готов: обязательные (первые 10) записаны — но остальное не значится загруженным
    const u = await userFiles(m, store);
    expect((await u.open()).list().length).toBe(64);
  });

  it('прочие ошибки записи не глотаются; уступка потока между файлами (yieldMs 0) — импорт идёт', async () => {
    const m = await gameManifest();
    const bad: FileStore = { ...memoryStore(), putMany: async () => { throw new Error('диск'); } };
    await expect(importUpload([{ path: 'data/selap.txt', read: async () => GAME['data/selap.txt'] }], m, bad)).rejects.toThrow('диск');
    let ticks = 0;
    const t = setInterval(() => ticks++, 0);
    const r = await importUpload(Object.entries(GAME).map(([path, b]) => ({ path, read: async () => { await new Promise(x => setTimeout(x, 2)); return b; } })), m, memoryStore(), undefined, { yieldMs: 0 });
    clearInterval(t);
    expect(r.complete).toBe(true);
    expect(ticks).toBeGreaterThan(0);
  });
});

describe('место в хранилище (quota.ts)', () => {
  it('browserStorage: navigator.storage есть / нет / бросает', async () => {
    const nav = { storage: { estimate: async () => ({ usage: 5, quota: 100 }), persist: async () => true, persisted: async () => false } };
    const s = browserStorage(nav);
    expect(await s.estimate()).toEqual({ usage: 5, quota: 100 });
    expect(await s.persist()).toBe(true);
    expect(await s.persisted()).toBe(false);
    const none = browserStorage({});
    expect([await none.estimate(), await none.persist(), await none.persisted()]).toEqual([null, null, null]);
    const thrower = browserStorage({ storage: { estimate: async () => { throw new Error('x'); } } });
    expect(await thrower.estimate()).toBeNull();
    expect(await browserStorage({ storage: { estimate: async () => ({}) } }).estimate()).toBeNull();
    expect(await browserStorage(undefined).estimate()).toBeNull(); // node: navigator.storage нет
  });
  it('formatBytes, storageLine, ensureSpace, freeSpace, isQuotaError', async () => {
    expect([formatBytes(0), formatBytes(1023), formatBytes(1536), formatBytes(465 * 1024 * 1024), formatBytes(3 * 1024 ** 3), formatBytes(2 * 1024 ** 5)])
      .toEqual(['0 B', '1023 B', '1.5 KB', '465 MB', '3.0 GB', '2048 TB']);
    expect(storageLine({ usage: 1024 * 1024, quota: 10 * 1024 ** 3 }, true)).toBe('storage: 1.0 MB of 10 GB used; persistent (the browser will not clear it on its own)');
    expect(storageLine(null, null)).toMatch(/the browser does not report storage use; this browser does not support persistent storage/);
    expect(storageLine(null, false)).toMatch(/may clear it/);
    expect(await freeSpace(undefined)).toBeNull();
    expect(await freeSpace(probe(100, 30))).toBe(70);
    await expect(ensureSpace(probe(100, 30), 'x', 70)).resolves.toBeUndefined();
    await expect(ensureSpace(probe(100, 30), 'x', 71)).rejects.toThrow(/for x: 71 B needed, 70 B free/);
    await expect(ensureSpace(undefined, 'x', 1e12)).resolves.toBeUndefined();
    expect(new QuotaError('y', 10, null).message).not.toMatch(/free\b/);
    expect([isQuotaError(new DOMException('q', 'QuotaExceededError')), isQuotaError({ code: 22 }), isQuotaError(new Error('q')), isQuotaError(null)])
      .toEqual([true, true, false, false]);
  });
});

describe('реестр наборов (sets.ts, память)', () => {
  it('запись, список, удаление — файлы набора и запись; без записи владелец всё равно стирает', async () => {
    const m = await gameManifest();
    const store = memoryStore(), mstore = memoryMusicStore();
    const reg = setRegistry(memorySetIndex(), { game: store, music: mstore });
    await importUpload(Object.entries(GAME).map(([path, b]) => ({ path, read: async () => b })), m, store);
    const rec = gameSetRecord(m, (await store.getMeta())!, { kind: 'папка', name: 'Theo' }, '2026-12-12T00:00:00.000Z');
    expect(rec).toEqual({ id: 'game', kind: 'game', source: { kind: 'папка', name: 'Theo' }, manifestId: m.id, files: 5,
      bytes: 3000 + 5 + 500 + 1 + 3, match: { same: 5, other: 0, missing: 0 }, complete: true, date: '2026-12-12T00:00:00.000Z' });
    await reg.record(rec);
    await reg.record({ ...rec, id: 'video', kind: 'video', files: 0, bytes: 0 }); // место под ролики: запись без содержимого
    expect((await reg.list()).map(r => r.id)).toEqual(['game', 'video']);
    await reg.remove('game');
    expect(await store.getMeta()).toBeUndefined();
    expect(await store.get('data/selap.txt')).toBeUndefined();
    expect((await reg.list()).map(r => r.id)).toEqual(['video']);
    await reg.remove('video'); // владельца роликов нет — только запись
    expect(await reg.list()).toEqual([]);
    await mstore.put(2, new Blob(['x']));
    await reg.remove('music'); // записи нет — файлы вида стираются
    expect(await mstore.get(2)).toBeUndefined();
  });

  it('старое хранилище (до этапа 59, без sizes) — запись достраивается: «прежняя загрузка», байты неизвестны; другой манифест — нет', async () => {
    const m = await gameManifest(), mm = await musicManifest();
    const store = memoryStore(), mstore = memoryMusicStore();
    const reg = setRegistry(memorySetIndex(), { game: store, music: mstore });
    expect(await backfillGame(reg, m, store)).toBeNull();
    await store.putMany([['data/selap.txt', GAME['data/selap.txt']]]);
    await store.setMeta({ manifestId: m.id, status: { 'data/selap.txt': 'ok' }, root: 'Theo', accepted: false });
    const g = await backfillGame(reg, m, store);
    expect(g).toMatchObject({ source: { kind: 'earlier import', name: 'Theo' }, bytes: null, files: 1, complete: false });
    expect(await backfillGame(reg, m, store)).toEqual(g); // уже есть — та же
    expect(await backfillMusic(reg, mm, mstore)).toBeNull();
    const um = userMusic(mm, mstore);
    await um.add([wav(2)]);
    const mu = await backfillMusic(reg, mm, mstore);
    expect(mu).toMatchObject({ kind: 'music', files: 1, match: { same: 1, other: 0, missing: 2, approx: 0 }, complete: false });
    expect(await musicSetRecord({ ...mm, id: 'другой' }, mstore, { kind: 'x', name: 'y' })).toBeNull();
    const line = setsLine(await reg.list(), formatBytes);
    expect(line).toMatch(/^stored: game — 1 file, size unknown \(1 exact; earlier import\); music — 1 file, [\d.]+ KB \(1 exact, 2 missing; earlier import\)$/);
    expect(setsLine([], formatBytes)).toBe('stored: nothing');
    expect(setsLine([{ ...g!, match: { same: 1, other: 2, missing: 0, approx: 1 } }], formatBytes)).toMatch(/1 matched by length, 2 from another version/);
  });
});

describe('readAhead (source.ts): упреждающее чтение .iso', () => {
  it('мелкие чтения подряд — из куска; крупные — напрямую; копии, а не виды на кусок; конец файла', async () => {
    const { readAhead } = await import('../../src/platform/source.ts');
    const data = rnd(10_000, 7);
    const calls: [number, number][] = [];
    const src = { size: data.length, read: async (o: number, n: number) => { calls.push([o, n]); return data.slice(o, Math.min(o + n, data.length)); } };
    const r = readAhead(src, 4096);
    expect(await r.read(0, 100)).toEqual(data.slice(0, 100));
    expect(await r.read(100, 200)).toEqual(data.slice(100, 300));
    const v = await r.read(300, 10);
    expect(v.buffer.byteLength).toBe(10); // копия
    expect(calls).toEqual([[0, 4096]]);
    expect(await r.read(4000, 200)).toEqual(data.slice(4000, 4200)); // за куском — новый кусок
    expect(await r.read(0, 5000)).toEqual(data.slice(0, 5000)); // крупное — напрямую
    expect(await r.read(9990, 100)).toEqual(data.slice(9990)); // конец файла
    expect(calls).toEqual([[0, 4096], [4000, 4096], [0, 5000], [9990, 4096]]);
    expect(r.size).toBe(10_000);
  });
});

describe('правки по рецензии (этап 59, часть Б)', () => {
  it('хороший набор → битый диск (setup.EXE — мусор, рядом Addon/data): набор, мета и запись реестра не изменились; сообщение — чего не хватает', async () => {
    const d = await deps();
    const good = await importAny(files({ 'THEO.iso': iso() }), d);
    expect(good.game?.exact).toBe(true);
    const meta0 = await d.store.getMeta(), rec0 = await d.sets.get(GAME_SET_ID);
    const broken = makeIso([{ path: 'setup.EXE', data: cat(peStub(), rnd(5000, 9)) }, { path: 'Addon/data/selap.txt', data: enc('другая версия') }], { joliet: true });
    const r = await importAny(files({ 'BROKEN.iso': broken }), d);
    expect(r.expand.found).toBe(false);
    expect(r.expand.partial?.chain.map(s => s.kind)).toEqual(['iso9660']);
    expect(r.game).toBeNull();
    expect(r.gameError).toMatch(/Could not open: Wise \(setup\.EXE\)/);
    expect(r.gameError).toMatch(/Only some of the game files were found \(iso9660 \(BROKEN\.iso\), “Addon”\): 1 of 3 required; missing, for example: data\/campaign\/init\.dat, data\/8\/Map\.raw\. Nothing was saved/);
    expect(await d.store.getMeta()).toEqual(meta0);
    expect(await d.store.get('data/selap.txt')).toEqual(GAME['data/selap.txt']);
    expect(await d.sets.get(GAME_SET_ID)).toEqual(rec0);
  });

  it('частичная папка/zip пользователя (верхний уровень) по-прежнему пишется и докладывается второй загрузкой', async () => {
    const d = await deps();
    const z1 = makeZip([{ path: 'g/data/selap.txt', data: GAME['data/selap.txt'] }]);
    const r1 = await importAny(files({ 'a.zip': z1 }), d);
    expect(r1.game).toMatchObject({ complete: false, root: 'g' });
    const rest = Object.fromEntries(['data/campaign/init.dat', 'data/8/Map.raw'].map(p => [`g/${p}`, GAME[p]]));
    const r2 = await importAny(files(rest), d); // папка: 2 из 3 обязательных — найдена
    expect(r2.game?.complete).toBe(true);
    expect((await d.sets.get(GAME_SET_ID))?.complete).toBe(true);
  });

  it('.iso + отдельные дорожки WAV одним действием — музыка из дорожек', async () => {
    const d = await deps();
    const r = await importAny(sourceEntriesFromFiles([{ name: 'THEO.iso', blob: blobOf(iso()) }, { name: 'music/track02.wav', blob: wav(2).blob }, { name: 'music/03.wav', blob: wav(3).blob }]), d);
    expect(r.game?.complete).toBe(true);
    expect(r.music?.ok).toEqual([2, 3]);
    expect(r.musicNote).toMatch(/imported: tracks 2, 3/);
    expect((await d.sets.list()).map(x => x.kind)).toEqual(['game', 'music']);
  });

  it('образ внутри zip: файлы игры в хранилище — свои буферы, не виды на весь образ', async () => {
    const big: Record<string, Uint8Array> = { ...GAME, 'data/extra/a.raw': rnd(1_500_000, 11) }; // ≥ 1 МБ — мимо упреждения
    const m = await (async () => {
      const fs: GameManifestJson['files'] = [];
      for (const [p, b] of Object.entries(big)) fs.push([p, await sha256Hex(b), REQUIRED.includes(p) ? 1 : 0]);
      return parseGameManifest(JSON.stringify({ format: 1, source: 'т', files: fs } satisfies GameManifestJson));
    })();
    const isoBytes = makeIso([{ path: 'game/data/extra/a.raw', data: big['data/extra/a.raw'] },
      ...REQUIRED.map(p => ({ path: `game/${p}`, data: big[p] }))]);
    const store = memoryStore();
    const r = await importAny(files({ 'd.zip': makeZip([{ path: 'THEO.iso', data: isoBytes, method: 0 }]) }), { manifest: m, store });
    expect(r.game?.complete).toBe(true);
    for (const p of [...REQUIRED, 'data/extra/a.raw']) {
      const b = (await store.get(p))!;
      expect(b.buffer.byteLength, p).toBe(b.byteLength);
    }
  });

  it('ISO 9660: предел суммарного объёма каталогов — понятная ошибка', async () => {
    const { readIso } = await import('../../src/platform/iso9660.ts');
    const { bytesSource } = await import('../../src/platform/zip.ts');
    const img = makeIso(['a', 'b', 'c', 'd'].map(x => ({ path: `${x}/f.txt`, data: enc(x) })));
    expect((await readIso(bytesSource(img))).files.length).toBe(4);
    await expect(readIso(bytesSource(img), { maxTotalDirBytes: 3 * 2048 })).rejects.toThrow(/directories exceed 6144 bytes in total — damaged image/);
  });
});

describe('этап 106: русские пометки, оставшиеся в хранилище игрока до английского сайта, показываются по-английски', () => {
  it('источник набора и имя дорожки из образа', async () => {
    const reg = setRegistry(memorySetIndex(), {});
    const rec = { id: 'game', kind: 'game' as const, date: '2026-12-01T00:00:00Z', source: { kind: 'mdf+mds (D.mdf) → iso9660 (D (дорожка данных).iso)', name: 'D.mdf' }, match: { same: 1, other: 0, missing: 0 }, files: 1, bytes: 1, complete: true };
    await reg.record(rec as Parameters<typeof reg.record>[0]);
    await reg.record({ ...rec, id: 'music', kind: 'music', source: { kind: 'прежняя загрузка', name: 'музыка' } } as Parameters<typeof reg.record>[0]);
    await reg.record({ ...rec, id: 'video', kind: 'video', source: { kind: 'zip (моё.zip)', name: 'моё.zip' } } as Parameters<typeof reg.record>[0]);
    expect((await reg.list()).map(r => r.source.kind)).toEqual(['mdf+mds (D.mdf) → iso9660 (D (data track).iso)', 'earlier import', 'zip (моё.zip)']);
    const mm = await musicManifest();
    const t = mm.json.tracks[0].track;
    const r = musicReport(mm, { manifestId: mm.id, tracks: { [t]: { status: 'ok', method: 'sha256', from: 'disc.mdf (disc.mds, дорожка 2)' } } } as unknown as Parameters<typeof musicReport>[1]);
    expect(r.tracks[0].from).toBe('disc.mdf (disc.mds, track 2)');
  });
  it('образ без разметки и слова источника: «образ CD», «сервер», «файлы»; одна запись (get) — тоже; имя файла игрока с теми же словами цело', async () => {
    const reg = setRegistry(memorySetIndex(), {});
    const rec = { id: 'game', kind: 'game' as const, manifestId: 'm', date: '2026-12-01T00:00:00Z', source: { kind: '', name: '' }, match: { same: 1, other: 0, missing: 0 }, files: 1, bytes: 1, complete: true };
    for (const [old, now] of [
      ['образ CD (THEO.mdf) → iso9660 (THEO (дорожка данных).iso) → Wise (setup.exe)', 'CD image (THEO.mdf) → iso9660 (THEO (data track).iso) → Wise (setup.exe)'],
      ['образ CD', 'CD image'], ['сервер', 'server'], ['файлы', 'files'],
      ['zip (образ CD.zip)', 'zip (образ CD.zip)'], // имя файла игрока
    ]) {
      await reg.record({ ...rec, source: { kind: old, name: 'THEO.mdf' } });
      expect((await reg.list())[0].source.kind).toBe(now);
      expect((await reg.get('game'))?.source.kind).toBe(now);
      expect(setsLine(await reg.list(), String)).toBe(`stored: game — 1 file, 1 (1 exact; ${now})`);
    }
    const mm = await musicManifest(), tr = mm.json.tracks[0].track;
    const from = (f: string) => musicReport(mm, { manifestId: mm.id, tracks: { [tr]: { status: 'ok', method: 'sha256', from: f, type: 'audio/wav' } } }).tracks[0].from;
    expect(from('THEO.mdf (таблица манифеста, дорожка 2)')).toBe('THEO.mdf (track list, track 2)'); // .mdf без .mds
    expect(from('моя дорожка 2.wav')).toBe('моя дорожка 2.wav');
  });
});
