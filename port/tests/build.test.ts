// Две сборки одной настройкой (VITE_GAME_FILES=server|user): обе собираются; файлов игры в выходе нет
// (ни один файл сборки не совпадает по sha256 с файлом из манифеста установки); манифест «принеси свои» на месте.
// Этап 22: дорожек музыки в выходе нет (ни сжатых — sha256 из манифеста музыки, ни .opus/.wav), манифест музыки на месте.
// Этап 61: роликов нет (ни .mpg/.webm, ни файлов с sha256 исходников из манифеста роликов).
// Этап 67: в обеих сборках — боевой адрес облака, без localhost:5192 и отладочного входа.
// Этап 96: расшифрованных текстов справки (data/help) в выходе нет (tests/lib/help96-leak.ts).
// Этап 98: картинок титров (data/credits) в выходе нет — ни копий, ни кусков данных (tests/lib/credits98-leak.ts).
// Этап 64: privacy.html — в обеих сборках, самодостаточна (tests/lib/privacy.ts), «в игру» — play.html; ссылка на неё со страницы игры.
import { afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { build } from 'vite';
import { parseManifest, sha256Hex } from '../src/platform/files.ts';
import { buildGameManifest } from '../src/platform/node/game-manifest.ts';
import { manifestPath } from '../src/platform/node/gamedir.ts';
import { GAME_MANIFEST_FILE, parseGameManifest } from '../src/platform/upload.ts';
import { MUSIC_MANIFEST_FILE, parseMusicManifest } from '../src/platform/music.ts';
import { musicManifestPath } from '../src/platform/node/music-manifest.ts';
import { ALL_VIDEO_CLIPS as VIDEO_CLIPS } from '../src/platform/video/manifest.ts'; // этап 97: и уроки туториала
import { CLOUD_DEFAULTS } from '../src/platform/cloud/config.ts';
import { allowedCover, COVER_BUILT } from './lib/cover.ts';
import { privacyProblems } from './lib/privacy.ts';
import { cyrillicIn } from './lib/cyrillic.ts';
import { helpLeaks } from './lib/help96-leak.ts';
import { creditsLeaks } from './lib/credits98-leak.ts';
import { tutorialLeaks } from './lib/tutorial97-leak.ts';

const tmp = mkdtempSync(join(tmpdir(), 'theo-build-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);

describe.each(['server', 'user'] as const)('сборка VITE_GAME_FILES=%s', mode => {
  it('собирается; файлов игры нет; режим вшит; game-manifest.json разбирается', async () => {
    const out = join(tmp, mode);
    const prev = process.env.VITE_GAME_FILES;
    process.env.VITE_GAME_FILES = mode;
    try {
      await build({ configFile: new URL('../vite.config.ts', import.meta.url).pathname, logLevel: 'silent', build: { outDir: out, emptyOutDir: true } });
    } finally {
      if (prev === undefined) delete process.env.VITE_GAME_FILES; else process.env.VITE_GAME_FILES = prev;
    }
    const files = walk(out);
    const rel = files.map(f => relative(out, f)).sort();
    const covers = rel.filter(f => COVER_BUILT.test(f)); // замечание 69: обложка лаунчера — единственная разрешённая картинка игры
    expect(covers.map(f => allowedCover(f, join(out, f)))).toEqual([true]);
    expect(rel.filter(f => f !== covers[0] && !/^assets\/[\w-]+\.(js|css)$/.test(f))).toEqual([GAME_MANIFEST_FILE, 'index.html', MUSIC_MANIFEST_FILE, 'play.html', 'privacy.html']); // play.html — страница игры (этап 6); privacy.html — этап 64
    // этап 64: политика конфиденциальности — статическая (ни скриптов, ни внешних ресурсов), «в игру» — play.html; ссылка с игры
    expect(privacyProblems(readFileSync(join(out, 'privacy.html'), 'utf8'), 'play.html')).toEqual([]);
    expect(readFileSync(join(out, 'play.html'), 'utf8')).toContain('<a id="privacy-link" href="privacy.html">');
    const music = await parseMusicManifest(readFileSync(musicManifestPath(), 'utf8'));
    expect([...music.byTrack.keys()]).toEqual([2, 3, 4, 5, 6, 7, 8]);
    // этап 106: манифест уходит на сайт без русской пометки source, а id (версия хранилища игрока) — прежний, от исходного текста:
    // иначе всё, что игроки принесли раньше, перестало бы подходить
    const { source: _s, ...rest } = music.json;
    const onSite = readFileSync(join(out, MUSIC_MANIFEST_FILE), 'utf8');
    expect(JSON.parse(onSite)).toEqual({ id: music.id, ...rest });
    expect((await parseMusicManifest(onSite)).id).toBe(await sha256Hex(new TextEncoder().encode(readFileSync(musicManifestPath(), 'utf8'))));
    expect(cyrillicIn(out)).toEqual([]); // этап 106: сайт только на английском
    const game = new Set([...parseManifest(readFileSync(manifestPath(), 'utf8')).map(e => e.sha256), ...music.json.tracks.map(t => t.sha256), ...VIDEO_CLIPS.map(c => c.sha256)]);
    const leaked: string[] = [];
    for (const f of files) if (game.has(await sha256Hex(new Uint8Array(readFileSync(f))))) leaked.push(relative(out, f));
    expect(leaked).toEqual([]);
    expect(await helpLeaks(files)).toEqual([]); // этап 96: расшифрованных текстов справки нет (нет файлов игры — сверять не с чем, пусто)
    expect(creditsLeaks(files)).toEqual([]); // этап 98: картинок титров нет (нет файлов игры — пусто)
    expect(await tutorialLeaks(files)).toEqual([]); // этап 97: и текстов и картинок туториала
    expect(rel.filter(f => /\.(mpg|mpeg|webm)$/i.test(f))).toEqual([]); // этап 61: ролики — только с дев-сервера / из импорта
    const js = files.filter(f => f.endsWith('.js')).map(f => readFileSync(f, 'utf8')).join('\n');
    expect(js).toContain(`VITE_GAME_FILES:\`${mode}\``);
    // этап 67: облако — боевой адрес (config.ts); локального сервера и отладочного входа (только дев-сервер) в сборке нет
    expect(js).toContain(CLOUD_DEFAULTS.api);
    for (const bad of ['localhost:5192', 'VITE_CLOUD_DEV_IDP', 'Отладочный вход', 'Debug sign-in']) expect(js, bad).not.toContain(bad);
    const m = await parseGameManifest(readFileSync(join(out, GAME_MANIFEST_FILE), 'utf8'));
    expect(m.required.size).toBeGreaterThan(550);
    expect(m.id).toBe(await sha256Hex(new TextEncoder().encode(JSON.stringify(buildGameManifest())))); // этап 106: id прежний
  });
});
