// Этап 61: фоновая очередь перекодирования роликов. Берёт из хранилища (VideoStore) ролики в состоянии source — по одному,
// в порядке показа (manifest.ts; ролик, который просил проигрыватель, — первым), отдаёт «перекодировщику» (шов Transcoder:
// в браузере — воркер ./worker-transcoder.ts, в тестах — подставной), пишет WebM, исходник удаляет. Ошибка одного ролика —
// он помечается error, очередь идёт дальше. Очередь — состояние хранилища: после перезагрузки страницы недоделанные
// исходники докодируются (kick() при открытии библиотеки). Исключения наружу не выходят. Чистый код.

import { ensureSpace, isQuotaError, SAVES_RESERVE_BYTES, type StorageProbe } from '../quota.ts';
import { orderOf } from './manifest.ts';
import type { ClipRecord, VideoStore } from './store.ts';

export interface TranscodeJob {
  readonly name: string;
  readonly source: Blob;
  /** Длительность по манифесту (для процента), с; неизвестна — undefined. */
  readonly seconds?: number;
  readonly signal: AbortSignal;
  /** Доля сделанного 0…1. */
  onProgress(fraction: number): void;
}
export interface TranscodeOut { webm: Blob; durationMs: number; width: number; height: number; codec: string }
/**
 * Перекодировать один ролик; ошибка — исключение. Ошибка с `transient: true` (воркер не загрузился, страница закрывается) —
 * не беда ролика: он остаётся ждать (до следующего открытия), в error не переводится.
 */
export type Transcoder = (job: TranscodeJob) => Promise<TranscodeOut>;

/** Ошибка, после которой ролик не помечается error (см. Transcoder). */
export class TransientError extends Error {
  readonly transient = true;
}
const isTransient = (e: unknown) => !!(e as { transient?: boolean } | null)?.transient;

export interface VideoProgress {
  /** Умеет ли браузер кодировать: нет — ролики не копируются и не перекодируются. */
  encoder: 'yes' | 'no';
  /** Роликов в хранилище (любое состояние). */
  total: number;
  ready: number;
  errors: number;
  /** Ждут перекодирования (включая текущий). */
  pending: number;
  current?: { name: string; percent: number };
  /** Идёт копирование исходников (импорт). */
  copying?: { done: number; total: number; name: string };
}

export interface QueueOptions {
  /** Длительность ролика по имени (процент хода). */
  seconds?: (name: string) => number | undefined;
  /** Ролик перешёл в ready/error (запись реестра наборов и т. п.). Ошибки обработчика глотаются. */
  onSettled?: (r: ClipRecord) => void | Promise<void>;
  now?: () => number;
  /** Замечание 64: место хранилища — перекодированный ролик пишется, только если после него останется запас под сохранения
   *  (SAVES_RESERVE_BYTES); нет — ролик ждёт (до освобождения места или следующего открытия страницы), игра идёт без него. */
  storage?: StorageProbe;
}

const msg = (e: unknown) => e instanceof Error ? e.message : String(e);

export class VideoQueue {
  private recs: ClipRecord[] = [];
  private running: Promise<void> | undefined;
  private ctl: AbortController | undefined;
  private cur: { name: string; percent: number } | undefined;
  private preferred: string | undefined;
  /** Ролики, которые в этой сессии не удалось ни перекодировать, ни пометить (хранилище сломано) — не крутиться на них. */
  private stuck = new Set<string>();
  private stopped = false;
  /** Замечание 64: перекодирование остановлено — мало места (запас под сохранения). */
  lowSpace = false;
  private listeners = new Set<() => void>();
  copying: VideoProgress['copying'];

  private readonly store: VideoStore;
  private readonly transcoder: Transcoder | undefined;
  private readonly opts: QueueOptions;

  constructor(store: VideoStore, transcoder: Transcoder | undefined, opts: QueueOptions = {}) {
    this.store = store; this.transcoder = transcoder; this.opts = opts;
  }

  get encoder(): boolean { return !!this.transcoder; }

  progress(): VideoProgress {
    const n = (s: ClipRecord['state']) => this.recs.filter(r => r.state === s).length;
    return { encoder: this.transcoder ? 'yes' : 'no', total: this.recs.length, ready: n('ready'), errors: n('error'), pending: n('source'),
      ...this.cur ? { current: { ...this.cur } } : {}, ...this.copying ? { copying: { ...this.copying } } : {} };
  }

  subscribe(f: () => void): () => void {
    this.listeners.add(f);
    return () => { this.listeners.delete(f); };
  }

  emit(): void {
    for (const f of this.listeners) try { f(); } catch { /* слушатель — не наша забота */ }
  }

  /** Перечитать записи хранилища (после импорта, удаления) и сообщить слушателям. */
  async refresh(): Promise<void> {
    try { this.recs = await this.store.list(); } catch { /* хранилище недоступно — прежние записи */ }
    this.emit();
  }

  /** Этот ролик — следующим (проигрыватель его просил, а он ещё не готов). */
  prefer(name: string): void {
    this.preferred = name;
  }

  /** Запустить обработку, если не идёт (и не остановлена); обещание — до конца прохода (очередь пуста). Не отклоняется. */
  kick(): Promise<void> {
    if (this.stopped) return this.idle();
    return this.running ??= this.loop().finally(() => { this.running = undefined; this.cur = undefined; this.emit(); });
  }

  /** Дождаться конца обработки. */
  idle(): Promise<void> {
    return this.running ?? Promise.resolve();
  }

  /** Остановить: прервать текущий ролик, новых не брать до resume() (забыть ролики); записи не трогаются. */
  stop(): void {
    this.stopped = true;
    this.ctl?.abort();
  }

  resume(): void {
    this.stopped = false;
  }

  private next(): ClipRecord | undefined {
    const todo = this.recs.filter(r => r.state === 'source' && !this.stuck.has(r.name));
    const key = (r: ClipRecord) => r.name === this.preferred ? -1 : orderOf(r.name);
    return todo.sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name))[0];
  }

  private async loop(): Promise<void> {
    for (;;) {
      await this.refresh();
      const r = this.next();
      if (!r || !this.transcoder || this.stopped) return;
      await this.one(r, this.transcoder);
    }
  }

  private async one(r: ClipRecord, transcoder: Transcoder): Promise<void> {
    const ctl = this.ctl = new AbortController();
    this.cur = { name: r.name, percent: 0 };
    if (this.preferred === r.name) this.preferred = undefined;
    this.emit();
    const t0 = (this.opts.now ?? Date.now)();
    let settled: boolean;
    try {
      const source = await this.store.source(r.name);
      if (!source) throw new Error('the source file is not in storage');
      const out = await transcoder({
        name: r.name, source, seconds: this.opts.seconds?.(r.name), signal: ctl.signal,
        onProgress: f => {
          const p = Math.max(0, Math.min(100, Math.floor(f * 100)));
          if (this.cur && p !== this.cur.percent) { this.cur.percent = p; this.emit(); }
        },
      });
      if (ctl.signal.aborted) return;
      try { await ensureSpace(this.opts.storage, `the movie ${r.name} (leaving room for saves)`, out.webm.size + SAVES_RESERVE_BYTES); } catch (e) {
        if (!isQuotaError(e)) throw e;
        this.stuck.add(r.name); this.stopped = true; this.lowSpace = true; return; // места мало: сохранениям — в первую очередь
      }
      settled = await this.store.putReady(r.name, r.sourceSha, out.webm, {
        durationMs: out.durationMs, width: out.width, height: out.height, codec: out.codec, transcodeMs: (this.opts.now ?? Date.now)() - t0,
      });
    } catch (e) {
      if (ctl.signal.aborted) return;
      if (isTransient(e)) { this.stuck.add(r.name); return; }
      try { settled = await this.store.setError(r.name, r.sourceSha, msg(e)); } catch { settled = false; this.stuck.add(r.name); }
    } finally {
      if (this.ctl === ctl) this.ctl = undefined;
      this.cur = undefined;
    }
    if (!settled) return;
    try {
      const now = await this.store.get(r.name);
      if (now) await this.opts.onSettled?.(now);
    } catch { /* запись реестра — не обязательна */ }
  }
}

/** Строка хода для страницы: «ролики: 3 из 10 — josda, 42 %», «ролики: готово 10 из 10», «…браузер не умеет кодировать…». */
export function videoProgressLine(p: VideoProgress): string {
  if (p.encoder === 'no') return 'movies: this browser cannot encode video — the game runs without them';
  if (p.copying) return `movies: copying ${p.copying.done + 1} of ${p.copying.total} — ${p.copying.name}`;
  if (!p.total) return '';
  if (p.current) return `movies: ${p.ready + p.errors + 1} of ${p.total} — ${p.current.name}, ${p.current.percent}%`;
  const err = p.errors ? `, ${p.errors} failed` : '';
  if (p.pending) return `movies: ${p.ready} of ${p.total} ready${err}, the rest are waiting`;
  return `movies: ${p.ready} of ${p.total} ready${err}`;
}
