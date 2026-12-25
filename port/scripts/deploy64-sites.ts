// Замечание 64 (этап 102, критерий 6): две сборки Pages под одним адресом — «старая» (git-коммит DEPLOY64_OLD, по умолчанию dd4a6d84 —
// сайт до лаунчера, на котором играл человек) и «новая» (текущее дерево), и превью как на Pages (scripts/pages-preview.ts) на
// каталог-ссылку dist-deploy64/site: спек tests/e2e/deploy64-saves.spec.ts переключает ссылку — это «выкладка» под открытой вкладкой.
//   node scripts/deploy64-sites.ts --port 5554
// Старая сборка — из временного git worktree (os.tmpdir; node_modules — ссылкой на наши), после сборки worktree удаляется; готовая
// старая сборка с тем же коммитом берётся повторно (dist-deploy64/old/.commit). Каталоги dist-* — не в git.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { port: { type: 'string', default: '5554' } } });
const port = resolve(import.meta.dirname, '..');
const root = resolve(port, '..');
const out = join(port, 'dist-deploy64');
const OLD = process.env.DEPLOY64_OLD ?? 'dd4a6d84';
const env = { ...process.env, VITE_GAME_FILES: 'user', VITE_PAGES: '1', VITE_BASE: '/theocracy/' };
const vite = (cwd: string, dir: string) => execFileSync(join(port, 'node_modules/.bin/vite'), ['build', '--outDir', dir, '--emptyOutDir', '--logLevel', 'error'], { cwd, env, stdio: 'inherit' });

const sha = execFileSync('git', ['rev-parse', OLD], { cwd: root, encoding: 'utf8' }).trim();
const oldDir = join(out, 'old');
if (!existsSync(join(oldDir, '.commit')) || readFileSync(join(oldDir, '.commit'), 'utf8') !== sha) {
  const wt = join(mkdtempSync(join(tmpdir(), 'deploy64-')), 'wt');
  execFileSync('git', ['worktree', 'add', '--detach', wt, sha], { cwd: root, stdio: 'ignore' });
  try {
    symlinkSync(join(port, 'node_modules'), join(wt, 'port/node_modules'));
    vite(join(wt, 'port'), oldDir);
    writeFileSync(join(oldDir, '.commit'), sha);
  } finally {
    execFileSync('git', ['worktree', 'remove', '--force', wt], { cwd: root, stdio: 'ignore' });
  }
}
vite(port, join(out, 'new'));
const site = join(out, 'site');
rmSync(site, { force: true });
symlinkSync(oldDir, site);
console.log(`deploy64: старая ${sha.slice(0, 8)} и новая собраны; превью на ${site}`);
spawn('node', [join(port, 'scripts/pages-preview.ts'), '--port', values.port, '--dir', site], { cwd: port, stdio: 'inherit' })
  .on('exit', c => process.exit(c ?? 0));
