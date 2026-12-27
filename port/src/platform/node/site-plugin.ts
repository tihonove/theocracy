// Только node: плагин Vite — сборка сайта для другого адреса (этап 106, переезд с GitHub Pages на Cloudflare). Две независимые
// переменные сборки; без них плагин ничего не делает (сайт на GitHub Pages собирается как раньше):
//   VITE_SITE_URL=https://…/  — сборка для Cloudflare (`npm run build:cloudflare`): privacy.html называет этот адрес и хостинг
//     Cloudflare вместо GitHub Pages (замены — точные строки; строки нет — ошибка сборки, не молча), в выход кладутся
//     cloudflare/_headers и cloudflare/_redirects;
//   VITE_MOVED_TO=https://…/  — «сайт переехал» (для старого адреса): index.html и play.html сразу пересылают на ту же страницу нового
//     адреса с теми же параметрами.
// Что и когда включать — stages/106-release-prep/out/cloudflare.md.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

export const OLD_SITE = 'https://tihonove.github.io/theocracy/';
export const CLOUDFLARE_FILES = ['_headers', '_redirects'] as const;
/** Пересылка — первым в <head>: выполняется до остальной страницы. */
export const movedScript = (u: URL): string =>
  `<script>location.replace(${JSON.stringify(u.href)} + location.pathname.split('/').pop() + location.search + location.hash)</script>`;
const dir = resolve(import.meta.dirname, '../../../cloudflare');

/** Адрес сайта: https (или локальный http — проверка у себя), без параметров, с «/» в конце. */
export function siteUrl(name: string, v: string): URL {
  let u: URL;
  try { u = new URL(v); } catch { throw new Error(`${name}: не адрес — «${v}»`); }
  const local = u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname);
  if ((u.protocol !== 'https:' && !local) || u.search || u.hash || u.username || !u.pathname.endsWith('/'))
    throw new Error(`${name}: нужен https-адрес с «/» в конце — «${v}»`);
  return u;
}

/** Замены privacy.html: что было про GitHub Pages → то же про Cloudflare. */
const privacyEdits = (u: URL): [string, string][] => [
  [`This site, <b>${OLD_SITE}</b>`, `This site, <b>${u.href}</b>`],
  [`Сайт <b>${OLD_SITE}</b>`, `Сайт <b>${u.href}</b>`],
  [`<code>tihonove.github.io</code>). Note that <code>tihonove.github.io</code> is shared by all GitHub Pages sites of the same
owner; clearing its data clears theirs as well.</li>`, `<code>${u.host}</code>).</li>`],
  [`очистить данные сайта <code>tihonove.github.io</code> в настройках
браузера. Адрес <code>tihonove.github.io</code> общий для всех сайтов GitHub Pages этого владельца: очистка удалит и их данные.</li>`,
  `очистить данные сайта <code>${u.host}</code> в настройках браузера.</li>`],
  [`<p>The site is hosted on <b>GitHub Pages</b>. As with any web host, GitHub receives`, `<p>The site is hosted on <b>Cloudflare</b>. As with any web host, Cloudflare receives`],
  [`<a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub General Privacy Statement</a>.
The maintainers of this port have no access to these logs.</p>`, `<a href="https://www.cloudflare.com/privacypolicy/">Cloudflare Privacy Policy</a>.
The maintainers of this port see only aggregate request statistics there.
Cloud saves live on our own server, and requests to it pass through Cloudflare too.</p>`],
  [`<p>Сайт размещён на <b>GitHub Pages</b>. Как любой хостинг, GitHub при открытии сайта получает`, `<p>Сайт размещён на <b>Cloudflare</b>. Как любой хостинг, Cloudflare при открытии сайта получает`],
  [`<a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">политика конфиденциальности GitHub</a>.
У авторов порта доступа к этим журналам нет.</p>`, `<a href="https://www.cloudflare.com/privacypolicy/">политика конфиденциальности Cloudflare</a>.
Авторам порта там видна только сводная статистика запросов.
Облачные сохранения лежат на нашем сервере, запросы к нему тоже идут через Cloudflare.</p>`],
];

export function privacyFor(html: string, u: URL): string {
  for (const [from, to] of privacyEdits(u)) {
    if (html.split(from).length !== 2) throw new Error(`сборка для ${u.host}: в privacy.html нет (или не одна) строки «${from.slice(0, 80)}…»`);
    html = html.replace(from, () => to);
  }
  if (/github\.io|GitHub Pages/.test(html)) throw new Error(`сборка для ${u.host}: в privacy.html остался старый адрес или хостинг`);
  return html;
}

export function sitePlugin(env: { VITE_SITE_URL?: string; VITE_MOVED_TO?: string } = process.env): Plugin | null {
  const site = env.VITE_SITE_URL ? siteUrl('VITE_SITE_URL', env.VITE_SITE_URL) : null;
  const moved = env.VITE_MOVED_TO ? siteUrl('VITE_MOVED_TO', env.VITE_MOVED_TO) : null;
  if (!site && !moved) return null;
  return {
    name: 'theocracy-site',
    transformIndexHtml: {
      order: 'post',
      handler(html: string, ctx: { path: string }) {
        const page = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
        if (page === 'privacy.html') return site ? privacyFor(html, site) : html;
        if (!moved || !['index.html', 'play.html'].includes(page)) return html;
        if (!html.includes('<head>')) throw new Error(`«сайт переехал»: в ${page} нет <head>`);
        return html.replace('<head>', () => `<head>${movedScript(moved)}`);
      },
    },
    generateBundle() {
      if (site) for (const f of CLOUDFLARE_FILES) this.emitFile({ type: 'asset', fileName: f, source: readFileSync(resolve(dir, f), 'utf8') });
    },
  };
}
