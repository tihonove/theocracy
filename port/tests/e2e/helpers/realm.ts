// Этап 57: точка картинки Realm 800×600 → точка кадра W×600 в текущем режиме страницы. Широкий Realm (веб-режим по умолчанию,
// stages/57-realm-wide/out/differences.md): строки полос (верхняя, линия, нижняя) разрезаны — левее разреза на месте, правее
// — + (W − 800); прочие строки (карта, окна) — по центру (+ cx). Чёрные поля (?realmfill=black) и классика — всё + cx.
// Разрезы берутся у самой страницы (theo — отладочный крючок, только чтение), не из чисел теста.
import type { Page } from '@playwright/test';

export type Pt = { x: number; y: number };

/** Широкий Realm, если он выбран, уже на экране (камень боков собирается заранее, кусками ~0,5 с — до того Realm с чёрными
 *  полями): иначе точка, посчитанная до готовности, разошлась бы с кадром. */
export const realmShown = (page: Page): Promise<unknown> => page.waitForFunction(() => {
  const t = (window as never as { theo: { realmFill: string; frameWidth(): number; pointerFullWidth(): boolean; shell: { screen: string } } }).theo;
  return t.shell.screen === 'realm' && (t.realmFill !== 'wide' || t.frameWidth() === 800 || t.pointerFullWidth()); // число: кадр классики
}, null, { timeout: 60_000 }); // число: мс — страховка

/** Точка кадра для точки (x, y) картинки Realm 800×600 — на экране Realm (ждёт realmShown). */
export const realmPoint = async (page: Page, x: number, y: number): Promise<Pt> => { await realmShown(page); return page.evaluate(([x, y]) => {
  const t = (window as never as { theo: { frameWidth(): number; pointerFullWidth(): boolean; shell: { screen: string };
    realmWideBg?: { wide: { cx: number; cuts: Int32Array } | null } | null } }).theo;
  const W = t.frameWidth(), cx = (W - 800) / 2; // число: картинка 800
  const m = t.shell.screen === 'realm' && t.pointerFullWidth() ? t.realmWideBg?.wide ?? null : null;
  if (!m) return { x: x + cx, y };
  const c = m.cuts[y];
  return { x: c < 0 ? x + m.cx : x < c ? x : x + W - 800, y }; // число: то же
}, [x, y] as const); };

/** Точка кадра W×600 → точка страницы (середина пикселя). */
export async function framePoint(page: Page, p: Pt): Promise<Pt> {
  const c = page.locator('#screen'), b = (await c.boundingBox())!, w = await c.evaluate(e => (e as HTMLCanvasElement).width);
  return { x: b.x + (p.x + 0.5) * b.width / w, y: b.y + (p.y + 0.5) * b.height / 600 }; // число: высота кадра
}
