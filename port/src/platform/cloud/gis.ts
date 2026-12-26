// Этап 67: Google Identity Services (GIS) — скрипт (адрес — config.ts, gisUrl) грузится только по нажатию «Войти через
// Google» (до этого страница к Google не обращается), один раз; сбой загрузки — ошибка (игра идёт без облака, можно нажать снова).
// GIS отдаёт ID-токен (credential) в callback; клиент сразу меняет его на токен сервера (sync.ts signIn). Окно Google открывается
// тем же щелчком (openGisWindow; замечание 72, этап 102). Документ — шов (тесты: подделка).

export interface GisId {
  initialize(o: { client_id: string; callback: (r: { credential?: string }) => void; auto_select?: boolean; cancel_on_tap_outside?: boolean }): void;
  renderButton(el: HTMLElement, o: Record<string, string | number>): void;
  disableAutoSelect?(): void;
}
type GisWindow = { google?: { accounts?: { id?: GisId } } };

interface DocLike {
  createElement(tag: 'script'): HTMLScriptElement;
  head: { append(el: HTMLScriptElement): void };
}

let loading: Promise<GisId> | null = null;

/** Загрузить GIS (вызов во время загрузки — та же загрузка; после сбоя — заново). */
export function loadGis(url: string, timeoutMs: number, doc: DocLike = document, win: GisWindow = globalThis as GisWindow): Promise<GisId> {
  const ready = () => win.google?.accounts?.id;
  const have = ready();
  if (have) return Promise.resolve(have);
  loading ??= new Promise<GisId>((ok, fail) => {
    const s = doc.createElement('script');
    s.src = url; s.async = true;
    const t = setTimeout(() => fail(new Error('нет ответа')), timeoutMs);
    s.onload = () => { clearTimeout(t); const id = ready(); if (id) ok(id); else fail(new Error('скрипт Google не дал google.accounts.id')); };
    s.onerror = () => { clearTimeout(t); fail(new Error('скрипт Google не загрузился (нет сети или заблокирован)')); };
    doc.head.append(s);
  }).finally(() => { loading = null; }); // готов — дальше берётся из window; сбой — следующий вызов грузит заново
  return loading;
}

/** Что с входом Google на странице: грузится скрипт; ошибка загрузки; показана родная кнопка Google (запасной путь); браузер не
 *  дал открыть окно (blocked). */
export interface GisState { loading: boolean; error: string | null; shown: boolean; blocked?: boolean }

/** Один раз на загруженный скрипт: Client ID и обработчик ID-токена. */
export function initGis(id: GisId, clientId: string, onCredential: (credential: string) => void): void {
  id.initialize({ client_id: clientId, auto_select: false, cancel_on_tap_outside: true, callback: r => { if (r.credential) onCredential(r.credential); } });
}

type OpenWindow = { open: (...a: never[]) => unknown };

/** Замечание 72 (этап 102): открыть окно входа Google сразу, из щелчка по своей кнопке. Вызова «открой окно и дай ID-токен» у GIS
 *  нет (prompt() — не окно; initTokenClient / initCodeClient дают не ID-токен), поэтому GIS рисует свою кнопку в скрытый `box`, и
 *  она нажимается отсюда; renderButton ставит её (div role=button) в страницу синхронно, до своего iframe ✅ (живой GIS).
 *  opened — окно открыто; blocked — браузер не дал (скрипт грузился дольше, чем браузер помнит щелчок): следующий щелчок откроет,
 *  скрипт уже есть; no-button — GIS рисует иначе: показать `box`, игрок нажмёт родную кнопку. */
export function openGisWindow(id: GisId, box: HTMLElement, locale: string, win: OpenWindow = window as unknown as OpenWindow): 'opened' | 'blocked' | 'no-button' {
  box.replaceChildren(); // каждый раз заново: показанную кнопку GIS вскоре заменяет своим iframe, его отсюда не нажать
  id.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', locale });
  const b = box.querySelector<HTMLElement>('[role="button"]');
  if (!b) return 'no-button';
  const open = win.open;
  let blocked = false;
  win.open = (...a: never[]) => { const w = open.apply(win, a); blocked = !w; return w; }; // только на время нажатия: дал ли браузер окно
  try { b.click(); } finally { win.open = open; }
  return blocked ? 'blocked' : 'opened';
}
