// Критерий 9 (сохранение без потерь, Д-1) и сценарии С1–С3 (stages/5-core/out/scenarios.md) — по записям эталона.
// Пары сняты stages/5-core/src/oracle.py: X — сохранено в партии; Y — X загружен в оригинале и сохранён; Z — Y загружен и сохранён.
// Порт: writeSave(loadNormalize(readSave(X))) против Y — побайтно с 0x40; заголовок 0x00–0x3f — имя позиции (сверяем текст до \0),
// после \0 у оригинала мусор памяти (Д-1), его порт не повторяет.
import { describe, expect, it } from 'vitest';
import { loadNormalize, readSave, saveTitle, withTitle, writeSave } from '../src/core/index.ts';
import { diffFrom, oracleStates, stateFile } from './lib/oracle.ts';

// settings — отдельный сценарий С5 (scenario-oracle.test.ts): там Y снят после смены настроек
const pairs = oracleStates().filter(s => s.files.X?.file.endsWith('.tsg') && s.files.Y && s.files.Z);
const portCycle = (b: Uint8Array) => {
  const s = readSave(b);
  return writeSave(withTitle(loadNormalize(s), saveTitle(s)));
};

describe('каталог состояний с эталона', () => {
  it('не меньше 5 пар «X → загрузка → сохранение Y» в оригинале', () => expect(pairs.length).toBeGreaterThanOrEqual(5));
});

describe.each(pairs.map(s => [s.name, s] as const))('%s', (_n, st) => {
  const X = stateFile(st, 'X'), Y = stateFile(st, 'Y');

  it('С1: у оригинала загрузка → сохранение меняет байты (Д-1), а порт (loadNormalize) даёт Y побайтно с 0x40', () => {
    const p = portCycle(X);
    expect(p.length).toBe(Y.length);
    expect(diffFrom(p, Y)).toBe(0);
    expect(saveTitle(readSave(Y))).toBe(saveTitle(readSave(X)));
    // заголовок 0x00–0x3f: имя позиции + \0 совпадают побайтно; после \0 у оригинала мусор памяти, у порта — как в X
    const t = saveTitle(readSave(Y)).length + 1;
    expect(p.slice(0, t)).toEqual(Y.slice(0, t));
    expect(Y[t - 1]).toBe(0);
    // порт без шага Д-1 — расходится ровно в полях людей (не тождество; иначе тест ничего не проверяет)
    const raw = diffFrom(writeSave(readSave(X)), Y);
    expect(raw).toBeGreaterThan(0);
    console.log(`${st.name}: оригинал X→Y изменил ${raw} байт; порт с loadNormalize — 0`);
  });

  it('С2: второй цикл Y → Z возвращает X с 0x40 (период 2), и порт даёт Z из Y', () => {
    if (!st.files.Z) throw new Error(`${st.name}: нет Z`);
    const Z = stateFile(st, 'Z');
    expect(diffFrom(Z, X)).toBe(0);
    expect(diffFrom(portCycle(Y), Z)).toBe(0);
  });
});
