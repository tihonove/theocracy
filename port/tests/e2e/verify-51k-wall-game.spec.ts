// Этап 51, кусок К, критерий 10 — вводом на /play.html (мышь и клавиши, как играет человек, классический режим 800×600):
// обрушение стены М11 видно играющему. Состояние — k51/k-wall (before.tsg эталона: копейщик №47 с Symbol of Power в (105, 303)).
// Load → правый щелчок по городу 2 → Ok окон М11 → рамка вокруг №47, правый щелчок в центр тайла ключа (117, 297) → стрелками
// камера на стену → пока идёт анимация cWallDestruct (Province.wallUfo, кадры 0…31) — снимки холста с кадром объекта в той же
// оценке (между кадрами страницы): пиксели кадра walldestruct.sp0 в мировых координатах = стоп-кадру эталона с тем же кадром
// объекта (сцена k-wall, stages/51-verify-tails-2/src/k_wall.py). Затем объект снят, тайлы сменились (М12 +0x3c = 1).
// node-двойник — tests/verify-51k-wall.test.ts. Крючок theo — только чтение.
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../../../stages/2-resources/out/loaders/src/node/pngread.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const OK = [463, 537] as const; // кнопка Ok окна миссии
const TOWN2 = [196, 139] as const; // город 2 на карте Realm
const CARRIER = 47; // число: копейщик с Symbol of Power
const KEY = { x: 117, y: 297 }; // число: центр тайла ключа (0x27, 99)
const WALL = { x: 0xecf, y: 0xb21 }; // число: точка cWallDestruct (DAT_08660ca0/ca4)
const SPRITE = { x: WALL.x - 1, y: WALL.y - 45, w: 200, h: 150 }; // число: охват кадров walldestruct.sp0 в мире
const SCENE = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '51-verify-tails-2/k/scenes/k-wall');
const REC = fileURLToPath(new URL('../../../stages/51-verify-tails-2/out/records-k/k-wall.json', import.meta.url));

interface KShot { pf: number; wall: { counter: number } | null; view: [number, number]; near: [number, number, number, number][]; file: string }
const shots = (): KShot[] => (JSON.parse(readFileSync(REC, 'utf8')).events.find((e: { kind: string }) => e.kind === 'anim')?.shots ?? []) as KShot[];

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
type T = { theo: { missionWins: { modal: boolean }; shell: { screen: string; prov: { view: { x: number; y: number }; selectedMen: number[] } | null };
  game: { state: { mapEdits?: { cells: unknown[] } | null; save: { game: { missions: { missions: { extra: number[] }[] }; realm: { provinces: { items: { men: L[]; wallUfo?: { counter: number } | null }[] } } } } } } } };
const look = (page: Page) => page.evaluate(([n]) => {
  const t = (window as never as T).theo, g = t.game.state.save.game, p = g.realm.provinces.items[2];
  const m = p.men.flatMap(l => (l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : [])).find(x => x.index === n)!;
  return { screen: t.shell.screen, modal: t.missionWins.modal, view: t.shell.prov?.view ?? null, sel: [...(t.shell.prov?.selectedMen ?? [])],
    man: { x: m.x, y: m.y }, m12: g.missions.missions[11].extra[0] ?? 0, edits: t.game.state.mapEdits?.cells.length ?? 0, wall: p.wallUfo?.counter ?? null };
}, [CARRIER] as const);
const screenOf = (v: { x: number; y: number }, m: { x: number; y: number }) => ({ x: 32 * m.x - (m.y & 1 ? 16 : 0) + 16 - v.x, y: 10 * m.y - v.y + 30 }); // число: клетка людей → экран

/** Стрелками — камера так, чтобы точки экрана `f(view)` были в окне карты (640 — справа панель). */
async function scrollTo(page: Page, pts: (v: { x: number; y: number }) => { x: number; y: number }[]) {
  for (let k = 0; k < 120; k++) { // число: нажатий
    const s = pts((await look(page)).view!);
    const key = Math.min(...s.map(p => p.x)) < 20 ? 'ArrowLeft' : Math.max(...s.map(p => p.x)) > 620 ? 'ArrowRight'
      : Math.min(...s.map(p => p.y)) < 50 ? 'ArrowUp' : Math.max(...s.map(p => p.y)) > 560 ? 'ArrowDown' : null; // число: поля окна
    if (!key) return;
    await page.keyboard.down(key); await page.waitForTimeout(120); await page.keyboard.up(key); await page.waitForTimeout(150);
  }
  throw new Error(`камера не дошла: ${JSON.stringify(await look(page))} ${JSON.stringify(pts((await look(page)).view!))}`);
}

test.skip(!existsSync(REC) || !existsSync(join(SCENE, 'before.tsg')), 'нет сцены эталона k-wall');

test('кр. 10, k-wall: стена М11 рушится анимацией — кадры холста = стоп-кадрам эталона', async ({ page }, info) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  const byCounter = new Map(shots().filter(x => x.wall).map(x => [x.wall!.counter, x]));
  await page.goto(`/?view=play&state=k51/k-wall&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: k51/k-wall', { timeout: 120_000 });
  const file = info.outputPath('k-wall.tsg');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  await dl.saveAs(file);
  await page.goto('/play.html?mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await clickAt(page, TOWN2[0], TOWN2[1], 'right');
  for (let k = 0; k < 200; k++) { // число: ≈ 1 мин
    const l = await look(page);
    if (l.screen === 'game' && l.view && !l.modal) break;
    if (l.modal) await clickAt(page, OK[0], OK[1]); else await page.waitForTimeout(300);
  }
  // приказ: рамка вокруг №47, правый щелчок в центр тайла ключа
  const l0 = await look(page);
  await scrollTo(page, v => [screenOf(v, l0.man), screenOf(v, KEY)]);
  for (let k = 0; k < 4 && !(await look(page)).sel.includes(CARRIER); k++) { // число: попыток рамки
    const a = screenOf((await look(page)).view!, (await look(page)).man);
    await dragAt(page, a.x - 30, a.y - 40, a.x + 30, a.y + 16);
  }
  expect((await look(page)).sel).toEqual([CARRIER]);
  const b = screenOf((await look(page)).view!, KEY);
  await clickAt(page, b.x, b.y, 'right');
  { const c = await pt(page, 320, 588); await page.mouse.move(c.x, c.y); } // курсор — на нижнюю полосу, не у края (у края окна — прокрутка)
  // камера на стену (весь охват спрайта в окне)
  await scrollTo(page, v => [{ x: SPRITE.x - v.x, y: SPRITE.y - v.y + 30 }, { x: SPRITE.x + SPRITE.w - v.x, y: SPRITE.y + SPRITE.h - v.y + 30 }]);
  expect((await look(page)).wall).toBeNull();
  // кадры анимации: холст и кадр объекта — одной оценкой
  const q = (r: number, g: number, b2: number) => (Math.round(r * 31 / 255) << 11) | (Math.round(g * 63 / 255) << 5) | Math.round(b2 * 31 / 255); // число: → 565
  // в опросе — только снять холст (декод PNG эталона медленнее кадра игры), сверка — после
  const got = new Map<number, string>();
  let began = false;
  await expect.poll(async () => {
    const r = await page.evaluate(([x, y, w, h]) => {
      const t = (window as never as T).theo, c = document.querySelector('#screen') as HTMLCanvasElement;
      const v = t.shell.prov!.view, u = t.game.state.save.game.realm.provinces.items[2].wallUfo;
      if (!u) return { counter: null, px: '' };
      const d = c.getContext('2d')!.getImageData(x - v.x, y - v.y + 30, w, h).data;
      let px = ''; // RGB565 строкой — быстрее передать, чем массив RGBA
      for (let i = 0; i < d.length; i += 4) px += String.fromCharCode((Math.round(d[i] * 31 / 255) << 11) | (Math.round(d[i + 1] * 63 / 255) << 5) | Math.round(d[i + 2] * 31 / 255)); // число: → 565
      return { counter: u.counter, px };
    }, [SPRITE.x, SPRITE.y, SPRITE.w, SPRITE.h] as const);
    if (r.counter !== null && byCounter.has(r.counter) && !got.has(r.counter)) got.set(r.counter, r.px);
    if (r.counter !== null) began = true;
    return began && r.counter === null;
  }, { timeout: 90_000, intervals: [5] }).toBe(true); // объект появился и снят
  const seen = new Map<number, number>();
  for (const [k, px] of got) {
    const o = byCounter.get(k)!;
    const png = decodePng(new Uint8Array(readFileSync(join(SCENE, o.file))));
    const men = o.near.map(([, mx, my]) => ({ x: 32 * mx - (my & 1 ? 16 : 0) + 16 - 24, y: 10 * my - 50, w: 48, h: 64 })); // число: фигура человека в мире
    let eq = 0, n = 0;
    for (let y = 0; y < SPRITE.h; y++) for (let x = 0; x < SPRITE.w; x++) {
      const X = SPRITE.x + x, Y = SPRITE.y + y;
      if (men.some(m => X >= m.x && Y >= m.y && X < m.x + m.w && Y < m.y + m.h)) continue;
      const sx = X - o.view[0], sy = Y - o.view[1] + 30; // число: окно карты с y = 30
      if (sx < 0 || sy < 30 || sx >= 640 || sy >= 576) continue; // число: окно карты 640×546
      const i = (y * SPRITE.w + x) * 4, j = (sy * png.width + sx) * 4; // число: RGBA
      n++; if (px.charCodeAt(i >> 2) === q(png.rgba[j], png.rgba[j + 1], png.rgba[j + 2])) eq++;
    }
    seen.set(k, eq / n);
  }
  expect((await look(page)).m12).toBe(1);
  expect((await look(page)).edits).toBe(3); // число: FUN_08215c30 — 3 клетки карты
  await info.attach('wall-down', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  console.log([...seen].map(([k, v]) => `${k}: ${v.toFixed(4)}`).join(' '));
  expect(seen.size).toBeGreaterThan(3); // число: снятых кадров анимации
  for (const [k, v] of seen) expect(v, `кадр ${k}`).toBeGreaterThan(0.98); // число: доля (люди у стены — по времени)
  expect(errors).toEqual([]);
});
