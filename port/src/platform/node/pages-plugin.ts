// Только node: плагин Vite — сборка сайта (этап 58; этап 106: любая сборка, кроме VITE_LAB=1).
// Сайт — https://tihonove.github.io/theocracy/. С этапа 102 корень сайта (index.html) — лаунчер, игра — play.html (как во всех
// сборках); лаборатория не публикуется: её ветку первой страницы (app/launcher/entry.ts) сборка вырезает.
//   - ссылка «лаборатория» страницы игры (на дев-сервере ведёт на ./?lab) заменяется ссылкой на репозиторий;
//   - в выходе — index.html и play.html; кода лаборатории (src/lab/main.ts) в чанках нет — иначе ошибка сборки (не молча).
// Ссылки «в игру» privacy.html — play.html, как в обычных сборках (до этапа 102 здесь менялись на ./ — корень был игрой).
// Адреса под подпутём — база сборки (VITE_BASE → `base` Vite → import.meta.env.BASE_URL страниц).
import type { Plugin } from 'vite';
import { REPO_URL } from '../site.ts';
/** Ссылка на лабораторию в play.html (её заменяет сборка сайта). */
export const LAB_LINK = '<a id="lab-link" href="./?lab">lab</a>';
export const REPO_LINK = `<a id="repo-link" href="${REPO_URL}">${REPO_URL.replace(/^https:\/\//, '')}</a>`;
/** Этап 64: адрес ссылки «в игру» в privacy.html — страница игры (этап 102: и на Pages). */
export const GAME_HREF = 'href="play.html"';
/** Модуль лаборатории, которого не должно быть в сборке сайта. */
export const LAB_MODULE = '/src/lab/main.ts';

/** Страница сборки по пути HTML (ctx.path Vite: «/play.html», «/index.html»); без пути — страница игры (как раньше). */
const pageOf = (path?: string): 'play' | 'other' => !path || /(^|\/)play\.html$/.test(path) ? 'play' : 'other';

/** В play.html ссылка «лаборатория» → ссылка на репозиторий; нет ссылки — ошибка сборки. В выходе index.html и play.html, кода
 *  лаборатории нет. */
export function pagesPlugin(): Plugin {
  return {
    name: 'theocracy-pages',
    enforce: 'post',
    apply: (_config, { command }) => command === 'build' && process.env.VITE_LAB !== '1',
    transformIndexHtml(html: string, ctx?: { path?: string }) {
      if (pageOf(ctx?.path) !== 'play') return html;
      if (!html.includes(LAB_LINK)) throw new Error(`сборка сайта: в play.html нет ссылки ${LAB_LINK}`);
      return html.replace(LAB_LINK, REPO_LINK);
    },
    generateBundle(_opts, bundle) {
      for (const f of ['index.html', 'play.html']) {
        const a = bundle[f];
        if (!a || a.type !== 'asset') throw new Error(`сборка сайта: нет ${f} в выходе`);
      }
      for (const [name, c] of Object.entries(bundle)) {
        const ids = c.type === 'chunk' ? (c as { moduleIds?: readonly string[] }).moduleIds ?? [] : [];
        if (ids.some(id => id.replaceAll('\\', '/').endsWith(LAB_MODULE))) throw new Error(`сборка сайта: лаборатория в чанке ${name}`);
      }
    },
  };
}
