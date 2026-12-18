// Этап 74, п. 4 — с файлами игры (stages/74-tails/out/research.md, «4. Знак жреца»): состояние каталога built/t74-priest-forest
// (верховный жрец звёзд на клетке леса 25 и двое вне леса). У оригинала знак сферы — только вне леса (cMan::Paint 0x8099c00,
// ветка +0xe8 == 0 📖): в кадре экрана провинции над жрецом в лесу знака нет (кадр тот же, что у не верховного), над жрецами
// вне леса — есть. Снимок кадра (sha256) — регрессия лаборатории (вид play, вход в 25, такт 1).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession } from '../src/app/session.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';
import { menOf, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { blit, createFrame, frameToRgba } from '../src/view/index.ts';
import { paintProvinceScreen, peopleFiles, sceneMap, SPHERE_GLYPHS } from '../src/view/province/index.ts';
import { manInForest } from '../src/view/province/fog.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { T74_FOREST_AT, T74_OPEN_AT, T74_STATES } from '../states/built/tails-74.ts';

const HOME = 25; // число: столица
const files = diskFiles();
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
const ORACLE = `${process.env.HOME}/workspace/theocracy/work/74-tails/oracle/save02-priest`; // кадры oracle74.py priest
const HAS_ORACLE = existsSync(`${HUMAN}/save02.tsg`) && existsSync(`${ORACLE}/meta.json`) && existsSync(`${ORACLE}/priest-in-0.png`);
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (n === 'save02.tsg' && HAS_ORACLE ? new Uint8Array(readFileSync(`${HUMAN}/${n}`)) : null),
};
const cat = buildCatalog(readOracleDescs(), HAS_ORACLE ? ['save02.tsg'] : []);

describe('этап 74, п. 4: верховный жрец в лесной клетке — флажок без знака сферы', () => {
  it('built/t74-priest-forest: в каталоге; жрец на клетке леса и двое вне леса; знак — только у тех, кто вне леса', async () => {
    expect(BUILT_STATES).toContain(T74_STATES[0]);
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/t74-priest-forest&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=1`));
    const p = s.state.save.game.realm.provinces.items[HOME]!;
    const app = await AppSession.open(files);
    const pr = menOf(p.men[0]!).filter(m => m.isHighPriest);
    const at = (c: { x: number; y: number }) => pr.find(m => m.x === c.x && m.y === c.y);
    const inF = at(T74_FOREST_AT), outs = T74_OPEN_AT.map(at);
    expect(inF).toBeDefined(); expect(outs.every(Boolean)).toBe(true);
    const v = { x: 3536, y: 2140 }; // число: камера над клетками (120…121, 236…250) — как у fb71-mitem
    const sc = await provinceLabScreen(app, s.state, { prov: HOME, v: 0, panel: 0, ...v });
    await app.res.load(peopleFiles(p));
    const map = sceneMap(app.res, p);
    expect(manInForest(inF!, map.flags, map.grid)).toBe(true);
    for (const m of outs) expect(manInForest(m!, map.flags, map.grid)).toBe(false);
    // камера над жрецами; кадр с жрецом «верховным» и «не верховным» (по одному): разница — только знак
    const shot = () => { const f = createFrame(); paintProvinceScreen(f, app.res, sc, app.params); return f.px; };
    const without = (m: Man) => { m.isHighPriest = 0; const px = shot(); m.isHighPriest = 1; return px; };
    const base = shot();
    expect(createHash('sha256').update(Buffer.from(base.buffer)).digest('hex').slice(0, 16)).toMatchSnapshot(); // число: длина отпечатка
    const diff = (a: Uint16Array, b: Uint16Array) => a.reduce((n, x, i) => n + (x !== b[i] ? 1 : 0), 0);
    expect(diff(base, without(inF!))).toBe(0);
    for (const m of outs) expect(diff(base, without(m!))).toBeGreaterThan(0);
  }, 300_000);

  // ✅ эталон (stages/74-tails/out/research.md, «4. Знак жреца»): save02 человека, пров. 32, верховный жрец звёзд №1200 дошёл
  // приказом до клетки леса (137, 300) — на кадре эталона priest-in-0.png флажок и кружок выделения, знака нет. Порт той же
  // сцены (жрец в той же клетке и выделен, камера эталона, панель открыта): в прямоугольнике знака (glstar.sp1 над головой)
  // нет различий; порт «до правки» (знак поверх флажка) — больше половины пикселей прямоугольника другие.
  it.skipIf(!HAS_ORACLE)('кадр эталона: жрец в лесу (save02, пров. 32) — над флажком знака нет, как у порта', async () => {
    const PROV = 32, PRIEST = 1200, TOL = 24; // число: провинция и жрец save02; допуск пикселя (как этап 71)
    const meta = JSON.parse(readFileSync(`${ORACLE}/meta.json`, 'utf8')) as { inShots: { name: string; view: [number, number]; man: { x: number; y: number; dir: number } }[] };
    const sh = meta.inShots[0]!;
    const s = await openSession(cat, src, parseAddress(`view=play&state=human/save02.tsg&modules=${PLAY_MODULES}&cmd=enterProvince:province=${PROV}&t=1`));
    const p = s.state.save.game.realm.provinces.items[PROV]!, pr = menOf(p.men[0]!).find(m => m.index === PRIEST)!;
    Object.assign(pr, { x: sh.man.x, y: sh.man.y, dir: sh.man.dir });
    const app = await AppSession.open(files), glyph = SPHERE_GLYPHS[pr.sphere]!;
    const sc0 = await provinceLabScreen(app, s.state, { prov: PROV, v: 0, panel: 1, x: sh.view[0], y: sh.view[1] });
    const sc = { ...sc0, people: { ...sc0.people, selected: new Set([PRIEST]) } };
    await app.res.load([...peopleFiles(p), glyph]);
    const map = sceneMap(app.res, p);
    expect(manInForest(pr, map.flags, map.grid)).toBe(true);
    const f = createFrame(); paintProvinceScreen(f, app.res, sc, app.params);
    const c = { x: 32 * pr.x - (pr.y & 1 ? 16 : 0) + 16 - sh.view[0], y: 10 * pr.y + 10 - sh.view[1] + 30 }; // число: центр клетки людей на экране (окно карты с y = 30)
    const g = app.res.sprite(glyph), fr = g.sprite.frames[0]!;
    const before = createFrame(); before.px.set(f.px);
    blit(before, fr, c.x + fr.x, c.y - 20 + fr.y, g.pal[0]!, 'add', { x: 0, y: 30, w: 640, h: 540 }); // число: знак — центр − 20; окно карты
    const o = decodePng(new Uint8Array(readFileSync(`${ORACLE}/${sh.name}.png`)));
    const frac = (img: ArrayLike<number>) => {
      let n = 0, k = 0;
      for (let y = c.y - 20 + fr.y; y < c.y - 20 + fr.y + fr.height; y++) for (let x = c.x + fr.x; x < c.x + fr.x + fr.width; x++) {
        const i = (y * 800 + x) * 4; k++; // число: ширина кадра
        if (Math.abs(o.rgba[i]! - img[i]!) + Math.abs(o.rgba[i + 1]! - img[i + 1]!) + Math.abs(o.rgba[i + 2]! - img[i + 2]!) > TOL) n++;
      }
      return n / k;
    };
    expect(frac(frameToRgba(f))).toBeLessThanOrEqual(0.01); // число: доля (у сцены — 0)
    expect(frac(frameToRgba(before))).toBeGreaterThan(0.5); // число: доля
  }, 300_000);
});
