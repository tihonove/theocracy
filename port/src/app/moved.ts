// Этап 106: «сайт переехал» — решение и тексты плашки старого адреса (без DOM; страница — moved-page.ts). В сборку попадает только
// с VITE_MOVED_TO (src/platform/node/site-plugin.ts); сейчас выключено. Хранилище браузера привязано к адресу сайта: сохранения и
// копия игры сами на новый адрес не переходят — игроку с данными показываем, как перенести, остальных отправляем сразу.
import type { Lang } from './launcher/i18n.ts';

/** Что есть у игрока на старом адресе. broken — хранилище не открылось: не знаем, поэтому не уводим. */
export interface OldData { saves: number; game: boolean; broken: boolean }

export const movedAction = (d: OldData): 'redirect' | 'banner' => (d.broken || d.saves > 0 || d.game ? 'banner' : 'redirect');

/** Та же страница и те же параметры на новом адресе (`…/theocracy/play.html?classic` → `<to>play.html?classic`). */
export function movedHref(to: string, loc: { pathname: string; search: string; hash: string }): string {
  const page = loc.pathname.slice(loc.pathname.lastIndexOf('/') + 1);
  return new URL((page === 'index.html' ? '' : page) + loc.search + loc.hash, to).href;
}

export interface MovedText { title: string; steps: string[]; save: string; go: string; saved: string; failed: string }

export function movedText(lang: Lang, d: OldData, host: string): MovedText {
  const ru = lang === 'ru';
  const saves = d.saves > 0 || d.broken;
  return ru ? {
    title: `Игра переехала: ${host}`,
    steps: [
      ...(saves ? ['Сохранения привязаны к адресу сайта. Скачайте их здесь и на новом адресе положите: лаунчер → «Сохранения» → «Положить свой .tsg или .zip».',
        'Пользуетесь облаком — просто войдите там через Google: слоты придут сами.'] : []),
      'Файлы игры на новом адресе нужно принести ещё раз (образ, папка или zip).',
      'Здесь ничего не удаляется.',
    ],
    save: 'Скачать все сохранения (.zip)', go: 'Открыть новый адрес', saved: 'скачано файлов: {n}', failed: 'не вышло — хранилище не читается',
  } : {
    title: `The game has moved: ${host}`,
    steps: [
      ...(saves ? ['Saves belong to the site address. Download them here, then on the new address use “Saves” → “Put your own .tsg or .zip”.',
        'If you use cloud saves, just sign in with Google there: your slots will come by themselves.'] : []),
      'You will need to bring the game files again on the new address (disc image, folder or zip).',
      'Nothing is deleted here.',
    ],
    save: 'Download all saves (.zip)', go: 'Open the new address', saved: 'files downloaded: {n}', failed: 'failed — storage is not readable',
  };
}
