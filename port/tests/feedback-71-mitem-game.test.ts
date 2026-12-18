// Этап 71, замечание 39, второй заход — с файлами игры (stages/71-feedback-15/out/research-39.md, «Второй заход»): предметы на
// земле (cMitemObj, каста 5, «племя» 9) в кадре — подставка mipic.sp0 и предмет mitem.sp0 (cMitemObj::vslot46 0x8242240 📖),
// а не фигурка человека magicitem_stand.spn (её человек и принял за «ювелиров, которые не мои»); счётчик кадра +0x210 крутится
// (cMitemObj::vslot53 0x8242a00); щелчок по предмету никого не выделяет (не свой), по своему ювелиру рядом — выделяет его.
// Состояние каталога built/fb71-mitem; сохранения человека save01/save02 (столица 25: 16 предметов) — с пропуском без файла.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { provInputIdle, provMouseDown, provMouseUpHit, type ProvCamLike, type ProvinceCtx } from '../src/app/province-input.ts';
import { AppSession } from '../src/app/session.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';
import { menOf, type GameState, type Man, type Province } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { decodePng } from '@loaders/node/pngread.ts';
import { blit, createFrame, frameToRgba, Resources } from '../src/view/index.ts';
import { cellCenter, MAN_H, MAN_W, manRect, mapWindow, MITEM_FILES, paintProvinceScreen, peopleFiles, peopleOnScreen, sceneMap, screenFiles } from '../src/view/province/index.ts';
import { manInForest } from '../src/view/province/fog.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB71_JEWELER, FB71_MITEM_AT, FB71_MITEM_FOREST_AT, FB71_STATES } from '../states/built/feedback-71.ts';

const HOME = 25, PLAYER = 0, MITEM = 5, ITEMS = 9; // число: столица 25, племя игрока, каста cMitemObj, «племя» предметов
const files = diskFiles();
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
const HUMAN_SAVES = ['save01.tsg', 'save02.tsg'].filter(n => existsSync(`${HUMAN}/${n}`));
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (HUMAN_SAVES.includes(n) ? new Uint8Array(readFileSync(`${HUMAN}/${n}`)) : null),
};
const cat = buildCatalog(readOracleDescs(), HUMAN_SAVES);
const open = (state: string, t: number) => openSession(cat, src, parseAddress(`view=play&state=${state}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=${t}`));
const ORACLE = `${process.env.HOME}/workspace/theocracy/work/71-feedback-15/oracle39/items-save02`; // кадры эталона oracle39.py items save02
const itemsOf = (p: Province): Man[] => menOf(p.men[ITEMS]).filter(m => m.caste === MITEM && m.building === 0 && m.x !== 0xffff); // число: «нет места»

describe('замечание 39 (второй заход): предметы на земле в столице — предметы, а не «ювелиры»', () => {
  it('built/fb71-mitem в каталоге; счётчик кадра предметов +1 за кадр провинции (mod 20)', async () => {
    expect(BUILT_STATES).toContain(FB71_STATES.find(s => s.id === 'fb71-mitem'));
    const s = await open('built/fb71-mitem', 1), p = s.state.save.game.realm.provinces.items[HOME];
    const its = itemsOf(p);
    expect(its.map(m => [m.x, m.y]).sort()).toEqual([...FB71_MITEM_AT].map(c => [...c]).sort());
    const u0 = its.map(m => m.mitem!.unk);
    const N = 33; // число: кадров
    for (let i = 0; i < N; i++) s.step();
    expect(its.map(m => m.mitem!.unk)).toEqual(u0.map(u => (u + N) % 20)); // число: 20 кадров предмета
  }, 300_000);

  it('кадр: на месте предметов — подставка mipic.sp0 (ключ) и предмет mitem.sp0 (сложение), как cMitemObj::vslot46', async () => {
    const s = await open('built/fb71-mitem', 3), p = s.state.save.game.realm.provinces.items[HOME];
    const app = await AppSession.open(files);
    const v = { x: 3536, y: 2140 }; // число: камера над предметами (FB71_MITEM_AT)
    const sc = await provinceLabScreen(app, s.state, { prov: HOME, v: 0, panel: 0, ...v });
    await app.res.load(peopleFiles(p));
    expect(peopleFiles(p)).toEqual(expect.arrayContaining(Object.values(MITEM_FILES)));
    expect(peopleFiles(p).some(f => f.includes('magicitem_stand'))).toBe(false);
    // один из предметов — на клетке леса (+0xe8): и он рисуется предметом, не флажком (валидация этапа 71, заход 1)
    const map = sceneMap(app.res, p);
    expect(itemsOf(p).filter(m => manInForest(m, map.flags, map.grid)).map(m => [m.x, m.y])).toEqual([[FB71_MITEM_FOREST_AT.x, FB71_MITEM_FOREST_AT.y]]);
    const got = createFrame(); paintProvinceScreen(got, app.res, sc, app.params);
    // ожидание: тот же кадр без предметов + предметы в порядке обхода матрицы (строки, затем клетки) поверх
    const its = itemsOf(p).sort((a, b) => a.y - b.y || a.x - b.x);
    const gone = new Set(its);
    const bare: Province = { ...p, men: p.men.map(l => l && ({ groups: l.groups, singles: l.singles.filter(m => !gone.has(m)) })) };
    const want = createFrame(); paintProvinceScreen(want, app.res, { ...sc, province: bare }, app.params);
    const win = mapWindow(false), base = app.res.sprite(MITEM_FILES.base).sprite.frames[0]!, bp = app.res.image(MITEM_FILES.basePal).pal;
    const ip = app.res.image(MITEM_FILES.itemPal).pal;
    for (const m of its) {
      const c = cellCenter(m.x, m.y, MAN_W, MAN_H), x = c.x - v.x + win.x, y = c.y - v.y + win.y;
      blit(want, base, x + base.x, y + base.y, bp, 'key', win);
      const fr = app.res.sprite(MITEM_FILES.item).sprite.frames[m.mitem!.unk % 20]!; // число: 20 кадров
      blit(want, fr, x + fr.x, y + fr.y, ip, 'add', win);
    }
    let diff = 0, drawn = 0;
    for (let i = 0; i < got.px.length; i++) { if (got.px[i] !== want.px[i]) diff++; }
    for (const m of its) { const c = cellCenter(m.x, m.y, MAN_W, MAN_H); const r = manRect(m, c); for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const i = (y - v.y + win.y) * got.width + x - v.x + win.x; if (got.px[i] !== want.px[i]) drawn++; } }
    expect({ diff, drawn }).toEqual({ diff: 0, drawn: 0 });
  }, 300_000);

  it('cMan::Process предмета кончается на vslot53 (0x80a1169): яд не бьёт, бит 19 +0x1a0 («не отравлен») не трогается; бит 18 «виден» — как у всех', async () => {
    const s = await open('built/fb71-mitem', 1), p = s.state.save.game.realm.provinces.items[HOME];
    const its = itemsOf(p);
    const BIT_VIS = 1 << 18, BIT_CLEAN = 1 << 19; // число: биты +0x1a0 (cMan::Process 0x80a1150…0x80a11b0)
    for (const [k, m] of its.entries()) {
      m.poisoned = 1; // у живого человека — POISONDAMAGE раз в 10 кадров и снятый бит 19
      m.unk1a0 = (k & 1 ? m.unk1a0 | BIT_CLEAN : m.unk1a0 & ~BIT_CLEAN) >>> 0; // число: половине — бит 19 стоит, половине — нет
    }
    const before = its.map(m => ({ hp: m.cur[0], clean: m.unk1a0 & BIT_CLEAN }));
    for (let i = 0; i < 21; i++) s.step(); // число: кадров (два раза по 10 — яд)
    expect(its.map(m => ({ hp: m.cur[0], clean: m.unk1a0 & BIT_CLEAN }))).toEqual(before);
    expect(its.every(m => (m.unk1a0 & BIT_VIS) !== 0)).toBe(true); // в лесу каста 5 не прячется — виден
  }, 300_000);

  it.skipIf(!HUMAN_SAVES.includes('save02.tsg') || !existsSync(`${ORACLE}/items-1.png`))('save02 человека, столица 25: кадр порта попиксельно = кадр эталона items-1.png в местах всех 12 видимых предметов (в т. ч. в лесу)', async () => {
    // камера эталона (meta.json view), панель открыта; такт 15 после входа — фаза +0x210 кадра эталона (stages/71-feedback-15/
    // src/items39-compare.ts: лучший такт, сдвиг фазы от записанного в meta — время чтения памяти после снимка)
    const meta = JSON.parse(readFileSync(`${ORACLE}/meta.json`, 'utf8')) as { view: [number, number] };
    const s = await open('human/save02.tsg', 0), p = s.state.save.game.realm.provinces.items[HOME];
    for (let i = 0; i < 15; i++) s.step(); // число: тактов
    const app = await AppSession.open(files);
    const view = { x: meta.view[0], y: meta.view[1] };
    const sc = await provinceLabScreen(app, s.state, { prov: HOME, v: 0, panel: 1, ...view });
    const f = createFrame(); paintProvinceScreen(f, app.res, sc, app.params);
    const a = frameToRgba(f), o = decodePng(new Uint8Array(readFileSync(`${ORACLE}/items-1.png`)));
    const win = mapWindow(true), R = 20, RY = 15, TOL = 24; // число: полуширина/полувысота кадров подставки и предмета; допуск |ΔRGB|
    const vis = peopleOnScreen(p, view, win, sc.people).filter(({ man, c }) => man.caste === MITEM && c.x - R < win.x + win.w && c.y + RY > win.y && c.y - RY < win.y + win.h);
    expect(vis.length).toBe(12); // число: предметов в окне у эталона и в порте
    const map = sceneMap(app.res, p);
    expect(vis.filter(({ man }) => manInForest(man, map.flags, map.grid)).length).toBe(1); // число: предмет в лесу (121, 250)
    const bad = vis.map(({ man, c }) => {
      let n = 0;
      for (let y = Math.max(win.y, c.y - RY); y < Math.min(win.y + win.h, c.y + RY); y++) for (let x = Math.max(win.x, c.x - R); x < Math.min(win.x + win.w, c.x + R); x++) {
        const i = (y * f.width + x) * 4;
        if (Math.abs(o.rgba[i]! - a[i]!) + Math.abs(o.rgba[i + 1]! - a[i + 1]!) + Math.abs(o.rgba[i + 2]! - a[i + 2]!) > TOL) n++;
      }
      return { man: man.index, n };
    }).filter(r => r.n > 0);
    expect(bad).toEqual([]);
  }, 600_000);

  it('щелчок по предмету — никто не выделен (не свой, как у оригинала); по своему ювелиру рядом — он', async () => {
    const s = await open('built/fb71-mitem', 3), p = s.state.save.game.realm.provinces.items[HOME];
    const res = new Resources(files); await res.load(screenFiles(p));
    const ctx: ProvinceCtx = { res, province: p, grid: sceneMap(res, p).grid, playerTribe: PLAYER, speed: 0 };
    const click = (w: { x: number; y: number }) => {
      let c: ProvCamLike = { view: { x: w.x - 300, y: w.y - 250 }, viewId: 0, panel: false, selectedMen: [], selectedBuilding: null, input: provInputIdle() }; // число: середина окна
      const win = mapWindow(false), q = { x: w.x - c.view.x + win.x, y: w.y - c.view.y + win.y };
      c = provMouseDown(c, q, 0, ctx);
      return provMouseUpHit(c, q, 0, 0, ctx).cam.selectedMen;
    };
    for (const m of itemsOf(p)) { const c = cellCenter(m.x, m.y, MAN_W, MAN_H); expect(click({ x: c.x, y: c.y - 6 })).toEqual([]); } // число: середина предмета
    const j = menOf(p.men[PLAYER]).find(m => m.caste === FB71_JEWELER && m.building === 0)!;
    const c = cellCenter(j.x, j.y, MAN_W, MAN_H);
    expect(click({ x: c.x, y: c.y - 10 })).toEqual([j.index]); // число: середина рамки касты
  }, 300_000);

  it.skipIf(!HUMAN_SAVES.length)('сохранения человека save01 (1477 г.) и save02 (1475 г.), столица 25: 16 предметов на земле рисуются предметом и крутятся', async () => {
    for (const n of HUMAN_SAVES) {
      const s = await open(`human/${n}`, 1), p = s.state.save.game.realm.provinces.items[HOME];
      const its = itemsOf(p);
      expect(its.length, n).toBe(16); // число: предметов на земле в 25 у человека
      expect(menOf(p.men[PLAYER]).filter(m => m.caste === FB71_JEWELER).length, `${n}: своих ювелиров в 25 нет`).toBe(0);
      expect(peopleFiles(p)).toEqual(expect.arrayContaining(Object.values(MITEM_FILES)));
      expect(peopleFiles(p).some(f => f.includes('magicitem_stand'))).toBe(false);
      const u0 = its.map(m => m.mitem!.unk);
      for (let i = 0; i < 7; i++) s.step(); // число: кадров
      expect(its.map(m => m.mitem!.unk), n).toEqual(u0.map(u => (u + 7) % 20)); // число: 20 кадров предмета
    }
  }, 600_000);
});
