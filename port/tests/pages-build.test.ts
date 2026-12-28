// Этап 58: сборка для GitHub Pages (`npm run build:pages`: VITE_GAME_FILES=user, VITE_BASE=/theocracy/).
// Критерий 2 — в выходе нет файлов игры: каждый файл сборки сверен по sha256 со всеми манифестами файлов игры этапа 0
// (установка, диск 2, образы) и с дорожками музыки этапа 22; по размеру — со всеми известными в git размерами файлов игры
// (c-files.tsv этапа 3, дорожки и образ из манифеста музыки); по имени — с именами файлов игры; все файлы — текст UTF-8
// без NUL (ни одного бинарника), сигнатур бинарников (MZ, RIFF, OggS, ISO, zip) нет. Состав — только своё: index.html,
// game-manifest.json, music-manifest.json, assets/*.js|css и обложка лаунчера assets/cover-*.webp — единственная разрешённая
// картинка (замечание 69, sha256 — tests/lib/cover.ts) (build.test.ts проверяет то же для обычных сборок).
// Критерий 3 — подпуть: все адреса страниц — под /theocracy/; BASE_URL в коде — /theocracy/; ссылка «лаборатория» заменена ссылкой
// на репозиторий. Плагин — и по отдельности (ошибки).
// Этап 102: корень (index.html) — лаунчер, игра — play.html (как в обычных сборках); кода лаборатории в сборке нет.
// Этап 64: privacy.html — в составе (/theocracy/privacy.html), самодостаточна, «в игру» — play.html (этап 102); на страницах —
// относительные ссылки privacy.html / play.html (под подпутём).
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
import { allowedCover, COVER_BUILT } from './lib/cover.ts';
import { privacyProblems } from './lib/privacy.ts';
import { cyrillicIn } from './lib/cyrillic.ts';

/** Этап 106: те же проверки для сайта под подпутём (GitHub Pages) и в корне домена (Cloudflare). */
const BASES = ['/theocracy/', '/'] as const;
/** Манифесты файлов игры этапа 0 (manifest-rootfs — Debian эталона, frames/refs — хеши пикселей кадров, не файлов). */
const GAME_MANIFESTS = ['manifest-install.sha256', 'manifest-disc2.sha256', 'manifest-files.sha256'].map(f => join(repoRoot, 'stages/0-oracle/out', f));

const tmp = mkdtempSync(join(tmpdir(), 'theo-pages-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);

/** Собрать как `npm run build:pages` (переменные — только на время сборки). */
async function buildPages(out: string, base: string): Promise<void> {
  const want: Record<string, string> = { VITE_GAME_FILES: 'user', VITE_BASE: base };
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

describe.each(BASES)('сборка для GitHub Pages (build:pages), база %s', BASE => {
  const out = join(tmp, BASE === '/' ? 'dist-root' : 'dist-pages');
  let files: string[] = [];
  let rel: string[] = [];
  beforeAll(async () => {
    await buildPages(out, BASE);
    files = walk(out);
    rel = files.map(f => relative(out, f)).sort();
  });

  it('состав: только своё; корень — лаунчер, игра — play.html; лаборатории нет (этап 102)', () => {
    const covers = rel.filter(f => COVER_BUILT.test(f)); // замечание 69
    expect(covers).toHaveLength(1);
    expect(allowedCover(covers[0], join(out, covers[0]))).toBe(true);
    expect(files.filter(f => f.endsWith('.css')).map(f => readFileSync(f, 'utf8')).join('\n')).toContain(`url(${BASE}${covers[0]})`);
    expect(rel.filter(f => f !== covers[0] && !/^assets\/[\w-]+\.(js|css)$/.test(f))).toEqual([GAME_MANIFEST_FILE, 'index.html', MUSIC_MANIFEST_FILE, 'play.html', 'privacy.html']); // этап 64, 102
    const index = readFileSync(join(out, 'index.html'), 'utf8'), play = readFileSync(join(out, 'play.html'), 'utf8');
    expect(index).toMatch(new RegExp(`<script type="module"[^>]* src="${BASE}assets/index-[\\w-]+\\.js"`)); // лаунчер (app/launcher/entry.ts)
    expect(index).not.toContain('<canvas');
    expect(play).toContain('<canvas id="screen"'); // страница игры
    expect(play).toContain('<div id="intro"'); // вводный блок для чужого человека (app/intro.ts)
    expect(play).not.toContain(LAB_LINK);
    expect(play).toContain(REPO_LINK);
    const js = files.filter(f => f.endsWith('.js')).map(f => readFileSync(f, 'utf8')).join('\n');
    expect(js).not.toContain('Theocracy — лаборатория'); // страница лаборатории (lab/page.ts) не собрана
    expect(js).not.toContain('Состояний в каталоге'); // и её главная (lab/main.ts)
    expect(js).not.toContain('ln-lab-link'); // ссылки на лабораторию в лаунчере нет
  });

  it('этап 106: сайт только на английском — кириллицы нет ни в одном файле; <html lang="en">', () => {
    expect(cyrillicIn(out)).toEqual([]);
    for (const p of ['index.html', 'play.html', 'privacy.html']) expect(readFileSync(join(out, p), 'utf8'), p).toMatch(/<html lang="en"/);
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
      if (allowedCover(r, f)) continue; // замечание 69: обложка разрешена; дальше — только текст
      if (b.includes(0)) leaked.push(`${r}: байт NUL — не текст`);
      try { new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { leaked.push(`${r}: не UTF-8`); }
      const head = String.fromCharCode(...b.subarray(0, 8));
      if (/^(MZ|RIFF|OggS|PK\x03\x04|\x7fELF|CD001|ID3)/.test(head)) leaked.push(`${r}: сигнатура бинарника`);
      if (/^(\x00\x00\x01\xba|\x1aE\xdf\xa3)/.test(head) || /\.(mpg|webm)$/i.test(r)) leaked.push(`${r}: ролик (MPEG PS / WebM)`); // этап 61
      if (statSync(f).size > 4 << 20) leaked.push(`${r}: больше 4 МБ`); // число: свои файлы сборки — сотни КБ… 1 МБ
    }
    expect(leaked).toEqual([]);
  });

  it('подпуть: адреса страниц под ним; BASE_URL в коде; манифесты — рядом с index.html', () => {
    for (const page of ['index.html', 'play.html']) {
      const html = readFileSync(join(out, page), 'utf8');
      const urls = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(m => m[1]);
      expect(urls.length, page).toBeGreaterThan(0);
      for (const u of urls) expect(u.startsWith(BASE) || u.startsWith(REPO_URL) || ['privacy.html', './', './?lab'].includes(u), `${page}: ${u}`).toBe(true); // этап 64: относительная — под подпутём
    }
    expect([...readFileSync(join(out, 'play.html'), 'utf8').matchAll(/\bhref="([^"]+)"/g)].map(m => m[1])).toContain('privacy.html');
    // этап 64, 102: privacy.html — самодостаточна; «в игру» — play.html (корень сайта теперь лаунчер)
    const privacy = readFileSync(join(out, 'privacy.html'), 'utf8');
    expect(privacyProblems(privacy, 'play.html')).toEqual([]);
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
    for (const bad of ['localhost:5192', '127.0.0.1:5193', 'VITE_CLOUD_DEV_IDP', 'Отладочный вход', 'Debug sign-in', '/token?sub=']) expect(js, bad).not.toContain(bad);
    expect(readFileSync(join(out, 'play.html'), 'utf8')).toContain('<div id="cloud" hidden>');
  });
});

describe('pagesPlugin', () => {
  const p = pagesPlugin() as Plugin & { transformIndexHtml(h: string, c?: { path?: string }): string; generateBundle(this: unknown, o: unknown, b: Record<string, unknown>): void };
  it('ссылка «лаборатория» → репозиторий; нет ссылки — ошибка сборки (без пути и с путём /play.html)', () => {
    expect(p.transformIndexHtml(`<p>x · ${LAB_LINK}</p>`, { path: '/play.html' })).toBe(`<p>x · ${REPO_LINK}</p>`);
    expect(p.transformIndexHtml(`<p>x · ${LAB_LINK}</p>`)).toBe(`<p>x · ${REPO_LINK}</p>`);
    expect(() => p.transformIndexHtml('<p>x</p>')).toThrow(/нет ссылки/);
  });
  it('этап 102: в выходе index.html и play.html; нет — ошибка; код лаборатории в чанке — ошибка', () => {
    const ok: Record<string, unknown> = { 'index.html': { type: 'asset', source: '' }, 'play.html': { type: 'asset', source: '' }, 'assets/a.js': { type: 'chunk', moduleIds: ['/x/src/app/launcher/main.ts'] } };
    expect(() => p.generateBundle.call({}, {}, ok)).not.toThrow();
    expect(() => p.generateBundle.call({}, {}, { 'index.html': { type: 'asset', source: '' } })).toThrow(/нет play.html/);
    expect(() => p.generateBundle.call({}, {}, { 'play.html': { type: 'asset', source: '' } })).toThrow(/нет index.html/);
    expect(() => p.generateBundle.call({}, {}, { ...ok, 'assets/b.js': { type: 'chunk', moduleIds: ['/x/port/src/lab/main.ts'] } })).toThrow(/лаборатория/);
  });
  it('этап 102: лаунчер (index.html) и privacy.html плагин не трогает', () => {
    expect(p.transformIndexHtml('<p>x</p>', { path: '/index.html' })).toBe('<p>x</p>');
    expect(p.transformIndexHtml('<a href="play.html">x</a>', { path: '/privacy.html' })).toBe('<a href="play.html">x</a>');
  });
});
