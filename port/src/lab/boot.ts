// Загрузка страницы: «дай файлы игры» по настройке сборки VITE_GAME_FILES (server | user; см. platform/open.ts).
// Режим user без файлов — экран «принеси свои файлы»: образ диска (.iso, .mdf + .mds, .bin + .cue), папка, zip, setup.exe —
// одним действием (platform/import-any.ts: цепочка источников → файлы игры → музыка из того же образа → реестр наборов);
// отчёт о сверке (мягкой: «другая версия» не мешает, нет обязательного — не стартует), строка места в хранилище и наборов,
// «продолжить», «забыть файлы». Простая HTML-разметка, не интерфейс игры.
// Этап 61: ролики — тем же импортом (movie/*.mpg из образа/папки/zip), копируются и перекодируются фоном
// (platform/video/library-core.ts); строка хода «ролики: i из 10 — имя, n %» (#video-line), итог — в строке наборов,
// «забыть ролики» (#forget-video). Библиотека роликов страницы — pageVideos() (её же берёт проигрыватель).
// Точка входа для страниц: `bootGameFiles(контейнер) → GameFiles`.

import type { GameFiles } from '../platform/files.ts';
import { gameFilesMode, openGameFiles, type GameFilesMode, type OpenedGameFiles, type UserFiles } from '../platform/open.ts';
import { canPickDirectory, sourceEntriesFromDirectoryPicker, sourceEntriesFromDrop } from '../platform/pick.ts';
import { idbStore } from '../platform/idb.ts';
import { idbMusicStore } from '../platform/music-idb.ts';
import type { FileStore } from '../platform/store.ts';
import { localCopyLine, type LocalCopy } from '../platform/cache.ts';
import { pageLocalCopy } from '../platform/cache-idb.ts';
import { GAME_MANIFEST_FILE, type UploadReport } from '../platform/upload.ts';
import { sourceEntriesFromFiles, type SourceEntry } from '../platform/source.ts';
import { importAny, type ImportAnyResult } from '../platform/import-any.ts';
import { openMusic, type UserMusic } from '../platform/music-open.ts';
import { browserStorage, formatBytes, storageLine, type StorageProbe } from '../platform/quota.ts';
import { backfillGame, backfillMusic, GAME_SET_ID, setsLine, VIDEO_SET_ID, type SetRegistry } from '../platform/sets.ts';
import { pageSets } from '../platform/sets-idb.ts';
import { pageVideoLibrary } from '../platform/video/open.ts';
import type { VideoLibraryHandle } from '../platform/video/library-core.ts';
import { videoProgressLine, type VideoProgress } from '../platform/video/queue.ts';
import { videoCopyLine } from '../platform/video/import.ts';
import { count } from '../platform/count.ts';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
export const GAME_FILES_MODE: GameFilesMode = gameFilesMode(env.VITE_GAME_FILES);
const BASE = env.BASE_URL ?? '/';
const PERSIST_WAIT_MS = 1500; // число: мс — сколько экран ждёт ответа на «постоянное хранилище» (не баланс)

/**
 * Библиотека роликов страницы (этап 61; одна на страницу — экран импорта и проигрыватель видят одну очередь). Сборка
 * «принеси свои» — ролики из импорта; «файлы с сервера» — недостающие тянутся с дев-сервера (`<BASE>video/`), но под
 * автоматизацией (Playwright, navigator.webdriver) — только с `?videos` в адресе: иначе каждый e2e-прогон на дев-сервере
 * перекодировал бы все ролики фоном. IndexedDB недоступна — null.
 */
export function pageVideos(): Promise<VideoLibraryHandle | null> {
  const w = globalThis as { navigator?: { webdriver?: boolean }; location?: { search: string } };
  const auto = !!w.navigator?.webdriver && !new URLSearchParams(w.location?.search ?? '').has('videos');
  const p = pageVideoLibrary(GAME_FILES_MODE === 'server' && !auto ? { serverBase: BASE + 'video/' } : {});
  // для e2e и отладки: библиотека страницы (get, progress, settled) — window.__theoVideos
  void p.then(lib => { (globalThis as { __theoVideos?: VideoLibraryHandle | null }).__theoVideos = lib; });
  return p;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const LIST_MAX = 40; // число: строк списка на странице лаборатории
const list = (xs: string[]) => xs.length === 0 ? '' :
  `<ul>${xs.slice(0, LIST_MAX).map(x => `<li>${esc(x)}</li>`).join('')}${xs.length > LIST_MAX ? `<li>… and ${xs.length - LIST_MAX} more</li>` : ''}</ul>`;

export function reportHtml(r: UploadReport): string {
  const rq = r.required, ot = r.other;
  const last = r.uploaded ? `<p>last import: ${r.matched} of ${count(r.uploaded, 'file')} ${r.matched === 1 ? 'was a game file' : 'were game files'}` +
    `${r.caseFixed ? ` (letter case fixed in ${count(r.caseFixed, 'name')})` : ''}, ignored: ${r.ignored}; ` +
    `game folder: ${r.root === null ? '<b>not found</b>' : `“${esc(r.root || '.')}”`}` +
    `${r.origin && r.origin !== 'files' ? `; source: <span id="report-origin">${esc(r.origin)}</span>` : ''}</p>` : '';
  const any = rq.ok + rq.mismatched.length + ot.ok + ot.mismatched.length > 0;
  return `${last}
<p id="report-required" class="${r.complete ? 'ok' : 'err'}">required for Prophecy: ${rq.ok} of ${rq.total} match` +
    `${rq.missing.length ? `, ${rq.missing.length} missing` : ''}${rq.mismatched.length ? `, ${rq.mismatched.length} different` : ''}</p>
${!r.complete && any ? `<p id="report-blocked" class="err">The game will not start: required files missing: ${rq.missing.length} (listed below).</p>` : ''}
${r.differs.length ? `<p id="report-version" class="warn">Different version: files that differ from the reference copy (sha256): ${r.differs.length}. The game will start, but it may behave differently from the original.</p>` : ''}
${rq.missing.length ? `<details id="missing-required"><summary>missing (${rq.missing.length})</summary>${list(rq.missing)}</details>` : ''}
${rq.mismatched.length ? `<details id="mismatched-required" open><summary>different from the file list (${rq.mismatched.length})</summary>${list(rq.mismatched)}</details>` : ''}
<p id="report-other">other files in data/: ${ot.ok} of ${ot.total} match` +
    `${ot.mismatched.length ? `, ${ot.mismatched.length} different` : ''}</p>
${r.errors.length ? `<details id="report-errors" open><summary class="err">read errors (${r.errors.length})</summary>${list(r.errors)}</details>` : ''}`;
}

/** Что нужно странице в режиме user кроме файлов: музыка, реестр наборов, место. */
export interface UserDeps {
  music: UserMusic | null;
  sets: SetRegistry | null;
  storage: StorageProbe;
  /** Результат запроса постоянного хранилища (persist). */
  persisted: boolean | null;
  /** Страница игры: музыка импортирована — обновить проигрыватель и блок «Музыка». */
  onMusic?: () => void;
  /** Этап 61: библиотека роликов (null — нет IndexedDB). */
  videos: VideoLibraryHandle | null;
}

/** Строки «хранилище: …» и «наборы: …» (#storage-line, #sets-line). */
async function storageLines(el: HTMLElement, d: UserDeps): Promise<void> {
  videoLine(el, d);
  const st = el.querySelector<HTMLElement>('#storage-line'), sl = el.querySelector<HTMLElement>('#sets-line');
  const est = await d.storage.estimate();
  if (st) {
    st.textContent = storageLine(est, d.persisted);
    if (est) { st.dataset.usage = String(est.usage); st.dataset.quota = String(est.quota); }
    st.dataset.persisted = String(d.persisted);
  }
  if (sl && d.sets) {
    const rs = await d.sets.list();
    sl.textContent = setsLine(rs, formatBytes);
    sl.dataset.sets = rs.map(r => r.kind).join(',');
    const fv = el.querySelector<HTMLElement>('#forget-video');
    if (fv) fv.hidden = !rs.some(r => r.id === VIDEO_SET_ID);
  }
}

/** Этап 61: ролики старта — первые в порядке показа манифеста (ubi_logo, logo, intro; app/video-cues.ts START_VIDEOS):
 *  очередь кодирует их первыми; страница ставит их в очередь показа, только если они готовы к её открытию. */
const START_CLIPS = 3; // число: ubi_logo, logo, intro (research.md §1.2: cApplication::Start)

/** Этап 61: строка хода роликов (#video-line) по библиотеке; её нет — null. */
function videoLine(el: HTMLElement, d: UserDeps): VideoProgress | null {
  if (!d.videos) return null;
  const p = d.videos.progress(), line = el.querySelector<HTMLElement>('#video-line');
  if (line) {
    line.textContent = videoProgressLine(p);
    line.dataset.ready = String(p.ready); line.dataset.total = String(p.total); line.dataset.pending = String(p.pending);
    line.dataset.errors = String(p.errors); line.dataset.encoder = p.encoder;
  }
  const hint = el.querySelector<HTMLElement>('#video-hint'); // экран импорта: заставки старта ещё не готовы
  if (hint) hint.hidden = !(p.encoder === 'yes' && (!!p.copying || p.pending > 0) && p.ready + p.errors < Math.min(START_CLIPS, p.total || START_CLIPS));
  return p;
}

/** Этап 61: строка хода роликов (#video-line) и «забыть ролики» (#forget-video); набор обновляется, когда ролик готов. */
function watchVideos(el: HTMLElement, d: UserDeps): void {
  const v = d.videos;
  if (!v) return;
  let settled = -1;
  const show = () => {
    const p = videoLine(el, d);
    if (!p) return;
    const n = p.ready + p.errors + p.total * 1000; // число: ключ «что-то завершилось или добавилось»
    if (n !== settled) { settled = n; void storageLines(el, d); }
  };
  v.subscribe(show);
  void v.queue.refresh();
  el.addEventListener('click', async e => {
    const b = (e.target as HTMLElement).closest?.('#forget-video') as HTMLButtonElement | null;
    if (!b || b.disabled) return;
    b.disabled = true;
    try { if (d.sets) await d.sets.remove(VIDEO_SET_ID); else await v.forget(); } catch { /* стереть не вышло — строка покажет, что осталось */ }
    b.disabled = false;
    await v.queue.refresh();
    void storageLines(el, d);
  });
}

/** Экран «принеси свои файлы»: решается, когда пользователь нажал «продолжить». */
function uploader(el: HTMLElement, user: UserFiles, first: UploadReport, d: UserDeps, allowPartial: boolean): Promise<GameFiles> {
  return new Promise((resolve, reject) => {
    el.innerHTML = `<div id="uploader">
<h2>Add your game files</h2>
<p>You need your own copy of Theocracy, in any of these forms:</p>
<ul id="upload-sources"><li><b>a disc image</b> — <code>.iso</code>, <code>.mdf</code> + <code>.mds</code> or <code>.bin</code> + <code>.cue</code>
(<code>setup.exe</code> is unpacked for you, and the music comes from the audio tracks);</li><li>the installed game folder (with <code>data/</code> inside);</li><li>a zip of that folder;</li><li><code>setup.exe</code> from the disc.</li></ul>
<p>Your files are checked against sha256 checksums and stored in this browser only (IndexedDB). Nothing is uploaded.</p>
<p><label>Disc image or files: <input type="file" id="pick-any" multiple></label>
 <label>Game folder: <input type="file" id="pick-dir" webkitdirectory multiple></label>
 <label>Zip: <input type="file" id="pick-zip" accept=".zip,application/zip"></label>
 ${canPickDirectory() ? '<button id="pick-fsa">Choose folder…</button>' : ''}</p>
<div id="drop" class="drop">or drop a disc image (both the .mdf and .mds files), the game folder or a zip here</div>
<p id="progress"></p>
<p id="import-music"></p>
<p id="import-video"></p>
<div id="report"></div>
<p><button id="continue" disabled>Continue</button>${allowPartial ? ' <button id="continue-anyway" hidden>Continue with an incomplete set</button>' : ''}
 <button id="forget">Delete game files</button></p>
<p id="video-line"></p>
<p id="video-hint" hidden>The opening movies (ubi_logo, logo, intro) are converted first. They play if you press “Continue” after
 they are ready; otherwise you will see them the next time you open this page. The game does not wait for movies.</p>
<p id="storage-line"></p><p id="sets-line"></p><p><button id="forget-video" hidden>Delete movies</button></p></div>`;
    const $ = <T extends HTMLElement>(id: string) => el.querySelector<T>('#' + id)!;
    const show = (r: UploadReport) => {
      $('report').innerHTML = reportHtml(r);
      const any = r.required.ok + r.required.mismatched.length + r.other.ok + r.other.mismatched.length > 0;
      $<HTMLButtonElement>('continue').disabled = !r.complete;
      const anyway = el.querySelector<HTMLElement>('#continue-anyway');
      if (anyway) anyway.hidden = r.complete || !any;
    };
    show(first);
    void storageLines(el, d);
    let busy = false;
    let last: UploadReport = first;
    // на время импорта — ни «забыть» (мета со статусами файлов, которых нет), ни «продолжить» (старая мета, пока идёт
    // запись), ни новый выбор
    const controls = () => [...el.querySelectorAll<HTMLInputElement | HTMLButtonElement>('#uploader input, #uploader button')];
    const lock = (on: boolean) => {
      for (const c of controls()) c.disabled = on;
      $('drop').classList.toggle('busy', on);
      if (!on) show(last);
    };
    const take = async (get: () => Promise<SourceEntry[]> | SourceEntry[]) => {
      if (busy) return;
      busy = true;
      lock(true);
      const prog = $('progress');
      try {
        prog.textContent = 'reading…';
        $('import-music').textContent = '';
        $('import-video').textContent = '';
        const entries = await get();
        const t0 = performance.now();
        const res: ImportAnyResult = await importAny(entries, {
          manifest: user.manifest, store: user.store, music: d.music, sets: d.sets ?? undefined, storage: d.storage, videos: d.videos,
          onProgress: p => { prog.textContent = p.stage === 'expand' ? `unpacking: ${p.message}` : p.message; },
        });
        prog.dataset.ms = String(Math.round(performance.now() - t0));
        const g = res.game;
        if (res.gameError) prog.innerHTML = `<span class="err">${esc(res.gameError)}</span>`;
        else if (g) prog.textContent = `done: ${g.matched} of ${count(g.uploaded, 'file')} checked${res.expand.chain.length ? ` (${res.expand.origin})` : ''}`;
        if (res.musicNote) $('import-music').textContent = res.musicNote;
        const iv = $('import-video');
        iv.textContent = res.videoNote;
        // ролики копируются фоном — итог копирования, когда будет (экран мог смениться — тогда элемент уже не на странице)
        void res.videos?.then(rep => { iv.textContent = videoCopyLine(rep, res.videoSources); iv.dataset.done = '1'; void storageLines(el, d); });
        if (res.music) d.onMusic?.();
        last = g ?? await user.report();
      } catch (e) {
        prog.innerHTML = `<span class="err">${esc(e instanceof Error ? e.message : String(e))}</span>`;
        last = await user.report().catch(() => last);
      } finally {
        busy = false;
        lock(false);
        void storageLines(el, d);
      }
    };
    for (const id of ['pick-any', 'pick-dir', 'pick-zip']) $<HTMLInputElement>(id).addEventListener('change', ev => {
      const input = ev.target as HTMLInputElement;
      const files = Array.from(input.files ?? []);
      input.value = ''; // тот же выбор ещё раз (после ошибки) снова даст change
      void take(() => sourceEntriesFromFiles(files));
    });
    el.querySelector('#pick-fsa')?.addEventListener('click', () => void take(sourceEntriesFromDirectoryPicker));
    const drop = $('drop');
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => {
      e.preventDefault();
      if (busy) return;
      drop.classList.remove('over');
      if (e.dataTransfer) { const dt = e.dataTransfer; void take(() => sourceEntriesFromDrop(dt)); }
    });
    const go = (force: boolean) => busy ? undefined : user.open(force).then(f => { el.innerHTML = ''; resolve(f); }, reject);
    $('continue').addEventListener('click', () => void go(false));
    el.querySelector('#continue-anyway')?.addEventListener('click', () => void go(true));
    $('forget').addEventListener('click', async () => {
      if (busy) return;
      await forgetGame(user, d.sets);
      show(last = await user.report());
      $('progress').textContent = 'game files deleted';
      void storageLines(el, d);
    });
  });
}

/** «Забыть файлы игры» — через реестр наборов (файлы и запись), без реестра — само хранилище. */
export async function forgetGame(user: UserFiles, sets: SetRegistry | null): Promise<void> {
  if (sets) await sets.remove(GAME_SET_ID); else await user.forget();
}

/** Строка «откуда файлы» над страницей; в режиме user — кнопка «забыть файлы» (перезагружает страницу), строки места и
 *  наборов; в режиме server — строка «локальная копия: N МБ» и кнопка «сбросить» (этап 56; стирает копию, игра идёт дальше —
 *  файлы снова с сервера). */
function filesBar(el: HTMLElement, files: GameFiles, user?: UserFiles, local?: LocalCopy | null, d?: UserDeps): void {
  el.innerHTML = `<p id="files-bar">game files: ${esc(files.origin)}, ${count(files.list().length, 'file')}` +
    `${user ? ' <button id="forget">Delete game files</button>' : ''}` +
    `${local ? ' · <span id="cache-line"></span> <button type="button" id="cache-reset">Reset</button>' : ''}</p>` +
    `${d ? '<p id="video-line"></p><p id="storage-line"></p><p id="sets-line"></p><p><button id="forget-video" hidden>Delete movies</button></p>' : ''}`;
  el.querySelector('#forget')?.addEventListener('click', async () => { await forgetGame(user!, d?.sets ?? null); location.reload(); });
  if (d) void storageLines(el, d);
  if (!local) return;
  const line = el.querySelector<HTMLElement>('#cache-line')!, btn = el.querySelector<HTMLButtonElement>('#cache-reset')!;
  const show = () => {
    const s = local.stats();
    line.textContent = localCopyLine(s);
    line.dataset.bytes = String(s.bytes); line.dataset.files = String(s.files);
    line.dataset.gameFiles = String(s.files - s.tracks); line.dataset.tracks = String(s.tracks);
  };
  local.subscribe(show);
  show();
  btn.addEventListener('click', async () => { btn.blur(); btn.disabled = true; await local.reset(); btn.disabled = false; show(); });
}

export interface BootOptions {
  mode?: GameFilesMode;
  store?: FileStore;
  /** этап 56: локальная копия; null — без неё */
  cache?: LocalCopy | null;
  /** этап 59: кнопка «Continue with an incomplete set» и согласие на него (лаборатория); страница игры — нет. */
  allowPartial?: boolean;
  /** этап 59: музыка импортирована вместе с файлами игры — страница игры обновляет проигрыватель. */
  onMusic?: () => void;
}

/** Музыка режима user для импорта тем же действием (манифеста музыки нет — null). */
async function userMusicOf(): Promise<UserMusic | null> {
  try {
    const o = await openMusic({ mode: 'user', manifestUrl: BASE + 'music-manifest.json', store: await idbMusicStore() });
    return o.user ?? null;
  } catch { return null; }
}

/** Этап 102: режим user без DOM — источник файлов (готово / нужен импорт) и всё, что нужно импорту и строкам страницы
 *  (музыка, реестр наборов, место, ролики). Его берут экран загрузки ниже (bootGameFiles) и лаунчер (app/launcher). */
export interface UserBoot {
  opened: OpenedGameFiles;
  deps: UserDeps;
  /** Ответ на «постоянное хранилище» (может прийти позже deps.persisted). */
  persisted: Promise<boolean | null>;
}

export async function prepareUser(opts: BootOptions = {}): Promise<UserBoot> {
  const mode = 'user';
  const store = opts.store ?? await idbStore();
  const storage = browserStorage();
  // этап 59: постоянное хранилище — просим сразу, результат — в строке места
  const persistedP = storage.persisted().then(p => p ? true : storage.persist());
  // этап 61: Firefox на persist() спрашивает пользователя (и под Playwright не отвечает вовсе) — экран не ждёт ответа дольше
  // PERSIST_WAIT_MS: строка места сначала «не постоянное», ответ придёт — строка обновится
  const persistedSoon = Promise.race([persistedP, new Promise<boolean>(r => setTimeout(() => r(false), PERSIST_WAIT_MS))]);
  const [o, music, sets, persisted, videos] = await Promise.all([
    openGameFiles({ mode, manifestUrl: BASE + GAME_MANIFEST_FILE, store, allowPartial: opts.allowPartial }),
    userMusicOf(), opts.store ? Promise.resolve(null) : pageSets(), persistedSoon, opts.store ? Promise.resolve(null) : pageVideos(),
  ]);
  const deps: UserDeps = { music, sets, storage, persisted, onMusic: opts.onMusic, videos };
  // хранилища до этапа 59 — записи реестра достраиваются
  if (sets) {
    if (o.user) await backfillGame(sets, o.user.manifest, o.user.store).catch(() => null);
    if (music) await backfillMusic(sets, music.manifest, music.store).catch(() => null);
  }
  return { opened: o, deps, persisted: persistedP };
}

/** Получить файлы игры по настройке сборки; в режиме user при необходимости — через экран загрузки в `el`. */
export async function bootGameFiles(el: HTMLElement, opts: BootOptions = {}): Promise<GameFiles> {
  const mode = opts.mode ?? GAME_FILES_MODE;
  if (mode === 'server') {
    // этап 56: локальная копия (IndexedDB) — повторный старт берёт файлы из неё; недоступна — всё с сервера, как раньше
    const local = opts.cache === undefined ? await pageLocalCopy() : opts.cache;
    const o = await openGameFiles({ mode, base: BASE + 'game/', cache: local ?? undefined });
    if (o.kind !== 'ready') throw new Error('unreachable');
    filesBar(el, o.files, undefined, local);
    return o.files;
  }
  const { opened: o, deps: d, persisted: persistedP } = await prepareUser({ ...opts, mode });
  void persistedP.then(p => { if (p !== d.persisted) { d.persisted = p; void storageLines(el, d); } }, () => undefined);
  watchVideos(el, d);
  const files = o.kind === 'ready' ? o.files : await uploader(el, o.user, o.report, d, !!opts.allowPartial);
  filesBar(el, files, o.user, undefined, d);
  return files;
}
