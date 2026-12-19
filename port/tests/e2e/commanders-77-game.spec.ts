// Этап 77, замечание человека 47 (stages/77-commanders-stuck/out/research-browser.md) — путь человека на /play.html, веб-режим,
// мышью: его сохранение save07 (work/human-saves, в git нет — без него тест пропущен) → Load → слот 1 → Realm → правый щелчок
// по провинции 35 (под атакой: войско человека — 6 командиров Comm1 с отрядами — стоит у входа 1) → вход. Щелчок по командиру
// 760 (отряд из 32 лучников, стоит в середине войска: все 8 соседних клеток заняты своими) → правый щелчок по земле → manMove.
// Командир должен пойти (у оригинала запрос пути командира с подчинёнными не проверяет «зажат ли» — FUN_08153360 с флагом 0
// из FUN_0809c660, stages/8-combat/out/mechanics.md §3.4 📖). До правки: rsState 4 (отказ) каждые 10 кадров, стоит вечно,
// отряд — тоже; одиночка в ту же точку идёт. Крючок theo — только чтение.
//   E2E_PORT=5301 npx playwright test -c playwright.c77.config.ts
import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { entered, ready, settled, untilFrames } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const SAVE07 = `${process.env.HOME}/workspace/theocracy/work/human-saves/save07.tsg`;
const PROV = 35, COMM = 760, SINGLE = 4426; // число: провинция под атакой в save07; командир (32 подчинённых); лучник-одиночка
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
const MAP_TOP = 23; // число: верх карты Realm (feedback-48-game)

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function framePt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickPage(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
const clickPic = async (page: Page, x: number, y: number) => clickPage(page, await framePt(page, x + ((await canvasW(page)) - 800) / 2, y)); // число: картинка 800

type M = { index: number; caste: number; x: number; y: number; cur: number[]; combat?: { mv: { rsState: number } } };
type Theo = { theo: { shell: { prov: { view: { x: number; y: number }; selectedMen: number[] } }; log: { type: string; command?: { type: string; men?: number[] } }[];
  game: { state: { save: { game: { realm: { crosses: { items: { fields: number[] }[] }; provinces: { items: { town: number; men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } } } };
/** Человек игрока: клетка, точка на кадре (центр клетки людей 32×20, окно карты с y = 30), состояние запроса пути. */
const man = (page: Page, i: number) => page.evaluate(([prov, i]) => {
  const t = (window as never as Theo).theo, v = t.shell.prov.view, l = t.game.state.save.game.realm.provinces.items[prov].men[0];
  const all = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];
  const m = all.find(x => x.index === i)!;
  const g = l.groups.find(x => x.leader.index === i);
  return { x: m.x, y: m.y, rs: m.combat?.mv.rsState ?? -1, members: g ? g.members.map(x => ({ i: x.index, x: x.x, y: x.y })) : [],
    sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, sy: m.y * 10 + 30 - v.y }; // число: клетка людей 32×20
}, [PROV, i] as const);

async function enter35(page: Page) {
  await page.setViewportSize(WEB);
  await page.goto('/play.html?mute&web');
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(SAVE07);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 20_000 });
  await clickPic(page, 43, 291); // Load
  await ready(page, 'load', 30_000);
  await clickPic(page, 400, 156); // слот 1
  await ready(page, 'realm', 60_000);
  await settled(page);
  const town = await page.evaluate(p => { const r = (window as never as Theo).theo.game.state.save.game.realm; return r.crosses.items[r.provinces.items[p].town].fields; }, PROV);
  await clickPage(page, await framePoint(page, await realmPoint(page, town[0]!, town[1]! + MAP_TOP)), 'right'); // город 35 — вход (под атакой)
  await ready(page, 'game', 120_000);
  await entered(page, PROV);
  await untilFrames(page, 12);
}

/** Щелчок по человеку (середина рамки над центром клетки), правый щелчок в точку кадра; ждёт `frames` кадров. */
async function orderOne(page: Page, i: number, to: { x: number; y: number }, frames: number) {
  const m = await man(page, i);
  await clickPage(page, await framePt(page, m.sx, m.sy - 12)); // число: середина рамки над центром клетки
  await untilFrames(page, 2);
  expect(await page.evaluate(() => (window as never as Theo).theo.shell.prov.selectedMen)).toEqual([i]);
  const n = await page.evaluate(() => (window as never as Theo).theo.log.length);
  await clickPage(page, await framePt(page, to.x, to.y), 'right');
  await untilFrames(page, 2);
  const sent = await page.evaluate(n => (window as never as Theo).theo.log.slice(n).filter(x => x.type === 'command').map(x => x.command!), n);
  expect(sent.map(c => [c.type, c.men])).toEqual([['manMove', [i]]]);
  await untilFrames(page, frames);
  return { before: m, after: await man(page, i) };
}

test('замечание 47 (веб-режим, save07, пр. 35): командир с отрядом в гуще войска идёт по приказу', async ({ page }) => {
  test.skip(!existsSync(SAVE07), 'нет сохранения человека');
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await enter35(page);
  const W = await canvasW(page);
  // песок справа внизу от войска (кадр W×600)
  const to = { x: Math.round(W * 0.62), y: 430 }; // число: точка земли в окне карты
  const { before, after } = await orderOne(page, COMM, to, 96); // число: 8 с кадров провинции
  await page.screenshot({ path: test.info().outputPath('commander-760.png') });
  expect(after.rs, 'запрос пути командира — не отказ (4)').not.toBe(4); // число: RS.fail
  expect({ x: after.x, y: after.y }, 'командир сдвинулся').not.toEqual({ x: before.x, y: before.y });
  const moved = after.members.filter(a => { const b = before.members.find(x => x.i === a.i); return b && (b.x !== a.x || b.y !== a.y); });
  expect(moved.length, 'отряд идёт за командиром').toBeGreaterThan(before.members.length / 2);
  // одиночка в ту же точку идёт (и до правки)
  const s = await orderOne(page, SINGLE, to, 48); // число: кадров
  expect({ x: s.after.x, y: s.after.y }).not.toEqual({ x: s.before.x, y: s.before.y });
  expect(errors).toEqual([]);
});
