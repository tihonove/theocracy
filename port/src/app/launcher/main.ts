/// <reference types="vite/client" />
// Этап 102: лаунчер — первая страница сайта (index.html; только браузер: DOM, IndexedDB, localStorage). Главный блок — по
// автомату state.ts (проверка → нет файлов → импорт → готово / ошибка); под ним разделы: файлы игры (музыка, ролики, место),
// сохранения (слоты, свой .tsg, облако), экран и управление, о проекте. «Играть» — переход на play.html (route.ts playHref).
// Логика импорта — та же, что у экрана загрузки (lab/boot.ts prepareUser → platform/import-any.ts); музыка — блок страницы
// игры (music-page.ts), облако — cloud-page.ts. Тексты — i18n.ts (ru/en), вид — launcher.css и theme.css, обложка — cover.webp
// (замечание 69), камень и рамки — свои (art.ts) или из копии игры, если она есть (native.ts, decor.ts; замечание 66).
import './launcher.css';
import { forgetGame, GAME_FILES_MODE, prepareUser, type UserDeps } from '../../lab/boot.ts';
import { serverFiles } from '../../platform/files.ts';
import { idbStore } from '../../platform/idb.ts';
import { memoryStore, type FileStore } from '../../platform/store.ts';
import { pageLocalCopy } from '../../platform/cache-idb.ts';
import { canPickDirectory, sourceEntriesFromDirectoryPicker, sourceEntriesFromDrop } from '../../platform/pick.ts';
import { sourceEntriesFromFiles, type SourceEntry } from '../../platform/source.ts';
import { importAny } from '../../platform/import-any.ts';
import { blobSource } from '../../platform/zip.ts';
import { isQuotaError } from '../../platform/quota.ts';
import { VIDEO_SET_ID, GAME_SET_ID, type SetRecord } from '../../platform/sets.ts';
import type { UserFiles } from '../../platform/open.ts';
import type { UploadReport } from '../../platform/upload.ts';
import { REPO_URL } from '../../platform/site.ts';
import { SAVE_SLOTS, slotTitle } from '../../view/index.ts';
import { slotPath } from '../session.ts';
import { bootCloud, type CloudPage } from '../cloud-page.ts';
import { bootMusic } from '../music-page.ts';
import { downloadAllSaves, downloadFile, planSlots, savesFromZip, slotFile } from '../save-download.ts';
import { REALM_FILL, REALM_FILLS, SCALE, SCALE_METHODS, modeOf, realmFillOf } from '../web-mode.ts';
import { scaleMethodOf } from '../scale.ts';
import { launcherCloudView } from './account.ts';
import { DEMO_MUSIC, DEMO_VIDEOS, launcherMusicView, musicReportView, videosHtml } from './blocks.ts';
import { nativeDecor, ownDecor } from './decor.ts';
import { readNative } from './native.ts';
import { bytesText, LANG_KEY, LANGS, langOf, t, type Lang, type MsgKey } from './i18n.ts';
import { cleanTitle, continueSlot, LAUNCHER_KEYS, playHref, readLastSlot, safeKv, writeLastSlot, type PlayMode } from './route.ts';
import { continueOf, initialState, primaryOf, progressFraction, reduce, type FilesSummary, type ImportStep, type LauncherEvent, type LauncherState } from './state.ts';

const env = import.meta.env as unknown as Record<string, string | undefined>;
const BASE = env.BASE_URL ?? '/';
const PAGES = import.meta.env.VITE_PAGES === '1'; // прямо import.meta.env — сборка подставляет и вырезает ветку
const kv = safeKv();
const MODE_KEY = LAUNCHER_KEYS.mode, MUTE_KEY = LAUNCHER_KEYS.mute;
const DEFAULT_MODE: PlayMode = modeOf('', env.VITE_PLAY_MODE);
/** Только дев-сервер: `?demo=…` раздела «Файлы игры» (снимки) — ход роликов и «музыка есть» без настоящего импорта. */
const DEMO_KEY = import.meta.env.DEV ? new URLSearchParams(location.search).get('demo') ?? '' : '';
const DEMO = { videos: DEMO_VIDEOS[DEMO_KEY] ?? null, music: DEMO_KEY === 'music-have' };

let lang: Lang = langOf(kv.get(LANG_KEY), location.search, navigator.languages?.length ? navigator.languages : [navigator.language]);
let st: LauncherState = initialState(GAME_FILES_MODE);
const L = (k: MsgKey, v?: Record<string, string | number>) => t(lang, k, v);
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const msg = (e: unknown) => e instanceof Error ? e.message : String(e);

// ---------------------------------------------------------------- состояние страницы

let user: UserFiles | null = null;
let deps: UserDeps | null = null;
let saves: FileStore = memoryStore();
let cloud: CloudPage | null = null;
const playMode = (): PlayMode => (kv.get(MODE_KEY) === 'classic' || kv.get(MODE_KEY) === 'web' ? kv.get(MODE_KEY) as PlayMode : DEFAULT_MODE);
const muted = () => kv.get(MUTE_KEY) === '1';
const href = (slot?: number | null) => playHref({ mode: playMode(), defaultMode: DEFAULT_MODE, mute: muted(), slot });

function dispatch(e: LauncherEvent): void {
  st = reduce(st, e);
  renderMain();
}

function summary(r: UploadReport | null): FilesSummary | null {
  if (!r) return null;
  return { ok: r.required.ok, total: r.required.total, missing: r.required.missing.length, differs: r.differs.length };
}

// ---------------------------------------------------------------- разметка

const ICONS: Record<string, string> = {
  image: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>',
  folder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h7l2 2h9v11H3z"/></svg>',
  zip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M11 3v2h2v2h-2v2h2v2h-2"/></svg>',
};

function shell(): void {
  document.documentElement.lang = lang;
  document.title = L('doc.title');
  document.body.className = 'ln ln-ui';
  document.body.innerHTML = `
<div class="ln-scene" aria-hidden="true"><i></i></div>
<header class="ln-top">
  <a class="ln-mark" href="./">${esc(L('sub'))}</a>
  <div id="account" class="acc" role="group" aria-label="${esc(L('acc.label'))}"></div>
  <div class="ln-lang" role="group" aria-label="${esc(L('lang.label'))}">${LANGS.map(l =>
    `<button type="button" data-act="lang" data-lang="${l}" aria-pressed="${l === lang}">${l.toUpperCase()}</button>`).join('')}</div>
</header>
<main class="ln-main">
  <section class="ln-hero" aria-labelledby="ln-title">
    <h1 id="ln-title" class="ln-title">THEOCRACY</h1>
    <p class="ln-tagline">${esc(L('tagline'))}</p>
    <div id="ln-stage" class="ln-stage" aria-live="polite" data-phase=""></div>
  </section>
  <section class="ln-sections" aria-label="${esc(L('sec.files'))}, ${esc(L('sec.saves'))}, ${esc(L('sec.screen'))}, ${esc(L('sec.about'))}">
    ${panel('files', L('sec.files'), L('sec.files.note'), '<div id="ln-files"></div><div class="ln-sub-block"><h3 class="ln-h3">' + esc(L('files.music')) +
      '</h3><p class="ln-muted">' + esc(L('files.music.note')) + '</p><p id="music-note" class="ln-note" hidden></p><div id="music" class="ln-block"></div></div>' +
      '<div class="ln-sub-block"><h3 class="ln-h3">' + esc(L('files.videos')) + '</h3><div id="ln-videos"></div></div>' +
      '<div class="ln-sub-block"><h3 class="ln-h3">' + esc(L('files.storage')) + '</h3><p id="ln-storage" class="ln-muted"></p></div>')}
    ${panel('saves', L('sec.saves'), L('sec.saves.note'), `<div id="ln-slots"></div>${uploadHtml()}<div class="ln-sub-block"><h3 class="ln-h3">${esc(L('saves.cloud'))}</h3>` +
      `<p class="ln-muted">${esc(L('saves.cloud.note'))}</p><div id="cloud" class="ln-block ln-cloud" hidden></div></div>`)}
    ${panel('screen', L('sec.screen'), L('sec.screen.note'), screenHtml())}
    ${panel('about', L('sec.about'), L('sec.about.note'), aboutHtml())}
  </section>
</main>
<footer class="ln-foot ln-text"><span>${esc(L('footer'))}</span> · <a href="privacy.html">${esc(L('about.privacy'))}</a> · <a href="${REPO_URL}">GitHub</a></footer>
<div class="ln-dropzone" id="ln-dropzone" hidden><div class="ln-slab">${esc(L('drop.here'))}</div></div>
<input type="file" id="ln-pick-any" multiple hidden>
<input type="file" id="ln-pick-dir" webkitdirectory multiple hidden>
<input type="file" id="ln-pick-zip" accept=".zip,application/zip" hidden>`;
}

function panel(id: string, title: string, note: string, body: string): string {
  return `<details class="ln-panel" id="ln-sec-${id}" data-sec="${id}">
<summary><span class="ln-ptitle">${esc(title)}</span><span class="ln-pnote">${esc(note)}</span><span class="ln-chev" aria-hidden="true"></span></summary>
<div class="ln-pbody"><div class="ln-slab ln-pin">${body}</div></div></details>`;
}

function uploadHtml(): string {
  const opts = Array.from({ length: SAVE_SLOTS }, (_, i) => `<option value="${i}">${i + 1}</option>`).join('');
  return `<p id="ln-saves-broken" class="ln-cloud-err" role="alert" hidden>${esc(L('saves.broken'))}</p>
<p class="ln-row"><button type="button" class="ln-btn ln-btn-sm" data-act="download-all" id="ln-dl-all">${esc(L('saves.all'))}</button><span id="ln-dl-all-status" class="ln-status" role="status"></span></p>
<div class="ln-upload"><label class="ln-btn ln-file">${esc(L('saves.upload'))}<input type="file" id="ln-open-tsg" accept=".tsg,.zip,application/zip"></label>
<label>${esc(L('saves.upload.into'))} <select id="ln-open-slot"><option value="">${esc(L('saves.upload.first'))}</option>${opts}</select></label>
<span id="ln-open-status" class="ln-status" role="status"></span></div>`;
}

function screenHtml(): string {
  const mode = playMode();
  const radio = (m: PlayMode, title: MsgKey, d: MsgKey) => `<label class="ln-choice"><input type="radio" class="ln-gem" name="ln-mode" value="${m}"${m === mode ? ' checked' : ''}>` +
    `<span class="ln-choice-box"><b>${esc(L(title))}</b><small>${esc(L(d))}</small></span></label>`;
  const scale = scaleMethodOf('', kv.get(SCALE.storageKey));
  const fill = realmFillOf('', kv.get(REALM_FILL.storageKey));
  return `<fieldset class="ln-field"><legend class="ln-h3">${esc(L('screen.mode'))}</legend><div class="ln-choices">${radio('web', 'screen.web', 'screen.web.d')}${radio('classic', 'screen.classic', 'screen.classic.d')}</div></fieldset>
<div class="ln-grid2">
<label class="ln-select">${esc(L('screen.scale'))}<select id="ln-scale">${SCALE_METHODS.map(m => `<option value="${m}"${m === scale ? ' selected' : ''}>${esc(L(`scale.${m}` as MsgKey))}</option>`).join('')}</select></label>
<label class="ln-select">${esc(L('screen.realmfill'))}<select id="ln-fill">${REALM_FILLS.map(m => `<option value="${m}"${m === fill ? ' selected' : ''}>${esc(L(`fill.${m}` as MsgKey))}</option>`).join('')}</select></label>
</div>
<label class="ln-check"><input type="checkbox" class="ln-gem" id="ln-mute"${muted() ? ' checked' : ''}><span>${esc(L('screen.mute'))}</span></label>
<div class="ln-tips"><div class="ln-tip"><h3 class="ln-h3"><kbd>Alt</kbd>+<kbd>Enter</kbd> ${esc(L('screen.fs.t'))}</h3><p>${esc(L('screen.fs.d'))}</p></div>
<div class="ln-tip"><h3 class="ln-h3">${esc(L('screen.keys.t'))}</h3><p>${esc(L('screen.keys.d'))}</p></div></div>
<p class="ln-muted ln-text">${esc(L('screen.more'))} <a href="play.html">play.html</a></p>`;
}

function aboutHtml(): string {
  return `<p>${esc(L('about.text'))}</p><ul class="ln-links ln-text">
<li><a href="${REPO_URL}">${esc(L('about.repo'))} — ${esc(REPO_URL.replace(/^https:\/\//, ''))}</a></li>
<li><a href="privacy.html">${esc(L('about.privacy'))}</a></li>
<li><a href="play.html">${esc(L('about.direct'))}</a></li>
${PAGES ? '' : `<li><a id="ln-lab-link" href="./?lab">${esc(L('about.lab'))}</a></li>`}</ul>`;
}

// ---------------------------------------------------------------- главный блок

const STEP_KEY: Record<ImportStep, MsgKey> = { read: 'imp.read', expand: 'imp.expand', game: 'imp.game', music: 'imp.music', videos: 'imp.videos' };

function renderMain(): void {
  const el = document.getElementById('ln-stage');
  if (!el) return;
  el.dataset.phase = st.phase;
  el.dataset.error = st.error?.kind ?? '';
  const p = primaryOf(st);
  let html = '';
  if (st.phase === 'checking') html = `<p class="ln-checking"><span class="ln-spin" aria-hidden="true"></span>${esc(L('check'))}</p>`;
  else if (st.phase === 'need-files') html = needHtml();
  else if (st.phase === 'importing') html = importHtml();
  else if (st.phase === 'ready') html = readyHtml();
  else if (st.phase === 'error') html = errorHtml(p === 'bring');
  const next = `<div class="ln-slab ln-card ln-card-${st.phase}">${html}</div>`;
  if (next === shownMain && el.firstElementChild) return; // то же — не трогать (фокус, переходы)
  shownMain = next;
  const focused = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : '';
  el.innerHTML = next;
  if (focused) document.getElementById(focused)?.focus(); // фокус клавиатуры не теряется при смене содержимого
}
let shownMain = '';

function needHtml(): string {
  const tile = (k: 'image' | 'folder' | 'zip') => `<button type="button" class="ln-tile" data-act="pick-${k}"><span class="ln-tile-ico">${ICONS[k]}</span>` +
    `<b>${esc(L(`need.${k}.t` as MsgKey))}</b><small>${esc(L(`need.${k}.d` as MsgKey))}</small></button>`;
  return `<h2 class="ln-h2 ln-plate">${esc(L('need.title'))}</h2><p class="ln-lead">${esc(L('need.text'))}</p>
<button type="button" class="ln-btn ln-btn-red ln-btn-big" data-act="bring" id="ln-bring">${esc(L('need.bring'))}</button>
<div class="ln-tiles">${tile('image')}${tile('folder')}${tile('zip')}</div>
<p class="ln-drop-hint">${esc(L('need.drop'))}</p>
<p class="ln-private"><span aria-hidden="true">◈</span> ${esc(L('need.private'))}</p>`;
}

function importHtml(): string {
  const pr = st.progress, frac = progressFraction(pr);
  const step = pr ? L(STEP_KEY[pr.step]) : '';
  const count = pr && pr.total ? L('imp.count', { done: pr.done ?? 0, total: pr.total }) : '';
  const blocks = 24; // число: ступеней фриза полосы хода
  const lit = frac === null ? 0 : Math.round(frac * blocks);
  const frieze = Array.from({ length: blocks }, (_, i) => `<i${i < lit ? ' class="on"' : ''}></i>`).join('');
  return `<h2 class="ln-h2 ln-plate">${esc(L('imp.title'))}</h2>
<div class="ln-frieze${frac === null ? ' ln-frieze-busy' : ''}" role="progressbar" aria-label="${esc(step)}" aria-valuemin="0" aria-valuemax="100"${frac === null ? '' : ` aria-valuenow="${Math.round(frac * 100)}"`}>${frieze}</div>
<p class="ln-step"><b>${esc(step)}</b>${count ? ` <span class="ln-count">${esc(count)}</span>` : ''}</p>
${pr?.detail && lang === 'ru' ? `<p class="ln-detail">${esc(pr.detail)}</p>` : ''}
<p class="ln-muted">${esc(L('imp.keep'))}</p>`;
}

function readyHtml(): string {
  const c = continueOf(st);
  const mode = playMode();
  const caption = [L(mode === 'web' ? 'ready.mode.web' : 'ready.mode.classic'), ...(muted() ? [L('ready.muted')] : [])].join(' · ');
  return `<a class="ln-btn ln-btn-red ln-btn-play" id="ln-play" href="${esc(href())}"><span>${esc(L('ready.play'))}</span></a>
<p class="ln-caption">${esc(caption)}</p>
${c ? `<a class="ln-btn ln-btn-continue" id="ln-continue" data-slot="${c.slot}" href="${esc(href(c.slot))}"><span>${esc(L('ready.continue'))}</span><small>${esc((c.title ? L('ready.slot', { title: c.title, n: c.slot + 1 }) : L('saves.slot', { n: c.slot + 1 })))}</small></a>` : ''}`;
}

function errorHtml(bring: boolean): string {
  const e = st.error!;
  const f = st.files;
  const d = e.kind === 'incomplete' && f ? L('err.incomplete.d', { ok: f.ok, total: f.total, missing: f.missing }) : L(`err.${e.kind}.d` as MsgKey);
  const canPlay = !!f && f.total > 0 && f.missing === 0;
  return `<div class="ln-err" role="alert"><h2 class="ln-h2 ln-plate">${esc(L(`err.${e.kind}.t` as MsgKey))}</h2><p>${esc(d)}</p></div>
${bring ? `<button type="button" class="ln-btn ln-btn-red ln-btn-big" data-act="bring" id="ln-bring">${esc(L('err.retry'))}</button>` : ''}
${canPlay ? `<a class="ln-btn" id="ln-play" href="${esc(href())}">${esc(L('ready.play'))}</a>` : ''}
${e.detail ? `<details class="ln-details"><summary>${esc(L('err.details'))}</summary><p lang="ru">${esc(e.detail).replace(/\n/g, '<br>')}</p></details>` : ''}`;
}

// ---------------------------------------------------------------- родные картинки (замечание 66)

let decorKey = 0;
/** Есть копия игры (импортирована, отдаёт дев-сервер) — оформление её картинками, на лету; нет — свои рисунки. */
async function refreshDecor(files: { read(p: string): Promise<Uint8Array> } | null): Promise<void> {
  const key = ++decorKey;
  if (document.documentElement.dataset.native) ownDecor();
  if (files) await nativeDecor(await readNative(p => files.read(p)), () => key === decorKey);
}
/** Файлы, принесённые игроком: набор полон — открыть, иначе свои рисунки. */
const userDecor = (complete: boolean): void => { void (complete && user ? user.open(false).then(refreshDecor, () => refreshDecor(null)) : refreshDecor(null)); };

// ---------------------------------------------------------------- импорт

async function take(get: () => Promise<SourceEntry[]> | SourceEntry[]): Promise<void> {
  if (!user || !deps || st.phase === 'importing') return;
  dispatch({ type: 'import-start' });
  try {
    const entries = await get();
    const res = await importAny(entries, {
      manifest: user.manifest, store: user.store, music: deps.music, sets: deps.sets ?? undefined, storage: deps.storage, videos: deps.videos,
      onProgress: p => dispatch({ type: 'import-progress', progress: { step: p.stage, done: p.done, total: p.total, detail: p.message } }),
    });
    const rep = res.game ?? await user.report();
    const detail = [res.gameError, res.musicNote, res.videoNote].filter(Boolean).join('\n');
    dispatch({ type: 'import-done', files: summary(rep), complete: !!res.game && rep.complete, found: !!res.game, quota: !!res.gameQuota, detail, videosCopying: !!res.videos && rep.complete });
    userDecor(rep.complete);
    if (res.videos) void res.videos.then(() => { dispatch({ type: 'videos-copied' }); void refreshFiles(); });
    if (res.music) void music?.then(m => m.reload());
  } catch (e) {
    dispatch({ type: 'import-failed', detail: msg(e), quota: isQuotaError(e) });
  }
  void refreshFiles();
}

function pickFolder(): void {
  if (canPickDirectory()) void take(sourceEntriesFromDirectoryPicker);
  else document.getElementById('ln-pick-dir')!.click();
}

// ---------------------------------------------------------------- раздел «Файлы игры»

let music: ReturnType<typeof bootMusic> | null = null;

async function refreshFiles(): Promise<void> {
  const el = document.getElementById('ln-files');
  if (!el) return;
  const rows: string[] = [];
  const btns: string[] = [];
  if (GAME_FILES_MODE === 'server') {
    rows.push(`<b>${esc(L('files.game'))}</b>: ${esc(L('files.server'))}${st.files ? ` · ${esc(L('files.n', { n: st.files.total }))}` : ''}`);
    const local = await pageLocalCopy().catch(() => null);
    if (local) {
      const s = local.stats();
      rows.push(`<span id="ln-cache-line" data-bytes="${s.bytes}">${esc(L('files.local', { size: bytesText(lang, s.bytes), n: s.files }))}</span>`);
      btns.push(`<button type="button" class="ln-btn ln-btn-sm" data-act="cache-reset">${esc(L('files.local.reset'))}</button>`);
    }
  } else {
    const recs: SetRecord[] = deps?.sets ? await deps.sets.list().catch(() => []) : [];
    const g = recs.find(r => r.id === GAME_SET_ID);
    const f = st.files;
    if (!f || f.ok + f.missing === 0 || (f.ok === 0 && !g)) rows.push(`<b>${esc(L('files.game'))}</b>: ${esc(L('files.none'))}`);
    else {
      const parts = [L('files.required', { ok: f.ok, total: f.total })];
      if (f.differs) parts.push(L('files.differs', { n: f.differs }));
      if (g) parts.push(L('files.count', { n: g.files, size: g.bytes === null ? '?' : bytesText(lang, g.bytes) }), L('files.source', { s: g.source.kind }));
      rows.push(`<b>${esc(L('files.game'))}</b>: <span id="ln-files-line" data-ok="${f.ok}" data-total="${f.total}">${esc(parts.join(' · '))}</span>`);
    }
    if (st.phase !== 'importing') {
      btns.push(`<button type="button" class="ln-btn ln-btn-sm" data-act="bring">${esc(L('files.replace'))}</button>`);
      if (f && f.ok + (g ? 1 : 0) > 0) btns.push(`<button type="button" class="ln-btn ln-btn-danger ln-btn-sm" data-act="forget">${esc(L('files.forget'))}</button>`);
    }
    if (deps?.sets) {
      const v = recs.find(r => r.id === VIDEO_SET_ID);
      const fv = document.getElementById('ln-forget-video');
      if (fv) fv.hidden = !v;
    }
  }
  el.innerHTML = `${rows.map(r => `<p>${r}</p>`).join('')}${btns.length ? `<p class="ln-row">${btns.join(' ')}</p>` : ''}`;
  void refreshStorage();
  refreshVideos();
}

function refreshVideos(): void {
  const el = document.getElementById('ln-videos');
  if (!el) return;
  const v = GAME_FILES_MODE === 'server' ? null : deps?.videos ?? null;
  const p = DEMO.videos ?? v?.progress() ?? null;
  el.innerHTML = videosHtml(lang, p);
  // идёт копирование роликов импорта — ход и в главном блоке
  if (p?.copying && st.phase === 'importing' && st.progress?.step === 'videos')
    dispatch({ type: 'import-progress', progress: { step: 'videos', done: p.copying.done, total: p.copying.total, detail: p.copying.name } });
}

async function refreshStorage(): Promise<void> {
  const el = document.getElementById('ln-storage');
  if (!el) return;
  const probe = deps?.storage;
  const est = probe ? await probe.estimate().catch(() => null) : await navigator.storage?.estimate?.().then(e => ({ usage: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => null) ?? null;
  const parts = [est ? L('files.storage.used', { used: bytesText(lang, est.usage), quota: bytesText(lang, est.quota) }) : L('files.storage.unknown')];
  const pers = deps ? deps.persisted : await navigator.storage?.persisted?.().catch(() => null) ?? null;
  if (pers !== null) parts.push(L(pers ? 'files.storage.persist' : 'files.storage.volatile'));
  el.textContent = parts.join(' · ');
}

// ---------------------------------------------------------------- раздел «Сохранения»

async function refreshSlots(): Promise<void> {
  const titles: (string | null)[] = [];
  for (let i = 0; i < SAVE_SLOTS; i++) {
    const tt = slotTitle((await saves.get(slotPath(i)).catch(() => undefined)) ?? null);
    titles.push(tt === null ? null : cleanTitle(tt));
  }
  const last = continueSlot(titles, readLastSlot(kv, SAVE_SLOTS));
  dispatch({ type: 'slots', slots: titles, last });
  const el = document.getElementById('ln-slots');
  if (!el) return;
  if (!titles.some(x => x !== null)) { el.innerHTML = `<p class="ln-muted" id="ln-no-saves">${esc(L('saves.none'))}</p>`; return; }
  const can = st.phase === 'ready' || (st.phase === 'error' && !!st.files && st.files.missing === 0 && st.files.total > 0);
  el.innerHTML = `<ol class="ln-slots">${titles.map((x, i) => x === null ? '' :
    `<li class="ln-slot${i === last ? ' is-last' : ''}" data-slot="${i}"><span class="ln-slot-n">${i + 1}</span><span class="ln-slot-t">${esc(x || L('saves.untitled'))}</span>` +
    `<span class="ln-slot-a">${can ? `<a class="ln-btn ln-btn-sm" data-act="continue" data-slot="${i}" href="${esc(href(i))}">${esc(L('saves.continue'))}</a>` : ''}` +
    `<button type="button" class="ln-btn ln-btn-sm" data-act="download" data-slot="${i}">${esc(L('saves.download'))}</button></span></li>`).join('')}</ol>`;
}

/** Этап 106: архив «все сохранения» (со старого адреса сайта, с другого компьютера) — обратно в слоты, занятые не затираются. */
async function uploadZip(f: File): Promise<void> {
  const status = document.getElementById('ln-open-status')!;
  const say = (text: string, ok: boolean) => { status.textContent = text; status.className = `ln-status ${ok ? 'ln-good' : 'ln-bad'}`; };
  const files: { slot: number; bytes: Uint8Array }[] = [];
  let bad = 0; // не читаются как сохранение (как в uploadTsg) — остальные всё равно кладём
  try {
    const { readSave } = await import('../../core/index.ts');
    for (const x of await savesFromZip(blobSource(f))) try { readSave(x.bytes); files.push(x); } catch { bad++; }
  } catch { /* не zip */ }
  if (!files.length) { say(L('saves.upload.bad', { file: f.name }), false); return; }
  const p = planSlots(files, await Promise.all(Array.from({ length: SAVE_SLOTS }, (_, i) => saves.get(slotPath(i)))));
  if (p.put.length) await saves.putMany(p.put.map(x => [slotPath(x.slot), x.bytes] as const));
  say(L('saves.zip.ok', { file: f.name, n: p.put.length, same: p.same }) + (p.left ? L('saves.zip.left', { left: p.left }) : '') + (bad ? L('saves.zip.bad', { bad }) : ''), !p.left && !bad);
  await refreshSlots();
}

async function uploadTsg(f: File): Promise<void> {
  const status = document.getElementById('ln-open-status')!;
  const sel = document.getElementById('ln-open-slot') as HTMLSelectElement;
  const bytes = new Uint8Array(await f.arrayBuffer());
  try {
    const { readSave } = await import('../../core/index.ts');
    readSave(bytes); // бросает на чужом файле (как AppSession.importSave)
  } catch {
    status.textContent = L('saves.upload.bad', { file: f.name }); status.className = 'ln-status ln-bad'; return;
  }
  let i = sel.value === '' ? -1 : Number(sel.value);
  if (i < 0) {
    for (let k = 0; k < SAVE_SLOTS && i < 0; k++) if (!(await saves.get(slotPath(k)))) i = k;
    if (i < 0) { status.textContent = L('saves.upload.full'); status.className = 'ln-status ln-bad'; return; }
  }
  await saves.putMany([[slotPath(i), bytes]]);
  writeLastSlot(kv, i);
  status.textContent = L('saves.upload.ok', { file: f.name, n: i + 1 }); status.className = 'ln-status ln-good';
  await refreshSlots();
}

// ---------------------------------------------------------------- события

function wire(): void {
  document.body.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    switch (act) {
      case 'lang': {
        const l = b.dataset.lang as Lang;
        if (l === lang) return;
        lang = l; kv.set(LANG_KEY, l);
        const open = [...document.querySelectorAll<HTMLDetailsElement>('details.ln-panel')].filter(d => d.open).map(d => d.id);
        boot(false, open);
        document.querySelector<HTMLElement>(`[data-act="lang"][data-lang="${l}"]`)?.focus();
        return;
      }
      case 'bring': case 'pick-image': document.getElementById('ln-pick-any')!.click(); return;
      case 'pick-folder': pickFolder(); return;
      case 'pick-zip': document.getElementById('ln-pick-zip')!.click(); return;
      case 'forget':
        if (!user || !window.confirm(L('files.forget.confirm'))) return;
        void forgetGame(user, deps?.sets ?? null).then(async () => { dispatch({ type: 'forgot', files: summary(await user!.report()) }); userDecor(false); await refreshFiles(); });
        return;
      case 'forget-video':
        void (async () => { try { if (deps?.sets) await deps.sets.remove(VIDEO_SET_ID); else await deps?.videos?.forget(); } catch { /* что осталось — покажет строка */ } await deps?.videos?.queue.refresh(); await refreshFiles(); })();
        return;
      case 'cache-reset':
        void pageLocalCopy().then(async l => { await l?.reset(); await refreshFiles(); });
        return;
      case 'download': {
        const i = Number(b.dataset.slot);
        void slotFile(saves, i).then(f => { if (f) downloadFile(f.name, f.bytes); });
        return;
      }
      case 'continue': writeLastSlot(kv, Number(b.dataset.slot)); return; // ссылка — дальше браузер
      case 'download-all': {
        const st = document.getElementById('ln-dl-all-status')!;
        void downloadAllSaves(rawSaves).then(n => { st.textContent = n ? L('saves.all.ok', { n }) : L('saves.all.none'); st.className = 'ln-status ln-good'; },
          e => { st.textContent = msg(e); st.className = 'ln-status ln-bad'; });
        return;
      }
    }
  });
  document.body.addEventListener('click', e => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('#ln-continue');
    if (a) writeLastSlot(kv, Number(a.dataset.slot));
  });
  document.body.addEventListener('change', e => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    if (el.id === 'ln-pick-any' || el.id === 'ln-pick-dir' || el.id === 'ln-pick-zip') {
      const inp = el as HTMLInputElement, files = Array.from(inp.files ?? []);
      inp.value = '';
      if (files.length) void take(() => sourceEntriesFromFiles(files));
    } else if (el.id === 'ln-open-tsg') {
      const inp = el as HTMLInputElement, f = inp.files?.[0];
      inp.value = '';
      if (f) void (/\.zip$/i.test(f.name) ? uploadZip(f) : uploadTsg(f));
    } else if (el.name === 'ln-mode') { kv.set(MODE_KEY, el.value); renderMain(); void refreshSlots(); }
    else if (el.id === 'ln-scale') kv.set(SCALE.storageKey, el.value);
    else if (el.id === 'ln-fill') kv.set(REALM_FILL.storageKey, el.value);
    else if (el.id === 'ln-mute') { kv.set(MUTE_KEY, (el as HTMLInputElement).checked ? '1' : '0'); renderMain(); void refreshSlots(); }
  });
  // перетаскивание файлов на страницу — тот же импорт (режим «принеси свои»)
  if (GAME_FILES_MODE === 'user') {
    const zone = () => document.getElementById('ln-dropzone')!;
    let depth = 0;
    const isFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    window.addEventListener('dragenter', e => { if (!isFiles(e) || st.phase === 'importing') return; depth++; zone().hidden = false; });
    window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) zone().hidden = true; });
    window.addEventListener('dragover', e => { if (isFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', e => {
      if (!isFiles(e)) return;
      e.preventDefault(); depth = 0; zone().hidden = true;
      const dt = e.dataTransfer!;
      void take(() => sourceEntriesFromDrop(dt));
    });
  }
}

// ---------------------------------------------------------------- запуск

let wired = false;
let started = false;

/** Разметка (и заново — при смене языка: блоки облака и музыки переносятся живыми — те же объекты, без второго входа). */
function boot(first: boolean, open: string[] = []): void {
  const keep = first ? [] : ['cloud', 'account', 'music', 'music-note'].map(id => document.getElementById(id)).filter((x): x is HTMLElement => !!x);
  shell();
  shownMain = '';
  for (const el of keep) document.getElementById(el.id)?.replaceWith(el);
  document.getElementById('account')!.setAttribute('aria-label', L('acc.label'));
  if (!first) { // живые блоки — на новом языке
    cloud?.redraw(launcherCloudView(lang));
    void music?.then(m => m.redraw(launcherMusicView(lang, GAME_FILES_MODE)));
  }
  for (const id of open) (document.getElementById(id) as HTMLDetailsElement | null)?.setAttribute('open', '');
  if (!wired) { wire(); wired = true; }
  renderMain();
  if (first) return;
  void refreshFiles();
  void refreshSlots();
  showSavesBroken();
}

/** Облако (cloud-page.ts) и музыка (music-page.ts) — один раз за страницу. */
function attachBlocks(): void {
  const cloudEl = document.getElementById('cloud');
  if (cloudEl && !cloud) { cloud = bootCloud(rawSaves, cloudEl, env, launcherCloudView(lang)); saves = cloud.saves; cloud.attach(() => void refreshSlots()); }
  const block = document.getElementById('music'), note = document.getElementById('music-note');
  if (block && note && !music) music = bootMusic({ mode: GAME_FILES_MODE, base: BASE, block, note, mute: true, view: launcherMusicView(lang, GAME_FILES_MODE) });
  if (DEMO.music) void music?.then(() => showDemoMusic());
}

let rawSaves: FileStore = memoryStore();
/** Замечание 64: база сохранений не открылась — сохранения не хранятся в этом браузере (видно в разделе «Сохранения»). */
let savesBroken = false;
function showSavesBroken(): void {
  const el = document.getElementById('ln-saves-broken');
  if (el) el.hidden = !savesBroken;
  if (savesBroken) document.getElementById('ln-sec-saves')?.setAttribute('open', '');
}

async function start(): Promise<void> {
  if (started) return;
  started = true;
  ownDecor();
  boot(true);
  rawSaves = await idbStore('theocracy-saves').catch(() => { savesBroken = true; return memoryStore(); });
  showSavesBroken();
  saves = rawSaves;
  attachBlocks();
  void refreshSlots();
  try {
    if (GAME_FILES_MODE === 'server') {
      const files = await serverFiles({ base: BASE + 'game/' }).catch(() => null);
      dispatch({ type: 'opened', ready: true, files: files ? { ok: files.list().length, total: files.list().length, missing: 0, differs: 0 } : null });
      if (files) void refreshDecor(files);
    } else {
      const u = await prepareUser();
      user = u.opened.user ?? null; deps = u.deps;
      void u.persisted.then(p => { if (deps && p !== deps.persisted) { deps.persisted = p; void refreshStorage(); } }, () => undefined);
      deps.videos?.subscribe(() => refreshVideos());
      void deps.videos?.queue.refresh();
      const report = u.opened.kind === 'ready' ? await u.opened.user!.report() : u.opened.report;
      dispatch({ type: 'opened', ready: u.opened.kind === 'ready', files: summary(report) });
      userDecor(u.opened.kind === 'ready');
    }
  } catch (e) {
    dispatch({ type: 'storage-failed', detail: msg(e) });
  }
  demo();
  void refreshFiles();
  void refreshSlots();
}

/** `?demo=music-have` (дев-сервер): блок музыки — как после импорта всех дорожек (вид, не данные). */
function showDemoMusic(): void {
  const block = document.getElementById('music');
  if (!block) return;
  block.innerHTML = launcherMusicView(lang, 'user').html(true, '');
  document.getElementById('music-origin')!.textContent = L('music.tracks', { list: DEMO_MUSIC.tracks.map(x => x.track).join(', ') });
  document.getElementById('music-report')!.innerHTML = musicReportView(lang, DEMO_MUSIC);
  document.getElementById('music-note')?.setAttribute('hidden', '');
}

/** Только дев-сервер: `?demo=<состояние>` — показать состояние главного блока без настоящего импорта (снимки, разбор вида). */
function demo(): void {
  if (!import.meta.env.DEV) return;
  const d = new URLSearchParams(location.search).get('demo');
  if (!d) return;
  const total = st.files?.total || 583; // число: обязательных Prophecy (манифест сборки) — подставное, если файлов нет
  const table: Record<string, LauncherEvent[]> = {
    'checking': [],
    'need-files': [{ type: 'forgot', files: null }],
    'importing': [{ type: 'forgot', files: null }, { type: 'import-start' }, { type: 'import-progress', progress: { step: 'game', done: Math.round(total * 0.42), total, detail: `файлы игры: ${Math.round(total * 0.42)} из ${total} — data/realm/terkep.raw` } }],
    'importing-expand': [{ type: 'forgot', files: null }, { type: 'import-start' }, { type: 'import-progress', progress: { step: 'expand', detail: 'раскрываю: iso9660 → Wise (setup.exe)' } }],
    'error-not-game': [{ type: 'import-done', files: { ok: 0, total, missing: total, differs: 0 }, complete: false, found: false, quota: false, detail: 'В выбранном не нашлось файлов игры Theocracy.', videosCopying: false }],
    'error-incomplete': [{ type: 'import-done', files: { ok: total - 37, total, missing: 37, differs: 0 }, complete: false, found: true, quota: false, detail: '', videosCopying: false }],
    'error-quota': [{ type: 'import-done', files: null, complete: false, found: false, quota: true, detail: 'не хватает места в хранилище браузера', videosCopying: false }],
    'error-storage': [{ type: 'storage-failed', detail: 'IndexedDB недоступна' }],
  };
  const ev = table[d] ?? [];
  if (d === 'checking') { st = initialState(st.mode); renderMain(); return; }
  if (d.startsWith('error') || d.startsWith('importing') || d === 'need-files') st = { ...st, mode: 'user' };
  for (const e of ev) dispatch(e);
  document.documentElement.dataset.demo = d;
}

document.documentElement.dataset.files = GAME_FILES_MODE;
// крючок e2e (только чтение и запись слота — как свой .tsg): облако и хранилище сохранений лаунчера
(window as unknown as { __ln: unknown }).__ln = {
  cloud: () => cloud?.sync.status() ?? null,
  cloudIdle: () => cloud?.sync.idle(),
  putSlot: (i: number, bytes: Uint8Array) => saves.putMany([[slotPath(i), bytes]]).then(() => refreshSlots()),
};
void start();
