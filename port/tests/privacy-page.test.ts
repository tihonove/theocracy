// Этап 64: страница политики конфиденциальности port/privacy.html (исходник) и ссылка на неё со страницы игры.
// Критерий 1: самодостаточна (tests/lib/privacy.ts), ссылка «в игру» относительная (play.html; этап 102: и на Pages — корень
// сайта теперь лаунчер, pages-build.test.ts); на странице игры — неброская ссылка privacy.html рядом со ссылкой «лаборатория» / репозиторий.
// Критерий 2: текст сверен с кодом — каждое хранилище браузера, которое открывает код страницы игры (базы IndexedDB, ключи
// localStorage), названо на странице на обоих языках; cookie код не трогает; sessionStorage — только лаборатория (на сайт не
// публикуется); строковых адресов других сайтов в браузерном коде нет (кроме ссылки на репозиторий); облачные сохранения —
// помечены «ещё не включены»; контакт — issues; дата редакции; личной почты и имени автора нет.
// Этап 67 (критерий 3): облачные сохранения работают — раздел «необязательные», а не «в планах»; адреса облака из кода (сервер,
// скрипт Google — src/platform/cloud/config.ts) названы на странице; ключи localStorage облака (CLOUD_KEYS) — тоже; «only»
// смягчено (идентификатор, сохранения и минимальные технические записи); среди источников файлов игры — setup.exe.
// Идёт без файлов игры (входит в CI-набор, tests/ci-set.ts).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { privacyProblems } from './lib/privacy.ts';
import { LAUNCHER_KEYS } from '../src/app/launcher/route.ts';
import { GAME_HREF, LAB_LINK, pagesPlugin } from '../src/platform/node/pages-plugin.ts';
import { REALM_FILL, SCALE } from '../src/app/web-mode.ts';
import { LOCAL_COPY } from '../src/platform/cache.ts';
import { REPO_URL } from '../src/platform/site.ts';
import { CLOUD_DEFAULTS, CLOUD_KEYS } from '../src/platform/cloud/config.ts';

const port = new URL('..', import.meta.url).pathname;
const html = readFileSync(join(port, 'privacy.html'), 'utf8');
const play = readFileSync(join(port, 'play.html'), 'utf8');
const en = /<article id="en">([\s\S]*?)<\/article>/.exec(html)?.[1] ?? '';
const ru = /<article id="ru" lang="ru">([\s\S]*?)<\/article>/.exec(html)?.[1] ?? '';

const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.ts') ? [join(d, e.name)] : []);
/** Браузерный код (без node/ — плагины сборки и скрипты дев-сервера). */
const browserSrc = walk(join(port, 'src')).filter(f => !f.includes('/node/')).map(f => ({ f: relative(port, f), t: readFileSync(f, 'utf8') }));

describe('privacy.html: страница (критерий 1)', () => {
  it('самодостаточна: без скриптов и внешних ресурсов, viewport, внешние адреса — только <a href> из списка; «в игру» — play.html', () => {
    expect(privacyProblems(html, 'play.html')).toEqual([]);
    expect(html).toContain(GAME_HREF);
  });
  it('проверка ловит нарушения (скрипт, картинка, шрифт, адрес от корня, чужая ссылка, почта)', () => {
    const ok = privacyProblems(html, 'play.html');
    for (const [what, s] of [['script', '<script src="x.js"></script>'], ['img', '<img src="https://cdn.example/x.png">'],
      ['font', '<style>@font-face{src:url(https://x/f.woff)}</style>'], ['root', '<a href="/play.html">x</a>'],
      ['ext', '<a href="https://example.com/">x</a>'], ['mail', 'write to someone@example.com']] as const)
      expect(privacyProblems(html.replace('</main>', s + '</main>'), 'play.html').length, what).toBeGreaterThan(ok.length);
    expect(privacyProblems(html, './').length).toBeGreaterThan(0); // ссылки «в игру» не те
  });
  it('страница игры: ссылка privacy.html (относительная) в строке со ссылкой «лаборатория» (на Pages — репозиторий)', () => {
    const line = play.split('\n').find(l => l.includes(LAB_LINK));
    expect(line).toBeDefined();
    expect(line).toContain('<a id="privacy-link" href="privacy.html">privacy</a>');
  });
  it('pagesPlugin: privacy.html не меняется (этап 102: «в игру» — play.html и на Pages), play.html — лаборатория → репозиторий', () => {
    const p = pagesPlugin() as unknown as { transformIndexHtml(h: string, c?: { path?: string }): string };
    expect(p.transformIndexHtml(html, { path: '/privacy.html' })).toBe(html);
    expect(p.transformIndexHtml(play, { path: '/play.html' })).not.toContain(LAB_LINK);
  });
});

describe('privacy.html: текст сверен с кодом (критерий 2)', () => {
  /** Базы IndexedDB, которые открывает браузерный код: имя по умолчанию у idb…Store(name = '…') и явные idbStore('…'). */
  const dbs = [...new Set(browserSrc.flatMap(({ t }) => [...t.matchAll(/(?:\bname = |\bidbStore\(|\bdbName: )'(theocracy-[\w-]+)'/g)].map(m => m[1])))].sort();
  it('базы IndexedDB из кода — все названы на обоих языках (кроме копии режима «файлы с сервера» — на сайте его нет)', () => {
    expect(dbs).toEqual(['theocracy-game-files', 'theocracy-music', 'theocracy-saves', LOCAL_COPY.dbName, 'theocracy-sets', 'theocracy-video'].sort());
    // каждый idb.open(name…) — в файле, где имя задано по умолчанию (других открытий нет)
    const opens = browserSrc.filter(({ t }) => /\b(?:idb|indexedDB)\.open\(/.test(t)).map(x => x.f).sort();
    expect(opens).toEqual(['src/platform/cache-idb.ts', 'src/platform/idb.ts', 'src/platform/music-idb.ts', 'src/platform/sets-idb.ts', 'src/platform/video/idb.ts']);
    for (const d of dbs.filter(d => d !== LOCAL_COPY.dbName)) {
      expect(en, d).toContain(`IndexedDB <code>${d}</code>`);
      expect(ru, d).toContain(`IndexedDB <code>${d}</code>`);
    }
    expect(html).not.toContain(LOCAL_COPY.dbName);
  });
  it('ключи localStorage из кода — все названы; sessionStorage — только лаборатория; cookie код не трогает', () => {
    const keys = browserSrc.filter(({ t }) => /\blocalStorage\./.test(t)).map(x => x.f).sort();
    expect(keys).toEqual(['src/app/main.ts']);
    // этап 67: облако — localStorage через шов webKv (src/platform/cloud/kv.ts), ключи — CLOUD_KEYS
    expect(browserSrc.filter(({ t }) => /\blocalStorage\b/.test(t.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))).map(x => x.f).sort()).toEqual(['src/app/launcher/route.ts', 'src/app/main.ts', 'src/platform/cloud/kv.ts']);
    // этап 102: лаунчер — localStorage через safeKv (src/app/launcher/route.ts), ключи — LAUNCHER_KEYS (и SCALE / REALM_FILL — те же,
    // что у страницы игры)
    for (const k of Object.values(LAUNCHER_KEYS)) { expect(en).toContain(`<code>${k}</code>`); expect(ru).toContain(`<code>${k}</code>`); }
    expect(browserSrc.filter(({ t }) => /CLOUD_KEYS\./.test(t)).map(x => x.f).sort()).toEqual(['src/platform/cloud/sync.ts']);
    for (const k of Object.values(CLOUD_KEYS)) { expect(en).toContain(`<code>${k}</code>`); expect(ru).toContain(`<code>${k}</code>`); }
    const main = browserSrc.find(x => x.f === 'src/app/main.ts')!.t;
    expect([...main.matchAll(/localStorage\.(?:get|set)Item\(([\w.]+)/g)].map(m => m[1]).sort())
      .toEqual(['REALM_FILL.storageKey', 'REALM_FILL.storageKey', 'SCALE.storageKey', 'SCALE.storageKey']);
    for (const k of [SCALE.storageKey, REALM_FILL.storageKey]) { expect(en).toContain(`<code>${k}</code>`); expect(ru).toContain(`<code>${k}</code>`); }
    expect(browserSrc.filter(({ t }) => /sessionStorage/.test(t)).every(x => x.f.startsWith('src/lab/') && !x.f.startsWith('src/lab/boot'))).toBe(true);
    expect(browserSrc.filter(({ t }) => /document\.cookie|cookieStore/.test(t)).map(x => x.f)).toEqual([]);
  });
  it('браузерный код не обращается к другим сайтам: строковых адресов http(s) нет, кроме репозитория и облака (сервер, скрипт Google)', () => {
    // этап 102: пространство имён SVG (xmlns рисунка data: лаунчера, art.ts) — не адрес запроса
    const abs = browserSrc.flatMap(({ f, t }) => [...t.matchAll(/['"`](https?:\/\/[^'"`]*)/g)].map(m => `${f}: ${m[1]}`))
      .filter(x => x !== 'src/app/launcher/art.ts: http://www.w3.org/2000/svg');
    expect(abs.sort()).toEqual([`src/platform/cloud/config.ts: ${CLOUD_DEFAULTS.api}`, `src/platform/cloud/config.ts: ${CLOUD_DEFAULTS.gisUrl}`, `src/platform/site.ts: ${REPO_URL}`].sort());
    // этап 67: оба адреса облака названы на странице (хост сервера и хост скрипта Google)
    for (const t of [en, ru]) for (const u of [CLOUD_DEFAULTS.api, CLOUD_DEFAULTS.gisUrl]) expect(t).toContain(`<code>${new URL(u).host}</code>`);
    expect(browserSrc.filter(({ t }) => /\bsendBeacon\b|new WebSocket\b|new EventSource\b|XMLHttpRequest/.test(t)).map(x => x.f)).toEqual([]);
  });
  it('кнопки «забыть…» на странице — те, что есть в коде', () => {
    const code = browserSrc.map(x => x.t).join('\n');
    for (const b of ['забыть файлы', 'забыть музыку', 'забыть ролики']) { expect(code, b).toContain(`>${b}</button>`); expect(en).toContain(`“${b}”`); expect(ru).toContain(`«${b}`); }
  });
  it('содержание: без входа ничего не собирается; хостинг GitHub Pages; облачные — работают, необязательны; контакт — issues; дата', () => {
    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toContain('<html lang="en">');
    expect(en).toContain('without signing in, the site collects nothing and sends nothing anywhere');
    expect(ru).toContain('без входа сайт ничего не\nсобирает и никуда не отправляет');
    for (const t of [en, ru]) {
      expect(t).toContain('GitHub Pages');
      expect(t).toContain('https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement');
      expect(t).toContain('<code>theocracy.tihonove.dev</code>');
      expect(t).toContain('<code>setup.exe</code>'); // этап 67: источник файлов игры (замечание валидатора этапа 64)
      expect(t).toContain('<code>accounts.google.com</code>');
      expect(t).not.toMatch(/ещё не включ|not enabled yet|planned|в планах/);
      expect(t).toContain(`href="${REPO_URL}/issues"`);
      expect(t).toContain('2026-12-27'); // этап 106: Cloudflare перед сервером облака
      expect(t).toContain('https://www.cloudflare.com/privacypolicy/');
      expect(t).toContain('b.nel.cloudflare.com');
      expect(t).toContain('IP');
      expect(t).toContain('Google');
    }
    expect(en).toContain('<b>Cloud saves are optional.</b>');
    expect(ru).toContain('<b>Облачные сохранения необязательны.</b>');
    // «only» смягчено (замечание валидатора этапа 64): сервер хранит идентификатор, сохранения и минимальные технические записи
    expect(en).not.toMatch(/store only/);
    // замечание 73: почта вошедшего показывается и лежит в этом браузере до выхода — сказано на обоих языках
    expect(en).toMatch(/your e-mail address[^.]*to show on the page who is signed in/);
    expect(ru).toMatch(/вашу почту[^.]*чтобы показать на странице, кто вошёл/);
    expect(en).toContain('minimal technical records');
    expect(ru).toContain('минимальные\nтехнические записи');
    expect(en).toContain('Last updated: 2026-12-27');
    expect(ru).toContain('Редакция от 2026-12-27');
    expect(en.indexOf('lang="ru"')).toBe(-1); // английский — первым, русский — своей статьёй
    expect(html.indexOf('<article id="en">')).toBeLessThan(html.indexOf('<article id="ru"'));
  });
  it('нет личной почты и имени автора репозитория (git config, автор первого коммита)', () => {
    const git = (...a: string[]) => { try { return execFileSync('git', a, { cwd: port, encoding: 'utf8' }).trim(); } catch { return ''; } };
    const who = [git('config', 'user.name'), git('config', 'user.email'), ...git('log', '--max-parents=0', '--format=%an%n%ae').split('\n')]
      .filter(s => s.length > 2 && !/noreply/.test(s));
    const parts = who.flatMap(s => s.includes('@') ? [s, s.split('@')[0]] : s.split(/\s+/)).filter(s => s.length > 2 && s.toLowerCase() !== 'tihonove');
    const low = html.toLowerCase().replaceAll('tihonove', ''); // логин в адресах репозитория и сайта — допустим
    for (const s of parts) expect(low.includes(s.toLowerCase()), 'личные данные на странице').toBe(false);
    expect(html.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g)).toBeNull();
  });
});
