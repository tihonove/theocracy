// Этап 67: маленькое хранилище «ключ → строка» облака (вход и состояние синхронизации) — шов. Браузер — localStorage
// (переживает перезагрузку и перезапуск браузера; очищается вместе с данными сайта); тесты — память. Хранилище недоступно
// (запрещено, переполнено) — значения живут до перезагрузки, игра не ломается.

export interface KeyValue {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** В памяти (тесты; запасной вариант, если localStorage нет). */
export function memoryKv(init: Record<string, string> = {}): KeyValue & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return { data, get: k => data.get(k) ?? null, set: (k, v) => { data.set(k, v); }, remove: k => { data.delete(k); } };
}

interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

/** Над localStorage страницы (или переданным Storage; null — нет хранилища); ошибки хранилища — в запасную память. */
export function webKv(storage: StorageLike | null = (globalThis as { localStorage?: StorageLike }).localStorage ?? null): KeyValue {
  const mem = memoryKv();
  return {
    get(k) { try { return storage?.getItem(k) ?? mem.get(k); } catch { return mem.get(k); } },
    set(k, v) { mem.set(k, v); try { storage?.setItem(k, v); } catch { /* нет места или запрещено — до перезагрузки в памяти */ } },
    remove(k) { mem.remove(k); try { storage?.removeItem(k); } catch { /* то же */ } },
  };
}
