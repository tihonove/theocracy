// Этап 102 (замечание 73): вход на виду — одна строка состояния облака в шапке лаунчера и в полосе под кадром страницы игры
// (#account): не вошли + кнопка Google / кто вошёл, синхронизированы ли сохранения, «Выйти». Чистая функция от состояния (ru/en,
// node-тест tests/launcher-account.test.ts); нажатия и вставка в страницу — cloud-page.ts. Подробности (конфликты, резервы, полный
// текст ошибки) — в разделе «Сохранения»: туда ведёт ссылка, когда есть что смотреть. Высота строки одна во всех состояниях.

import type { GisState } from '../../platform/cloud/gis.ts';
import type { CloudStatus } from '../../platform/cloud/sync.ts';
import type { CloudView } from '../cloud-page.ts';
import { googleButton } from '../google-button.ts';
import { cloudErrorText, cloudHtml, whenText } from './blocks.ts';
import { t, type Lang, type MsgKey } from './i18n.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export type AccountKind = 'out' | 'loading' | 'gis-error' | 'gis-blocked' | 'gis-press' | 'expired' | 'signin-error' | 'busy' | 'error' | 'issues' | 'synced' | 'never';

/** Состояние одним словом (порядок — что важнее игроку). */
export function accountKind(s: CloudStatus, gis: GisState): AccountKind {
  if (s.signedIn) return s.busy ? 'busy' : s.error ? 'error' : s.issues.length ? 'issues' : s.lastSync ? 'synced' : 'never';
  if (gis.loading || s.busy) return 'loading';
  if (gis.error) return 'gis-error';
  if (gis.blocked) return 'gis-blocked';
  if (gis.shown) return 'gis-press';
  if (s.needLogin) return 'expired';
  return s.error ? 'signin-error' : 'out';
}

const BAD: readonly AccountKind[] = ['gis-error', 'gis-blocked', 'expired', 'signin-error', 'error', 'issues'];

/** Без входа, но есть что сказать важнее, чем «Вы не вошли». */
const TITLED: readonly AccountKind[] = ['gis-error', 'gis-blocked', 'expired', 'signin-error'];

/** Разметка строки входа. details — где подробности облака на этой странице (id раздела). */
export function accountHtml(lang: Lang, s: CloudStatus, gis: GisState, details: string): string {
  const L = (k: MsgKey, v?: Record<string, string | number>) => t(lang, k, v);
  const kind = accountKind(s, gis);
  const state = L(`acc.${kind}` as MsgKey, { when: whenText(s.lastSync) ?? '', n: s.issues.length });
  const link = s.signedIn ? kind === 'error' || kind === 'issues' : kind === 'signin-error';
  const full = s.error && link ? cloudErrorText(lang, s.error) : gis.error && kind === 'gis-error' ? gis.error : state;
  const dot = kind === 'busy' || kind === 'loading' ? ' is-busy' : BAD.includes(kind) ? ' is-bad' : s.signedIn ? '' : ' is-off';
  const who = s.signedIn ? s.who ?? L('cloud.signed') : L(TITLED.includes(kind) ? `acc.title.${kind}` as MsgKey : 'acc.title');
  return `<span class="ln-dot${dot}" aria-hidden="true"></span><span class="acc-text" data-kind="${kind}"><b class="acc-who" title="${esc(who)}">${esc(who)}</b>` +
    `<small class="acc-state" title="${esc(full)}">${esc(state)}${link ? ` <a href="#${details}" data-act="details">${esc(L('acc.details'))}</a>` : ''}</small></span>` +
    (s.signedIn ? `<button type="button" class="ln-btn ln-btn-sm" data-act="signout">${esc(L('cloud.signout'))}</button>`
      : kind === 'gis-press' ? '' : googleButton(esc(L('cloud.signin')), kind === 'loading'));
}

/** Облако на лаунчере: блок раздела «Сохранения» (blocks.ts) и строка входа в шапке. */
export function launcherCloudView(lang: Lang): CloudView {
  return { html: (s, gis) => cloudHtml(lang, s, gis), account: (s, gis) => accountHtml(lang, s, gis, 'ln-sec-saves'), locale: lang, confirm: t(lang, 'cloud.delete.confirm'), keepFocus: true };
}
