// Этап 72 (замечание 42, скорость): сравнение байтовых массивов словами по 4 байта — ключи кэшей по содержимому карты
// (местность кадра app/terrain.ts, тип сетки боя combat/grid.ts, граф TD combat/route.ts) сверяются много раз за кадр.
// Ответ тот же, что у побайтного сравнения: равны длины и все байты.

const WORD = 4; // число: байт в слове Uint32

/** Равны ли массивы побайтно. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  const n = a.length;
  if (n !== b.length) return false;
  if (a === b) return true;
  let i = 0;
  if (a.byteOffset % WORD === 0 && b.byteOffset % WORD === 0) {
    const words = Math.floor(n / WORD);
    const wa = new Uint32Array(a.buffer, a.byteOffset, words), wb = new Uint32Array(b.buffer, b.byteOffset, words);
    for (let k = 0; k < words; k++) if (wa[k] !== wb[k]) return false;
    i = words * WORD;
  }
  for (; i < n; i++) if (a[i] !== b[i]) return false;
  return true;
}
