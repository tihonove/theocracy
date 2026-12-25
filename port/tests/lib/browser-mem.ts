// Замеры памяти браузера в e2e (Chromium, Linux): пик кучи JS вкладки (CDP Performance.getMetrics), RSS рендерера и всего
// дерева процессов браузера (/proc). Браузер — постоянный профиль (`launchPersistentContext(profile)`): корень дерева ищется
// по --user-data-dir. Вынесено из video61-import-perf (этап 61); пользуются и замеры роликов уроков (этап 97).
import type { BrowserContext, Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';

export const MB = 1024 * 1024;
const SAMPLE_MS = 250; // число: мс — опрос памяти

const ppidOf = (pid: number): number => { try { return Number(readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' ')[1]); } catch { return 0; } };
const cmdOf = (pid: number): string => { try { return readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' '); } catch { return ''; } };
const rssOf = (pid: number): number => { try { const m = /VmRSS:\s+(\d+) kB/.exec(readFileSync(`/proc/${pid}/status`, 'utf8')); return m ? Number(m[1]) * 1024 : 0; } catch { return 0; } };

function browserTree(profile: string): { pid: number; renderer: boolean }[] {
  const pids = readdirSync('/proc').filter(d => /^\d+$/.test(d)).map(Number);
  const root = pids.find(p => cmdOf(p).includes(`--user-data-dir=${profile}`) && !cmdOf(p).includes('--type='));
  if (!root) return [];
  const inTree = (p: number) => { for (let x = p, i = 0; x > 1 && i < 64; x = ppidOf(x), i++) if (x === root) return true; return false; };
  return pids.filter(inTree).map(pid => ({ pid, renderer: cmdOf(pid).includes('--type=renderer') }));
}

export interface Peak { heapUsed: number; renderer: number; tree: number; samples: number }

/** Опрос памяти до done(): пики кучи вкладки, RSS рендерера (наибольший из процессов-рендереров) и суммы дерева. */
export function sampler(ctx: BrowserContext, page: Page, profile: string) {
  const peak: Peak = { heapUsed: 0, renderer: 0, tree: 0, samples: 0 };
  let stop = false;
  const run = (async () => {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Performance.enable');
    while (!stop) {
      try {
        const { metrics } = await cdp.send('Performance.getMetrics');
        peak.heapUsed = Math.max(peak.heapUsed, metrics.find(m => m.name === 'JSHeapUsedSize')?.value ?? 0);
      } catch { /* перезагрузка */ }
      const tree = browserTree(profile);
      peak.renderer = Math.max(peak.renderer, ...tree.filter(p => p.renderer).map(p => rssOf(p.pid)), 0);
      peak.tree = Math.max(peak.tree, tree.reduce((a, p) => a + rssOf(p.pid), 0));
      peak.samples++;
      await new Promise(r => setTimeout(r, SAMPLE_MS));
    }
    await cdp.detach().catch(() => {});
  })();
  return { done: async () => { stop = true; await run; return { ...peak }; }, now: () => ({ ...peak }) };
}

export const fmtMB = (n: number) => `${(n / MB).toFixed(0)} МБ`;
