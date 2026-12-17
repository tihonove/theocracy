// Этап 67: Google Identity Services (GIS) — скрипт https://accounts.google.com/gsi/client грузится только по нажатию «Войти через
// Google» (до этого страница к Google не обращается), один раз; сбой загрузки — ошибка (игра идёт без облака, можно нажать снова).
// GIS рисует свою кнопку и отдаёт ID-токен (credential) в callback; клиент его не разбирает (почту, имя не читает) и сразу
// меняет на токен сервера (sync.ts signIn). Документ — шов (тесты: подделка).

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

/** Показать кнопку Google в `el`; по входу — onCredential(ID-токен). */
export function showGisButton(id: GisId, el: HTMLElement, clientId: string, onCredential: (credential: string) => void): void {
  id.initialize({ client_id: clientId, auto_select: false, cancel_on_tap_outside: true, callback: r => { if (r.credential) onCredential(r.credential); } });
  id.renderButton(el, { type: 'standard', theme: 'outline', size: 'medium', text: 'signin_with', locale: 'ru' });
}
