// Автопрогон в браузере (этап 13, критерий 9): /play.html (все модули игры), Prophecy → Ok, дальше случайные клики (левый,
// правый, рамка), клавиши (Escape, Return, Backspace, F1–F3, F5, b/n/m, стрелки, цифры, пробел; с этапа 30 — l, t, Alt+h,
// F9–F12, Insert/Home/End/PgUp/PgDn, Ctrl+1/2/d) и движения мыши с зерном
// SOAK_SEED; длительность SOAK_MS (по умолчанию 2 минуты — дымовой в e2e; час — SOAK_MS=3600000, тест «час» ниже).
// Проверки: нет ошибок страницы и консоли (кроме ERR_INSUFFICIENT_RESOURCES — известная догрузка анимаций этапа 6, считается
// отдельно), игровой цикл жив (кадры идут, крючок отвечает); партия кончилась или вышли в меню — снова Prophecy.
// Итог — JSON в SOAK_OUT (если задан) и в stdout: сид, длительность, действий, экраны, сутки, ошибки.
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const SEED = Number(process.env.SOAK_SEED ?? 13);
const KEYS = ['Escape', 'Enter', 'Backspace', 'F1', 'F2', 'F3', 'F5', 'b', 'n', 'm', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '1', '2', ' ', 'Shift', 'Delete'];
// этап 30, К5: клавиши спринта 4 — лагерь (l), окно построений (t), герой (Alt+h), строй F9…F12, заклинания Insert/Home/End/PgUp/PgDn,
// наборы Ctrl+цифра и вызов набора цифрой (1, 2 — выше), Ctrl+d (убрать выделенных)
KEYS.push('l', 't', 'Alt+h', 'F9', 'F10', 'F11', 'F12', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Control+1', 'Control+2', 'Control+d');

function rand(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 0x100000000; };
}

interface SoakResult { seed: number; ms: number; actions: number; byKind: Record<string, number>; screens: Record<string, number>; restarts: number;
  daysFirst: number | null; daysLast: number | null; errors: string[]; resourceErrors: number; hangs: number }

async function soak(page: Page, ms: number): Promise<SoakResult> {
  const r = rand(SEED), int = (n: number) => Math.floor(r() * n);
  const res: SoakResult = { seed: SEED, ms, actions: 0, byKind: {}, screens: {}, restarts: 0, daysFirst: null, daysLast: null, errors: [], resourceErrors: 0, hangs: 0 };
  // этап 30, К5: SOAK_DUMP=<файл> — снимок партии (байты saveGame, base64) на каждой проверке; первая ошибка страницы — снимок
  // предыдущей проверки и ошибка в файл, прогон кончается (состояние перед падением, как soak-dump node)
  let snap: { save: string | null; screen: string; day: number | null; at: number } | null = null, dumped = false;
  page.on('pageerror', e => {
    res.errors.push(`pageerror: ${String(e)}`);
    if (process.env.SOAK_DUMP && !dumped) { dumped = true; writeFileSync(process.env.SOAK_DUMP, JSON.stringify({ error: String(e), stack: e.stack, actions: res.actions, before: snap }, null, 1)); }
  });
  page.on('console', m => { if (m.type() !== 'error') return; if (m.text().includes('ERR_INSUFFICIENT_RESOURCES')) res.resourceErrors++; else res.errors.push(m.text()); });
  await page.goto('/play.html');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  const box = (await page.locator('#screen').boundingBox())!;
  const at = (x: number, y: number) => ({ x: box.x + (x + 0.5) * box.width / 800, y: box.y + (y + 0.5) * box.height / 600 });
  const click = async (x: number, y: number, button: 'left' | 'right' = 'left') => {
    const p = at(x, y); await page.mouse.move(p.x, p.y); await page.mouse.down({ button }); await page.waitForTimeout(40); await page.mouse.up({ button });
  };
  const theo = <T>(f: string) => page.evaluate(f => { const t = (window as never as { __theo: Record<string, () => unknown> }).__theo; return t[f](); }, f) as Promise<T>;
  const start = async () => { await click(60, 261); await page.waitForTimeout(500); await click(464, 537); await page.waitForTimeout(500); res.restarts++; }; // число: Prophecy, Ok (tests/e2e/game.spec.ts)
  await start();
  const t0 = Date.now();
  let lastCheck = 0;
  while (Date.now() - t0 < ms) {
    const k = r();
    let kind: string;
    if (k < 0.45) { kind = 'click'; await click(int(800), int(600)); } // число: доли действий (своё)
    else if (k < 0.6) { kind = 'rclick'; await click(int(800), int(600), 'right'); } // число: доля
    else if (k < 0.68) { // число: доля — рамка выделения
      kind = 'drag'; const a = at(int(640), 30 + int(500)), b = { x: a.x + 20 + int(200), y: a.y + 20 + int(150) }; // число: окно карты и размер рамки
      await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up(); // число: шагов
    } else if (k < 0.9) { kind = 'key'; await page.keyboard.press(KEYS[int(KEYS.length)]); } // число: доля
    else { kind = 'move'; const p = at(int(800), int(600)); await page.mouse.move(p.x, p.y, { steps: 3 }); } // число: шагов
    res.actions++; res.byKind[kind] = (res.byKind[kind] ?? 0) + 1;
    await page.waitForTimeout(60 + int(250)); // число: пауза «игрока», мс
    if (Date.now() - lastCheck > 5000) { // число: раз в 5 с — цикл жив, экран, сутки
      lastCheck = Date.now();
      const scr = await Promise.race([theo<string>('screen'), new Promise<string>(ok => setTimeout(() => ok('HANG'), 20_000))]); // число: 20 с без ответа — зависание
      if (scr === 'HANG') { res.hangs++; continue; }
      res.screens[scr] = (res.screens[scr] ?? 0) + 1;
      const d = await theo<number | null>('day');
      if (d !== null) { res.daysFirst ??= d; res.daysLast = d; }
      if (process.env.SOAK_DUMP) snap = { save: await theo<string | null>('save'), screen: scr, day: d, at: res.actions };
      if (dumped) break;
      if (scr === 'menu') await start(); // вышли в меню (Exit, конец партии) — новая партия
    }
  }
  return res;
}

const report = (res: SoakResult) => {
  console.log(JSON.stringify(res));
  if (process.env.SOAK_OUT) writeFileSync(process.env.SOAK_OUT, JSON.stringify(res, null, 1));
};

test('автопрогон: случайные клики и клавиши (дымовой)', async ({ page }) => {
  const ms = Number(process.env.SOAK_MS ?? 120_000); // число: 2 минуты
  test.setTimeout(ms + 180_000); // число: запас на загрузку
  const res = await soak(page, ms);
  report(res);
  expect(res.errors).toEqual([]);
  expect(res.resourceErrors).toBe(0); // этап 54: отказы ERR_INSUFFICIENT_RESOURCES — тоже ошибка (после правки Resources.load, кр. 7)
  expect(res.hangs).toBe(0);
  expect(res.actions).toBeGreaterThan(ms / 2000); // число: не реже действия в 2 с
  expect(Object.keys(res.screens).length).toBeGreaterThan(0);
});
