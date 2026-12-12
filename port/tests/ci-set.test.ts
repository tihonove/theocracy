// Этап 58, критерий 1: CI-набор (tests/ci-set.ts) и workflow выкладки на GitHub Pages (.github/workflows/pages.yml).
// Набор: файлы существуют, без повторов, по порядку, не из tests/full/; в нём — границы импортов, сторож констант баланса,
// сборки (build, pages-build) и этот тест. Workflow (проверка текстом, без разбора YAML): триггеры, проверка → сборка → выкладка
// только из main, выкладка ждёт проверку (красная проверка — выкладки нет), сборка — build:pages.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { CI_SET } from './ci-set.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { join } from 'node:path';

describe('CI-набор (tests/ci-set.ts)', () => {
  it('файлы на месте, без повторов, по алфавиту, не из tests/full/', () => {
    for (const f of CI_SET) expect(existsSync(new URL(`../${f}`, import.meta.url)), f).toBe(true);
    expect(new Set(CI_SET).size).toBe(CI_SET.length);
    expect([...CI_SET]).toEqual([...CI_SET].sort());
    expect(CI_SET.every(f => /^tests\/.+\.test\.ts$/.test(f) && !f.startsWith('tests/full/'))).toBe(true);
  });
  it('в наборе — границы импортов, константы баланса, сборки, этот тест', () => {
    expect(CI_SET).toEqual(expect.arrayContaining(['tests/boundaries.test.ts', 'tests/balance-constants.test.ts', 'tests/build.test.ts',
      'tests/pages-build.test.ts', 'tests/intro.test.ts', 'tests/ci-set.test.ts', 'tests/e2e-configs.test.ts']));
  });
});

describe('workflow .github/workflows/pages.yml', () => {
  const y = readFileSync(join(repoRoot, '.github/workflows/pages.yml'), 'utf8');
  const job = (name: string) => { const m = new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [\\w-]+:\\n|$)`).exec(y); expect(m, name).not.toBeNull(); return m![1]; };
  it('триггеры: push в main и ветки этапов stage/**, pull_request, вручную', () => {
    expect(y).toMatch(/\non:\n  push:\n    branches: \[main, 'stage\/\*\*'\]\n/);
    expect(y).toMatch(/\n  pull_request:/);
    expect(y).toMatch(/\n  workflow_dispatch:/);
  });
  it('check: npm ci, check:ci; build: build:pages и артефакт Pages; deploy — после обоих, только из main', () => {
    const check = job('check'), build = job('build'), deploy = job('deploy');
    expect(check).toContain('npm ci');
    expect(check).toContain('npm run check:ci');
    expect(build).toContain('npm run build:pages');
    expect(build).toContain('actions/upload-pages-artifact@');
    expect(build).toContain('path: port/dist-pages');
    expect(deploy).toMatch(/needs: \[check, build\]/);
    expect(deploy).toContain("if: github.ref == 'refs/heads/main'");
    expect(deploy).toContain('actions/deploy-pages@');
    expect(deploy).toMatch(/pages: write[\s\S]*id-token: write|id-token: write[\s\S]*pages: write/);
    expect(deploy).toContain('name: github-pages');
  });
});
