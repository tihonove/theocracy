// Этап 106: переезд на Cloudflare подготовлен, но выключен.
//   • настоящая сборка `npm run build:cloudflare`: корень домена, privacy.html — про новый адрес и хостинг, _headers и _redirects
//     на месте, пределы Cloudflare (20 000 файлов, 25 МиБ на файл) с запасом;
//   • пути сервера облачных сохранений не пересекаются с файлами сайта и уходят на сервер;
//   • `npm run build:pages` без новых переменных: ничего нового нет, privacy.html прежняя; с VITE_MOVED_TO — пересылка;
//   • workflow cloudflare.yml не выкладывает без переменной-включателя (кроме ручного запуска) и без секретов; pages.yml — прежний;
//   • архив «все сохранения» → слоты.
// Идёт без файлов игры (CI-набор).
import { runInNewContext } from 'node:vm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import worker from '../cloudflare/worker.ts';
import { movedScript, OLD_SITE, privacyFor, sitePlugin, siteUrl } from '../src/platform/node/site-plugin.ts';
import { CLOUD_DEFAULTS } from '../src/platform/cloud/config.ts';
import { planSlots, savesFromZip, zipStored } from '../src/app/save-download.ts';
import { bytesSource } from '../src/platform/zip.ts';
import { privacyProblems } from './lib/privacy.ts';

const port = resolve(import.meta.dirname, '..');
const text = (f: string) => readFileSync(resolve(port, f), 'utf8');
const tmp = mkdtempSync(join(tmpdir(), 'theo-cf-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const pkg = JSON.parse(text('package.json')) as { scripts: Record<string, string> };
/** Собрать ровно той командой, что в package.json, — в свой каталог. */
function run(script: string, out: string, env: Record<string, string> = {}): string {
  const cmd = pkg.scripts[script].replace(/--outDir \S+/, `--outDir ${out} --emptyOutDir --logLevel error`);
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITE')));
  execFileSync('sh', ['-c', cmd], { cwd: port, env: { ...clean, NODE_ENV: 'production', PATH: `${port}/node_modules/.bin:${process.env.PATH}`, ...env }, stdio: 'pipe' });
  return out;
}
const js = (out: string) => walk(out).filter(f => f.endsWith('.js')).map(f => readFileSync(f, 'utf8')).join('\n');

describe('сборка для Cloudflare (build:cloudflare)', () => {
  const out = join(tmp, 'cf');
  const wrangler = JSON.parse(text('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, '')) as
    { assets: { directory: string; html_handling: string; run_worker_first: string[] }; routes: { pattern: string; zone_name: string }[]; workers_dev: boolean; main: string };
  const site = 'https://theocracy.tihonove.dev/';
  beforeAll(() => { run('build:cloudflare', out); });

  it('адрес сайта в wrangler.jsonc и в сборке — один, маршрутом (custom_domain отрезал бы сервер); каталог — тот, что собирается', () => {
    expect(pkg.scripts['build:cloudflare']).toContain(`VITE_SITE_URL:-${site}}`);
    expect(pkg.scripts['build:cloudflare']).toContain(`--outDir ${wrangler.assets.directory.replace('./', '')}`);
    expect(wrangler.routes).toEqual([{ pattern: `${new URL(site).host}/*`, zone_name: 'tihonove.dev' }]);
    expect(wrangler.main).toBe('cloudflare/worker.ts');
    expect(wrangler.assets.html_handling).toBe('none'); // иначе play.html → /play
    expect(wrangler.workers_dev).toBe(false);
  });
  it('корень домена; _headers и _redirects на месте; пределы Cloudflare — с запасом', () => {
    const files = walk(out);
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toMatch(/src="\/assets\/index-[\w-]+\.js"/);
    expect(js(out)).toContain('BASE_URL:`/`');
    for (const f of ['_headers', '_redirects']) expect(readFileSync(join(out, f), 'utf8')).toBe(text(`cloudflare/${f}`));
    expect(files.length).toBeLessThan(1000); // число: предел — 20 000 файлов
    expect(Math.max(...files.map(f => statSync(f).size))).toBeLessThan(5 << 20); // число: предел — 25 МиБ на файл
  });
  it('пути сервера (server/src/app.ts) уходят в Worker, а он отдаёт их серверу как есть; с файлами сайта не пересекаются', async () => {
    const paths = [...new Set([...text('../server/src/app.ts').matchAll(/path === '(\/[^']+)'/g)].map(m => m[1]))];
    expect(paths).toEqual(expect.arrayContaining(['/healthz', '/v1/me', '/v1/slots', '/v1/auth/google']));
    const toServer = (p: string) => wrangler.assets.run_worker_first.some(r => r.endsWith('*') ? p.startsWith(r.slice(0, -1)) : p === r);
    expect(paths.filter(p => !toServer(p))).toEqual([]);
    expect(walk(out).map(f => f.slice(out.length)).filter(toServer)).toEqual([]);
    const seen = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('от сервера'));
    try {
      const q = new Request(`${site}v1/me`, { headers: { Authorization: 'Bearer x' } });
      expect(await (await worker.fetch(q)).text()).toBe('от сервера');
      expect(seen.mock.calls).toEqual([[q]]);
    } finally { seen.mockRestore(); }
  });
  it('облако нового сайта — тот же адрес, что сам сайт (для браузера свой, не чужой)', () => {
    expect(`${CLOUD_DEFAULTS.api}/`).toBe(site);
    expect(js(out)).toContain(CLOUD_DEFAULTS.api);
  });
  it('privacy.html — новый адрес и Cloudflare; старого адреса и GitHub Pages нет; страница по-прежнему самодостаточна', () => {
    const html = readFileSync(join(out, 'privacy.html'), 'utf8');
    expect(html.split(`<b>${site}</b>`)).toHaveLength(3); // en и ru
    expect(html).not.toMatch(/github\.io|GitHub Pages/);
    expect(privacyProblems(html, 'play.html')).toEqual([]);
  });
  it('заголовки: страницы — no-cache и no-transform; immutable нет (правило легло бы и на 404 во время выкладки); COOP/COEP нет (вход Google)', () => {
    const h = text('cloudflare/_headers').replace(/^#.*$/gm, '');
    expect(h).not.toContain('immutable');
    for (const p of ['/', '/*.html']) expect(h).toContain(`\n${p}\n  Cache-Control: no-cache, no-transform`);
    expect(h).not.toMatch(/Cross-Origin-(Opener|Embedder)/i);
  });
});

describe('сборка для GitHub Pages: по умолчанию всё прежнее', () => {
  it('без новых переменных — ни пересылки, ни файлов Cloudflare; privacy.html как в исходнике; с VITE_MOVED_TO — пересылка первым в <head>', () => {
    const to = 'https://new.example/', plain = run('build:pages', join(tmp, 'pages')), moved = run('build:pages', join(tmp, 'moved'), { VITE_MOVED_TO: to });
    for (const d of [plain, moved]) {
      expect(readdirSync(d).filter(f => f.startsWith('_'))).toEqual([]);
      expect(readFileSync(join(d, 'privacy.html'), 'utf8')).toContain(`<b>${OLD_SITE}</b>`);
    }
    for (const p of ['index.html', 'play.html']) {
      expect(readFileSync(join(plain, p), 'utf8'), p).not.toContain('<head><script>location.replace');
      expect(readFileSync(join(moved, p), 'utf8'), p).toContain(`<head>${movedScript(new URL(to))}`);
    }
  });
  it('пересылка — на ту же страницу с теми же параметрами', () => {
    const go = (pathname: string, search = '', hash = '') => {
      const replace = vi.fn();
      runInNewContext(movedScript(new URL('https://new.example/')).replace(/<\/?script>/g, ''), { location: { pathname, search, hash, replace } });
      return replace.mock.calls;
    };
    expect(go('/theocracy/')).toEqual([['https://new.example/']]);
    expect(go('/theocracy/play.html', '?classic', '#x')).toEqual([['https://new.example/play.html?classic#x']]);
  });
  it('плагин: без переменных его нет; негодный адрес и чужая privacy.html — ошибка сборки', () => {
    expect(sitePlugin({})).toBeNull();
    for (const bad of ['example.com', 'http://example.com/', 'https://example.com/x', 'https://example.com/?a']) expect(() => siteUrl('X', bad), bad).toThrow(/X/);
    expect(() => privacyFor('<p>другая страница</p>', new URL('https://new.example/'))).toThrow(/privacy\.html/);
  });
});

describe('выкладка на Cloudflare выключена', () => {
  const cf = text('../.github/workflows/cloudflare.yml').replace(/^\s*#.*$/gm, ''), pages = text('../.github/workflows/pages.yml');
  it('push — только при CLOUDFLARE_DEPLOY=on; без переменной — только руками; шаг wrangler — только при секретах', () => {
    expect(cf.match(/^ {2}\w+:$/gm)).toEqual(['  push:', '  workflow_dispatch:', '  deploy:']); // события с настройками и единственная задача
    expect(cf).toMatch(/on:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n/);
    expect(cf).toContain("    if: github.ref == 'refs/heads/main' && (vars.CLOUDFLARE_DEPLOY == 'on' || github.event_name == 'workflow_dispatch')");
    const steps = cf.split(/\n {6}- /);
    const deploy = steps.filter(s => /wrangler/.test(s));
    expect(deploy).toHaveLength(1);
    expect(deploy[0]).toMatch(/^if: steps\.secrets\.outputs\.ready == 'true'\n/);
    expect(cf).toContain('[ -n "$TOKEN" ] && [ -n "$ACCOUNT" ]');
  });
  it('Pages не задеты: та же сборка и выкладка, пересылки на новый адрес нет, группы concurrency разные', () => {
    expect(pages).toMatch(/run: npm run build:pages\n[\s\S]*VITE_BASE: \/theocracy\/\n/);
    expect(pages).toContain('path: port/dist-pages');
    expect(pages).toContain('uses: actions/deploy-pages@');
    expect(pages).toContain("if: github.ref == 'refs/heads/main'");
    expect(pages).not.toMatch(/VITE_MOVED_TO|VITE_SITE_URL|cloudflare/i); // день переезда: VITE_MOVED_TO добавляют сюда и правят эту строку
    expect(cf).not.toMatch(/group: pages|dist-pages|deploy-pages/);
  });
});

describe('архив «все сохранения» → слоты', () => {
  const b = (...x: number[]) => new Uint8Array(x);
  it('берёт saveNN.tsg (и из папки); резервы облака, чужие файлы и номера вне 0…9 — нет', async () => {
    const zip = zipStored([{ name: 'theocracy-saves/save03.tsg', bytes: b(3) }, { name: 'save00.tsg', bytes: b(1) }, { name: 'cloud-backup/save00.tsg', bytes: b(9) },
      { name: 'x/cloud-backup/save01.tsg', bytes: b(9) }, { name: 'save42.tsg', bytes: b(9) }, { name: 'mysave05.tsg', bytes: b(9) }, { name: 'readme.txt', bytes: b(9) }]);
    expect(await savesFromZip(bytesSource(zip))).toEqual([{ slot: 0, bytes: b(1) }, { slot: 3, bytes: b(3) }]);
    await expect(savesFromZip(bytesSource(b(1, 2, 3)))).rejects.toThrow(/zip/);
  });
  it('свой слот, если пуст; занят — первый свободный, не отнимая слот у другого файла архива; те же байты — пропуск; нет места — left', () => {
    const files = [{ slot: 0, bytes: b(1) }, { slot: 1, bytes: b(2) }, { slot: 2, bytes: b(3) }];
    expect(planSlots(files, [b(9), undefined, undefined, undefined])).toEqual({ put: [files[1], files[2], { slot: 3, bytes: b(1) }], same: 0, left: 0 });
    expect(planSlots(files, [b(3), b(8), undefined])).toEqual({ put: [{ slot: 2, bytes: b(1) }], same: 1, left: 1 });
    expect(planSlots(files, [b(1), b(2), b(3)])).toEqual({ put: [], same: 3, left: 0 });
  });
});
