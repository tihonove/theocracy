import { beforeAll, describe, expect, test } from 'vitest';
import { lookup, nonResourceReason } from '../src/registry.ts';
import { prophecyFiles, requireGameDir } from '../src/node/gamedata.ts';
import { level1Row, prophecyResources } from '../src/node/level1.ts';

beforeAll(() => { requireGameDir(); });

describe('уровень 1 по prophecy-files.txt', () => {
  test('каждая запись — либо ресурс (data/, mvos.cfg), либо не ресурс с причиной', () => {
    const res = prophecyResources();
    expect(res.length).toBeGreaterThan(500);
    for (const p of res) expect(p, p).toMatch(/^(data\/|mvos\.cfg$)/);
    for (const p of prophecyFiles()) if (!res.includes(p)) expect(nonResourceReason(p)).toBeTruthy();
  });

  test('у каждого ресурса Prophecy есть загрузчик или пометка «не нужен» с причиной', () => {
    const bad = prophecyResources().filter(p => { const e = lookup(p); return !e || (e.kind === 'not-needed' && !e.reason); });
    expect(bad, `без загрузчика: ${bad.join(', ')}`).toEqual([]);
  });

  // Ресурсы с загрузчиком должны проходить уровень 1 (ошибок нет, неучтённых байтов 0).
  const withLoader = () => prophecyResources().filter(p => lookup(p)?.kind === 'loader');

  test('ресурсы с загрузчиком: без ошибок и остатков', () => {
    const paths = withLoader();
    expect(paths.length).toBeGreaterThan(0);
    const bad = paths.map(level1Row).filter(r => r.status !== 'ok');
    expect(bad, bad.map(r => `${r.path}: ${r.status} ${r.message}`).join('\n')).toEqual([]);
  });
});
