// Этап 102: снимки лаунчера — каждое состояние главного блока × широкий (1440×900) и телефон (390×844) × язык → PNG в
// ~/workspace/theocracy/work/102-launcher/ (вне git). Серверы — свои, поднимаются здесь же (порты этапа 5550–5557):
//   дев-сервер «файлы с сервера» (состояние «готово», с сохранениями и без) и дев-сервер «принеси свои» (VITE_GAME_FILES=user:
//   нет файлов, проверка, импорт, ошибки — показ состояния ?demo=…, только дев-сервер; «нет файлов» — настоящее, без demo).
//   node stages/102-launcher/src/shots.ts [--reuse]   (из корня worktree; --reuse — серверы 5550/5551 уже подняты)
// Итог — список снимков и проверка «нет горизонтальной прокрутки» (печать в консоль; есть прокрутка — код выхода 1).
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const port = join(root, 'port');
const { chromium } = createRequire(join(port, 'package.json'))('playwright') as typeof import('playwright');
const OUT = process.env.SHOTS_DIR ?? join(homedir(), 'workspace/theocracy/work/102-launcher');
const SRV = Number(process.env.SHOTS_PORT ?? 5550), USR = SRV + 1; // число: порты этапа
const reuse = process.argv.includes('--reuse');
const SAVE = process.env.SHOTS_TSG ?? join(homedir(), 'workspace/theocracy/work/77-commanders-stuck/c77-riders.tsg');

const VIEWPORTS = { wide: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } } as const;

function server(p: number, env: Record<string, string>): ChildProcess {
  return spawn('npx', ['vite', '--port', String(p), '--strictPort'], { cwd: port, env: { ...process.env, ...env }, stdio: 'ignore' });
}
async function waitUp(url: string): Promise<void> {
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url)).ok) return; } catch { /* ещё нет */ } await new Promise(r => setTimeout(r, 500)); }
  throw new Error(`не поднялся ${url}`);
}

interface Shot { name: string; base: string; q: string; open?: string[]; prep?: 'save'; full?: boolean; lang?: 'ru' | 'en' }
const SHOTS: Shot[] = [
  { name: 'checking', base: 'usr', q: 'demo=checking' },
  { name: 'need-files', base: 'usr', q: '' },
  { name: 'importing', base: 'usr', q: 'demo=importing' },
  { name: 'importing-expand', base: 'usr', q: 'demo=importing-expand' },
  { name: 'error-not-game', base: 'usr', q: 'demo=error-not-game' },
  { name: 'error-incomplete', base: 'usr', q: 'demo=error-incomplete' },
  { name: 'error-quota', base: 'usr', q: 'demo=error-quota' },
  { name: 'error-storage', base: 'usr', q: 'demo=error-storage' },
  { name: 'ready', base: 'srv', q: '' },
  { name: 'ready-continue', base: 'srv', q: '', prep: 'save' },
  { name: 'sections-open', base: 'srv', q: '', prep: 'save', open: ['files', 'saves', 'screen', 'about'], full: true },
  { name: 'need-files-sections', base: 'usr', q: '', open: ['files', 'saves', 'screen', 'about'], full: true },
  { name: 'need-files', base: 'usr', q: '', lang: 'en' },
  { name: 'ready-continue', base: 'srv', q: '', prep: 'save', lang: 'en' },
];

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const procs = reuse ? [] : [server(SRV, { VITE_PLAY_MODE: '' }), server(USR, { VITE_GAME_FILES: 'user' })];
  const urls = { srv: `http://localhost:${SRV}/`, usr: `http://localhost:${USR}/` };
  let bad = 0;
  try {
    await waitUp(urls.srv); await waitUp(urls.usr);
    const browser = await chromium.launch();
    for (const s of SHOTS) for (const [vp, size] of Object.entries(VIEWPORTS)) {
      const lang = s.lang ?? 'ru';
      const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, locale: lang === 'ru' ? 'ru-RU' : 'en-US', reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(String(e)));
      const q = [s.q, `lang=${lang}`].filter(Boolean).join('&');
      await page.goto(`${urls[s.base as 'srv' | 'usr']}?${q}`);
      await page.waitForSelector('#ln-stage[data-phase]:not([data-phase=""])', { timeout: 60_000 });
      if (s.name !== 'checking') await page.waitForFunction(() => document.getElementById('ln-stage')!.dataset.phase !== 'checking' || !!document.documentElement.dataset.demo, null, { timeout: 60_000 });
      if (s.prep === 'save' && existsSync(SAVE)) {
        await page.locator('#ln-sec-saves > summary').click();
        await page.locator('#ln-open-tsg').setInputFiles(SAVE);
        await page.waitForSelector('#ln-continue', { timeout: 30_000 });
        if (!s.open?.includes('saves')) await page.locator('#ln-sec-saves > summary').click();
      }
      for (const o of s.open ?? []) if (!(await page.locator(`#ln-sec-${o}`).getAttribute('open') !== null)) await page.locator(`#ln-sec-${o} > summary`).click();
      await page.waitForTimeout(400); // число: мс — шрифты и переходы
      const sc = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      const file = join(OUT, `${s.name}-${vp}-${lang}.png`);
      await page.screenshot({ path: file, fullPage: !!s.full });
      const over = sc.sw > sc.cw;
      if (over || errors.length) bad++;
      console.log(`${file}${over ? `  ГОРИЗОНТАЛЬНАЯ ПРОКРУТКА ${sc.sw} > ${sc.cw}` : ''}${errors.length ? `  ОШИБКИ: ${errors.join('; ')}` : ''}`);
      await ctx.close();
    }
    await browser.close();
  } finally {
    for (const p of procs) p.kill();
  }
  console.log(`снимков: ${readdirSync(OUT).filter(f => f.endsWith('.png')).length} в ${OUT}${bad ? `; с замечаниями: ${bad}` : ''}`);
  if (bad) process.exitCode = 1;
}

await main();
