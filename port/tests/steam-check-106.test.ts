// Этап 106, критерий 3: скрипт проверки копии игры (stages/106-release-prep/src/steam-lib.ts, check-steam.ts) на собранной в тесте
// мини-копии (не файлы игры) — целая, без обязательного файла, изменённый и лишние файлы, другой регистр, вложенная папка, zip,
// список sha256, музыка и ролики, личное в путях. Настоящая копия — ниже, если она есть на машине (в CI пропускается).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { cleanPath, compare, decodeText, inspect, judge, markdown, openInput, parseHashList, peInfo, roleOf, sniff, unpackForeign,
  type Refs, type Report } from '../../stages/106-release-prep/src/steam-lib.ts';
import { sha256Hex } from '../src/platform/files.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseGameManifest } from '../src/platform/upload.ts';
import { makeZip } from './lib/zip-write.ts';
import { manifest as musicManifest, wav } from './platform/music-lib.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const GAME: Record<string, Uint8Array> = {
  'data/campaign/init.dat': enc('INIT'), 'data/selap.txt': enc('SELAP'), 'data/8/Map.raw': enc('MAP'), 'data/sounds/men/horn2.wav': enc('HORN'),
  'data/scenario/scn1/init.dat': enc('SCN'), 'data/locale/english.sdb': enc('SDB'), 'theocracy.exe': enc('MZ original'), 'mvos.cfg': enc('[game]\r\nlanguage=english\r\n'),
  'ReadME.txt': enc('Theocracy \r\nVersion 1.0\r\n09/03/00\r\n'),
};
const REQUIRED = ['data/campaign/init.dat', 'data/selap.txt', 'data/8/Map.raw', 'data/locale/english.sdb'];
let tmp = '', refs: Refs, n = 0;

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'theo-steam-'));
  const install = await Promise.all(Object.entries(GAME).map(async ([path, b]) => ({ path, sha256: await sha256Hex(b) })));
  refs = { install, disc: [{ path: 'Addon/data/selap.txt', sha256: await sha256Hex(enc('SELAP ADDON')) }], music: await musicManifest(),
    game: await parseGameManifest(JSON.stringify({ format: 1, source: 'тест', files: install.filter(e => e.path.startsWith('data/')).map(e => [e.path, e.sha256, REQUIRED.includes(e.path) ? 1 : 0]) })) };
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** Копия на диске: файлы мини-игры с правками; null — убрать. */
function copy(edit: Record<string, Uint8Array | null> = {}, name = (p: string) => p): string {
  const dir = join(tmp, `c${n++}`);
  mkdirSync(dir);
  for (const [p, b] of Object.entries({ ...GAME, ...edit })) if (b) { const f = join(dir, name(p)); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, b); }
  return dir;
}
async function check(path: string): Promise<Report> {
  const temp: string[] = [];
  try { return await inspect(await openInput(path, join(tmp, 'work'), temp), refs); } finally { for (const t of temp) rmSync(t, { recursive: true, force: true }); }
}

describe('сверка копии', () => {
  it('целая копия — годится, всё совпало; звук игры — не музыка', async () => {
    const r = await check(copy());
    expect(r.verdict.ok).toBe(true);
    expect(r.compare).toMatchObject({ same: 9, total: 9, requiredSame: 4, requiredTotal: 4, missing: [], changed: [], extra: [], renamed: 0 });
    expect(r.music).toMatchObject({ found: [], accepted: [], effects: 1 });
    expect(r.version).toMatchObject({ language: 'english', locales: ['english'], readme: '1.0, 09/03/00' });
  });

  it('нет обязательного — не годится; нет необязательного и сценария — годится', async () => {
    const r = await check(copy({ 'data/8/Map.raw': null }));
    expect(r.verdict).toMatchObject({ ok: false });
    expect(r.verdict.lines[0]).toContain('Не хватает обязательных файлов: 1 из 4');
    expect(r.compare.missing).toEqual([{ path: 'data/8/Map.raw', role: 'required' }]);
    const o = await check(copy({ 'data/sounds/men/horn2.wav': null, 'data/scenario/scn1/init.dat': null }));
    expect(o.verdict.ok).toBe(true);
    expect(o.compare.missing.map(f => f.role).sort()).toEqual(['optional', 'unused']);
  });

  it('обязательный лежит под другим именем — подсказка; пустой файл и «как на CD2» — пометка', async () => {
    const r = await check(copy({ 'data/8/Map.raw': null, 'data/8/Map_old.raw': GAME['data/8/Map.raw'], 'data/selap.txt': enc('SELAP ADDON'), 'data/locale/english.sdb': new Uint8Array(0) }));
    expect(r.compare.missing[0].note).toContain('data/8/Map_old.raw');
    expect(Object.fromEntries(r.compare.changed.map(f => [f.path, f.note]))).toEqual({ 'data/selap.txt': 'содержимое как у CD2: Addon/data/selap.txt', 'data/locale/english.sdb': 'пустой файл' });
  });

  it('изменён обязательный (баланс) и .exe — порт примет, сказано о другой версии и балансе', async () => {
    const r = await check(copy({ 'data/selap.txt': enc('SELAP 2026'), 'theocracy.exe': enc('MZ steam') }));
    expect(r.verdict.ok).toBe(true);
    expect(r.verdict.lines.join('\n')).toMatch(/1 из 4 — другой версии[\s\S]*data\/selap\.txt/);
    expect(r.compare.changed.map(f => f.role).sort()).toEqual(['program', 'required']);
  });

  it('лишние файлы: лаунчер, сохранение, чужой язык — по полкам', async () => {
    const r = await check(copy({ 'steam_api.dll': enc('x'), 'steam_appid.txt': enc('1'), 'save/save00.tsg': enc('s'), 'data/locale/polish.sdb': enc('pl'), 'cover.pdf': enc('p') }));
    expect(r.verdict.ok).toBe(true);
    expect(Object.fromEntries(r.compare.extra.map(f => [f.path, f.role]))).toEqual({ 'steam_api.dll': 'program', 'steam_appid.txt': 'program', 'save/save00.tsg': 'user', 'data/locale/polish.sdb': 'unused', 'cover.pdf': 'other' });
    expect(r.version).toMatchObject({ locales: ['english', 'polish'], steam: ['steam_api.dll', 'steam_appid.txt'] });
  });

  it.each([['нижний', (p: string) => p.toLowerCase()], ['верхний', (p: string) => p.toUpperCase()], ['вложенная папка', (p: string) => `steamapps/common/Theocracy/${p}`]] as const)(
    '%s — корень найден, всё совпало', async (_, name) => {
      const r = await check(copy({}, name));
      expect(r.verdict.ok).toBe(true);
      expect(r.compare).toMatchObject({ same: 9, missing: [], extra: [] });
      expect(r.port?.complete).toBe(true);
    });

  it('zip — файлом и в папке; музыка внутри — порт берёт', async () => {
    const dir = join(tmp, `z${n++}`), song = new Uint8Array(await wav(3).blob.arrayBuffer());
    mkdirSync(dir);
    writeFileSync(join(dir, 'Theocracy.zip'), makeZip([...Object.entries(GAME).map(([p, data]) => ({ path: `Theocracy/${p}`, data })), { path: 'Theocracy/music/track03.wav', data: song }]));
    for (const p of [dir, join(dir, 'Theocracy.zip')]) {
      const r = await check(p);
      expect(r.verdict.ok, p).toBe(true);
      expect(r.origin).toBe('zip (Theocracy.zip)');
      expect(r.compare).toMatchObject({ root: 'Theocracy', same: 9 });
      expect(r.music.found).toEqual([expect.objectContaining({ path: 'music/track03.wav', type: 'звук WAV', port: 'возьмёт как дорожку 3 (совпала с диском)' })]);
    }
  });

  it('музыка и ролики папкой: дорожка узнана, mp3 и чужой ролик — «не возьмёт», ролик другой версии', async () => {
    const song = new Uint8Array(await wav(3).blob.arrayBuffer());
    const r = await check(copy({ 'music/03.wav': song, 'music/theme.mp3': enc('ID3 mp3'), 'movie/intro.mpg': new Uint8Array([0, 0, 1, 0xba, 1]), 'video/new.bik': enc('BIKi') }));
    expect(r.music.accepted).toEqual([{ track: 3, status: 'ok', from: 'music/03.wav' }]);
    expect(Object.fromEntries([...r.music.found, ...r.video.found].map(m => [m.path, m.port]))).toEqual({
      'music/03.wav': 'возьмёт как дорожку 3 (совпала с диском)', 'music/theme.mp3': expect.stringContaining('формат не поддержан'),
      'movie/intro.mpg': 'возьмёт как ролик «intro»', 'video/new.bik': expect.stringContaining('не возьмёт') });
    expect(r.video).toMatchObject({ port: ['intro'], other: ['intro'] });
  });

  it('не игра — не годится; пустая папка и нет пути — понятная ошибка', async () => {
    const dir = join(tmp, `x${n++}`);
    mkdirSync(dir);
    await expect(openInput(dir, tmp, [])).rejects.toThrow(/пуста/);
    await expect(openInput(join(dir, 'нет'), tmp, [])).rejects.toThrow(/steam\.md/);
    writeFileSync(join(dir, 'photo.jpg'), 'x');
    expect((await check(dir)).verdict).toMatchObject({ ok: false, lines: [expect.stringContaining('не нашлось'), expect.anything()] });
    writeFileSync(join(dir, 'broken.zip'), 'не архив, а просто длинный текст вместо него');
    expect((await check(join(dir, 'broken.zip'))).verdict.ok).toBe(false);
  });

  it('обрезанный zip — сказано, что повреждён; целый zip без игры — нет', async () => {
    const dir = join(tmp, `x${n++}`), f = join(dir, 'Theocracy.zip');
    mkdirSync(dir);
    const zip = makeZip(Object.entries(GAME).map(([p, data]) => ({ path: `Theocracy/${p}`, data })));
    writeFileSync(f, zip.subarray(0, zip.length >> 1));
    for (const p of [f, dir]) {
      const v = (await check(p)).verdict;
      expect(v.ok).toBe(false);
      expect(v.lines.join()).toMatch(/Архив «Theocracy\.zip» повреждён или скопирован не до конца/);
    }
    writeFileSync(f, makeZip([{ path: 'photo.jpg', data: enc('x') }]));
    expect((await check(f)).verdict.lines.join()).not.toContain('повреждён');
  });
});

describe('список sha256', () => {
  const list = (f: (sha: string, p: string) => string) => refs.install.map(e => f(e.sha256.toUpperCase(), e.path.replace(/\//g, '\\'))).join('\r\n');
  it('форматы: табличный с размером, sha256sum, csv, Get-FileHash; UTF-16 с BOM', async () => {
    const want = refs.install.map(e => ({ sha256: e.sha256, path: e.path }));
    expect(parseHashList(list((s, p) => `${s}\t12\t${p}`))).toEqual(want.map(w => ({ ...w, size: 12 })));
    expect(parseHashList(list((s, p) => `${s} *${p}`))).toEqual(want);
    expect(parseHashList(list((s, p) => `"SHA256","${s}","${p}"`))).toEqual(want);
    expect(parseHashList('Algorithm  Hash  Path\r\n---------  ----  ----\r\n' + list((s, p) => `SHA256          ${s}       ${p}  `))).toEqual(want);
    const text = list((s, p) => `${s}\t1\t${p}`);
    expect(parseHashList(decodeText(new Uint8Array(Buffer.from('\ufeff' + text, 'utf16le')))).length).toBe(9);
  });
  it('полные пути Windows: корень найден, имя пользователя в отчёт не попадает', async () => {
    const f = join(tmp, `l${n++}.txt`);
    writeFileSync(f, list((s, p) => `${s}\t5\tC:\\Users\\Vasya Pupkin\\Steam\\steamapps\\common\\Theocracy\\${p}`) + `\r\n${'a'.repeat(64)}\t5\tC:\\Users\\Vasya Pupkin\\Music\\01.mp3`);
    const r = await check(f);
    expect(r).toMatchObject({ mode: 'list', verdict: { ok: true }, compare: { root: 'Theocracy', same: 9, outside: 1 } });
    expect(markdown(r, 'тест') + JSON.stringify(r)).not.toMatch(/Vasya|Pupkin/);
    expect(cleanPath('C:\\Users\\Vasya\\Desktop\\a.exe')).toBe('…/Desktop/a.exe');
  });
});

describe('части', () => {
  it('роли файлов', () => {
    const q = new Set(['data/selap.txt']);
    expect(['data/SELAP.txt', 'data/help/a.txt', 'data/campaign/map/realm/map25.anim', 'data/scenario/a', 'amd_fsr.dll', 'save/a.tsg', 'movie/intro.mpg', 'manual.pdf'].map(p => roleOf(p, q)))
      .toEqual(['required', 'optional', 'optional', 'unused', 'program', 'user', 'media', 'other']);
  });
  it('сигнатуры; дата сборки exe', () => {
    expect([enc('OggS'), enc('fLaC'), enc('BIKi'), enc('RIFF1234WAVE'), new Uint8Array([0, 0, 1, 0xba]), enc('text')].map(sniff)).toEqual(['звук Ogg', 'звук FLAC', 'видео Bink', 'звук WAV', 'видео MPEG', null]);
    const b = new Uint8Array(256), v = new DataView(b.buffer);
    b.set(enc('MZ')); v.setUint32(0x3c, 128, true); b.set(enc('PE'), 128); v.setUint32(136, 951264000, true);
    expect(peInfo(b)).toEqual({ built: '2000-02-23', version: null });
  });
  it('7z без утилиты — понятная ошибка, что поставить', () => {
    expect(() => unpackForeign('/x/steam.7z', tmp, () => false)).toThrow(/нечем распаковать[\s\S]*apt install 7zip/);
  });
  it('e2e не прошёл — не годится; прошёл — строка в итоге', async () => {
    const r = await check(copy());
    expect(judge({ ...r, e2e: { ok: false, steps: [], error: 'сломалось' } }).verdict).toMatchObject({ ok: false });
    expect(judge({ ...r, e2e: { ok: true, steps: ['готово'] } }).verdict.lines.at(-1)).toContain('прошли');
  });
  it('путь под корнем сравнивается целиком, корень — где больше совпадений', () => {
    const items = refs.install.map(e => ({ path: `a/${e.path}`, sha256: e.sha256 }));
    expect(compare([{ path: 'data/selap.txt', sha256: 'f'.repeat(64) }, ...items], refs)).toMatchObject({ root: 'a', same: 9, outside: 1 });
  });
});

describe('команда check-steam.ts', () => {
  const script = join(repoRoot, 'stages/106-release-prep/src/check-steam.ts');
  const run = (...a: string[]) => spawnSync(process.execPath, [script, ...a], { encoding: 'utf8', env: { ...process.env, HOME: tmp } });
  it('нет ~/steam-game — код 2 и что делать; список чужих файлов — код 1, отчёт записан', () => {
    const none = run();
    expect([none.status, none.stderr]).toEqual([2, expect.stringContaining('steam.md')]);
    const f = join(tmp, 'h.txt'), out = join(tmp, 'r.md');
    writeFileSync(f, `${'a'.repeat(64)}\t5\tgame\\data\\selap.txt`);
    expect(run(f, '--out', out).status).toBe(1);
    expect(readFileSync(out, 'utf8')).toContain('НЕ годится');
    writeFileSync(out, 'ВЫЖИМКА\n<!-- ниже — вывод check-steam.ts, перезаписывается -->\nстарое');
    run(f, '--out', out);
    expect(readFileSync(out, 'utf8')).toMatch(/^ВЫЖИМКА\n<!--[^\n]*-->\n\n# Проверка/); // выжимка над чертой остаётся
    expect(readFileSync(out, 'utf8')).not.toContain('старое');
    expect(JSON.parse(readFileSync(join(tmp, 'r.json'), 'utf8')).compare.changed[0].path).toBe('data/selap.txt');
  });
  const REAL = join(homedir(), 'workspace/theocracy/raw/installed');
  it.skipIf(!existsSync(join(REAL, 'data')))('настоящая CD-копия: годится, совпали все 7204 файла', () => {
    const out = join(tmp, 'real.md'), r = run(REAL, '--no-e2e', '--out', out);
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(readFileSync(join(tmp, 'real.json'), 'utf8')).compare).toMatchObject({ same: 7204, missing: [], changed: [] });
  });
});
