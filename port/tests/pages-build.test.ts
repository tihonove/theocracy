// Этап 58: сборка для GitHub Pages (`npm run build:pages`: VITE_GAME_FILES=user, VITE_PAGES=1, VITE_BASE=/theocracy/).
// Критерий 2 — в выходе нет файлов игры: каждый файл сборки сверен по sha256 со всеми манифестами файлов игры этапа 0
// (установка, диск 2, образы) и с дорожками музыки этапа 22; по размеру — со всеми известными в git размерами файлов игры
// (c-files.tsv этапа 3, дорожки и образ из манифеста музыки); по имени — с именами файлов игры; все файлы — текст UTF-8
// без NUL (ни одного бинарника), сигнатур бинарников (MZ, RIFF, OggS, ISO, zip) нет. Состав — только своё: index.html,
// game-manifest.json, music-manifest.json, assets/*.js|css (build.test.ts проверяет то же для обычных сборок).
// Критерий 3 — подпуть: корень (index.html) — страница игры, лаборатории нет; все адреса страницы — под /theocracy/;
// BASE_URL в коде — /theocracy/; ссылка «лаборатория» заменена ссылкой на репозиторий. Плагин — и по отдельности (ошибки).
// Этап 64: privacy.html — в составе (/theocracy/privacy.html), самодостаточна, «в игру» — ./ (корень сайта — игра); на странице
// игры — относительная ссылка privacy.html (единственный адрес страницы вне /theocracy/ и репозитория — относительный, под ним же).
// Идёт без файлов игры (входит в CI-набор, tests/ci-set.ts).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { build, type Plugin } from 'vite';
import { parseManifest, sha256Hex } from '../src/platform/files.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { extraFilesPath } from '../src/platform/node/game-manifest.ts';
import { musicManifestPath } from '../src/platform/node/music-manifest.ts';
import { LAB_LINK, pagesPlugin, REPO_LINK } from '../src/platform/node/pages-plugin.ts';
import { REPO_URL } from '../src/platform/site.ts';
import { GAME_MANIFEST_FILE } from '../src/platform/upload.ts';
import { MUSIC_MANIFEST_FILE, type MusicManifestJson } from '../src/platform/music.ts';
import { ALL_VIDEO_CLIPS as VIDEO_CLIPS } from '../src/platform/video/manifest.ts'; // этап 97: и уроки туториала
import { CLOUD_DEFAULTS } from '../src/platform/cloud/config.ts';
import { privacyProblems } from './lib/privacy.ts';

const BASE = '/theocracy/';
/** Манифесты файлов игры этапа 0 (manifest-rootfs — Debian эталона, frames/refs — хеши пикселей кадров, не файлов). */
const GAME_MANIFESTS = ['manifest-install.sha256', 'manifest-disc2.sha256', 'manifest-files.sha256'].map(f => join(repoRoot, 'stages/0-oracle/out', f));

const tmp = mkdtempSync(join(tmpdir(), 'theo-pages-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);

/** Собрать как `npm run build:pages` (переменные — только на время сборки). */
async function buildPages(out: string): Promise<void> {
  const want: Record<string, string> = { VITE_GAME_FILES: 'user', VITE_PAGES: '1', VITE_BASE: BASE };
  const prev = Object.fromEntries(Object.keys(want).map(k => [k, process.env[k]]));
  Object.assign(process.env, want);
  try {
    await build({ configFile: new URL('../vite.config.ts', import.meta.url).pathname, logLevel: 'silent', build: { outDir: out, emptyOutDir: true } });
  } finally {
    for (const [k, v] of Object.entries(prev)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}

/** Известные в git файлы игры: sha256 → путь, размер → путь, имена (нижний регистр). */
function knownGameFiles() {
  const sums = new Map<string, string>(), sizes = new Map<number, string>(), names = new Set<string>();
  for (const m of GAME_MANIFESTS) for (const e of parseManifest(readFileSync(m, 'utf8'))) {
    sums.set(e.sha256, `${basename(m)}: ${e.path}`);
    names.add(basename(e.path).toLowerCase());
  }
  const music = JSON.parse(readFileSync(musicManifestPath(), 'utf8')) as MusicManifestJson & { image?: { name: string; size: number } };
  for (const t of music.tracks) { sums.set(t.sha256, `музыка: ${t.file}`); sizes.set(t.size, `музыка: ${t.file}`); names.add(t.file.toLowerCase()); }
  if (music.image) sizes.set(music.image.size, `образ: ${music.image.name}`);
  // этап 61: ролики Prophecy (movie/*.mpg с CD2)
  for (const c of VIDEO_CLIPS) { sums.set(c.sha256, `ролик: ${c.name}`); sizes.set(c.size, `ролик: ${c.name}`); names.add(`${c.name}.mpg`); }
  const rows = readFileSync(extraFilesPath(), 'utf8').split('\n').map(r => r.split('\t'));
  const cPath = rows[0].indexOf('путь'), cSize = rows[0].indexOf('размер');
  expect(cPath >= 0 && cSize >= 0, 'c-files.tsv: колонки путь, размер').toBe(true);
  for (const r of rows.slice(1)) if (/^\d+$/.test(r[cSize] ?? '')) sizes.set(Number(r[cSize]), `c-files.tsv: ${r[cPath]}`);
  return { sums, sizes, names };
}

describe('сборка для GitHub Pages (build:pages)', () => {
  const out = join(tmp, 'dist-pages');
  let files: string[] = [];
  let rel: string[] = [];
  beforeAll(async () => {
    await buildPages(out);
    files = walk(out);
    rel = files.map(f => relative(out, f)).sort();
  });

  it('состав: только своё; корень — страница игры, лаборатории нет', () => {
    expect(rel.filter(f => !/^assets\/[\w-]+\.(js|css)$/.test(f))).toEqual([GAME_MANIFEST_FILE, 'index.html', MUSIC_MANIFEST_FILE, 'privacy.html']); // этап 64
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    expect(html).toContain('<canvas id="screen"'); // страница игры (play.html)
    expect(html).toContain('<div id="intro"'); // вводный блок для чужого человека (app/intro.ts)
    expect(html).not.toContain('лаборатория</a>');
    expect(html).toContain(REPO_LINK);
    expect(rel.some(f => /^assets\/main-/.test(f))).toBe(false); // чанк страницы лаборатории (вход main) не собран
  });

  it('нет файлов игры: sha256, размер, имя — против манифестов в git; только текст UTF-8, сигнатур бинарников нет', async () => {
    const { sums, sizes, names } = knownGameFiles();
    expect(sums.size).toBeGreaterThan(7000); // манифесты этапа 0 на месте (установка 7204 строки + диск 2)
    expect(sizes.size).toBeGreaterThan(100);
    const leaked: string[] = [];
    for (const f of files) {
      const b = new Uint8Array(readFileSync(f)), r = relative(out, f);
      const sum = await sha256Hex(b);
      if (sums.has(sum)) leaked.push(`${r}: sha256 как у ${sums.get(sum)}`);
      if (sizes.has(b.length)) leaked.push(`${r}: размер ${b.length} как у ${sizes.get(b.length)}`);
      if (names.has(basename(f).toLowerCase())) leaked.push(`${r}: имя как у файла игры`);
      if (b.includes(0)) leaked.push(`${r}: байт NUL — не текст`);
      try { new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { leaked.push(`${r}: не UTF-8`); }
      const head = String.fromCharCode(...b.subarray(0, 8));
      if (/^(MZ|RIFF|OggS|PK\x03\x04|\x7fELF|CD001|ID3)/.test(head)) leaked.push(`${r}: сигнатура бинарника`);
      if (/^(\x00\x00\x01\xba|\x1aE\xdf\xa3)/.test(head) || /\.(mpg|webm)$/i.test(r)) leaked.push(`${r}: ролик (MPEG PS / WebM)`); // этап 61
      if (statSync(f).size > 4 << 20) leaked.push(`${r}: больше 4 МБ`); // число: свои файлы сборки — сотни КБ… 1 МБ
    }
    expect(leaked).toEqual([]);
  });

  it('подпуть /theocracy/: адреса страницы под ним; BASE_URL в коде; манифесты — рядом с index.html', () => {
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    const urls = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(m => m[1]);
    expect(urls.length).toBeGreaterThan(0);
    for (const u of urls) expect(u.startsWith(BASE) || u.startsWith(REPO_URL) || u === 'privacy.html', u).toBe(true); // этап 64: относительная — под подпутём
    expect(urls).toContain('privacy.html');
    // этап 64: privacy.html — самодостаточна; «в игру» — ./ (корень сайта /theocracy/ — страница игры), play.html на сайте нет
    const privacy = readFileSync(join(out, 'privacy.html'), 'utf8');
    expect(privacyProblems(privacy, './')).toEqual([]);
    expect(privacy).not.toContain('play.html');
    const js = files.filter(f => f.endsWith('.js')).map(f => readFileSync(f, 'utf8')).join('\n');
    expect(js).toContain(`BASE_URL:\`${BASE}\``);
    expect(js).toContain('VITE_GAME_FILES:`user`');
    // строки «/game/», «/music/», «/lab-work/» от корня сайта (вне подпути): только musicDir локальной копии (platform/cache.ts —
    // признак ключа дорожки в кэше режима server, не адрес запроса); адреса запросов строятся от BASE_URL
    expect([...js.matchAll(/\w*:?["'`]\/(?:game|music|lab-work|video)\//g)].map(m => m[0])).toEqual(['musicDir:`/music/']); // этап 61: и /video/
  });

  it('этап 67: облако — боевой адрес и Client ID из config.ts; локальных адресов и отладочного входа нет; блок #cloud', () => {
    expect(process.env.VITE_CLOUD_API ?? '', 'VITE_CLOUD_API в окружении сборки сайта').toBe('');
    const js = files.filter(f => f.endsWith('.js')).map(f => readFileSync(f, 'utf8')).join('\n');
    expect(js).toContain(CLOUD_DEFAULTS.api);
    expect(js).toContain(CLOUD_DEFAULTS.clientId);
    expect(js).toContain(CLOUD_DEFAULTS.gisUrl);
    for (const bad of ['localhost:5192', '127.0.0.1:5193', 'VITE_CLOUD_DEV_IDP', 'Отладочный вход', '/token?sub=']) expect(js, bad).not.toContain(bad);
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toContain('<div id="cloud" hidden>');
  });
});

describe('pagesPlugin', () => {
  const p = pagesPlugin() as Plugin & { transformIndexHtml(h: string, c?: { path?: string }): string; generateBundle(this: unknown, o: unknown, b: Record<string, unknown>): void };
  it('ссылка «лаборатория» → репозиторий; нет ссылки — ошибка сборки (без пути и с путём /play.html)', () => {
    expect(p.transformIndexHtml(`<p>x · ${LAB_LINK}</p>`, { path: '/play.html' })).toBe(`<p>x · ${REPO_LINK}</p>`);
    expect(p.transformIndexHtml(`<p>x · ${LAB_LINK}</p>`)).toBe(`<p>x · ${REPO_LINK}</p>`);
    expect(() => p.transformIndexHtml('<p>x</p>')).toThrow(/нет ссылки/);
  });
  it('play.html → index.html; нет play.html или уже есть index.html — ошибка', () => {
    const emitted: unknown[] = [];
    const ctx = { emitFile: (f: unknown) => { emitted.push(f); return 'id'; } };
    const bundle: Record<string, unknown> = { 'play.html': { type: 'asset', source: '<html>' }, 'assets/a.js': { type: 'chunk' } };
    p.generateBundle.call(ctx, {}, bundle);
    expect(Object.keys(bundle)).toEqual(['assets/a.js']);
    expect(emitted).toEqual([{ type: 'asset', fileName: 'index.html', source: '<html>' }]);
    expect(() => p.generateBundle.call(ctx, {}, {})).toThrow(/нет play.html/);
    expect(() => p.generateBundle.call(ctx, {}, { 'play.html': { type: 'asset', source: '' }, 'index.html': {} })).toThrow(/index.html уже есть/);
  });
});
