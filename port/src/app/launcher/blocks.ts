// Этап 102: вид блоков «Облако» и «Музыка» на лаунчере — свои подписи (text.ts) и кнопки в стиле лаунчера. Логика —
// та же, что на странице игры (cloud-page.ts bootCloud, music-page.ts bootMusic): здесь только разметка по их состоянию (параметр
// view; страница игры рисует свой блок). Чистые функции — node-тест tests/launcher-blocks.test.ts.

import type { CloudStatus, SlotIssue } from '../../platform/cloud/sync.ts';
import type { GisState } from '../../platform/cloud/gis.ts';
import type { MusicImportReport, MusicReport } from '../../platform/music-import.ts';
import type { VideoProgress } from '../../platform/video/queue.ts';
import { MUSIC_ACCEPT } from '../../platform/music-import.ts';
import { formatBytes } from '../../platform/quota.ts';
import { googleButton } from '../google-button.ts';
import type { MusicView } from '../music-page.ts';
import { t, type MsgKey } from './text.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const two = (n: number) => String(n).padStart(2, '0'); // число: две цифры

/** Время для игрока: «2026-12-17 13:05» (местное); нет / мусор — null. */
export function whenText(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

const btn = (cls: string, act: string, text: string, slot?: number) =>
  `<button type="button" class="ln-btn${cls ? ` ${cls}` : ''} ln-btn-sm" data-act="${act}"${slot === undefined ? '' : ` data-slot="${slot}"`}>${esc(text)}</button>`;

/** Разметка блока «Облако» лаунчера по состоянию синхронизации (те же data-act, что у страницы игры). */
export function cloudHtml(s: CloudStatus, gis: GisState): string {
  const err = (id: string, text: string, title?: string) => `<p class="ln-cloud-err" id="${id}" role="alert"${title ? ` title="${esc(title)}"` : ''}>${esc(text)}</p>`;
  if (!s.signedIn) {
    const why = s.error ? err('cloud-error', s.error) : s.needLogin ? err('cloud-error', t('cloud.expired')) : '';
    const g = gis.error ? err('cloud-gis-error', t('cloud.gis.error'), gis.error) : gis.blocked ? err('cloud-gis-error', t('cloud.gis.blocked'))
      : gis.loading ? `<p class="ln-muted">${esc(t('cloud.loading'))}</p>` : '';
    return `${why}<p class="ln-row">${googleButton(esc(t('cloud.signin')), gis.loading)}</p>${g}`;
  }
  const when = whenText(s.lastSync);
  const sync = s.busy ? t('cloud.busy') : t('cloud.synced', { when: when ?? t('cloud.never') });
  const head = `<p class="ln-cloud-state"><span class="ln-dot${s.busy ? ' is-busy' : s.error ? ' is-bad' : ''}" aria-hidden="true"></span>` +
    `<b id="cloud-state">${esc(t('cloud.signed'))}</b> · <span id="cloud-sync">${esc(sync)}</span></p>`;
  const e = s.error ? err('cloud-error', s.error) : '';
  const issues = s.issues.length ? `<ul id="cloud-issues" class="ln-issues">${s.issues.map(i => issueHtml(i)).join('')}</ul>` : '';
  const backups = s.backups.length ? `<div id="cloud-backups" class="ln-backups"><p class="ln-muted">${esc(t('cloud.backups'))}</p><p class="ln-row">${s.backups.map(b =>
    btn('', 'backup', t('cloud.backup', { n: b.slot + 1, when: whenText(b.savedAt) ?? '?' }), b.slot)).join('')}</p></div>` : '';
  return `${head}${e}<p class="ln-row">${btn('', 'sync', t('cloud.sync'))}${btn('', 'signout', t('cloud.signout'))}` +
    `${btn('ln-btn-danger', 'delete', t('cloud.delete'))}</p>${issues}${backups}`;
}

function issueHtml(i: SlotIssue): string {
  const n = i.slot + 1;
  const ver = (v: { label: string | null; size: number } | null, when: string | null) =>
    v ? `“${esc(v.label || t('cloud.untitled'))}”, ${esc(formatBytes(v.size))}${whenText(when) ? `, ${esc(whenText(when)!)}` : ''}` : esc(t('cloud.none'));
  const here = `<span class="ln-ver"><small>${esc(t('cloud.here'))}</small> ${ver(i.local, i.local?.savedAt ?? null)}</span>`;
  const there = `<span class="ln-ver"><small>${esc(t('cloud.there'))}</small> ${ver(i.cloud, i.cloud?.updatedAt ?? null)}</span>`;
  const li = (cls: string, title: string, body: string, btns: string) =>
    `<li data-slot="${i.slot}" class="${cls}"><b>${esc(title)}</b>${body}${btns ? `<span class="ln-row">${btns}</span>` : ''}</li>`;
  if (i.kind === 'conflict') return li('cloud-conflict', t('cloud.conflict', { n }), `${here}${there}<small class="ln-muted">${esc(t('cloud.backup.note'))}</small>`,
    btn('', 'keep', t('cloud.keep'), i.slot) + btn('', 'take', t('cloud.take'), i.slot));
  if (i.kind === 'deleted') return li('cloud-deleted', t('cloud.deleted', { n }), here, btn('', 'keep', t('cloud.resend'), i.slot));
  if (i.kind === 'broken') return li('cloud-broken', t('cloud.broken', { n }), here, btn('', 'keep', t('cloud.replace'), i.slot));
  return li('cloud-big', t('cloud.big', { n }), here, '');
}

// ---------------------------------------------------------------- музыка

/** Отчёт сверки дорожек: «есть N из M» и плашка на каждую дорожку (id music-summary — число в data-*). */
export function musicReportView(r: MusicReport & Partial<Pick<MusicImportReport, 'accepted' | 'rejected'>>): string {
  const have = r.ok.length + r.approx.length + r.mismatched.length;
  const last = r.accepted ? `<p id="music-last" class="ln-muted">${esc(t('music.last', { n: r.accepted.length }))}` +
    `${r.rejected?.length ? ` · <span title="${esc(r.rejected.map(x => `${x.name}: ${x.why}`).join('; '))}">${esc(t('music.rejected', { n: r.rejected.length }))}</span>` : ''}</p>` : '';
  const chips = r.tracks.map(x => `<li data-track="${x.track}" data-status="${x.status}" title="${esc(t(`music.st.${x.status}` as MsgKey))}${x.from ? ` — ${esc(x.from)}` : ''}">${x.track}</li>`).join('');
  return `${last}<p id="music-summary" data-have="${have}" data-total="${r.tracks.length}" class="${r.complete ? 'ln-good' : ''}">` +
    `${esc(r.complete ? t('music.complete') : t('music.have', { n: have, total: r.tracks.length }))}</p><ol class="ln-tracks" id="music-tracks">${chips}</ol>`;
}

// ---------------------------------------------------------------- ролики

/** Строка «Ролики» раздела «Файлы игры» по ходу библиотеки роликов (platform/video/queue.ts); нет библиотеки — null.
 *  id ln-video-line — числа в data-* (e2e); есть ролики — полоска готовых и «Удалить ролики». */
export function videosHtml(p: VideoProgress | null): string {
  if (!p) return `<p class="ln-muted" id="ln-video-line" data-ready="0" data-total="0">${esc(t('files.videos.none'))}</p>`;
  let line: string;
  if (p.encoder === 'no') line = t('files.videos.noenc');
  else if (p.copying) line = t('files.videos.copying', { done: p.copying.done + 1, total: p.copying.total, name: p.copying.name });
  else if (!p.total) line = t('files.videos.none');
  else {
    const parts = [t('files.videos.ready', { ready: p.ready, total: p.total })];
    if (p.current) parts.push(t('files.videos.current', { name: p.current.name, p: p.current.percent }));
    else if (p.pending) parts.push(t('files.videos.pending', { n: p.pending }));
    if (p.errors) parts.push(t('files.videos.errors', { n: p.errors }));
    line = parts.join(' · ');
  }
  const frac = p.total ? p.ready / p.total : 0;
  return `<p id="ln-video-line" data-ready="${p.ready}" data-total="${p.total}">${esc(line)}</p>` +
    (p.total ? `<div class="ln-mini"><i style="width:${Math.round(frac * 100)}%"></i></div>` : '') +
    (p.total ? `<p class="ln-row"><button type="button" class="ln-btn ln-btn-danger ln-btn-sm" id="ln-forget-video" data-act="forget-video">${esc(t('files.videos.forget'))}</button></p>` : '');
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

export function launcherMusicView(mode: 'server' | 'user'): MusicView {
  return {
    html: (user, origin) => user
      ? `<p id="music-origin" class="ln-music-origin"></p><div id="music-report"></div>
<p class="ln-muted">${esc(t('music.user.d'))}</p>
<p class="ln-row"><label class="ln-btn ln-btn-sm ln-file">${esc(t('music.pick'))}<input type="file" id="music-pick" multiple accept="${MUSIC_ACCEPT}"></label>` +
        `<button type="button" class="ln-btn ln-btn-danger ln-btn-sm" id="music-forget">${esc(t('music.forget'))}</button></p><p id="music-progress" class="ln-status" role="status"></p>`
      : `<p id="music-origin" class="ln-music-origin">${mode === 'server' ? `${esc(t('music.server'))} · ` : ''}${esc(origin)}</p>`,
    origin: (_origin, tracks) => tracks.length ? t('music.tracks', { list: tracks.join(', ') }) : t('music.tracks.none'),
    report: r => musicReportView(r),
    reading: p => t('music.reading', { done: p.done, total: p.total, name: p.name }),
    done: t('music.done'),
    forgotten: t('music.forgotten'),
    error: m => `<span class="ln-bad">${esc(m)}</span>`,
    noMusic: () => '', // «дорожек нет» — уже в строке блока
  };
}

