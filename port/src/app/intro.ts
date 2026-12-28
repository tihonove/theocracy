// Этап 58: вводный блок стартовой страницы сборки «принеси свои файлы» (сайт https://tihonove.github.io/theocracy/) —
// для чужого человека: что это, какие файлы нужны, что файлы остаются у него, ссылка на репозиторий. Показывает main.ts
// над экраном загрузки (#intro), пока файлы игры не готовы. Чистая строка HTML: тестируется в node.
import { REPO_URL } from '../platform/site.ts';

/** Какие файлы годятся (по тому, что умеет экран загрузки): пункт на строку — сюда дописывается новый источник. */
export const INTRO_SOURCES: readonly string[] = [
  'a disc image of the game CD — <code>.iso</code>, <code>.mdf</code> + <code>.mds</code> or <code>.bin</code> + <code>.cue</code> (the installer is unpacked in the browser; the music comes from the audio tracks), or',
  'the folder of the installed game (the one that has <code>data/</code> inside), or',
  'a zip archive of that folder.',
];

export function introHtml(): string {
  const repo = `<a href="${REPO_URL}">${REPO_URL.replace(/^https:\/\//, '')}</a>`;
  return `<h1>Theocracy (2000) — unofficial web port</h1>
<p>The <b>Prophecy</b> mode of Theocracy (Philos Laboratories, 2000) in the browser: a fan reimplementation, not affiliated
with the original authors. Source code and notes: ${repo}.</p>
<p>The game files are <b>not</b> on this site. Bring your own copy of the game:</p>
<ul id="intro-sources">${INTRO_SOURCES.map(s => `<li>${s}</li>`).join('')}</ul>
<p>Your files stay on your computer: they are checked against a list of sha256 sums and kept in this browser's storage
(IndexedDB). Nothing is uploaded anywhere.</p>`;
}
