// Этап 69, замечание человека 37 (stages/69-hotkeys/out/research-circles.md): «когда выделяешь командира отряда, более тусклым
// кругляшком подсвечиваются члены его отряда». cMan::Paint 0x8099c00: член отряда (каста не командирская, IS_LEADER_CASTE[+0xb3]
// = 0), чей командир +0xc выделен (+0xf8 бит 7), свой и живой — select.raw тем же сдвигом через cGD +0x20 PutBitmapAlfa_I
// ((экран + рисунок) >> 1, ключ 0) вместо своего кружка (cGD +0x30, ключ) 📖. Дальний вид (FUN_0809b6e0) — ветки отряда нет.
// Юнит отрисовки — здесь; кадры эталона — tests/feedback-69-circles-frames.test.ts.
import { describe, expect, it } from 'vitest';
import { loadGame, menOf, type Man, type Province } from '../src/core/index.ts';
import { blendAlfa, createFrame } from '../src/view/index.ts';
import {
  paintMan, paintPeople, paintPeopleFar, SELECT_DK_RAW, SELECT_RAW, selectRing, squadLeaders, peopleOnScreen, mapWindow,
} from '../src/view/province/index.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';

const LEADER = 1612; // число: Comm1 новой партии в 25 (отряд A записи эталона)
const BG = 0x4208; // число: серый фон кадра (565)
const SEL_OFF = { x: 12, y: 24 }; // число: cMan::Paint — select.raw в центр − (0xc, 0x18)
const FRAME_US = 83333; // число: кадр провинции, мкс (PROVINCE_FRAME_US)

function province(): Province {
  return loadGame(gameFile('data/campaign/init.dat')).save.game.realm.provinces.items[25];
}
/** Отряд: командир 1612 и три солдата-одиночки 25-й (переносятся из singles в members). */
function squad(p: Province, n = 3): { leader: Man; members: Man[] } {
  const l = p.men[0], g = l.groups.find(x => x.leader.index === LEADER)!;
  const take = l.singles.filter(m => [1, 6, 26].includes(m.caste)).slice(0, n); // число: Spearman, Archer, Swordsman
  l.singles = l.singles.filter(m => !take.includes(m));
  g.members.push(...take);
  return g;
}

describe('selectRing — какой кружок (cMan::Paint 0x8099c00)', () => {
  const p = province(), g = squad(p), lead = squadLeaders(p), m = g.members[0];
  const o = (sel: number[], extra: object = {}) => ({ selected: new Set(sel), playerTribe: 0, leaderOf: lead, ...extra });
  it('командир выделен — у членов тусклый (squad), у командира свой', () => {
    expect(selectRing(g.leader, o([LEADER]))).toBe('own');
    for (const x of g.members) expect(selectRing(x, o([LEADER]))).toBe('squad');
  });
  it('выделен член (командир — нет) — свой кружок только у него', () => {
    expect(selectRing(m, o([m.index]))).toBe('own');
    expect(selectRing(g.members[1], o([m.index]))).toBeNull();
    expect(selectRing(g.leader, o([m.index]))).toBeNull();
  });
  it('ветка отряда — вместо своей: выделены и командир, и член — у члена тусклый', () => {
    expect(selectRing(m, o([LEADER, m.index]))).toBe('squad');
  });
  it('чужое племя, мёртвый (+0x60 ≤ 0), умирающий (2), призрак (10) — ничего', () => {
    expect(selectRing(m, o([LEADER], { playerTribe: 1 }))).toBeNull();
    expect(selectRing({ ...m, cur: [0, ...m.cur.slice(1)] }, o([LEADER]))).toBeNull();
    expect(selectRing({ ...m, doing: 2 }, o([LEADER]))).toBeNull(); // число: действие «умирает»
    expect(selectRing({ ...m, doing: 2 }, o([m.index]))).toBeNull(); // число: и своего нет (то же условие у 0x809a177)
    expect(selectRing({ ...m, doing: 10 }, o([LEADER]))).toBeNull(); // число: призрак
  });
  it('член командирской касты (IS_LEADER_CASTE) ветку отряда не берёт', () => {
    expect(selectRing({ ...m, casteField: 10 }, o([LEADER]))).toBeNull(); // число: Comm1
  });
  it('без выделения и без командира — ничего', () => {
    expect(selectRing(m, o([]))).toBeNull();
    expect(selectRing(m, { selected: new Set([LEADER]), playerTribe: 0 })).toBeNull(); // leaderOf не дан — ветки нет
  });
});

describe('рисунок: тусклый кружок = select.raw полупрозрачно (cGD +0x20)', () => {
  it('пиксели select.raw у члена — blendAlfa(фон, цвет), у командира — сам цвет; прочие пиксели одинаковы', async () => {
    const { res } = await provRes();
    await res.load([SELECT_RAW, SELECT_DK_RAW]);
    const p = province(), g = squad(p, 1), m = g.members[0], lead = squadLeaders(p);
    const win = { x: 0, y: 0, w: 120, h: 120 }, at = { x: 60, y: 80 }; // число: окно и точка
    const draw = (who: Man, sel: number[]) => {
      const f = createFrame(120, 120); f.px.fill(BG);
      paintMan(f, res, who, at, win, { selected: new Set(sel), playerTribe: 0, leaderOf: lead, pose: () => ({ step: 0, dir: 0 }) });
      return f.px;
    };
    const img = res.image(SELECT_RAW);
    const plain = draw(m, []), squadPx = draw(m, [LEADER]), own = draw(m, [m.index]);
    let ring = 0, covered = 0;
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
      const k = img.pixels[y * img.width + x];
      const i = (at.y - SEL_OFF.y + y) * 120 + at.x - SEL_OFF.x + x;
      if (!k) { expect(squadPx[i]).toBe(plain[i]); continue; }
      if (plain[i] !== BG) { covered++; continue; } // под человеком — его спрайт сверху
      ring++;
      expect(own[i]).toBe(img.pal[k]);
      expect(squadPx[i]).toBe(blendAlfa(BG, img.pal[k]));
    }
    expect(ring).toBeGreaterThan(20); // число: кружок виден не только под ногами
    console.log(`select.raw ${img.width}×${img.height}: кольцо ${ring} пикс., под человеком ${covered}`);
  }, 60_000);

  it('paintPeople сам находит командира (squadLeaders): у членов отряда на кадре кружки появляются, у остальных — нет', async () => {
    const { res } = await provRes();
    const p = province(), g = squad(p);
    const { screenFromState, screenFiles } = await import('../src/view/province/index.ts');
    const s = loadGame(gameFile('data/campaign/init.dat'));
    s.save.game.realm.provinces.items[25] = p;
    const sc = screenFromState(s, 25);
    await res.load(screenFiles(p));
    const win = mapWindow(false), pose = () => ({ step: 0, dir: 0 });
    const draw = (sel: number[]) => { const f = createFrame(); paintPeople(f, res, p, sc.view, win, { playerTribe: 0, selected: new Set(sel), pose }); return f.px; };
    const none = draw([]), lead = draw([LEADER]);
    const box = (c: { x: number; y: number }) => { let n = 0; for (let y = c.y - SEL_OFF.y; y < c.y + 8; y++) for (let x = c.x - SEL_OFF.x; x < c.x + SEL_OFF.x; x++) if (none[y * 800 + x] !== lead[y * 800 + x]) n++; return n; }; // число: ширина кадра
    const on = peopleOnScreen(p, sc.view, win);
    const mem = new Set(g.members.map(m => m.index));
    for (const { man, c } of on) {
      if (mem.has(man.index) || man.index === LEADER) expect(box(c), `человек ${man.index}`).toBeGreaterThan(0);
    }
    // вне кружков отряда и командира кадр тот же: каждое изменение — в рамке кружка (центр − (12, 24), 24 × 32) кого-то из них
    const rings = on.filter(o => mem.has(o.man.index) || o.man.index === LEADER).map(o => o.c);
    let outside = 0, changed = 0;
    for (let i = 0; i < lead.length; i++) if (lead[i] !== none[i]) {
      changed++;
      const x = i % 800, y = (i / 800) | 0; // число: ширина кадра
      if (!rings.some(c => x >= c.x - SEL_OFF.x && x < c.x + SEL_OFF.x && y >= c.y - SEL_OFF.y && y < c.y + 8)) outside++; // число: высота select.raw 32 = 24 + 8
    }
    expect(changed).toBeGreaterThan(0);
    expect(outside).toBe(0);
  }, 60_000);

  it('дальний вид: у членов отряда выделенного командира — цвет невыделенного (FUN_0809b6e0 веток отряда не знает)', () => {
    const p = province(), g = squad(p);
    const view = { x: 340, y: 192 }, win = mapWindow(false); // число: камера дальнего вида (far-select)
    const draw = (sel: number[]) => { const f = createFrame(); paintPeopleFar(f, p, view, win, { playerTribe: 0, selected: new Set(sel) }); return f.px; };
    const none = draw([]), lead = draw([LEADER]);
    const diff = Array.from(lead).reduce((a, v, i) => a + (v !== none[i] ? 1 : 0), 0);
    expect(diff).toBe(4); // число: только квадрат 2×2 командира
    expect(g.members.length).toBe(3); // число: отряд из трёх
    expect(menOf(p.men[0]).length).toBeGreaterThan(40); // число: армия 25
  });
});

describe('игра (AppSession, node-двойник e2e): built/fb69-squad → Load → 25 → щелчок по командиру', () => {
  it('выделен командир; на кадре игры в рамке select.raw каждого члена отряда кадр меняется', async () => {
    const { AppSession, slotPath } = await import('../src/app/session.ts');
    const { saveGame } = await import('../src/core/index.ts');
    const { buildCatalog } = await import('../src/lab/catalog.ts');
    const { readOracleDescs } = await import('../src/lab/node/work-plugin.ts');
    const { diskFiles } = await import('../src/platform/node/disk.ts');
    const { memoryStore } = await import('../src/platform/store.ts');
    const { PLAY_MODULES, REGISTRY } = await import('../src/registry.ts');
    const { click } = await import('./lib/port-saves.ts');
    const files = diskFiles();
    const st = await buildCatalog(readOracleDescs()).find(e => e.id === 'built/fb69-squad')!.load({ files, async work() { return null; }, human: () => null });
    const saves = memoryStore(); await saves.putMany([[slotPath(0), saveGame(st)]]);
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
    const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
    click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
    click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
    click(app, { x: 421, y: 352 }, 2); await app.settled(); app.tick(0); // число: 25 на карте Realm, правая кнопка
    expect(app.shell.screen).toBe('game');
    const sc0 = app.provinceScreen()!, win = mapWindow(false);
    const leader = peopleOnScreen(sc0.province, sc0.view, win).find(o => o.man.index === LEADER)!;
    click(app, { x: leader.c.x, y: leader.c.y - 10 }); await app.settled(); // число: по фигуре (центр − 10)
    for (let i = 0; i < 2; i++) app.tick(FRAME_US); // выделение показывается со следующего кадра провинции (труба, session.ts selShown)
    expect(app.shell.prov?.selectedMen).toEqual([LEADER]);
    // тот же кадр игры (позы, туман) без выделения — для сравнения: рисуем людей из того же экрана
    const sc = app.provinceScreen()!, { screenPeople } = await import('../src/view/province/index.ts');
    const po = screenPeople(app.res, sc)!;
    expect([...po.selected!]).toEqual([LEADER]);
    const draw = (sel: number[]) => { const f = createFrame(); f.px.fill(BG); paintPeople(f, app.res, sc.province, sc.view, win, { ...po, selected: new Set(sel) }); return f.px; };
    const none = draw([]), lead = draw([LEADER]);
    const g = sc.province.men[0].groups.find(x => x.leader.index === LEADER)!;
    const on = peopleOnScreen(sc.province, sc.view, win);
    for (const { man, c } of on) {
      let n = 0;
      for (let y = c.y - SEL_OFF.y; y < c.y + 8; y++) for (let x = c.x - SEL_OFF.x; x < c.x + SEL_OFF.x; x++) if (none[y * 800 + x] !== lead[y * 800 + x]) n++; // число: ширина кадра; высота select.raw 32 = 24 + 8
      if (g.members.includes(man)) expect(n, `член ${man.index}`).toBeGreaterThan(0);
    }
    const shown = app.render(); // кадр игры рисуется (без ошибок) с выделенным командиром
    expect(shown.width).toBe(800); // число: классика
  }, 120_000);
});
