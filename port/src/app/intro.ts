// Этап 58: вводный блок стартовой страницы сборки «принеси свои файлы» (сайт https://tihonove.github.io/theocracy/) —
// для чужого человека: что это, какие файлы нужны, что файлы остаются у него, ссылка на репозиторий. Показывает main.ts
// над экраном загрузки (#intro), пока файлы игры не готовы. По-английски (сайт открывают не только читающие по-русски),
// с коротким русским дублем; экран загрузки (lab/boot.ts) — по-русски, как был. Чистая строка HTML: тестируется в node.
import { REPO_URL } from '../platform/site.ts';

/** Какие файлы годятся (по тому, что умеет экран загрузки): пункт на строку — сюда дописывается новый источник. */
export const INTRO_SOURCES_EN: readonly string[] = [
  'a disc image of the game CD — <code>.iso</code>, <code>.mdf</code> + <code>.mds</code> or <code>.bin</code> + <code>.cue</code> (the installer is unpacked in the browser; the music comes from the audio tracks), or',
  'the folder of the installed game (the one that has <code>data/</code> inside), or',
  'a zip archive of that folder.',
];
/** То же по-русски (одной строкой в русском дубле). */
export const INTRO_SOURCES_RU: readonly string[] = ['образ диска (.iso, .mdf + .mds, .bin + .cue)', 'папка установленной игры', 'zip-архив с ней'];

export function introHtml(): string {
  const repo = `<a href="${REPO_URL}">${REPO_URL.replace(/^https:\/\//, '')}</a>`;
  return `<h1>Theocracy (2000) — unofficial web port</h1>
<p>The <b>Prophecy</b> mode of Theocracy (Philos Laboratories, 2000) in the browser: a fan reimplementation, not affiliated
with the original authors. Source code and notes: ${repo}.</p>
<p>The game files are <b>not</b> on this site. Bring your own copy of the game:</p>
<ul id="intro-sources">${INTRO_SOURCES_EN.map(s => `<li>${s}</li>`).join('')}</ul>
<p>Your files stay on your computer: they are checked against a list of sha256 sums and kept in this browser's storage
(IndexedDB). Nothing is uploaded anywhere.</p>
<p lang="ru">Неофициальный порт Theocracy (2000) в браузер, режим Prophecy. Файлов игры на сайте нет — нужна своя копия:
${INTRO_SOURCES_RU.join(' или ')}. Файлы остаются в этом браузере и никуда не отправляются.</p>`;
}
