// Этап 100, замечание человека 60 (stages/100-battle-reenter/out/research.md): «зашёл в провинцию и победил, выхожу в Realm и
// нажимаю обратно на провинцию — как будто запускается бой, играет боевая музыка, при выходе спрашивается, что делать с боем;
// после этого все юниты выстраиваются в центр». Путь человека на /play.html, классика и веб-режим: сохранение сцены набора d
// эталона (своя 25: 15 мечников игрока против 4 мечников Axocopan — work/100-battle-reenter/d-save/save00.tsg, собирает порт,
// tests/battle-reenter-100-oracle.test.ts) → Load → правый щелчок по 25 → бой без приказов до окна итогов → Return → Realm →
// правый щелчок по 25: музыка — мир, бой не начался → Escape — сразу Realm (окна выхода нет), люди на местах → ещё раз.
import { existsSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint, type Pt } from './helpers/realm.ts';

const SCENE = `${process.env.HOME}/workspace/theocracy/work/100-battle-reenter/d-save/save00.tsg`;
const HOME = { x: 421, y: 352 }; // число: провинция 25 на карте Realm (эталон: rclick 421 352)
const PROV = 25; // число: Halls of Freedom
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)

type Man = { index: number; x: number; y: number; cur: number[]; doing: number };
type Hooks = { theo: { musicScreen(): string | null; shell: { screen: string; windows?: { battleStat?: unknown; provExit?: unknown } | null };
  game: { state: { screen: { kind: string; frames?: number }; save: { game: { realm: { provinces: { items: { owner: number; men: { groups: { leader: Man; members: Man[] }[]; singles: Man[] }[]; combat?: { battle?: { situation: boolean } } }[] } } } } } } | null } };
const look = (page: Page) => page.evaluate((prov) => {
  const t = (window as never as Hooks).theo, p = t.game?.state.save.game.realm.provinces.items[prov];
  const men = p ? [...p.men[0].groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0].singles] : [];
  return {
    screen: t.shell.screen, music: t.musicScreen(), stat: !!t.shell.windows?.battleStat, exit: !!t.shell.windows?.provExit,
    battle: !!p?.combat?.battle?.situation, owner: p?.owner,
    pos: men.filter(m => m.cur[0] > 0 && m.doing !== 10).map(m => `${m.index}:${m.x},${m.y}`).sort().join(' '), // число: doing 10 — призрак
  };
}, PROV);
async function click(page: Page, p: Pt, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(400); // число: мс
}
async function picPt(page: Page, x: number, y: number) {
  const w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  return framePoint(page, { x: x + (w - 800) / 2, y }); // число: картинка 800
}
const enter = async (page: Page) => { await click(page, await framePoint(page, await realmPoint(page, HOME.x, HOME.y)), 'right'); await ready(page, 'game', 30_000); };

async function humanPath(page: Page, info: TestInfo, web: boolean) {
  const shot = (n: string) => page.screenshot({ path: info.outputPath(`${web ? 'web' : 'classic'}-${n}.png`) });
  if (web) await page.setViewportSize(WEB);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(SCENE);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await click(page, await picPt(page, 43, 291)); // число: Load
  await ready(page, 'load', 30_000);
  await click(page, await picPt(page, 400, 156)); // число: слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
  await enter(page);
  await expect.poll(async () => (await look(page)).music, { timeout: 30_000 }).toBe('battle'); // бой: режим 2
  await shot('battle');
  await expect.poll(async () => (await look(page)).stat, { timeout: 300_000, intervals: [1000] }).toBe(true); // окно итогов
  await shot('battlestat');
  await page.keyboard.press('Enter'); // cVOBattleStat: Return — Ok
  await ready(page, 'realm', 30_000);
  await settled(page);
  const after = await look(page);
  expect(after.owner).toBe(0);
  for (const round of [1, 2]) {
    await enter(page);
    await page.waitForTimeout(3000); // число: мс — провинция живёт
    const inside = await look(page);
    await shot(`reenter-${round}`);
    expect.soft(inside.music, 'музыка мира (режим 3), не боевая').toBe('province');
    expect.soft(inside.battle, 'бой не начался').toBe(false);
    expect.soft(inside.pos, 'люди на своих местах').toBe(after.pos);
    await page.keyboard.press('Escape'); await page.waitForTimeout(800); // число: мс
    const out = await look(page);
    await shot(`escape-${round}`);
    expect.soft(out.exit, 'окна «что делать с боем» нет').toBe(false);
    expect(out.screen, 'Escape — сразу Realm').toBe('realm');
    await settled(page);
    expect((await look(page)).pos).toBe(after.pos);
  }
}

test.skip(!existsSync(SCENE), `нет ${SCENE} — THEO_WRITE_D=1 npx vitest run tests/battle-reenter-100-oracle.test.ts`);
test('классика: победа в своей 25 → Realm → снова в 25 — мир, Escape сразу в Realm', async ({ page }, info) => { await humanPath(page, info, false); });
test('веб-режим: то же', async ({ page }, info) => { await humanPath(page, info, true); });
