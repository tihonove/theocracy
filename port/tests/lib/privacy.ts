// Этап 64: проверка страницы privacy.html (исходник и выход сборок) — общая для tests/privacy-page.test.ts, build.test.ts и
// pages-build.test.ts. Возвращает список нарушений (пусто — страница годна): самодостаточна (ни скриптов, ни внешних ресурсов —
// шрифтов, картинок, CSS, CDN; встроенный CSS без url()/@import), внешние адреса — только обычные ссылки <a href> из списка,
// прочие адреса относительные, личной почты нет. `gameHref` — куда ведёт ссылка «в игру» в этом выходе.
import { REPO_URL } from '../../src/platform/site.ts';

/** Внешние ссылки страницы (только <a href>): репозиторий, issues, политика GitHub Pages (хостинг), доступы аккаунта Google,
 *  политика Google (этап 67: вход через Google для облачных сохранений). */
export const PRIVACY_EXTERNAL = [REPO_URL, `${REPO_URL}/issues`,
  'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement',
  'https://myaccount.google.com/permissions',
  'https://policies.google.com/privacy',
  'https://www.cloudflare.com/privacypolicy/'] as const; // этап 106: хостинг Cloudflare (сборка build:cloudflare)

export function privacyProblems(html: string, gameHref: string): string[] {
  const bad: string[] = [];
  const body = html.replace(/<!--[\s\S]*?-->/g, ''); // комментарий в шапке исходника — не разметка
  if (/<script\b/i.test(body)) bad.push('есть <script>');
  for (const t of ['link', 'img', 'iframe', 'object', 'embed', 'video', 'audio', 'source', 'picture', 'svg', 'form', 'base', 'meta http-equiv'])
    if (new RegExp(`<${t}\\b`, 'i').test(body)) bad.push(`есть <${t}>`);
  if (/\son\w+\s*=/i.test(body)) bad.push('обработчик on…= (скрипт в атрибуте)');
  if (/\bsrc\s*=/i.test(body)) bad.push('атрибут src');
  if (/url\(|@import|@font-face/i.test(body)) bad.push('внешний ресурс в CSS (url(), @import, @font-face)');
  if (!/<meta name="viewport" content="width=device-width, initial-scale=1">/.test(body)) bad.push('нет <meta viewport>');
  // адреса: только href у <a>; внешние — из списка; остальные — относительные (не от корня, не //хост)
  const tags = [...body.matchAll(/<(\w+)\b[^>]*\bhref="([^"]*)"/gi)];
  for (const [, tag, href] of tags) {
    if (tag.toLowerCase() !== 'a') bad.push(`href у <${tag}>: ${href}`);
    if (/^[a-z][\w+.-]*:/i.test(href)) { if (!(PRIVACY_EXTERNAL as readonly string[]).includes(href)) bad.push(`внешний адрес не из списка: ${href}`); }
    else if (href.startsWith('/')) bad.push(`адрес от корня (не относительный): ${href}`);
  }
  const games = tags.filter(t => /id="game-link/.test(t[0])).map(t => t[2]);
  if (games.length < 1 || games.some(h => h !== gameHref)) bad.push(`ссылки «в игру» ${JSON.stringify(games)} ≠ ${gameHref}`);
  const emails = body.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g);
  if (emails) bad.push(`адрес почты: ${emails.join(', ')}`);
  return bad;
}
