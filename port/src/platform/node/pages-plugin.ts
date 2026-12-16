// Только node: плагин Vite — сборка для GitHub Pages (этап 58, `npm run build:pages`; VITE_PAGES=1).
// Сайт — https://tihonove.github.io/theocracy/: корень сайта — страница игры, лаборатория не публикуется.
//   - вход сборки только play.html (и privacy.html, этап 64; vite.config.ts), а здесь play.html выдаётся как index.html
//     (корень сайта открывает игру);
//   - ссылка «лаборатория» страницы игры (в обычных сборках ведёт на ./ — лабораторию) заменяется ссылкой на репозиторий;
//   - этап 64: ссылки «в игру» страницы privacy.html (в обычных сборках и на дев-сервере — play.html) ведут на ./ — корень сайта.
// Адреса под подпутём — база сборки (VITE_BASE → `base` Vite → import.meta.env.BASE_URL страниц).
import type { Plugin } from 'vite';
import { REPO_URL } from '../site.ts';
/** Ссылка на лабораторию в play.html (её заменяет сборка для Pages). */
export const LAB_LINK = '<a id="lab-link" href="./">лаборатория</a>';
export const REPO_LINK = `<a id="repo-link" href="${REPO_URL}">${REPO_URL.replace(/^https:\/\//, '')}</a>`;
/** Этап 64: адрес ссылки «в игру» в privacy.html (дев-сервер, обычные сборки) и он же на Pages (игра — корень сайта). */
export const GAME_HREF = 'href="play.html"';
export const PAGES_GAME_HREF = 'href="./"';

/** Страница сборки по пути HTML (ctx.path Vite: «/play.html», «/privacy.html»); без пути — страница игры (как раньше). */
const isPrivacy = (path?: string) => !!path && /(^|\/)privacy\.html$/.test(path);

/** play.html → index.html; ссылка «лаборатория» → ссылка на репозиторий; в privacy.html «в игру» → ./. Нет ссылки в разметке —
 *  ошибка сборки (не молча). */
export function pagesPlugin(): Plugin {
  return {
    name: 'theocracy-pages',
    enforce: 'post',
    transformIndexHtml(html: string, ctx?: { path?: string }) {
      if (isPrivacy(ctx?.path)) {
        if (!html.includes(GAME_HREF)) throw new Error(`сборка для Pages: в privacy.html нет ссылки ${GAME_HREF}`);
        return html.replaceAll(GAME_HREF, PAGES_GAME_HREF);
      }
      if (!html.includes(LAB_LINK)) throw new Error(`сборка для Pages: в play.html нет ссылки ${LAB_LINK}`);
      return html.replace(LAB_LINK, REPO_LINK);
    },
    generateBundle(_opts, bundle) {
      const play = bundle['play.html'];
      if (!play || play.type !== 'asset') throw new Error('сборка для Pages: нет play.html в выходе');
      if (bundle['index.html']) throw new Error('сборка для Pages: index.html уже есть (вход должен быть только play.html)');
      delete bundle['play.html'];
      this.emitFile({ type: 'asset', fileName: 'index.html', source: play.source });
    },
  };
}
