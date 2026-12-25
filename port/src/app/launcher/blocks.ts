// Этап 102: вид блоков «Облако» и «Музыка» на лаунчере — свои подписи (ru/en, i18n.ts) и кнопки в стиле лаунчера. Логика —
// та же, что на странице игры (cloud-page.ts bootCloud, music-page.ts bootMusic): здесь только разметка по их состоянию (параметр
// view; страница игры по-прежнему рисует свой русский блок). Чистые функции — node-тест tests/launcher-blocks.test.ts.
// Ошибки облака приходят из platform/cloud/sync.ts по-русски: здесь они узнаются по началу строки и называются на языке страницы
// (неузнанная — общей фразой, исходный текст — в подсказке title).

import type { CloudStatus, SlotIssue } from '../../platform/cloud/sync.ts';
import type { MusicImportReport, MusicReport } from '../../platform/music-import.ts';
import type { VideoProgress } from '../../platform/video/queue.ts';
import { MUSIC_ACCEPT } from '../../platform/music-import.ts';
import type { CloudView } from '../cloud-page.ts';
import type { MusicView } from '../music-page.ts';
import { bytesText, t, type Lang, type MsgKey } from './i18n.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const two = (n: number) => String(n).padStart(2, '0'); // число: две цифры

/** Время для игрока: «2026-12-17 13:05» (местное); нет / мусор — null. */
export function whenText(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** Ошибка облака (текст sync.ts errorText, по-русски) → ключ словаря. */
const CLOUD_ERRORS: [RegExp, MsgKey][] = [
  [/^сервер облака недоступен/, 'cloud.err.offline'],
  [/^Google не подтвердил/, 'cloud.err.google'],
  [/^вход истёк|^войдите снова/, 'cloud.err.expired'],
  [/^сервер облака не достучался/, 'cloud.err.google-down'],
  [/^слишком частые/, 'cloud.err.rate'],
  [/^облако переполнено/, 'cloud.err.full'],
  [/^ошибка сервера облака/, 'cloud.err.server'],
  [/^сервер облака не принимает/, 'cloud.err.origin'],
];
export function cloudErrorText(lang: Lang, ru: string): string {
  if (lang === 'ru') return ru;
  for (const [re, k] of CLOUD_ERRORS) if (re.test(ru)) return t(lang, k);
  return t(lang, 'cloud.err.other');
}

const btn = (cls: string, act: string, text: string, slot?: number) =>
  `<button type="button" class="ln-btn ${cls} ln-btn-sm" data-act="${act}"${slot === undefined ? '' : ` data-slot="${slot}"`}>${esc(text)}</button>`;

/** Разметка блока «Облако» лаунчера по состоянию синхронизации (те же data-act, что у страницы игры). */
export function cloudHtml(lang: Lang, s: CloudStatus, gis: { loading: boolean; error: string | null; shown: boolean }): string {
  const L = (k: MsgKey, v?: Record<string, string | number>) => t(lang, k, v);
  const err = (id: string, text: string, title?: string) => `<p class="ln-cloud-err" id="${id}" role="alert"${title ? ` title="${esc(title)}"` : ''}>${esc(text)}</p>`;
  if (!s.signedIn) {
    const why = s.error ? err('cloud-error', cloudErrorText(lang, s.error), lang === 'ru' ? undefined : s.error) : s.needLogin ? err('cloud-error', L('cloud.err.expired')) : '';
    const g = gis.error ? err('cloud-gis-error', L('cloud.gis.error'), gis.error) : gis.loading ? `<p class="ln-muted">${esc(L('cloud.loading'))}</p>` : gis.shown ? `<p class="ln-muted">${esc(L('cloud.press'))}</p>` : '';
    return `${why}${gis.shown || gis.loading ? '' : `<p class="ln-row">${btn('ln-btn-stone ln-btn-google', 'signin', L('cloud.signin'))}</p>`}${g}`;
  }
  const when = whenText(s.lastSync);
  const sync = s.busy ? L('cloud.busy') : L('cloud.synced', { when: when ?? L('cloud.never') });
  const head = `<p class="ln-cloud-state"><span class="ln-dot${s.busy ? ' is-busy' : s.error ? ' is-bad' : ''}" aria-hidden="true"></span>` +
    `<b id="cloud-state">${esc(L('cloud.signed'))}</b> · <span id="cloud-sync">${esc(sync)}</span></p>`;
  const e = s.error ? err('cloud-error', cloudErrorText(lang, s.error), lang === 'ru' ? undefined : s.error) : '';
  const issues = s.issues.length ? `<ul id="cloud-issues" class="ln-issues">${s.issues.map(i => issueHtml(lang, i)).join('')}</ul>` : '';
  const backups = s.backups.length ? `<div id="cloud-backups" class="ln-backups"><p class="ln-muted">${esc(L('cloud.backups'))}</p><p class="ln-row">${s.backups.map(b =>
    btn('ln-btn-ghost', 'backup', L('cloud.backup', { n: b.slot + 1, when: whenText(b.savedAt) ?? '?' }), b.slot)).join('')}</p></div>` : '';
  return `${head}${e}<p class="ln-row">${btn('ln-btn-stone', 'sync', L('cloud.sync'))}${btn('ln-btn-ghost', 'signout', L('cloud.signout'))}` +
    `${btn('ln-btn-danger', 'delete', L('cloud.delete'))}</p>${issues}${backups}`;
}

function issueHtml(lang: Lang, i: SlotIssue): string {
  const L = (k: MsgKey, v?: Record<string, string | number>) => t(lang, k, v);
  const n = i.slot + 1;
  const ver = (v: { label: string | null; size: number } | null, when: string | null) =>
    v ? `«${esc(v.label || L('cloud.untitled'))}», ${esc(bytesText(lang, v.size))}${whenText(when) ? `, ${esc(whenText(when)!)}` : ''}` : esc(L('cloud.none'));
  const here = `<span class="ln-ver"><small>${esc(L('cloud.here'))}</small> ${ver(i.local, i.local?.savedAt ?? null)}</span>`;
  const there = `<span class="ln-ver"><small>${esc(L('cloud.there'))}</small> ${ver(i.cloud, i.cloud?.updatedAt ?? null)}</span>`;
  const li = (cls: string, title: string, body: string, btns: string) =>
    `<li data-slot="${i.slot}" class="${cls}"><b>${esc(title)}</b>${body}${btns ? `<span class="ln-row">${btns}</span>` : ''}</li>`;
  if (i.kind === 'conflict') return li('cloud-conflict', L('cloud.conflict', { n }), `${here}${there}<small class="ln-muted">${esc(L('cloud.backup.note'))}</small>`,
    btn('ln-btn-stone', 'keep', L('cloud.keep'), i.slot) + btn('ln-btn-stone', 'take', L('cloud.take'), i.slot));
  if (i.kind === 'deleted') return li('cloud-deleted', L('cloud.deleted', { n }), here, btn('ln-btn-stone', 'keep', L('cloud.resend'), i.slot));
  if (i.kind === 'broken') return li('cloud-broken', L('cloud.broken', { n }), here, btn('ln-btn-stone', 'keep', L('cloud.replace'), i.slot));
  return li('cloud-big', L('cloud.big', { n }), here, '');
}

export function launcherCloudView(lang: Lang): CloudView {
  return { html: (s, gis) => cloudHtml(lang, s, gis), confirm: t(lang, 'cloud.delete.confirm'), keepFocus: true };
}

// ---------------------------------------------------------------- музыка

/** Отчёт сверки дорожек: «есть N из M» и плашка на каждую дорожку (id music-summary — число в data-*). */
export function musicReportView(lang: Lang, r: MusicReport & Partial<Pick<MusicImportReport, 'accepted' | 'rejected'>>): string {
  const L = (k: MsgKey, v?: Record<string, string | number>) => t(lang, k, v);
  const have = r.ok.length + r.approx.length + r.mismatched.length;
  const last = r.accepted ? `<p id="music-last" class="ln-muted">${esc(L('music.last', { n: r.accepted.length }))}` +
    `${r.rejected?.length ? ` · <span title="${esc(r.rejected.map(x => `${x.name}: ${x.why}`).join('; '))}">${esc(L('music.rejected', { n: r.rejected.length }))}</span>` : ''}</p>` : '';
  const chips = r.tracks.map(x => `<li data-track="${x.track}" data-status="${x.status}" title="${esc(L(`music.st.${x.status}` as MsgKey))}${x.from ? ` — ${esc(x.from)}` : ''}">${x.track}</li>`).join('');
  return `${last}<p id="music-summary" data-have="${have}" data-total="${r.tracks.length}" class="${r.complete ? 'ln-good' : ''}">` +
    `${esc(r.complete ? L('music.complete') : L('music.have', { n: have, total: r.tracks.length }))}</p><ol class="ln-tracks" id="music-tracks">${chips}</ol>`;
}

// ---------------------------------------------------------------- ролики

/** Строка «Ролики» раздела «Файлы игры» по ходу библиотеки роликов (platform/video/queue.ts); нет библиотеки — null.
 *  id ln-video-line — числа в data-* (e2e); есть ролики — полоска готовых и «Удалить ролики». */
export function videosHtml(lang: Lang, p: VideoProgress | null): string {
  const L = (k: MsgKey, v?: Record<string, string | number>) => t(lang, k, v);
  if (!p) return `<p class="ln-muted" id="ln-video-line" data-ready="0" data-total="0">${esc(L('files.videos.none'))}</p>`;
  let line: string;
  if (p.encoder === 'no') line = L('files.videos.noenc');
  else if (p.copying) line = L('files.videos.copying', { done: p.copying.done + 1, total: p.copying.total, name: p.copying.name });
  else if (!p.total) line = L('files.videos.none');
  else {
    const parts = [L('files.videos.ready', { ready: p.ready, total: p.total })];
    if (p.current) parts.push(L('files.videos.current', { name: p.current.name, p: p.current.percent }));
    else if (p.pending) parts.push(L('files.videos.pending', { n: p.pending }));
    if (p.errors) parts.push(L('files.videos.errors', { n: p.errors }));
    line = parts.join(' · ');
  }
  const frac = p.total ? p.ready / p.total : 0;
  return `<p id="ln-video-line" data-ready="${p.ready}" data-total="${p.total}">${esc(line)}</p>` +
    (p.total ? `<div class="ln-mini"><i style="width:${Math.round(frac * 100)}%"></i></div>` : '') +
    (p.total ? `<p class="ln-row"><button type="button" class="ln-btn ln-btn-danger ln-btn-sm" id="ln-forget-video" data-act="forget-video">${esc(L('files.videos.forget'))}</button></p>` : '');
}

/** Показ состояний раздела «Файлы игры» для снимков (дев-сервер, `?demo=videos-…` / `music-have`): ход роликов. */
export const DEMO_VIDEOS: Record<string, VideoProgress> = {
  'videos-none': { encoder: 'yes', total: 0, ready: 0, errors: 0, pending: 0 },
  'videos-noenc': { encoder: 'no', total: 0, ready: 0, errors: 0, pending: 0 },
  'videos-copying': { encoder: 'yes', total: 0, ready: 0, errors: 0, pending: 0, copying: { done: 11, total: 33, name: 'josda.smk' } },
  'videos-transcoding': { encoder: 'yes', total: 33, ready: 12, errors: 0, pending: 21, current: { name: 'intro.smk', percent: 37 } },
  'videos-ready': { encoder: 'yes', total: 33, ready: 33, errors: 0, pending: 0 },
  'videos-errors': { encoder: 'yes', total: 33, ready: 31, errors: 2, pending: 0 },
};
/** То же для музыки: все дорожки CD 2–8 на месте (одна — с потерями, сверена по длительности). */
export const DEMO_MUSIC: MusicReport = {
  tracks: [2, 3, 4, 5, 6, 7, 8].map(track => ({ track, status: track === 5 ? 'approx' : 'ok', method: track === 5 ? 'duration' : 'sha256', from: `Track0${track}.wav` })),
  ok: [2, 3, 4, 6, 7, 8], approx: [5], mismatched: [], missing: [], complete: true,
};

export function launcherMusicView(lang: Lang, mode: 'server' | 'user'): MusicView {
  const L = (k: MsgKey, v?: Record<string, string | number>) => t(lang, k, v);
  return {
    html: (user, origin) => user
      ? `<p id="music-origin" class="ln-music-origin"></p><div id="music-report"></div>
<p class="ln-muted">${esc(L('music.user.d'))}</p>
<p class="ln-row"><label class="ln-btn ln-btn-stone ln-btn-sm ln-file">${esc(L('music.pick'))}<input type="file" id="music-pick" multiple accept="${MUSIC_ACCEPT}"></label>` +
        `<button type="button" class="ln-btn ln-btn-danger ln-btn-sm" id="music-forget">${esc(L('music.forget'))}</button></p><p id="music-progress" class="ln-status" role="status"></p>`
      : `<p id="music-origin" class="ln-music-origin">${mode === 'server' ? `${esc(L('music.server'))} · ` : ''}${esc(origin)}</p>`,
    origin: (_origin, tracks) => tracks.length ? L('music.tracks', { list: tracks.join(', ') }) : L('music.tracks.none'),
    report: r => musicReportView(lang, r),
    reading: p => L('music.reading', { done: p.done, total: p.total, name: p.name }),
    done: L('music.done'),
    forgotten: L('music.forgotten'),
    error: m => `<span class="ln-bad" title="${esc(m)}">${esc(lang === 'ru' ? m : L('err.other.t'))}</span>`,
    noMusic: () => '', // «дорожек нет» — уже в строке блока
  };
}

