// Загрузка страницы: «дай файлы игры» по настройке сборки VITE_GAME_FILES (server | user; см. platform/open.ts).
// Режим user без файлов — экран «принеси свои файлы» (папка / zip / перетаскивание / File System Access),
// отчёт о сверке, «продолжить», «забыть файлы». Простая HTML-разметка, не интерфейс игры.
// Точка входа для страниц: `bootGameFiles(контейнер) → GameFiles`.

import type { GameFiles } from '../platform/files.ts';
import { GAME_MANIFEST_FILE, gameFilesMode, openGameFiles, type GameFilesMode, type UserFiles } from '../platform/open.ts';
import { canPickDirectory, entriesFromDirectoryPicker, entriesFromDrop } from '../platform/pick.ts';
import { idbStore } from '../platform/idb.ts';
import type { FileStore } from '../platform/store.ts';
import { localCopyLine, type LocalCopy } from '../platform/cache.ts';
import { pageLocalCopy } from '../platform/cache-idb.ts';
import { entriesFromFiles, type UploadEntry, type UploadReport } from '../platform/upload.ts';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
export const GAME_FILES_MODE: GameFilesMode = gameFilesMode(env.VITE_GAME_FILES);
const BASE = env.BASE_URL ?? '/';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const LIST_MAX = 40; // число: строк списка на странице лаборатории
const list = (xs: string[]) => xs.length === 0 ? '' :
  `<ul>${xs.slice(0, LIST_MAX).map(x => `<li>${esc(x)}</li>`).join('')}${xs.length > LIST_MAX ? `<li>… и ещё ${xs.length - LIST_MAX}</li>` : ''}</ul>`;

export function reportHtml(r: UploadReport): string {
  const rq = r.required, ot = r.other;
  const last = r.uploaded ? `<p>последняя загрузка: файлов ${r.uploaded}, из них файлов игры ${r.matched}` +
    `${r.caseFixed ? ` (регистр имён исправлен у ${r.caseFixed})` : ''}, лишних ${r.ignored}; ` +
    `корень игры: ${r.root === null ? '<b>не найден</b>' : `«${esc(r.root || '.')}»`}</p>` : '';
  return `${last}
<p id="report-required" class="${r.complete ? 'ok' : 'err'}">обязательные для Prophecy: ${rq.ok} из ${rq.total} совпали` +
    `${rq.missing.length ? `, не хватает ${rq.missing.length}` : ''}${rq.mismatched.length ? `, отличаются ${rq.mismatched.length}` : ''}</p>
${rq.missing.length ? `<details id="missing-required"><summary>не хватает (${rq.missing.length})</summary>${list(rq.missing)}</details>` : ''}
${rq.mismatched.length ? `<details id="mismatched-required" open><summary>отличаются от манифеста (${rq.mismatched.length})</summary>${list(rq.mismatched)}</details>` : ''}
<p id="report-other">остальные файлы data/: ${ot.ok} из ${ot.total} совпали` +
    `${ot.mismatched.length ? `, отличаются ${ot.mismatched.length}` : ''}</p>
${r.errors.length ? `<details id="report-errors" open><summary class="err">ошибки чтения (${r.errors.length})</summary>${list(r.errors)}</details>` : ''}`;
}

/** Экран «принеси свои файлы»: решается, когда пользователь нажал «продолжить». */
function uploader(el: HTMLElement, user: UserFiles, first: UploadReport): Promise<GameFiles> {
  return new Promise((resolve, reject) => {
    el.innerHTML = `<div id="uploader">
<h2>Принесите свои файлы игры</h2>
<p>Нужна своя копия Theocracy — подойдёт:</p>
<ul id="upload-sources"><li>папка установленной игры (в ней <code>data/</code>);</li><li>zip-архив с ней.</li></ul>
<p>Файлы сверяются с манифестом (sha256) и хранятся только в этом браузере (IndexedDB); на сервер ничего не уходит.</p>
<p><label>папка игры: <input type="file" id="pick-dir" webkitdirectory multiple></label>
 <label>zip: <input type="file" id="pick-zip" accept=".zip,application/zip"></label>
 ${canPickDirectory() ? '<button id="pick-fsa">выбрать папку…</button>' : ''}</p>
<div id="drop" class="drop">или перетащите сюда папку игры или zip</div>
<p id="progress"></p>
<div id="report"></div>
<p><button id="continue" disabled>продолжить</button> <button id="continue-anyway" hidden>продолжить с неполным набором</button>
 <button id="forget">забыть файлы</button></p></div>`;
    const $ = <T extends HTMLElement>(id: string) => el.querySelector<T>('#' + id)!;
    const show = (r: UploadReport) => {
      $('report').innerHTML = reportHtml(r);
      const any = r.required.ok + r.required.mismatched.length + r.other.ok + r.other.mismatched.length > 0;
      $<HTMLButtonElement>('continue').disabled = !r.complete;
      $('continue-anyway').hidden = r.complete || !any;
    };
    show(first);
    let busy = false;
    const take = async (get: () => Promise<UploadEntry[]>) => {
      if (busy) return;
      busy = true;
      try {
        $('progress').textContent = 'читаю…';
        const entries = await get();
        const r = await user.add(entries, p => { $('progress').textContent = p.path ? `сверяю ${p.done}/${p.total}: ${p.path}` : `сверено ${p.done}`; });
        $('progress').textContent = `готово: сверено ${r.matched} из ${r.uploaded}`;
        show(r);
      } catch (e) {
        $('progress').innerHTML = `<span class="err">${esc(e instanceof Error ? e.message : String(e))}</span>`;
      } finally { busy = false; }
    };
    const fromInput = (id: string) => $<HTMLInputElement>(id).addEventListener('change', ev => {
      const files = Array.from((ev.target as HTMLInputElement).files ?? []);
      void take(() => entriesFromFiles(files));
    });
    fromInput('pick-dir');
    fromInput('pick-zip');
    el.querySelector('#pick-fsa')?.addEventListener('click', () => void take(entriesFromDirectoryPicker));
    const drop = $('drop');
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => {
      e.preventDefault();
      drop.classList.remove('over');
      if (e.dataTransfer) { const dt = e.dataTransfer; void take(() => entriesFromDrop(dt)); }
    });
    const go = (force: boolean) => user.open(force).then(f => { el.innerHTML = ''; resolve(f); }, reject);
    $('continue').addEventListener('click', () => void go(false));
    $('continue-anyway').addEventListener('click', () => void go(true));
    $('forget').addEventListener('click', async () => { await user.forget(); show(await user.report()); $('progress').textContent = 'файлы забыты'; });
  });
}

/** Строка «откуда файлы» над страницей; в режиме user — кнопка «забыть файлы» (перезагружает страницу); в режиме server —
 *  строка «локальная копия: N МБ» и кнопка «сбросить» (этап 56; стирает копию, игра идёт дальше — файлы снова с сервера). */
function filesBar(el: HTMLElement, files: GameFiles, user?: UserFiles, local?: LocalCopy | null): void {
  el.innerHTML = `<p id="files-bar">файлы игры: ${esc(files.origin)}, ${files.list().length} шт.` +
    `${user ? ' <button id="forget">забыть файлы</button>' : ''}` +
    `${local ? ' · <span id="cache-line"></span> <button type="button" id="cache-reset">сбросить</button>' : ''}</p>`;
  el.querySelector('#forget')?.addEventListener('click', async () => { await user!.forget(); location.reload(); });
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

export interface BootOptions { mode?: GameFilesMode; store?: FileStore; /** этап 56: локальная копия; null — без неё */ cache?: LocalCopy | null }

/** Получить файлы игры по настройке сборки; в режиме user при необходимости — через экран загрузки в `el`. */
export async function bootGameFiles(el: HTMLElement, opts: BootOptions = {}): Promise<GameFiles> {
  const mode = opts.mode ?? GAME_FILES_MODE;
  if (mode === 'server') {
    // этап 56: локальная копия (IndexedDB) — повторный старт берёт файлы из неё; недоступна — всё с сервера, как раньше
    const local = opts.cache === undefined ? await pageLocalCopy() : opts.cache;
    const o = await openGameFiles({ mode, base: BASE + 'game/', cache: local ?? undefined });
    if (o.kind !== 'ready') throw new Error('недостижимо');
    filesBar(el, o.files, undefined, local);
    return o.files;
  }
  const store = opts.store ?? await idbStore();
  void navigator.storage?.persist?.().catch(() => false);
  const o = await openGameFiles({ mode, manifestUrl: BASE + GAME_MANIFEST_FILE, store });
  const files = o.kind === 'ready' ? o.files : await uploader(el, o.user, o.report);
  filesBar(el, files, o.user);
  return files;
}
