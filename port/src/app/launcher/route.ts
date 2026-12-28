// Этап 102: первая страница сайта (index.html) — кто её получает. Чистые функции (node-тест tests/launcher-state.test.ts).
//   • лаборатория (дев-сервер и обычные сборки; в сборке для Pages её нет): `?lab` или любой параметр адреса лаборатории
//     (lab/address.ts: view, state, t …) — как было до этапа, когда `/` был лабораторией;
//   • прочие параметры (`?classic`, `?mute`, `?web` … — до этапа на Pages корень был страницей игры) — пересылка на play.html
//     с теми же параметрами (старые ссылки живут);
//   • без параметров (и только со своими: lang, demo) — лаунчер.
// «Играть» / «Продолжить» — адрес страницы игры (playHref): режим и «без звука» из настроек лаунчера, слот — `load=N`.

/** Параметры адреса лаборатории (lab/address.ts parseAddress) и явный `lab`. */
export const LAB_PARAMS: readonly string[] = ['lab', 'view', 'state', 't', 'dt', 'cmd', 'modules', 'speed', 'tribe', 'game', 'play', 'scale'];
/** Свои параметры лаунчера: `lang` — от старых ссылок (`?lang=ru`), ничего не значит (этап 106: сайт только на английском); показ состояния для снимков (`demo=…`, только дев-сервер). */
export const LAUNCHER_PARAMS: readonly string[] = ['lang', 'demo'];
/** Параметр страницы игры «сразу загрузить слот N» (1…10, как в окне Load) — «Продолжить» лаунчера (app/main.ts). */
export const LOAD_PARAM = 'load';

export type Route = { kind: 'launcher' } | { kind: 'lab' } | { kind: 'redirect'; to: string };

/** Кому отдать первую страницу. `lab` — лаборатория есть в сборке. */
export function routeOf(search: string, lab: boolean): Route {
  const q = new URLSearchParams(search);
  const keys = [...q.keys()];
  if (lab && keys.some(k => LAB_PARAMS.includes(k))) return { kind: 'lab' };
  if (keys.some(k => !LAUNCHER_PARAMS.includes(k))) {
    const s = search.startsWith('?') ? search : search ? `?${search}` : '';
    return { kind: 'redirect', to: `play.html${s}` };
  }
  return { kind: 'launcher' };
}

/** Замечание 67: куда ведёт Exit стартового экрана игры — корень сайта, лаунчер. Относительный: на Pages сайт живёт под /theocracy/. */
export const LAUNCHER_HREF = './';

/** Выход со страницы игры на лаунчер: один раз и после начатых записей (settled — очередь сохранений и настроек); очередь
 *  отказала — всё равно уходим. */
export function exitToLauncher(settled: () => Promise<unknown>, go: (href: string) => void): () => void {
  let leaving = false;
  return () => {
    if (leaving) return;
    leaving = true;
    void settled().catch(() => undefined).then(() => { leaving = false; go(LAUNCHER_HREF); }); // «Назад» браузера может вернуть страницу живой — Exit снова работает
  };
}

export type PlayMode = 'web' | 'classic';

export interface PlayOptions {
  mode: PlayMode;
  /** Режим страницы игры без параметра (VITE_PLAY_MODE сборки, иначе веб — web-mode.ts modeOf). */
  defaultMode: PlayMode;
  mute: boolean;
  /** Слот 0…9 — «продолжить» с него; нет — главное меню. */
  slot?: number | null;
}

/** Адрес страницы игры (относительный: сайт живёт под подпутём /theocracy/). Режим — только если не тот, что по умолчанию. */
export function playHref(o: PlayOptions): string {
  const q: string[] = [];
  if (o.mode !== o.defaultMode) q.push(o.mode);
  if (o.mute) q.push('mute');
  if (o.slot !== undefined && o.slot !== null) q.push(`${LOAD_PARAM}=${o.slot + 1}`);
  return `play.html${q.length ? `?${q.join('&')}` : ''}`;
}

/** `load=N` страницы игры → слот 0…9; нет или мусор — null. */
export function loadSlotOf(search: string, slots: number): number | null {
  const v = new URLSearchParams(search).get(LOAD_PARAM);
  if (v === null || !/^\d+$/.test(v)) return null;
  const n = Number(v) - 1;
  return n >= 0 && n < slots ? n : null;
}

// ---------------------------------------------------------------- последнее сохранение («Продолжить»)

/** Ключи localStorage лаунчера (названы в privacy.html — tests/privacy-page.test.ts): режим и «без звука» для «Играть»,
 *  слот, в который последним сохранили (страница игры) или с которого продолжили (лаунчер). */
export const LAUNCHER_KEYS = { mode: 'theocracy.launcher.mode', mute: 'theocracy.launcher.mute', lastSlot: 'theocracy.lastSlot' } as const;
export const LAST_SLOT_KEY = LAUNCHER_KEYS.lastSlot;

export interface Kv { get(k: string): string | null; set(k: string, v: string): void }

export function readLastSlot(kv: Kv, slots: number): number | null {
  const v = kv.get(LAST_SLOT_KEY);
  if (v === null || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n < slots ? n : null;
}
export const writeLastSlot = (kv: Kv, slot: number): void => kv.set(LAST_SLOT_KEY, String(slot));

/** Имя позиции для страницы: служебные байты (сохранение без имени — в первых 64 байтах не текст) → пусто (страница пишет
 *  «без имени»). */
export const cleanTitle = (t: string): string => /[\x00-\x1f\x7f-\x9f\ufffd]/.test(t) ? '' : t.trim();

/** Какой слот «продолжить»: последний записанный, если он не пуст; иначе — последний непустой по номеру; пусто — null. */
export function continueSlot(titles: readonly (string | null)[], last: number | null): number | null {
  if (last !== null && titles[last] != null) return last;
  for (let i = titles.length - 1; i >= 0; i--) if (titles[i] != null) return i;
  return null;
}

/** localStorage, который не бросает (приватный режим, запрет хранилища). */
export function safeKv(ls: Storage | undefined = (globalThis as { localStorage?: Storage }).localStorage): Kv {
  return {
    get: k => { try { return ls?.getItem(k) ?? null; } catch { return null; } },
    set: (k, v) => { try { ls?.setItem(k, v); } catch { /* хранилища нет — до перезагрузки */ } },
  };
}

/** Хранилище сохранений страницы игры, которое после записи слота (сохранение в игре, свой .tsg) помнит его номер (LAST_SLOT_KEY). */
export function trackLastSlot<S extends { putMany(fs: ReadonlyArray<readonly [string, Uint8Array]>): Promise<void> }>(store: S, kv: Kv): S {
  return {
    ...store,
    async putMany(fs) {
      await store.putMany(fs);
      for (const [p] of fs) { const m = /^save\/save(\d\d)\.tsg$/.exec(p); if (m) writeLastSlot(kv, Number(m[1])); }
    },
  };
}
