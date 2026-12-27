// Этап 106: проверка копии игры из Steam одной командой — сверка, разбор, импорт в порт, партия в браузере, отчёт.
//   node stages/106-release-prep/src/check-steam.ts [папка | zip | 7z | список sha256] [ключи]     (без пути — ~/steam-game)
//   --no-e2e          без браузера (секунды вместо минут)
//   --out <файл.md>   отчёт (по умолчанию stages/106-release-prep/out/steam-report.md; рядом .json)
//   --label <текст>   заголовок отчёта (по умолчанию «Steam»)
// Код возврата: 0 — копия годится для порта, 1 — не годится, 2 — нечего проверять (нет файлов, нечем распаковать, неверный ключ).
// Браузерная часть — port/playwright.steam106.config.ts (порт E2E_PORT, по умолчанию 5594) под блокировкой эталона.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parseMusicManifest } from '../../../port/src/platform/music.ts';
import { buildGameManifest } from '../../../port/src/platform/node/game-manifest.ts';
import { manifestPath, repoRoot } from '../../../port/src/platform/node/gamedir.ts';
import { musicManifestPath } from '../../../port/src/platform/node/music-manifest.ts';
import { parseGameManifest } from '../../../port/src/platform/upload.ts';
import { InputError, inspect, judge, markdown, openInput, parseManifest, type E2eResult, type Refs } from './steam-lib.ts';

/** Черта в отчёте: ниже — сгенерировано, выше — выжимка руками. */
const MARK = '<!-- ниже — вывод check-steam.ts, перезаписывается -->';
const ws = join(homedir(), 'workspace/theocracy');
const WORK = process.env.STEAM_WORK ?? join(ws, 'work/106-release-prep');

export async function loadRefs(): Promise<Refs> {
  const disc = join(repoRoot, 'stages/0-oracle/out/manifest-disc2.sha256');
  return { install: parseManifest(readFileSync(manifestPath(), 'utf8')), disc: existsSync(disc) ? parseManifest(readFileSync(disc, 'utf8')) : [],
    game: await parseGameManifest(JSON.stringify(buildGameManifest())), music: await parseMusicManifest(readFileSync(musicManifestPath(), 'utf8')) };
}

function browser(copy: string, tracks: number[]): E2eResult {
  const port = join(repoRoot, 'port'), pw = join(port, 'node_modules/.bin/playwright'), lock = join(ws, 'stages/0-oracle/out/lock');
  if (!existsSync(pw)) return { ok: false, steps: [], error: 'нет port/node_modules — сначала: cd port && npm ci' };
  mkdirSync(WORK, { recursive: true });
  const dir = mkdtempSync(join(WORK, 'e2e-')), result = join(dir, 'result.json');
  const cmd = [pw, 'test', '-c', 'playwright.steam106.config.ts', '--output', join(dir, 'test-results')];
  try {
    const r = spawnSync(existsSync(lock) ? lock : cmd[0], existsSync(lock) ? cmd : cmd.slice(1), { cwd: port, stdio: 'inherit',
      env: { ORACLE_LOCK_TIMEOUT: '10800', ...process.env, STEAM106_COPY: copy, STEAM106_RESULT: result, STEAM106_TRACKS: tracks.join(',') } });
    const steps = existsSync(result) ? (JSON.parse(readFileSync(result, 'utf8')) as { steps: string[] }).steps : [];
    const done = steps.at(-1)?.startsWith('готово');
    return { ok: r.status === 0 && !!done, steps, ...(r.status === 0 && done ? {} : { error: `Playwright: код ${r.status}, остановилось после «${steps.at(-1) ?? 'запуска'}»` }) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

async function main(): Promise<number> {
  let args;
  try { args = parseArgs({ allowPositionals: true, options: { 'no-e2e': { type: 'boolean' }, out: { type: 'string' }, label: { type: 'string' } } }); }
  catch (e) { throw new InputError((e as Error).message); }
  if (args.positionals.length > 1) throw new InputError('Нужен один путь: папка, архив или список.');
  const path = args.positionals[0] ?? join(homedir(), 'steam-game'), temp: string[] = [];
  const out = resolve(args.values.out ?? join(repoRoot, 'stages/106-release-prep/out/steam-report.md'));
  try {
    const input = await openInput(path, WORK, temp);
    console.log(input.what);
    let r = await inspect(input, await loadRefs(), console.log);
    if (input.kind === 'files' && !args.values['no-e2e']) r = judge({ ...r, e2e: r.verdict.ok ? browser(input.browser, [...new Set(r.music.accepted.map(a => a.track))]) : 'skipped' });
    mkdirSync(dirname(out), { recursive: true });
    // выжимка, написанная человеком или агентом над чертой, при повторном прогоне остаётся
    const old = existsSync(out) ? readFileSync(out, 'utf8') : '', cut = old.indexOf(MARK);
    writeFileSync(out, (cut >= 0 ? old.slice(0, cut) + MARK + '\n\n' : '') + markdown(r, args.values.label ?? 'Steam'));
    const json = out.replace(/(\.md)?$/, '.json');
    writeFileSync(json, JSON.stringify(r, null, 1) + '\n');
    console.log(`\n${r.verdict.ok ? 'ГОДИТСЯ' : 'НЕ ГОДИТСЯ'}\n${r.verdict.lines.map(l => '- ' + l).join('\n')}\nОтчёт: ${relative(process.cwd(), out)} (и .json)`);
    return r.verdict.ok ? 0 : 1;
  } finally { for (const t of temp) rmSync(t, { recursive: true, force: true }); }
}

if (import.meta.main) main().then(c => { process.exitCode = c; }, e => { console.error(e instanceof InputError ? e.message : e); process.exitCode = 2; });
