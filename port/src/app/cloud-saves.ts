// Этап 67: связка облака (src/platform/cloud/, не знает игры) с сохранениями порта и оболочка на странице игры — чистая часть
// (node-тесты): слоты хранилища сохранений → LocalSlots (номер, байты, метка — имя позиции slotTitle), обёртка хранилища,
// сообщающая о сохранении в слот (запись — как была, потом облаку), разметка блока «Облачные сохранения». Связь с DOM и
// загрузка Google Identity Services — cloud-page.ts (только браузер).

import type { FileStore } from '../platform/store.ts';
import type { CloudStatus, LocalSlots, SlotIssue } from '../platform/cloud/sync.ts';
import type { GisState } from '../platform/cloud/gis.ts';
import { formatBytes } from '../platform/quota.ts';
import { SAVE_SLOTS, slotTitle } from '../view/index.ts';
import { googleButton } from './google-button.ts';
import { slotPath } from './session.ts';

/** Резерв слота (локальная копия, заменённая версией из облака по выбору игрока) — в том же хранилище, рядом со слотами. */
export const backupPath = (n: number): string => `cloud-backup/save${String(n).padStart(2, '0')}.tsg`; // число: ширина «%02d», как slotPath

/** Номер слота по пути хранилища (save/saveNN.tsg) или null. */
export function slotOfPath(p: string): number | null {
  for (let i = 0; i < SAVE_SLOTS; i++) if (slotPath(i) === p) return i;
  return null;
}

/** Слоты сохранений порта для синхронизации: запись идёт мимо обёртки (скачанное из облака не отправляется обратно) и только
 *  «если слот всё ещё тот» (putIf — одна транзакция: свежее сохранение игрока не затирается, этап 74). */
export function storeSlots(store: FileStore): LocalSlots {
  return {
    count: SAVE_SLOTS,
    read: n => store.get(slotPath(n)),
    replace: (n, expected, b) => store.putIf(slotPath(n), expected, b),
    label: b => slotTitle(b) || null,
    writeBackup: (n, b) => store.putMany([[backupPath(n), b]]),
  };
}

/** Хранилище сохранений, которое после записи слота (сохранение в игре, свой .tsg в слот) сообщает номер слота. */
export function notifyingStore(store: FileStore, saved: (slot: number) => void): FileStore {
  return {
    ...store,
    kind: store.kind,
    get: p => store.get(p),
    async putMany(fs) {
      await store.putMany(fs);
      for (const [p] of fs) { const n = slotOfPath(p); if (n !== null) saved(n); }
    },
  };
}

const esc = (s: string): string => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const two = (n: number) => String(n).padStart(2, '0'); // число: две цифры

/** Время для игрока: «2026-12-17 13:05» (местное). */
export function shortTime(iso: string | null): string {
  if (!iso) return 'unknown';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'unknown';
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

const btn = (act: string, text: string, slot?: number) => `<button type="button" data-act="${act}"${slot === undefined ? '' : ` data-slot="${slot}"`}>${text}</button>`;
// размер — несжатый (как файл .tsg): у конфликта версия облака скачана и распакована для сравнения (sync.ts)
const version = (v: { label: string | null; size: number }, when: string | null) =>
  `“${esc(v.label ?? 'untitled')}”, ${formatBytes(v.size)}, ${shortTime(when)}`;

function issueHtml(i: SlotIssue): string {
  const n = i.slot + 1, here = i.local ? version(i.local, i.local.savedAt) : 'none';
  if (i.kind === 'conflict') {
    return `<li data-slot="${i.slot}" class="cloud-conflict">Slot ${n}: <b>conflict</b> — this save was changed both here and on another device. ` +
      `This device: ${here}; cloud: ${i.cloud ? version(i.cloud, i.cloud.updatedAt) : 'none'}. ` +
      `${btn('keep', 'Keep mine', i.slot)} ${btn('take', 'Use the cloud version', i.slot)} (the replaced copy is kept as a backup)</li>`;
  }
  if (i.kind === 'deleted') {
    return `<li data-slot="${i.slot}" class="cloud-deleted">Slot ${n}: <b>deleted from the cloud</b> on another device, but still here: ${here}. ` +
      `${btn('keep', 'Upload again', i.slot)}</li>`;
  }
  if (i.kind === 'broken') {
    return `<li data-slot="${i.slot}" class="cloud-broken">Slot ${n}: <b>the cloud copy is damaged</b> (it cannot be unpacked); this device: ${here}. ` +
      `${btn('keep', 'Replace with mine', i.slot)}</li>`;
  }
  return `<li data-slot="${i.slot}" class="cloud-big">Slot ${n}: too large for the cloud even when compressed — stored on this device only (${here}).</li>`;
}

/** Разметка блока «Облачные сохранения» по состоянию синхронизации; gis — что с кнопкой Google (идёт загрузка, ошибка). */
export function cloudPanelHtml(s: CloudStatus, gis: GisState): string {
  const head = '<b>Cloud saves</b>';
  if (!s.signedIn) {
    const why = s.needLogin ? `<span class="err" id="cloud-error">${esc(s.error ?? 'please sign in again')}</span> ` : s.error ? `<span class="err" id="cloud-error">${esc(s.error)}</span> ` : '';
    const gisLine = gis.error ? ` <span class="err" id="cloud-gis-error">could not load Google sign-in: ${esc(gis.error)}. The game works without the cloud.</span>`
      : gis.blocked ? ' <span class="err" id="cloud-gis-error">The browser blocked the Google window. Press the button again.</span>'
      : gis.loading ? ' loading Google sign-in…' : '';
    return `${head} (optional; without signing in, your saves stay in this browser only): ${why}` +
      `${googleButton('Sign in with Google', gis.loading)}${gisLine}`;
  }
  const sync = s.busy ? 'syncing…' : `synced: ${s.lastSync ? shortTime(s.lastSync) : 'not yet'}`;
  const err = s.error ? ` <span class="err" id="cloud-error">${esc(s.error)}</span>` : '';
  const issues = s.issues.length ? `<ul id="cloud-issues">${s.issues.map(issueHtml).join('')}</ul>` : '';
  const backups = s.backups.length ? `<p id="cloud-backups">Backups of saves replaced by the cloud version: ${s.backups.map(b =>
    `${btn('backup', `slot ${b.slot + 1} (${shortTime(b.savedAt)}) — download .tsg`, b.slot)}`).join(' ')}</p>` : '';
  return `${head}: <span id="cloud-state">signed in</span> · <span id="cloud-sync">${sync}</span>${err} ` +
    `${btn('sync', 'Sync now')} ${btn('signout', 'Sign out')} ${btn('delete', 'Delete account and cloud saves')}${issues}${backups}`;
}

/** Текст подтверждения удаления аккаунта. */
export const DELETE_CONFIRM = 'Delete your account and all saves on the cloud server? This cannot be undone. The saves in this browser will be kept.';
