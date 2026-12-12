// Этап 58: проверка для CI (GitHub Actions, чистый checkout без файлов игры) — `npm run check:ci`:
//   tsc (типы и всё дерево port/) + vitest по CI-набору (tests/ci-set.ts, vitest.ci.config.ts) в два воркера (CI_WORKERS).
// Файлы игры, work/, эталон и прочее из ~/workspace/theocracy/ спрятаны и локально: переменные THEO_* указывают в пустой
// каталог, HOME — пустой временный, — так локальный прогон = прогон на раннере.
//   node scripts/check-ci.ts --discover — все тесты (кроме tests/full/) в тех же условиях: какие файлы проходят целиком,
//   чего нет в CI_SET (можно добавить) и что в CI_SET не проходит (убрать). Ничего не меняет, только печатает.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { CI_SET } from '../tests/ci-set.ts';

const port = resolve(import.meta.dirname, '..');
const bin = (n: string) => join(port, 'node_modules/.bin', n);
const empty = mkdtempSync(join(tmpdir(), 'theo-ci-'));
const nowhere = join(empty, 'нет');
/** Окружение без файлов игры: все пути к ним — в несуществующий каталог. */
const CI_ENV: Record<string, string> = Object.fromEntries(['THEO_GAME_DIR', 'THEO_CHROOT', 'THEO_WORK', 'THEO_LEVEL2_DIR',
  'THEO_REFS_DIR', 'THEO_MUSIC_DIR', 'THEO_CD_DIR'].map(k => [k, nowhere]));
const env = { ...process.env, ...CI_ENV, HOME: empty, THEO_FULL: '' };
const workers = process.env.CI_WORKERS ?? '2';
const run = (cmd: string, args: string[]) => spawnSync(cmd, args, { cwd: port, env, stdio: 'inherit' }).status ?? 1;

let code = 0;
try {
  if (process.argv.includes('--discover')) {
    const out = join(empty, 'vitest.json');
    run(bin('vitest'), ['run', `--maxWorkers=${workers}`, '--reporter=dot', '--reporter=json', `--outputFile=${out}`]);
    const r = JSON.parse(readFileSync(out, 'utf8')) as { testResults: { name: string; assertionResults: { status: string }[] }[] };
    const pass = r.testResults.filter(f => f.assertionResults.some(a => a.status === 'passed') && f.assertionResults.every(a => a.status !== 'failed')
      && f.assertionResults.length > 0).map(f => relative(port, f.name)).sort();
    const failing = r.testResults.map(f => relative(port, f.name)).filter(f => !pass.includes(f));
    console.log(`\nпроходят без файлов игры: ${pass.length} из ${r.testResults.length}`);
    console.log('можно добавить в tests/ci-set.ts:', pass.filter(f => !CI_SET.includes(f)));
    console.log('убрать из tests/ci-set.ts (не проходят):', CI_SET.filter(f => failing.includes(f)));
  } else {
    code = run(bin('tsc'), []);
    if (code === 0) code = run(bin('vitest'), ['run', '--config', 'vitest.ci.config.ts', `--maxWorkers=${workers}`]);
  }
} finally { rmSync(empty, { recursive: true, force: true }); }
process.exit(code);
