// Этап 67: облачные сохранения на странице игры (только браузер: DOM, localStorage, fetch, скрипт Google) — блок #cloud под кадром
// (HTML вне canvas; кадр игры и симуляцию не трогает), веб-режим и ?classic. Логика — platform/cloud/sync.ts, разметка —
// cloud-saves.ts (node-тесты); эту часть проходит Playwright (tests/e2e/cloud67-sync.spec.ts).
// Без входа — ни одного запроса к облаку и к Google: скрипт Google грузится только по нажатию «Войти через Google», и тем же
// нажатием открывается окно Google (замечание 72). Краткое состояние входа на виду — #account (замечание 73, launcher/account.ts).

import { cloudConfig } from '../platform/cloud/config.ts';
import { initGis, loadGis, openGisWindow, type GisId, type GisState } from '../platform/cloud/gis.ts';
import { webKv } from '../platform/cloud/kv.ts';
import { CloudSync, type CloudStatus } from '../platform/cloud/sync.ts';
import type { FileStore } from '../platform/store.ts';
import { backupPath, cloudPanelHtml, DELETE_CONFIRM, notifyingStore, storeSlots } from './cloud-saves.ts';
import { accountHtml } from './launcher/account.ts';

export interface CloudPage {
  /** Хранилище сохранений для AppSession: запись слота → отправка в облако. */
  saves: FileStore;
  sync: CloudSync;
  /** Подключить к сессии игры: скачанный слот → окно Load перечитывает подписи; первая сверка (открытие страницы). */
  attach(refreshSlots: () => void): void;
  /** Экран игры сменился (окно Load — сверка, не чаще loadSyncMinMs). */
  screen(name: string): void;
  /** Перерисовать блок (этап 102: лаунчер сменил язык — новый вид). */
  redraw(view?: CloudView): void;
}

/** Вид блока (этап 102: лаунчер — свои подписи ru/en и кнопки). По умолчанию — блок страницы игры (cloudPanelHtml, по-русски).
 *  Разметка обязана нести те же data-act кнопок (signin, sync, signout, delete, keep, take, backup) и data-slot. */
export interface CloudView {
  html(s: CloudStatus, gis: GisState): string;
  /** Строка входа на виду (#account). */
  account(s: CloudStatus, gis: GisState): string;
  /** Язык кнопки Google (запасной путь). */
  locale: string;
  /** Текст подтверждения удаления аккаунта. */
  confirm: string;
  /** Не снимать фокус с нажатой кнопки (на странице игры снимается: клавиши — игре). */
  keepFocus?: boolean;
}

export function bootCloud(raw: FileStore, el: HTMLElement, env: Record<string, string | undefined>, view0?: CloudView, account = document.getElementById('account')): CloudPage {
  let view: CloudView = view0 ?? { html: cloudPanelHtml, account: (s, g) => accountHtml('ru', s, g, 'p-saves'), locale: 'ru', confirm: DELETE_CONFIRM };
  const cfg = cloudConfig(env);
  let refresh = () => {};
  const gis: GisState = { loading: false, error: null, shown: false };
  let gisId: GisId | null = null;
  const gisBox = document.createElement('span');
  gisBox.id = 'cloud-gis'; gisBox.hidden = true; // виден, только если окно не открыть своим щелчком (gis.ts, no-button)
  const text = document.createElement('span');
  text.id = 'cloud-panel';
  el.replaceChildren(text);
  const line = document.createElement('span');
  line.id = 'account-line'; line.setAttribute('aria-live', 'polite');
  (account ?? el).append(line, gisBox);
  el.hidden = false;
  const shown = new Map<HTMLElement, string>();
  /** Вставить разметку; та же — не трогать (фокус, чтение вслух). Фокус клавиатуры: та же кнопка, а исчезла — первая кнопка блока. */
  const put = (box: HTMLElement, html: string) => {
    if (shown.get(box) === html) return;
    const f = view.keepFocus && document.activeElement instanceof HTMLElement && box.contains(document.activeElement) ? document.activeElement : null;
    shown.set(box, html);
    box.innerHTML = html;
    if (!f) return;
    const same = f.dataset.act && box.querySelector<HTMLElement>(`[data-act="${f.dataset.act}"]${f.dataset.slot ? `[data-slot="${f.dataset.slot}"]` : ''}`);
    (same || box.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  };
  const render = (s: CloudStatus) => {
    if (s.signedIn) { gis.shown = false; gis.blocked = false; gisBox.replaceChildren(); }
    gisBox.hidden = !gis.shown;
    put(text, view.html(s, gis));
    if (account) put(line, view.account(s, gis));
    for (const e of [el, account]) if (e) { e.dataset.signedIn = String(s.signedIn); e.dataset.busy = String(s.busy); }
  };
  const sync = new CloudSync({ config: cfg, fetch: (u, i) => fetch(u, i), kv: webKv(), slots: storeSlots(raw), onChange: render, onDownloaded: () => refresh() });
  const draw = () => render(sync.status());

  const signIn = async () => {
    // Отладочный вход — только дев-сервер vite (import.meta.env.DEV; в сборках сайта ветка вырезается — tests/pages-build.test.ts):
    // VITE_CLOUD_DEV_IDP — адрес подставного «Google» этапа 65 (server/scripts/dev-idp.ts); ID-токен — его /token?sub=…, без GIS.
    if (import.meta.env.DEV && import.meta.env.VITE_CLOUD_DEV_IDP) {
      const sub = window.prompt('Отладочный вход (дев-сервер, подставной Google): sub аккаунта', 'dev-user-1');
      if (!sub) return;
      try {
        const r = await fetch(`${import.meta.env.VITE_CLOUD_DEV_IDP}/token?sub=${encodeURIComponent(sub)}`);
        await sync.signIn(((await r.json()) as { credential: string }).credential);
      } catch (e) { gis.error = e instanceof Error ? e.message : String(e); draw(); }
      return;
    }
    if (gis.loading) return;
    gis.error = null; gis.blocked = false;
    if (!gisId) { // первый щелчок: скрипт Google; уже загружен — окно открывается сразу, в обработчике щелчка
      gis.loading = true; draw();
      try {
        gisId = await loadGis(cfg.gisUrl, cfg.requestTimeoutMs);
        initGis(gisId, cfg.clientId, cred => { void sync.signIn(cred); });
      } catch (e) { gis.error = e instanceof Error ? e.message : String(e); }
      gis.loading = false;
    }
    if (gisId) {
      const r = openGisWindow(gisId, gisBox, view.locale);
      gis.blocked = r === 'blocked'; gis.shown = r === 'no-button';
    }
    draw();
  };
  const download = async (n: number) => {
    const b = await raw.get(backupPath(n));
    if (!b) return;
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([b as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }));
    a.href = url; a.download = `save${String(n).padStart(2, '0')}-backup.tsg`; a.click(); // число: ширина «%02d»
    setTimeout(() => URL.revokeObjectURL(url), 1000); // число: мс — ссылка живёт, пока браузер забирает файл
  };
  const onClick = (e: Event) => {
    const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-act="details"]');
    if (link) { // подробности облака — в разделе «Сохранения» (на лаунчере он свёрнут)
      e.preventDefault();
      const to = document.querySelector<HTMLElement>(link.hash);
      if (to instanceof HTMLDetailsElement) { to.open = true; to.querySelector('summary')?.focus({ preventScroll: true }); }
      el.scrollIntoView({ block: 'center' });
      return;
    }
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (!view.keepFocus) b.blur(); // клавиши — игре, не кнопке
    const n = Number(b.dataset.slot);
    switch (b.dataset.act) {
      case 'signin': void signIn(); break;
      case 'sync': void sync.sync(); break;
      case 'signout': gisId?.disableAutoSelect?.(); void sync.signOut(); break;
      case 'delete': if (window.confirm(view.confirm)) void sync.deleteAccount(); break;
      case 'keep': void sync.keepMine(n); break;
      case 'take': void sync.takeCloud(n); break;
      case 'backup': void download(n); break;
    }
  };
  for (const e of [text, line]) e.addEventListener('click', onClick);
  window.addEventListener('online', () => { void sync.online(); });
  draw();

  let lastLoadSync = -Infinity, lastScreen = '';
  return {
    saves: notifyingStore(raw, n => { void sync.slotSaved(n); }),
    sync,
    attach(r) { refresh = r; void sync.start(); },
    redraw(v) { if (v) view = v; draw(); },
    screen(name) {
      if (name === lastScreen) return;
      lastScreen = name;
      if (name === 'load' && performance.now() - lastLoadSync >= cfg.loadSyncMinMs) { lastLoadSync = performance.now(); void sync.sync(); }
    },
  };
}
