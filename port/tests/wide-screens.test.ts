// Этап 53, кусок 5 (кр. 4, 9; stages/53-wide-screen/out/design.md §3–4): КАЖДЫЙ экран 800×600 веб-режима (перечень — design.md
// §3, слой center) при W 1066 и 1422 — картинка = классический кадр по центру, заполнитель чёрный; щелчок по заполнителю
// (обе кнопки, все строки кнопок экрана) ничего не меняет; точка картинки даёт ту же точку игры, ту же подсказку и те же
// регионы, что в классике. Обход идёт парой сессий (классика и веб) одними действиями: после каждого — та же оболочка и
// тот же журнал. Хэши широких кадров экранов-картинок — регрессионные снимки (PNG — work/53-wide-screen/w53-scr-*.png).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, type ShellHit } from '../src/app/shell.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { loadGame, saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { REGISTRY } from '../src/registry.ts';
import { framePng } from '../src/view/node/png.ts';
import type { Frame } from '../src/view/index.ts';
import { MISSION_WINDOW_STATES } from '../states/built/mission-windows.ts';
import { gameFile, workDir } from './lib/data.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };
const ENTER = 0x48, ESC = 1, KEY_T = 0x1f, RIGHT = 2; // число: eKeyCode Return, Escape, t; правая кнопка
const OUT = join(workDir(), '53-wide-screen');
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();
const regions = (a: AppSession) => regionsOf(a.shell, a.lay, hit(a));
const mid = (r: Rect): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const hash = (f: Frame): string => createHash('sha256').update(Buffer.from(f.px.buffer, f.px.byteOffset, f.px.byteLength)).digest('hex').slice(0, 16); // число: 64 бита хэша
/** Оболочка без счётчика курсора, камеры провинции и её ввода (камера входа — от ширины окна, design.md §8; плавная прокрутка
 *  — только веб; точка нажатия на кнопку полосы под окном — физически другая точка картинки). */
const OMIT = new Set(['phase', 'fw', 'view', 'input', 'menSlider']); // menSlider: веб при смене слоя шлёт движение в новую точку — бегунок пишет «не тянут»
const shellOf = (a: AppSession): string => JSON.stringify(a.shell, (k, v: unknown) => (OMIT.has(k) ? undefined : v));

function click(a: AppSession, p: Pt, button = 0): void {
  a.input({ kind: 'move', ...p }); a.tick(0);
  a.input({ kind: 'down', ...p, button }); a.tick(0);
  a.input({ kind: 'up', ...p, button }); a.tick(0);
}

/** Пара сессий — классика и веб шириной W — и одни действия в обеих. */
class Pair {
  readonly cx: number;
  readonly got: Record<string, string> = {};
  readonly seen: string[] = [];
  readonly c: AppSession;
  readonly w: AppSession;
  readonly W: number;
  constructor(c: AppSession, w: AppSession, W: number) { this.c = c; this.w = w; this.W = W; this.cx = centerShift(W); }
  static async open(W: number, modules: Parameters<typeof AppSession.open>[1] = {}, reg: Parameters<typeof AppSession.open>[2] = {}): Promise<Pair> {
    const c = await AppSession.open(files, modules, reg);
    const w = await AppSession.open(files, modules, reg, undefined, undefined, { mode: 'web' });
    w.resize(W);
    w.lay.menu = { ...w.lay.menu, disabled: undefined }; // этап 60: серые пункты меню веб-режима — tests/feedback-60-28.test.ts; здесь — только раскладка слоя center
    return new Pair(c, w, W);
  }
  async settle(): Promise<void> { await this.c.settled(); await this.w.settled(); this.c.tick(0); this.w.tick(0); }
  /** Точка картинки 800×600 → точка широкого кадра (слой center — со сдвигом; province — точка своего региона). */
  async clickPic(p: Pt, button = 0): Promise<void> { click(this.c, p, button); click(this.w, { x: p.x + this.cx, y: p.y }, button); await this.settle(); }
  /** Щелчок по региону `id` в каждой сессии — по её собственным регионам (слой province сдвигает правую часть сам). */
  async clickId(id: string, button = 0): Promise<void> {
    for (const a of [this.c, this.w]) { const r = regions(a).find(x => x.id === id); expect(r, id).toBeTruthy(); click(a, mid(r!.rect), button); }
    await this.settle();
  }
  async key(code: number): Promise<void> { for (const a of [this.c, this.w]) { a.input({ kind: 'key', code, qualifier: 0 }); a.tick(0); } await this.settle(); }
  /** Обе сессии в одном состоянии (оболочка, журнал действий, слой). */
  same(what: string): void {
    expect(shellOf(this.w), what).toBe(shellOf(this.c));
    expect(this.w.log.map(x => x.type), what).toEqual(this.c.log.map(x => x.type));
  }

  /** Экран 800×600: по центру, заполнитель чёрный, щелчки по заполнителю — ничего, точки картинки — те же. */
  screen(name: string): void {
    const { c, w, W, cx } = this;
    const park = { x: 400, y: 599 }; // число: курсор внизу посередине
    c.input({ kind: 'move', ...park }); w.input({ kind: 'move', x: park.x + cx, y: park.y }); c.tick(0); w.tick(0);
    this.same(name);
    expect(w.layoutOf(), name).toBe('center');
    expect(c.render().width).toBe(800); // число: кадр оригинала
    // точки картинки (углы, середина, центры регионов): та же точка игры, подсказка, регионы
    const pts: Pt[] = [{ x: 0, y: 0 }, { x: 799, y: 599 }, { x: 400, y: 300 }, ...regions(c).map(r => mid(r.rect))]; // число: углы, середина
    for (const p of pts) {
      c.input({ kind: 'move', ...p }); w.input({ kind: 'move', x: p.x + cx, y: p.y }); c.tick(0); w.tick(0);
      expect(w.shell.pointer, `${name} ${p.x},${p.y}`).toEqual(c.shell.pointer);
      // подсказка и регионы оболочки: конец партии, титры, брифинг ввод оболочке не отдают и партию останавливают (подсказка
      // провинции под ними не считается) — у них свои кнопки, их проверяет щелчок обхода
      if (w.gameOver || w.credits || w.missionWins.info) continue;
      expect(w.hoverHelp(), `${name} ${p.x},${p.y}`).toEqual(c.hoverHelp());
      expect(regions(w), `${name} ${p.x},${p.y}`).toEqual(regions(c));
    }
    // кадр: картинка классики по центру, бока чёрные
    c.input({ kind: 'move', ...park }); w.input({ kind: 'move', x: park.x + cx, y: park.y }); c.tick(0); w.tick(0);
    const cf = c.render(), wf = w.render();
    expect(wf.width, name).toBe(W);
    let side = 0, diff = 0;
    for (let y = 0; y < 600; y++) for (let x = 0; x < W; x++) { // число: высота кадра
      const v = wf.px[y * W + x];
      if (x < cx || x >= cx + 800) { if (v) side++; } else if (v !== cf.px[y * 800 + x - cx]) diff++; // число: картинка 800
    }
    expect({ side, diff }, name).toEqual({ side: 0, diff: 0 });
    this.got[`${name}-${W}`] = hash(wf);
    if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `w53-scr-${name}-${W}.png`), framePng(wf));
    // заполнитель: нажатие и отпускание обеих кнопок у краёв кадра и у картинки, на строках регионов — ничего
    const ys = [5, 300, 594, ...regions(c).map(r => mid(r.rect).y)]; // число: строки верх, середина, низ
    const xs = [0, cx - 1, cx + 800, W - 1]; // число: столбцы заполнителя
    for (const x of xs) for (const y of ys) {
      w.input({ kind: 'move', x, y }); w.tick(0); c.tick(0); // такты — в ногу (анимация курсора)
      const s = shellOf(w), n = w.log.length, v = w.frameVersion(), p = { ...w.shell.pointer };
      for (const button of [0, RIGHT]) { w.input({ kind: 'down', x, y, button }); w.input({ kind: 'up', x, y, button }); } // без такта: анимация курсора идёт от тактов
      expect(shellOf(w), `${name} заполнитель ${x},${y}`).toBe(s);
      expect(w.shell.pointer).toEqual(p);
      expect(w.log.length, `${name} заполнитель ${x},${y}`).toBe(n);
      expect(w.frameVersion(), `${name} заполнитель ${x},${y}`).toBe(v);
    }
    c.input({ kind: 'move', ...park }); w.input({ kind: 'move', x: park.x + cx, y: park.y }); c.tick(0); w.tick(0);
    this.same(name);
    this.seen.push(name);
  }
}

// хэши широких кадров экранов-картинок (снимок 2026-12-03; PNG — work/53-wide-screen/w53-scr-*.png): картинка классики по центру,
// бока чёрные
const EXPECT: Record<string, string> = { // число: хэши кадров
  'battle-stat-1066': '304e29413f8c0559',
  'briefing-1066': '691075108a345224',
  'credits-1066': '6c2bb556a84a0189',
  'game-over-1066': '4a19ca9a3efd928c',
  'game-stub-1066': 'a34430fc1ce9633e',
  'intro-1066': '8d601387331f2976',
  'load-1066': 'da57e5fdc2b1416a',
  'menu-1066': 'ff9d246e0e93326f',
  'menu-exit-1066': 'af71f039ecee0194',
  'prov-info-1066': '903b18cc632a57c0',
  'prov-info-limit-1066': '4e9664fab0541667',
  'realm-1066': '01c51cf4b744f9d8',
  'realm-diplomacy-1066': 'e2a57c6b27e7774b',
  'realm-exit-1066': '5bbbb2e96d7bc3ff',
  'realm-info-1066': '903b18cc632a57c0',
  'realm-mode-info-1066': '31e4135ae4d8479f',
  'realm-mode-storage-1066': 'dd985c42def24d56',
  'realm-settings-1066': '4d15864022a87b10',
  'realm-storage-1066': 'df7beaba35c93a7f',
  'save-1066': '16d9a1f76fac9fc9',
  'team-1066': '379f01887bc04e45',
  'battle-stat-1422': 'b4f6f981891acdc1',
  'briefing-1422': 'a48517079816ffa1',
  'credits-1422': '962bd0c92b463d8b',
  'game-over-1422': '0c9b5695df7852d5',
  'game-stub-1422': 'af1f90f868df3535',
  'intro-1422': '2612716651dc9504',
  'load-1422': '2e4a89aee958017c',
  'menu-1422': '4383abdcc2056bf5',
  'menu-exit-1422': 'c5328fea40d1bd58',
  'prov-info-1422': '1ac062cbd49e8f9d',
  'prov-info-limit-1422': '7a1f2765ec1ef9d2',
  'realm-1422': '15408cac47a6e1cc',
  'realm-diplomacy-1422': '9c082189e2ab5f40',
  'realm-exit-1422': 'e64d4718070f1dd7',
  'realm-info-1422': '1ac062cbd49e8f9d',
  'realm-mode-info-1422': '44e6316a52b09ebe',
  'realm-mode-storage-1422': '58204b0e9bea927c',
  'realm-settings-1422': '48a9477031c5fc85',
  'realm-storage-1422': 'de2250c62aa30217',
  'save-1422': 'eb039215886bb666',
  'team-1422': 'e603a3d3219e1497',
};
/** Хэши экранов прохода — регрессионные снимки. */
const expectHashes = (got: Record<string, string>) => { for (const [k, v] of Object.entries(got)) expect(v, k).toBe(EXPECT[k]); };
const SCREENS = [ // design.md §3: экраны слоя center, которые проходит обход (тот же порядок)
  'menu', 'menu-exit', 'load', 'intro', 'prov-info', 'prov-info-limit', 'team', 'realm', 'realm-settings', 'realm-diplomacy', 'realm-mode-storage',
  'realm-storage', 'realm-mode-info', 'realm-info', 'realm-exit', 'save', 'game-stub', 'battle-stat', 'game-over', 'credits',
];

describe('экраны 800×600 при W 1066 и 1422: по центру, заполнитель чёрный и не щёлкается, точки — как в классике', () => {
  for (const W of [1066, 1422]) { // число: W окон 1280×720 / 1920×1080 и 2560×1080
    it(`W ${W}: обход экранов парой сессий`, async () => {
      const P = await Pair.open(W);
      const { c, w } = P;
      P.screen('menu');
      await P.clickPic(mid(c.lay.menu.buttons.find(b => b.id === 'exit')!.rect)); // окно выхода меню
      expect(w.shell.windows?.menuExit).toBe(true);
      P.screen('menu-exit');
      await P.clickPic(mid(regions(c).find(r => r.id === 'confirm-no')!.rect));
      expect(w.shell.windows?.menuExit).toBe(false);
      await P.clickPic(mid(c.lay.menu.buttons.find(b => b.id === 'load')!.rect));
      expect(w.shell.screen).toBe('load');
      P.screen('load');
      await P.key(ESC);
      await P.clickPic(mid(c.lay.menu.buttons.find(b => b.id === 'single')!.rect));
      expect(w.shell.screen).toBe('intro');
      P.screen('intro');
      await P.clickPic(mid(regions(c).find(r => r.id === 'ok')!.rect)); // Ok заставки → провинция
      expect(w.layoutOf()).toBe('province');
      // Province Info (кнопка полосы — слой province, по своим регионам) и его Ok (картинка)
      await P.clickId('prov-info');
      expect(w.shell.prov?.panels?.info).toBeTruthy();
      P.screen('prov-info');
      await P.clickPic(mid(regions(c).find(r => r.id === 'info-limit')!.rect)); // Storage Limit поверх Info
      expect(w.shell.prov?.panels?.storage).toBeTruthy();
      P.screen('prov-info-limit');
      await P.clickPic(mid(regions(c).find(r => r.id === 'sto-ok')!.rect));
      expect(w.shell.prov?.panels?.storage ?? null).toBeNull();
      await P.clickPic(mid(regions(c).find(r => r.id === 'info-ok' && r.rect.w > 0)!.rect));
      expect(w.layoutOf()).toBe('province');
      // окно построений TeamHandler: герой провинции 25 выделен, клавиша t
      const hero = 768; // число: герой провинции 25 (team-window.test.ts)
      for (const a of [c, w]) a.shell = { ...a.shell, prov: { ...a.shell.prov!, selectedMen: [hero], selSlots: [hero] } };
      await P.key(KEY_T);
      expect(w.shell.team).toBeTruthy();
      P.screen('team');
      await P.key(ESC);
      for (let i = 0; i < 3 && w.shell.screen !== 'realm'; i++) await P.key(ESC); // число: окно построений, затем провинция
      expect(w.shell.screen).toBe('realm');
      P.screen('realm');
      /** Закрыть окно Realm: Escape; не взял — открылось окно выхода («нет»); Diplomacy закрывается своей кнопкой. */
      const closeRealm = async () => {
        await P.key(ESC);
        if (c.shell.realmPanels?.exit) await P.clickPic(mid(regions(c).find(r => r.id === 'exit-no')!.rect));
        const close = regions(c).find(r => /-close$/.test(r.id));
        if (close) await P.clickPic(mid(close.rect));
        expect(w.shell.screen).toBe('realm');
      };
      const OWN = { x: 421, y: 352 }; // число: своя провинция 25 на карте Realm (OWN_PROVINCE_AT)
      for (const [id, name, win] of [['settings', 'realm-settings', 'settings'], ['diplomacy', 'realm-diplomacy', 'diplomacy'],
        ['storage', 'realm-mode-storage', 'storage'], ['info', 'realm-mode-info', 'info']] as const) {
        const before = JSON.stringify(c.shell.realmPanels);
        await P.clickPic(mid(regions(c).find(r => r.id === id)!.rect));
        expect(JSON.stringify(c.shell.realmPanels), name).not.toBe(before); // окно или режим открылись
        P.screen(name);
        if (name.startsWith('realm-mode-')) { // режим карты: щелчок по своей провинции — окно провинции (Storage / Info)
          await P.clickPic(OWN);
          expect(c.shell.realmPanels?.[win], name).toBeTruthy();
          P.screen(`realm-${win}`);
          await closeRealm();
          await P.clickPic(mid(regions(c).find(r => r.id === id)!.rect)); // режим карты обратно
        }
        await closeRealm();
        expect(regions(c).map(r => r.id)).toContain('info');
      }
      await P.key(ESC); // окно выхода Realm
      expect(c.shell.realmPanels?.exit).toBe(true);
      P.screen('realm-exit');
      await P.clickPic(mid(regions(c).find(r => r.id === 'exit-no')!.rect));
      await P.clickPic(mid(regions(c).find(r => r.id === 'save')!.rect));
      expect(w.shell.screen).toBe('save');
      P.screen('save');
      await P.key(ESC);
      expect(w.shell.screen).toBe('realm');
      // вход в провинцию: файлы ещё грузятся — заглушка экрана игры (слой center)
      for (const a of [c, w]) { click(a, a === w ? { x: 421 + P.cx, y: 352 } : { x: 421, y: 352 }, RIGHT); } // число: своя провинция на карте Realm
      expect(w.shell.screen).toBe('game');
      expect(w.provinceScreen()).toBeNull();
      P.screen('game-stub');
      await P.settle();
      expect(w.layoutOf()).toBe('province');
      // окно итогов боя — экран 800×600 над провинцией
      const { battleStatFiles } = await import('../src/view/panels/windows/index.ts');
      const bs = { victory: true, cols: [[1, 2, 3, 4], [5, 6, 7, 8]] }; // число: любые итоги
      for (const a of [c, w]) { await a.res.load(battleStatFiles()); a.shell = { ...a.shell, windows: { battleStat: bs } }; a.tick(0); }
      P.screen('battle-stat');
      await P.clickPic(mid(regions(c).find(r => r.id === 'bstat-ok')!.rect));
      expect(w.layoutOf()).toBe('province');
      // конец партии (YOU WIN) и титры после Ok
      for (const a of [c, w]) a.openGameOver(2); // число: код YOU WIN (session.ts GAME_WIN)
      await P.settle();
      expect(w.gameOver).toBeTruthy();
      P.screen('game-over');
      await P.key(ENTER); // Ok → титры
      expect(w.credits).toBeTruthy();
      P.screen('credits');
      expect(P.seen).toEqual(SCREENS);
      expectHashes(P.got);
      expect(Object.keys(P.got).length).toBe(SCREENS.length);
    }, 180_000);
  }

  it('брифинг миссии (окно миссии во весь экран) — W 1066 и 1422', async () => {
    const init = loadGame(gameFile('data/campaign/init.dat'));
    const st = MISSION_WINDOW_STATES.find(x => x.id === 'mw-m1-eve')!.build(init);
    for (const W of [1066, 1422]) { // число: W
      const P = await Pair.open(W, 'missions=original', REGISTRY);
      for (const a of [P.c, P.w]) { a.startGame(saveGame(st)); await a.settled(); a.shell = { ...a.shell, screen: 'realm' }; a.game!.runner.send({ type: 'resume' }); }
      for (let i = 0; i < 40 && !P.w.missionWins.info; i++) { P.c.tick(83333); P.w.tick(83333); await P.settle(); } // число: предел тактов; кадр провинции, мкс
      expect(P.w.missionWins.info).toBeTruthy();
      P.screen('briefing');
      // кнопки брифинга — те же прямоугольники картинки; Ok по точке картинки закрывает окно в обеих сессиях
      const rs = P.c.missionWins.regions(P.c.res);
      expect(rs.length).toBeGreaterThan(0);
      expect(P.w.missionWins.regions(P.w.res)).toEqual(rs);
      await P.clickPic(mid(rs[0]!.rect));
      expect(P.c.missionWins.info).toBeNull();
      expect(P.w.missionWins.info).toBeNull();
      P.same('после Ok брифинга');
      expectHashes(P.got);
      expect(Object.keys(P.got)).toEqual([`briefing-${W}`]);
    }
  }, 180_000);
});
