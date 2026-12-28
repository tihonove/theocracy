// Этап 102, критерий 3: чужое не попало ни в git, ни в сборку. Лаунчер оформлен своим CSS/SVG и системными шрифтами:
//   (а) файлы этапа в git (git ls-files: port/src/app/launcher/, port/index.html, stages/102-launcher/) — нет картинок и шрифтов
//       файлами (png/jpg/gif/bmp/webp/ico/ttf/otf/woff*), кроме одной: обложка cover.webp с зафиксированным sha256 (замечание 69,
//       разрешена человеком; tests/lib/cover.ts) — и во всём репозитории других картинок и шрифтов нет; нет data:-URI с растровой картинкой или шрифтом (свой SVG — можно),
//       нет @font-face и url(http…), нет адресов сторонних CDN и сайтов (кроме своего репозитория и пространств имён w3.org),
//       нет почтовых адресов и секретов клиента (client_secret, GOCSPX-…);
//   (б) уже собранные dist-user/ и dist-pages/ (если есть — иначе пропуск; сборку Pages в чистом каталоге проверяет и
//       pages-build.test.ts): то же по всем файлам сборки; внешние адреса — только свои (репозиторий, сервер облака и вход Google
//       этапа 67 — они были до этапа и грузятся лишь по нажатию «Войти через Google»), w3.org;
//   (в) рантайм-зависимостей нет: в package.json нет раздела dependencies.
// Идентификатор клиента Google (не секрет) был в репозитории до этапа (platform/cloud/config.ts) — не новое.
// Идёт без файлов игры (CI-набор).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLOUD_DEFAULTS } from '../src/platform/cloud/config.ts';
import { REPO_URL } from '../src/platform/site.ts';
import { allowedCover, COVER, COVER_BUILT } from './lib/cover.ts';

const port = resolve(import.meta.dirname, '..');
const root = resolve(port, '..');
const BINARY = /\.(png|jpe?g|gif|bmp|webp|avif|ico|cur|ttf|otf|woff2?|eot|mp3|wav|ogg|mpg|mp4|webm|iso|mdf|bin|exe|zip)$/i;
const IMAGE = /\.(png|jpe?g|gif|bmp|webp|avif|ico|cur|raw|ttf|otf|woff2?|eot)$/i;
const RASTER_URI = /data:(image\/(png|jpe?g|gif|bmp|webp|avif|x-icon)|font\/|application\/(font|x-font)|application\/octet-stream)/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/g;
const SECRET = /client_secret|GOCSPX-[A-Za-z0-9_-]+/i;
const URLS = /https?:\/\/[^\s"'`)<>\\]+/g;

const host = (u: string) => { try { return new URL(u).host; } catch { return u; } };
/** Свои и безвредные адреса: репозиторий, пространства имён SVG/XML (не запросы). */
const OWN = new Set([host(REPO_URL), 'www.w3.org']);
/** В сборке ещё облако этапа 67 (до этапа 102): сервер и скрипт входа Google — только по нажатию «Войти». */
const OWN_BUILD = new Set([...OWN, host(CLOUD_DEFAULTS.api), host(CLOUD_DEFAULTS.gisUrl)]);

/** Свой компьютер (скрипты снимков, e2e) — не внешний адрес. */
const LOOPBACK = /^https?:\/\/(localhost|127\.0\.0\.1)[:/]/;
/** Страница конфиденциальности этапа 64 (до этапа 102) обязана ссылаться на сам сайт и политики Google/GitHub — ссылки <a>, не загрузки. */
const PAGE_LINKS: Record<string, readonly string[]> = {
  // Этап 106: сайт идёт через Cloudflare — страница ссылается и на его политику (тоже ссылка <a>).
  'privacy.html': ['tihonove.github.io', 'docs.github.com', 'policies.google.com', 'myaccount.google.com', 'www.cloudflare.com'],
};

/** Нарушения в одном текстовом файле. */
function problems(file: string, text: string, own: Set<string>): string[] {
  const out: string[] = [];
  if (RASTER_URI.test(text)) out.push(`${file}: data:-URI с растровой картинкой или шрифтом`);
  if (/@font-face/i.test(text)) out.push(`${file}: @font-face`);
  if (/url\(\s*['"]?https?:/i.test(text)) out.push(`${file}: url(http…)`);
  const allowed = new Set([...own, ...(PAGE_LINKS[file.slice(file.lastIndexOf('/') + 1)] ?? [])]);
  for (const u of text.match(URLS) ?? []) if (!allowed.has(host(u)) && !LOOPBACK.test(u)) out.push(`${file}: внешний адрес ${u}`);
  for (const m of text.match(EMAIL) ?? []) if (!/^[\w.-]+@[\d.]+$/.test(m) && !/@(types|playwright|vitest|vite)\b/.test(m)) out.push(`${file}: почта ${m}`);
  if (SECRET.test(text)) out.push(`${file}: секрет клиента`);
  return out;
}

const STAGE_PATHS = ['port/src/app/launcher', 'port/src/app/play.css', 'port/src/app/save-alert.ts', 'port/index.html', 'port/play.html', 'stages/102-launcher'];
/** Картинка, вшитая данными: длинная строка base64 / hex или длинный список чисел (рисунки этапа — SVG из коротких чисел). */
const BLOB = /[A-Za-z0-9+/]{800,}|(?:\b\d{1,3}\s*,\s*){300,}/;

describe('лаунчер: чужое не в git (файлы этапа)', () => {
  const files = execFileSync('git', ['ls-files', '--', ...STAGE_PATHS], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  it('файлы этапа найдены', () => {
    expect(files).toEqual(expect.arrayContaining(['port/index.html', 'port/src/app/launcher/launcher.css', 'port/src/app/launcher/art.ts', 'port/src/app/launcher/main.ts']));
  });
  it('картинка одна — обложка (имя и sha256, замечание 69); шрифтов, роликов и прочих бинарников нет', () => {
    expect(files.filter(f => BINARY.test(f))).toEqual([COVER]);
    expect(allowedCover(COVER, join(root, COVER)), 'обложка — не тот файл (sha256)').toBe(true);
    for (const f of files) if (f !== COVER) expect(readFileSync(join(root, f)).includes(0), `${f}: NUL — бинарный файл`).toBe(false);
  });
  it('во всём репозитории других картинок и шрифтов нет', () => {
    const all = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n'); // число: байт — список файлов
    expect(all.filter(f => IMAGE.test(f))).toEqual([COVER]);
  });
  it('нет data:-картинок и шрифтов, @font-face, url(http), сторонних адресов, почты и секретов', () => {
    // журнал и промпт этапа — тексты для людей (там ссылки на сайты и т. п.); проверяем код и вид
    const code = files.filter(f => /\.(ts|css|html)$/.test(f));
    expect(code.length).toBeGreaterThan(5);
    expect(code.flatMap(f => problems(f, readFileSync(join(root, f), 'utf8'), OWN))).toEqual([]);
  });
  it('замечание 66: картинок игры нет и данными внутри кода — только имя файла, который читается из копии игрока', () => {
    const code = files.filter(f => /\.(ts|css|html)$/.test(f) && f.startsWith('port/'));
    for (const f of code) expect(BLOB.test(readFileSync(join(root, f), 'utf8')), `${f}: вшитые данные`).toBe(false);
    const raws = new Set(code.flatMap(f => readFileSync(join(root, f), 'utf8').match(/data\/[\w/]+\.raw/g) ?? []));
    expect([...raws].filter(r => r !== 'data/realm/terkep.raw').sort()).toEqual(['data/realm/panel/options.raw']); // terkep.raw — имя в показе хода импорта (?demo)
  });
  it('сторож ловит то, что должен (проверка самой проверки)', () => {
    expect(problems('x.css', '@font-face{src:url(https://fonts.gstatic.com/a.woff2)}', OWN)).toHaveLength(3);
    expect(problems('x.ts', '"data:image/png;base64,AAAA" a@b.org', OWN)).toHaveLength(2);
    expect(problems('x.ts', 'const s = "data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\'/>"', OWN)).toEqual([]);
    expect(BINARY.test('port/src/app/launcher/bg.webp')).toBe(true);
    expect(allowedCover('port/src/app/launcher/bg.webp', join(root, COVER)), 'другое имя').toBe(false);
    expect(allowedCover(COVER, join(port, 'index.html')), 'другое содержимое').toBe(false);
    expect(allowedCover('assets/menubg-abc.webp', join(root, COVER)) || COVER_BUILT.test('cover.png')).toBe(false);
    expect(BLOB.test('A'.repeat(900)) && BLOB.test('12, '.repeat(400))).toBe(true);
  });
});

for (const dir of ['dist-user', 'dist-pages']) {
  const d = join(port, dir);
  describe.skipIf(!existsSync(d))(`собранная ${dir}/ (если собрана)`, () => {
    const walk = (p: string): string[] => readdirSync(p, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(p, e.name)) : [join(p, e.name)]);
    const all = existsSync(d) ? walk(d) : [];
    it('картинка одна — обложка, и ровно та, на которую ссылается вид; шрифтов и бинарников нет', () => {
      const bin = all.map(f => relative(d, f)).filter(f => BINARY.test(f));
      for (const f of bin) expect(allowedCover(f, join(d, f)), `${f}: не разрешён`).toBe(true);
      const css = all.filter(f => f.endsWith('.css')).map(f => readFileSync(f, 'utf8')).join('\n');
      expect(bin).toEqual([...new Set(css.match(/assets\/cover-[\w-]+\.webp/g) ?? [])]); // сборка до замечания 69 — без обложки и ссылки; чистую проверяет pages-build.test.ts
      for (const f of all) if (!BINARY.test(f)) expect(readFileSync(f).includes(0), `${relative(d, f)}: NUL`).toBe(false);
    });
    it('в текстах сборки — нет data:-картинок и шрифтов, @font-face, url(http), чужих адресов, почты и секретов', () => {
      const text = all.filter(f => ['.js', '.css', '.html', '.json'].includes(extname(f)) && statSync(f).size > 0);
      expect(text.length).toBeGreaterThan(2);
      expect(text.flatMap(f => problems(relative(d, f), readFileSync(f, 'utf8'), OWN_BUILD))).toEqual([]);
    });
  });
}

describe('рантайм-зависимостей нет', () => {
  it('package.json: раздела dependencies нет (только devDependencies)', () => {
    const pkg = JSON.parse(readFileSync(join(port, 'package.json'), 'utf8')) as Record<string, unknown>;
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.devDependencies).toBeDefined();
  });
});
