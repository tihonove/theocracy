// Этап 43: сторожа модуля `ai2` (свой ИИ).
//  1. Границы: ai2 — модуль симуляции (src/modules.ts), импортирует только себя и ядро; оригинальный ИИ (src/ai) — никогда
//     (он приходит делегатом типа ядра AiModule из src/registry.ts). Общий сторож tests/boundaries.test.ts проверяет то же по
//     таблице модулей; здесь — явно для ai2 и с доказательством, что ловит.
//  2. Числа настройки — только в src/ai2/params.ts: в остальных файлах модуля нет числовых литералов, кроме 0 и 1 и индексов
//     `a[2]` — даже с пометкой «число:» (общий сторож tests/balance-constants.test.ts её допускает, этот — нет).
//  3. Детерминизм (этап 44, design.md §2.10): в src/ai2 нет Math.random, Date, performance — случайность только ГСЧ
//     симуляции (ctx.rng), времени у решений нет.
import { describe, expect, it } from 'vitest';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULES } from '../../src/modules.ts';
import { numValue, readText, scan, tsFiles } from '../lib/scan.ts';

const port = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = 'src/ai2', PARAMS = 'src/ai2/params.ts';
const files = () => tsFiles(resolve(port, DIR), port);

/** Чужие импорты файла `file` (путь от port/): всё, что не src/ai2/** и не src/core/**. */
export function foreignImports(file: string, src: string): string[] {
  return scan(src).imports.flatMap(({ spec, line }) => {
    if (!spec.startsWith('.')) return [`${file}:${line} ${spec}`];
    const to = posix.normalize(posix.join(posix.dirname(file), spec));
    return to.startsWith(`${DIR}/`) || to.startsWith('src/core/') ? [] : [`${file}:${line} ${spec}`];
  });
}

/** Числа вне файла параметров: литералы, кроме 0, 1 и индекса `a[2]`. */
export function strayNumbers(file: string, src: string): string[] {
  if (file === PARAMS) return [];
  const s = scan(src);
  return s.tokens.flatMap((t, k) => {
    if (t.kind !== 'num' || numValue(t.text) === 0 || numValue(t.text) === 1) return [];
    const p = s.tokens[k - 1], pp = s.tokens[k - 2], n = s.tokens[k + 1];
    if (p?.text === '[' && n?.text === ']' && (pp?.kind === 'id' || pp?.text === ')' || pp?.text === ']')) return [];
    return [`${file}:${t.line} ${t.text}`];
  });
}

describe('ai2: границы импортов', () => {
  it('строка модуля: sim, deps — только core; владелец — этап 44 (с этапа 43)', () => {
    expect(MODULES.find(m => m.name === 'ai2')).toEqual({ name: 'ai2', dir: DIR, layer: 'sim', deps: ['core'], stage: '44-ai2-economy' });
  });
  it('файлы src/ai2 импортируют только src/ai2 и src/core', () => {
    expect(files().length).toBeGreaterThan(3);
    expect(files().flatMap(f => foreignImports(f, readText(resolve(port, f))))).toEqual([]);
  });
  it('ловит: импорт оригинального ИИ, соседа, пакета', () => {
    expect(foreignImports('src/ai2/x.ts', "import { originalAi } from '../ai/index.ts';")).toEqual(["src/ai2/x.ts:1 ../ai/index.ts"]);
    expect(foreignImports('src/ai2/realm.ts', "import { F } from '../realm/model.ts';")).toHaveLength(1);
    expect(foreignImports('src/ai2/x.ts', "import { readFileSync } from 'node:fs';")).toHaveLength(1);
    expect(foreignImports('src/ai2/x.ts', "import type { GameState } from '../core/index.ts';\nimport { OWN_TRIBES } from './params.ts';")).toEqual([]);
  });
});

describe('ai2: числа настройки — только в params.ts', () => {
  it('в остальных файлах src/ai2 чисел нет (кроме 0, 1, индексов)', () => {
    expect(files()).toContain(PARAMS);
    expect(files().flatMap(f => strayNumbers(f, readText(resolve(port, f))))).toEqual([]);
  });
  it('ловит число и с пометкой «число:»; params.ts не смотрит; индекс и 0/1 пропускает', () => {
    expect(strayNumbers('src/ai2/province.ts', 'const FOOD = 200;')).toEqual(['src/ai2/province.ts:1 200']);
    expect(strayNumbers('src/ai2/province.ts', 'const FOOD = 0.5; // число: доля еды')).toEqual(['src/ai2/province.ts:1 0.5']);
    expect(strayNumbers(PARAMS, 'export const FOOD = 200; // число: порог еды')).toEqual([]);
    expect(strayNumbers('src/ai2/index.ts', 'const a = b[2], c = 0, d = 1;')).toEqual([]);
  });
});

/** Источники недетерминизма в тексте файла: Math.random, Date, performance, crypto (вне комментариев и строк). */
export function nondeterminism(file: string, src: string): string[] {
  const t = scan(src).tokens;
  return t.flatMap((x, k) => {
    if (x.kind !== 'id') return [];
    const next = t[k + 1]?.text, after = t[k + 2]?.text;
    if (x.text === 'Math' && next === '.' && after === 'random') return [`${file}:${x.line} Math.random`];
    if (x.text === 'Date' || x.text === 'performance' || x.text === 'crypto') return [`${file}:${x.line} ${x.text}`];
    return [];
  });
}

describe('ai2: детерминизм — ни случайности, ни времени мимо ГСЧ симуляции', () => {
  it('в src/ai2 нет Math.random, Date, performance, crypto', () => {
    expect(files().flatMap(f => nondeterminism(f, readText(resolve(port, f))))).toEqual([]);
  });
  it('ловит каждый; комментарии и строки — нет', () => {
    expect(nondeterminism('src/ai2/x.ts', 'const r = Math.random();')).toEqual(['src/ai2/x.ts:1 Math.random']);
    expect(nondeterminism('src/ai2/x.ts', 'const d = Date.now();\nconst p = performance.now();')).toEqual(['src/ai2/x.ts:1 Date', 'src/ai2/x.ts:2 performance']);
    expect(nondeterminism('src/ai2/x.ts', 'const u = crypto.randomUUID();')).toEqual(['src/ai2/x.ts:1 crypto']);
    expect(nondeterminism('src/ai2/x.ts', "// Math.random и Date — нельзя\nconst s = 'Date';\nconst m = Math.max(a, b);")).toEqual([]);
  });
});
