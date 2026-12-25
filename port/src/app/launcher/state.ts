// Этап 102: автомат главного блока лаунчера — без DOM (node-тест tests/launcher-state.test.ts). События — от страницы
// (launcher/main.ts: открытие хранилища, импорт файлов игры, сохранения), состояние — что показать: проверка → нет файлов →
// импорт (ход) → готово (играть / продолжить) или ошибка (что случилось, что делать).
// В режиме «файлы с сервера» (дев-сервер, `npm run build`) файлы всегда есть: после проверки — сразу «готово».

export type Phase = 'checking' | 'need-files' | 'importing' | 'ready' | 'error';

/** Шаг импорта: чтение выбранного, раскрытие образа/архива/установщика, запись и сверка файлов игры, музыка, копирование роликов. */
export type ImportStep = 'read' | 'expand' | 'game' | 'music' | 'videos';

export interface ImportProgressInfo {
  step: ImportStep;
  done?: number;
  total?: number;
  /** Что сейчас (путь файла, слой образа) — как есть, без перевода. */
  detail?: string;
}

/** Ошибка: не те файлы (ничего не нашлось), не хватает обязательных, не хватило места, нет хранилища, прочее. */
export type ErrorKind = 'not-game' | 'incomplete' | 'quota' | 'storage' | 'other';

export interface FilesSummary {
  /** Обязательных файлов Prophecy: совпало / всего / не хватает. */
  ok: number;
  total: number;
  missing: number;
  /** Отличаются от эталона (другая версия — игра идёт). */
  differs: number;
}

export interface LauncherState {
  phase: Phase;
  mode: 'server' | 'user';
  progress: ImportProgressInfo | null;
  error: { kind: ErrorKind; detail: string } | null;
  files: FilesSummary | null;
  /** Имена позиций 10 слотов (null — пусто); пока не прочитаны — null. */
  slots: (string | null)[] | null;
  /** Слот «продолжить» (последний записанный или последний непустой). */
  last: number | null;
}

export type LauncherEvent =
  | { type: 'opened'; ready: boolean; files: FilesSummary | null }
  | { type: 'storage-failed'; detail: string }
  | { type: 'import-start' }
  | { type: 'import-progress'; progress: ImportProgressInfo }
  | { type: 'import-done'; files: FilesSummary | null; complete: boolean; found: boolean; quota: boolean; detail: string; videosCopying: boolean }
  | { type: 'videos-copied' }
  | { type: 'import-failed'; detail: string; quota: boolean }
  | { type: 'forgot'; files: FilesSummary | null }
  | { type: 'slots'; slots: (string | null)[]; last: number | null }
  | { type: 'retry' };

export function initialState(mode: 'server' | 'user'): LauncherState {
  return { phase: 'checking', mode, progress: null, error: null, files: null, slots: null, last: null };
}

/** Ошибка после импорта, если он не дал полного набора. */
function importError(e: Extract<LauncherEvent, { type: 'import-done' }>): LauncherState['error'] {
  if (e.complete) return null;
  if (e.quota) return { kind: 'quota', detail: e.detail };
  if (!e.found || !e.files || e.files.ok === 0) return { kind: 'not-game', detail: e.detail };
  return { kind: 'incomplete', detail: e.detail };
}

export function reduce(s: LauncherState, e: LauncherEvent): LauncherState {
  switch (e.type) {
    case 'opened':
      if (s.mode === 'server') return { ...s, phase: 'ready', files: e.files };
      return { ...s, phase: e.ready ? 'ready' : 'need-files', files: e.files, error: null };
    case 'storage-failed':
      return { ...s, phase: 'error', error: { kind: 'storage', detail: e.detail } };
    case 'import-start':
      if (s.mode === 'server' || s.phase === 'importing') return s;
      return { ...s, phase: 'importing', progress: { step: 'read' }, error: null };
    case 'import-progress':
      return s.phase === 'importing' ? { ...s, progress: e.progress } : s;
    case 'import-done': {
      const error = importError(e);
      const files = e.files ?? s.files;
      if (error) return { ...s, phase: 'error', error, files, progress: null };
      // ролики ещё копируются из выбранного (файлы живут, пока открыта страница): «готово» — после копирования
      if (e.videosCopying) return { ...s, phase: 'importing', files, progress: { step: 'videos' } };
      return { ...s, phase: 'ready', files, progress: null, error: null };
    }
    case 'videos-copied':
      return s.phase === 'importing' && s.progress?.step === 'videos' ? { ...s, phase: 'ready', progress: null } : s;
    case 'import-failed':
      return { ...s, phase: 'error', progress: null, error: { kind: e.quota ? 'quota' : 'other', detail: e.detail } };
    case 'forgot':
      return s.mode === 'server' ? s : { ...s, phase: 'need-files', files: e.files, progress: null, error: null };
    case 'retry':
      return s.phase === 'error' && s.error?.kind !== 'storage' ? { ...s, phase: 'need-files', error: null } : s;
    case 'slots':
      return { ...s, slots: e.slots, last: e.last };
  }
}

/** Главная кнопка: принести файлы, играть или ничего (идёт проверка / импорт). */
export function primaryOf(s: LauncherState): 'bring' | 'play' | null {
  if (s.phase === 'ready') return 'play';
  if (s.phase === 'need-files' || (s.phase === 'error' && s.error?.kind !== 'storage')) return 'bring';
  return null;
}

/** «Продолжить: <имя>» — только когда можно играть и есть сохранение. */
export function continueOf(s: LauncherState): { slot: number; title: string } | null {
  if (s.phase !== 'ready' || s.last === null || !s.slots) return null;
  const t = s.slots[s.last];
  return t == null ? null : { slot: s.last, title: t };
}

/** Доля хода импорта 0…1 (полоса-фриз); шаг без чисел — null (полоса «идёт»). */
export function progressFraction(p: ImportProgressInfo | null): number | null {
  if (!p || !p.total || p.done === undefined) return null;
  return Math.max(0, Math.min(1, p.done / p.total));
}
