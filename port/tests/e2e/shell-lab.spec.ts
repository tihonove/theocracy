// Дымовой прогон видов этапа 6 в лаборатории (критерий 4): каждый вид-кадр (стартовый экран, заставка, Realm, Save, Load,
// провинция в трёх видах, карта провинции, полосы) открывается в браузере с состоянием каждого происхождения (стартовое,
// сохранение эталона, собранное кодом), а каждое своё состояние этапа (built/realm-*, built/prov-*) — в своём виде;
// кадр не пустой, ошибок на странице нет, все модули — заглушки. (Проект dev: имя файла подходит под «lab.spec.ts».)
import { expect, test, type Page } from '@playwright/test';

const VIEWS: [string, string][] = [
  ['menu', ''], ['intro', '&t=30&dt=100000'], ['realm', ''], ['realm', '&mode=run'], ['save', ''], ['save', '&mode=name'], ['load', ''],
  ['province', ''], ['province', '&v=0'], ['province', '&v=1&panel=1'], ['province', '&v=2'], ['minimap', ''], ['panels', ''],
];
const STATES = ['init', 'oracle/s3-built@X', 'built/prov-crowd'];
const OWN = [
  ...['realm-owners', 'realm-siege', 'realm-mana-full', 'realm-rich', 'realm-unit'].map(s => ['realm', `built/${s}`]),
  ...['prov-empty', 'prov-construction', 'prov-crowd', 'prov-tribes', 'prov-walk', 'prov-far'].map(s => ['province', `built/${s}`]),
  ['minimap', 'built/prov-tribes'],
];

async function open(page: Page, q: string, view: string): Promise<void> {
  await page.goto(`/?${q}`);
  const c = page.locator('canvas#frame');
  await expect(c, q).toHaveAttribute('data-screen', /./, { timeout: 60_000 });
  await expect(page.locator('#frame-status.err'), q).toHaveCount(0);
  const lit = await c.evaluate(el => {
    const d = (el as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 800, 600).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] || d[i + 1] || d[i + 2]) n++; return n;
  });
  expect(lit, q).toBeGreaterThan(view === 'panels' ? 30_000 : 100_000); // число: полосы — узкие; заставка тёмная (≈108 000 непустых), прочие виды — больше
}

test('каждый вид этапа 6 × состояния трёх происхождений открывается без ошибок', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  for (const st of STATES) for (const [v, extra] of VIEWS) await open(page, `view=${v}&state=${st}${extra}`, v);
  // модули при том же адресе (без modules=…) — заглушки: таблица модулей у вида table
  await page.goto('/?view=table&state=init');
  await expect(page.locator('#modules')).toContainText('заглушка', { timeout: 30_000 });
  await expect(page.locator('#modules')).not.toContainText('настоящий');
  expect(errors).toEqual([]);
});

test('свои состояния этапа 6 (built/realm-*, built/prov-*) открываются в своих видах', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  for (const [v, st] of OWN) await open(page, `view=${v}&state=${st}`, v);
  expect(errors).toEqual([]);
});
