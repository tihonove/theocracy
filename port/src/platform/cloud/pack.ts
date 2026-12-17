// Этап 67: сжатие слота для облака. Клиент отправляет слот gzip-потоком (CompressionStream — стандарт браузеров и Node,
// зависимостей нет) и распознаёт сжатое при чтении по сигнатуре gzip (1f 8b 08 — RFC 1952: ID1, ID2, CM = deflate);
// несжатое (записанное клиентом до сжатия) читается как есть. Сервер не знает о сжатии: хранит байты и проверяет предел по
// ним, так что предел облака — на сжатый размер.
// Однозначность: .tsg начинается с имени позиции (64 байта, набирается игроком или датой «ГГГГ/ММ/ДД» — печатные знаки), байт
// 0x1f там не бывает (проверено и на 10 сохранениях человека: «1476/…» и «--== …»). Сжатое, которое не распаковалось
// целиком, — PackError (ошибка слота), а не «как есть»: локальная копия при этом не трогается (sync.ts).
// Байты gzip не детерминированы между реализациями: сравниваем всегда несжатое.

export const GZIP_MAGIC = [0x1f, 0x8b, 0x08] as const; // число: сигнатура gzip (RFC 1952 §2.3.1)

/** Слот в облаке не распаковался (битый gzip, слишком большой после распаковки). */
export class PackError extends Error {
  constructor(message: string) { super(message); this.name = 'PackError'; }
}

export const isGzip = (b: Uint8Array): boolean => b.length >= GZIP_MAGIC.length && GZIP_MAGIC.every((x, i) => b[i] === x);

type StreamCtor = new (format: 'gzip') => TransformStream<Uint8Array, Uint8Array>;
const globalCtor = (name: 'CompressionStream' | 'DecompressionStream'): StreamCtor | null =>
  (globalThis as unknown as Record<string, StreamCtor | undefined>)[name] ?? null;

async function collect(stream: ReadableStream<Uint8Array>, max: number): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); throw new PackError(`после распаковки больше ${max} байт`); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const through = (b: Uint8Array, t: TransformStream<Uint8Array, Uint8Array>): ReadableStream<Uint8Array> =>
  new Blob([b as Uint8Array<ArrayBuffer>]).stream().pipeThrough(t);

/** Сжать для отправки; нет CompressionStream (старый браузер) — несжатые байты (их тоже читает любой клиент). */
export async function pack(bytes: Uint8Array, ctor: StreamCtor | null = globalCtor('CompressionStream')): Promise<Uint8Array> {
  if (!ctor) return bytes;
  return collect(through(bytes, new ctor('gzip')), Number.MAX_SAFE_INTEGER);
}

/** Байты слота из облака → несжатые: gzip — распаковать (битый — PackError), иначе как есть. max — предел результата. */
export async function unpack(bytes: Uint8Array, max: number, ctor: StreamCtor | null = globalCtor('DecompressionStream')): Promise<Uint8Array> {
  if (!isGzip(bytes)) return bytes;
  if (!ctor) throw new PackError('браузер не умеет распаковывать gzip (нет DecompressionStream)');
  try {
    return await collect(through(bytes, new ctor('gzip')), max);
  } catch (e) {
    if (e instanceof PackError) throw e;
    throw new PackError(`битый gzip: ${e instanceof Error ? e.message : String(e)}`);
  }
}
