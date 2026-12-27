/// <reference types="vite/client" />
// Этап 106: плашка «сайт переехал» старого адреса (только браузер; e2e — tests/e2e/pages-moved106.spec.ts). Подключается к
// index.html и play.html только сборкой с VITE_MOVED_TO. Стоит перед <body> (лаунчер переписывает body целиком) и кадр не закрывает.
import { idbStore } from '../platform/idb.ts';
import { slotPath } from './session.ts';
import { SAVE_SLOTS } from '../view/index.ts';
import { downloadAllSaves } from './save-download.ts';
import { langOf } from './launcher/i18n.ts';
import { LANG_KEY, safeKv } from './launcher/route.ts';
import { movedAction, movedHref, movedText, type OldData } from './moved.ts';

const TO = import.meta.env.VITE_MOVED_TO as string;

async function start(): Promise<void> {
  const saves = await idbStore('theocracy-saves').catch(() => null);
  const game = await idbStore().catch(() => null); // копия игры; байты не читаем — только запись «что лежит»
  const d: OldData = { saves: 0, game: false, broken: !saves || !game };
  try {
    // свой обход, а не allSaves: та ошибку чтения считает пустым слотом, а здесь она значит «не знаем — не уводить»
    if (saves) for (let i = 0; i < SAVE_SLOTS; i++) if ((await saves.get(slotPath(i)))?.length) d.saves++;
    if (game) d.game = Object.keys((await game.getMeta())?.status ?? {}).length > 0;
  } catch { d.broken = true; }
  const href = movedHref(TO, location);
  if (movedAction(d) === 'redirect') { location.replace(href); return; }

  const t = movedText(langOf(safeKv().get(LANG_KEY), location.search, navigator.languages ?? [navigator.language]), d, new URL(TO).host);
  const box = document.createElement('aside');
  box.id = 'moved';
  box.style.cssText = 'position:relative;z-index:10;padding:12px 16px;background:#3a2408;color:#ffe9c0;border-bottom:2px solid #e8b04a;font:16px/1.45 system-ui,sans-serif';
  const p = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };
  const list = document.createElement('ul');
  list.style.margin = '6px 0';
  list.append(...t.steps.map(s => p('li', s)));
  const row = document.createElement('p');
  row.style.margin = '8px 0 0';
  if (saves && (d.saves > 0 || d.broken)) {
    const b = p('button', t.save) as HTMLButtonElement, st = p('span', '');
    b.id = 'moved-save'; b.type = 'button'; st.id = 'moved-status';
    b.onclick = () => void downloadAllSaves(saves).then(n => { st.textContent = ` ${t.saved.replace('{n}', String(n))}`; }, () => { st.textContent = ` ${t.failed}`; });
    row.append(b, st, ' ');
  }
  const a = p('a', t.go) as HTMLAnchorElement;
  a.id = 'moved-go'; a.href = href; a.style.cssText = 'color:#ffd27a;font-weight:bold';
  row.append(a);
  box.append(p('b', t.title), list, row);
  document.documentElement.insertBefore(box, document.body);
}
void start();
