// Этап 41, кусок Д (остаток критерия 11) — вводом на /play.html (мышь и клавиши, как играет человек): стена М11 рушится на
// экране, и человек проходит сквозь пролом. Состояние — d41/d-wall (before.tsg эталона: копейщик №47 с Symbol of Power
// отведён в (105, 303)). Крючок theo — только чтение. node-двойник — tests/verify-41d-wall.test.ts.
//  1) Load → правый щелчок по городу 2 → Ok окна М11 → стрелками камера на пролом: земля у пролома = кадру эталона «до»
//     (run-wall-before.png сцены d-wall) — стена стоит;
//  2) рамка вокруг №47, правый щелчок в (117, 297) (центр тайла ключа) — он идёт, стена рушится (М12 +0x3c = 1), земля у
//     пролома = кадру эталона «после» (run-wall-after.png) ✅ d-wall;
//  3) правый щелчок в (123, 279) за стеной — №47 идёт сквозь пролом (клетки тайла (0x28, 0x60)) и доходит ✅ d-wall.
// Сравнение земли — в мировых координатах (камеры у порта и эталона разные): прямоугольник 200×100 у тайла (0x28, 0x60).
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { decodePng } from '../../../stages/2-resources/out/loaders/src/node/pngread.ts';
import { entered, pollFrames, settled, untilFrames, WALL_GUARD_MS } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const OK = [463, 537] as const; // кнопка Ok окна миссии
const TOWN2 = [196, 139] as const; // город 2 на карте Realm
const CARRIER = 47; // число: копейщик с Symbol of Power
const KEY = { x: 117, y: 297 }, BEYOND = { x: 123, y: 279 }; // число: центр тайла ключа (0x27, 99); клетка за стеной
const BREACH = new Set(['120,288', '121,286', '121,287', '121,288', '121,289', '121,290', '122,287', '122,288', '122,289']); // число: клетки тайла (0x28, 0x60)
const WORLD = { x: 0x28 * 96 + 48 - 100, y: 0x60 * 30 - 50, w: 200, h: 100 }; // число: мир ближнего вида у тайла (0x28, 0x60)
// Углы прямоугольника WORLD в клетках людей (32 × 10): камера держит в окне карты весь прямоугольник, а не одну клетку пролома —
// иначе при камере правее его край уходил за x = 640 (боковая панель), и «после» давало 0,87 (этап 51, part-fix-e2e.md);
// указатель мыши перед сравнением — с карты (groundMatch); пролетающая птица (кадр 0,984) — опрос до её ухода.
const GROUND_CELLS = [{ x: 118, y: 283 }, { x: 125, y: 293 }]; // число: ⌊3788/32⌋, ⌊2830/10⌋; ⌈3988/32⌉, ⌈2930/10⌉
const SCENE = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '41-verify-tails/d/scenes/d-wall');
// Этап 54: пределы ожиданий — в кадрах провинции (ходьба, анимация обрушения, пролёт птицы идут кадрами cProvince::Do; часы
// страницы — rAF, под нагрузкой кадров в секунду меньше): прежний предел в секундах × 12 кадров/с — тот же, что без нагрузки.
// Замер под нагрузкой (S54_FRAMES=1; stages/54-e2e-stable/out/part-b.md) — в скобках.
const F_WALK = 720, F_M12 = 240, F_WALL_ANIM = 240, F_GROUND = 360; // число: 60 с, 20 с, 20 с, 30 с (замер 116/80, 2, 20, 0 кадров)
const ORACLE = { before: { file: 'run-wall-before.png', view: { x: 3663, y: 2677 } }, after: { file: 'run-wall-after.png', view: { x: 3471, y: 2677 } } }; // число: камера кадров эталона (событие shot)

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
async function dragAt(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const a = await pt(page, x0, y0), b = await pt(page, x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(80);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 3 }); await page.waitForTimeout(80);
  await page.mouse.up(); await page.waitForTimeout(200);
}
type M = { index: number; x: number; y: number };
type L = { groups: { leader: M; members: M[] }[]; singles: M[] } | null;
type T = { theo: { missionWins: { modal: boolean; info: { text: string } | null }; shell: { screen: string; prov: { view: { x: number; y: number }; selectedMen: number[] } | null };
  game: { state: { mapEdits?: { cells: unknown[] } | null; save: { game: { missions: { missions: { extra: number[] }[] }; realm: { provinces: { items: { men: L[]; wallUfo?: { counter: number } | null }[] } } } } } } } };
const look = (page: Page) => page.evaluate(([n]) => {
  const t = (window as never as T).theo, g = t.game.state.save.game, p = g.realm.provinces.items[2];
  const m = p.men.flatMap(l => (l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : [])).find(x => x.index === n)!;
  return { screen: t.shell.screen, modal: t.missionWins.modal, text: t.missionWins.info?.text ?? null, view: t.shell.prov?.view ?? null,
    sel: [...(t.shell.prov?.selectedMen ?? [])], man: { x: m.x, y: m.y }, m12: g.missions.missions[11].extra[0] ?? 0, edits: t.game.state.mapEdits?.cells.length ?? 0, wall: p.wallUfo?.counter ?? null };
}, [CARRIER] as const);
const screenOf = (v: { x: number; y: number }, m: { x: number; y: number }) => ({ x: 32 * m.x - (m.y & 1 ? 16 : 0) + 16 - v.x, y: 10 * m.y - v.y + 30 }); // число: клетка людей → экран

/** Земля у пролома: доля пикселей холста (565), совпавших с кадром эталона в тех же мировых координатах. */
async function groundMatch(page: Page, which: keyof typeof ORACLE): Promise<number> {
  // указатель мыши рисуется в кадр: после стрелок он мог оказаться над прямоугольником — на нижнюю полосу (не у края: прокрутка)
  { const c = await pt(page, 320, 588); await page.mouse.move(c.x, c.y); await page.waitForTimeout(300); } // число: нижняя полоса
  const v = (await look(page)).view!;
  const px = await page.evaluate(([x, y, w, h]) => {
    const c = document.querySelector('#screen') as HTMLCanvasElement;
    return Array.from(c.getContext('2d')!.getImageData(x, y, w, h).data);
  }, [WORLD.x - v.x, WORLD.y - v.y + 30, WORLD.w, WORLD.h] as const); // число: окно карты с y = 30
  const o = ORACLE[which], png = decodePng(new Uint8Array(readFileSync(join(SCENE, o.file))));
  const q = (r: number, g: number, b: number) => (Math.round(r * 31 / 255) << 11) | (Math.round(g * 63 / 255) << 5) | Math.round(b * 31 / 255); // число: → 565
  let eq = 0;
  for (let y = 0; y < WORLD.h; y++) for (let x = 0; x < WORLD.w; x++) {
    const i = (y * WORLD.w + x) * 4, X = WORLD.x - o.view.x + x, Y = WORLD.y - o.view.y + 30 + y, j = (Y * png.width + X) * 4; // число: RGBA, окно y = 30
    if (q(px[i], px[i + 1], px[i + 2]) === q(png.rgba[j], png.rgba[j + 1], png.rgba[j + 2])) eq++;
  }
  return eq / (WORLD.w * WORLD.h);
}

/** Стрелками — камера так, чтобы клетки `cells` были в окне карты (640 — справа может быть панель). */
async function scrollTo(page: Page, cells: { x: number; y: number }[]) {
  for (let k = 0; k < 120; k++) { // число: нажатий
    const v = (await look(page)).view!, s = cells.map(c => screenOf(v, c));
    const key = Math.min(...s.map(p => p.x)) < 70 ? 'ArrowLeft' : Math.max(...s.map(p => p.x)) > 570 ? 'ArrowRight'
      : Math.min(...s.map(p => p.y)) < 130 ? 'ArrowUp' : Math.max(...s.map(p => p.y)) > 470 ? 'ArrowDown' : null; // число: поля окна
    if (!key) return;
    // этап 54: камера шагает в кадр провинции — держать клавишу 1 кадр (было 120 мс: под нагрузкой 0 кадров), после — 2 кадра
    // (было 150 мс ≈ 2 кадра: остаток скорости kv ÷2 за кадр), чтобы следующий шаг цикла видел сдвинутую камеру
    await page.keyboard.down(key); await untilFrames(page, 1); await page.keyboard.up(key); await untilFrames(page, 2);
  }
  throw new Error('камера не дошла');
}

/** Приказ «идти» мышью: рамка вокруг №47, правый щелчок по клетке; путь — клетки по опросу, до прихода. */
async function walk(page: Page, to: { x: number; y: number }): Promise<string[]> {
  const l = await look(page);
  await scrollTo(page, [l.man, to]);
  for (let k = 0; k < 4 && !(await look(page)).sel.includes(CARRIER); k++) { // число: попыток рамки
    const a = screenOf((await look(page)).view!, (await look(page)).man);
    await dragAt(page, a.x - 30, a.y - 40, a.x + 30, a.y + 16);
  }
  expect((await look(page)).sel).toEqual([CARRIER]);
  const b = screenOf((await look(page)).view!, to);
  await clickAt(page, b.x, b.y, 'right');
  const path: string[] = [];
  expect(await pollFrames(page, async () => {
    const m = (await look(page)).man, c = `${m.x},${m.y}`;
    if (path.at(-1) !== c) path.push(c);
    return c;
  }, c => c === `${to.x},${to.y}`, { what: `ходьба №47 к ${to.x},${to.y}`, frames: F_WALK, interval: 40 })).toBe(`${to.x},${to.y}`);
  return path;
}

test('кр. 11, d-wall: стена М11 рушится на экране, правым щелчком №47 проходит сквозь пролом', async ({ page }, info) => {
  test.setTimeout(3 * WALL_GUARD_MS); // этап 54: страховка (вход + ожидания в кадрах провинции)
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  // лаборатория → .tsg → /play.html → Load
  await page.goto(`/?view=play&state=d41/d-wall&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: d41/d-wall', { timeout: 120_000 });
  const file = info.outputPath('d-wall.tsg');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  await dl.saveAs(file);
  await page.goto('/play.html?mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await settled(page); // этап 54: подписи слотов читаются из IndexedDB в очереди страницы — щелчок по пустому слоту пропадает
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  // 1) вход в 2, окна М11 — Ok
  await clickAt(page, TOWN2[0], TOWN2[1], 'right');
  for (const t0 = Date.now(); Date.now() - t0 < WALL_GUARD_MS;) { // этап 54: вход — загрузка файлов и окна, не кадры; предел — страховка
    const l = await look(page);
    if (l.screen === 'game' && l.view && !l.modal) break;
    if (l.modal) await clickAt(page, OK[0], OK[1]); else await page.waitForTimeout(300);
  }
  await entered(page, 2); // число: провинция 2 — вошли (иначе look().view! ниже)
  await scrollTo(page, GROUND_CELLS); // весь прямоугольник сравнения — в окне карты
  await page.waitForTimeout(500);
  expect((await look(page)).m12).toBe(0);
  // птицы (cBird — вид, положение — функция кадра с входа, этап 25) пролетают над прямоугольником: у эталона кадр снят в другой
  // кадр провинции — ждём, пока птица уйдёт (опрос, а не одно сравнение; стена и тайлы за это время не меняются)
  expect(await pollFrames(page, () => groundMatch(page, 'before'), r => r > 0.99, { what: 'земля «до»', frames: F_GROUND })).toBeGreaterThan(0.99); // число: стена стоит — как у эталона
  await info.attach('1-wall-standing', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  // 2) №47 к ключу — стена рушится
  await walk(page, KEY);
  expect(await pollFrames(page, async () => (await look(page)).m12, v => v === 1, { what: 'М12 +0x3c', frames: F_M12 })).toBe(1);
  expect((await look(page)).edits).toBe(3); // число: FUN_08215c30 — 3 клетки карты
  // этап 51 (кусок К): cWallDestruct живёт всю анимацию (кадры 0…31, Province.wallUfo) и рисуется сложением поверх пролома;
  // тайлы меняются на кадре 10, а кадр эталона «после» снят, когда объекта уже нет — сверяем землю после конца анимации
  // (ожидание по состоянию, а не таймаут: объект снят со списка)
  expect(await pollFrames(page, async () => (await look(page)).wall, w => w === null, { what: 'cWallDestruct снят', frames: F_WALL_ANIM })).toBeNull();
  await scrollTo(page, GROUND_CELLS); // весь прямоугольник сравнения — в окне карты
  await page.waitForTimeout(500);
  await info.attach('2-wall-down', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(await pollFrames(page, () => groundMatch(page, 'after'), r => r > 0.99, { what: 'земля «после»', frames: F_GROUND })).toBeGreaterThan(0.99); // число: ✅ кадр эталона после сноса (птицы — см. выше)
  expect(await groundMatch(page, 'before')).toBeLessThan(0.8); // число: стены нет
  // 3) сквозь пролом за стену
  const path = await walk(page, BEYOND);
  expect(path.some(c => BREACH.has(c)), path.join(' ')).toBe(true);
  await info.attach('3-through-breach', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
