// Только node: плагин Vite — сборка для GitHub Pages (этап 58, `npm run build:pages`; VITE_PAGES=1).
// Сайт — https://tihonove.github.io/theocracy/: корень сайта — страница игры, лаборатория не публикуется.
//   - вход сборки только play.html (vite.config.ts), а здесь он выдаётся как index.html (корень сайта открывает игру);
//   - ссылка «лаборатория» страницы игры (в обычных сборках ведёт на ./ — лабораторию) заменяется ссылкой на репозиторий.
// Адреса под подпутём — база сборки (VITE_BASE → `base` Vite → import.meta.env.BASE_URL страниц).
import type { Plugin } from 'vite';
import { REPO_URL } from '../site.ts';
/** Ссылка на лабораторию в play.html (её заменяет сборка для Pages). */
export const LAB_LINK = '<a id="lab-link" href="./">лаборатория</a>';
export const REPO_LINK = `<a id="repo-link" href="${REPO_URL}">${REPO_URL.replace(/^https:\/\//, '')}</a>`;

/** play.html → index.html; ссылка «лаборатория» → ссылка на репозиторий. Нет ссылки в разметке — ошибка сборки (не молча). */
export function pagesPlugin(): Plugin {
  return {
    name: 'theocracy-pages',
    enforce: 'post',
    transformIndexHtml(html) {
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
