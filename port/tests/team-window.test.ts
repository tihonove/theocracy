// Этап 32, кусок Б: окно построений TeamHandler — ввод → команды ядра (критерий 9), открытие из провинции (клавиша t,
// кнопка form), подсказки полосы (критерий 8 — по коду; против памяти эталона — team-help-oracle.test.ts).
// Источник — app/teamhandler.ts (FUN_08180230 и клиенты окон), вид — view/panels/windows/teamhandler.ts.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame, menOf, type GameState, type Man } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { teamHelpText, teamInput, teamOpen, teamViewOf, TEAM_KEY, type TeamWin } from '../src/app/teamhandler.ts';
import { canLead } from '../src/combat/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { teamFiles, teamRects, leaderPoint, TH_GRID, TH_INF } from '../src/view/panels/windows/index.ts';
import type { PanelCtx } from '../src/view/panels/index.ts';
import { TOP_BUTTONS } from '../src/view/province/panel.ts';
import { gameFile, workDir } from './lib/data.ts';
import { diffArea, panelCtx } from './lib/panel-frames.ts';
import { click, key, newGame } from './lib/port-saves.ts';

const HERO = 768; // число: герой Spearman_Hero №768 провинции 25 (Alt+h)
const ALT = 2, SHIFT = 1; // число: биты квалификатора
const KEY_H = 0x13, ESC = 1; // число: eKeyCode h, Escape
const W0: TeamWin = { leader: 0, drag: 0, blink: false, ldrScroll: 0, lonelyScroll: 0 };

let base: Promise<{ s: GameState; c: PanelCtx }> | null = null;
const ctx = () => base ??= (async () => {
  const s = loadGame(gameFile('data/campaign/init.dat'));
  const c = await panelCtx(s);
  await c.res.load(teamFiles());
  return { s, c };
})();
const men = (s: GameState) => menOf(s.save.game.realm.provinces.items[25]!.men[0]!); // число: провинция 25
const at = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const down = (p: { x: number; y: number }, qualifier = 0) => ({ kind: 'down' as const, ...p, button: 0, qualifier });
const up = (p: { x: number; y: number }, qualifier = 0) => ({ kind: 'up' as const, ...p, button: 0, qualifier });

describe('окно построений: ввод → команды ядра (FUN_08180230 и клиенты окон)', () => {

  it('«changeform» (cMsgSender::Send(&DAT_08645c28, строй) при радио строя, cProvince.c ~10674) — не звук: подписчик — ' +
    'cVOManPanel (Subscribe «changeform», cVOManPanel.c ~3295) — радио строя боковой панели; у порта панель берёт +0x1bc каждый кадр', async () => {
    const { formationElements, FORMATION_SWITCHES } = await import('../src/view/panels/province/man-extra.ts');
    const { s } = await ctx();
    const hero = structuredClone(men(s).find(m => m.index === HERO)!);
    for (const g of [0, 1, 2, 3]) { // число: 4 строя
      hero.unk1bc = g;
      const els = formationElements(hero).filter(e => e.kind === 'button' && FORMATION_SWITCHES.some(sw => sw.id === (e as { id: string }).id));
      expect(els.map((e, i) => (e as { img: string }).img === FORMATION_SWITCHES[i]!.pressedImg)).toEqual([0, 1, 2, 3].map(k => k === g));
    }
  });
  it('поворота в окне нет — поворачивает только панель строя (0x31/0x32 j/b, tests/team.test.ts, team-oracle turn-*): ' +
    'FUN_08180230 пишет в «трубу» только 0x30, 0x2e, 0x33 (readable cProvince.c ~10654, ~10710, ~11003), клиенты окон — ' +
    '0x2b (cVOLdrWndClient), 0x2d (cVOInfWindowF), 0x2c (cVOLClub); 6 красных кнопок cVOADefButton — шаблоны (0x2e)', async () => {
    const { TEAM_STATES } = await import('../states/built/team.ts');
    const { c } = await ctx();
    const s = TEAM_STATES.find(x => x.id === 'team-hero-squad')!.build(loadGame(gameFile('data/campaign/init.dat')));
    const cc = { ...c, state: s };
    const allowed = new Set(['teamAdd', 'teamPlace', 'teamLayout', 'teamCopy', 'teamSetGrid', 'leaveSquad', 'teamGridCustom', 'teamAssemble']);
    const seen = new Set<string>();
    const fired = ['th-exit', ...[0, 1, 2, 3].map(k => `th-form${k}`), ...[0, 1, 2, 3, 4, 5].map(k => `th-tpl${k}`)]; // число: 4 радио строев, 6 шаблонов
    for (const leader of [0, HERO]) {
      const w: TeamWin = { ...W0, leader };
      for (const f of [[], ...fired.map(x => [x])]) for (const q of [0, SHIFT]) {
        for (let y = 4; y < 600; y += 16) for (let x = 4; x < 800; x += 16) { // число: сетка точек экрана 800×600, шаг 16
          const a = teamInput(cc, w, down({ x, y }, q), f);
          for (const cm of a.commands) seen.add(cm.type);
          const b = teamInput(cc, a.win, up({ x: (x + 300) % 800, y }, q), []); // отпускание в другом месте — перенос
          for (const cm of b.commands) seen.add(cm.type);
          if (a.win.drag) for (const cm of teamInput(cc, a.win, up({ x, y }, q), []).commands) seen.add(cm.type);
        }
        if (f.length) for (const cm of teamInput(cc, w, { kind: 'key', code: ESC, qualifier: q }, f).commands) seen.add(cm.type);
      }
    }
    expect([...seen].filter(t => !allowed.has(t))).toEqual([]); // нет 'formation' (0x2f/0x31/0x32 — панель строя)
    expect([...seen]).toEqual(expect.arrayContaining(['teamLayout', 'teamSetGrid', 'teamCopy', 'teamAssemble']));
  }, 300_000);
  it('открытие (FUN_081e71e0): лидер — единственный выделенный командир; иначе нет', async () => {
    const { s } = await ctx();
    const p = s.save.game.realm.provinces.items[25];
    expect(teamOpen(p, [HERO]).leader).toBe(HERO);
    expect(teamOpen(p, []).leader).toBe(0);
    const leaders = p!.men[0]!.groups.map(g => g.leader.index);
    expect(teamOpen(p, leaders.slice(0, 3)).leader).toBe(0); // число: три командира — ✅ кадр comm = none
    const soldier = p!.men[0]!.singles[0]!;
    expect(teamOpen(p, [soldier.index]).leader).toBe(0); // не командирская каста
  });

  it('«одинокие» → командир: нажатие на значке — тащат; отпускание на командире (CanLead) — 0x2b teamAdd', async () => {
    const { s, c } = await ctx();
    const v = teamViewOf(s, c.province, 0, W0), R = teamRects(c, v);
    expect(v.leads).toBe(false);
    const k = 3; // число: четвёртый значок первого ряда
    const p = { x: R.lonelyClient.x + 3 + k * TH_INF.dx + 5, y: R.lonelyClient.y + 3 + 10 }; // число: внутри клетки значка (x − 3) / 0x1c, (y − 3) / 0x30
    let r = teamInput(c, W0, down(p), []);
    expect(r.win.drag).toBe(v.lonely[k]!.index);
    expect(r.commands).toEqual([]);
    const hi = v.leaders.findIndex(m => m.index === HERO), lp = leaderPoint(c, v, hi);
    r = teamInput(c, r.win, up({ x: lp.x, y: lp.y - 10 }), []); // число: точка внутри ряда командира
    const m = v.lonely[k]!;
    expect(canLead(v.leaders[hi]!, m.casteField)).toBe(true);
    expect(r.commands).toEqual([{ type: 'teamAdd', tribe: 0, province: 25, leader: HERO, man: m.index }]);
    expect(r.win.drag).toBe(0);
  });

  it('cVOLClub: нажатие — лидера нет; отпускание с бойцом — 0x2c leaveSquad', async () => {
    const { s, c } = await ctx();
    const w = { ...W0, leader: HERO }, v = teamViewOf(s, c.province, 0, w), R = teamRects(c, v);
    expect(teamInput(c, w, down(at(R.club)), []).win.leader).toBe(0);
    const m = men(s).find(x => x.caste === 1)!; // число: копейщик
    expect(teamInput(c, { ...w, drag: m.index }, up(at(R.club)), []).commands).toEqual([{ type: 'leaveSquad', tribe: 0, province: 25, men: [m.index] }]);
  });

  it('окно лидеров: нажатие в ряду i — лидер окна i-й живой командир; ниже списка — ничего', async () => {
    const { s, c } = await ctx();
    const v = teamViewOf(s, c.province, 0, W0), R = teamRects(c, v);
    for (let i = 0; i < v.leaders.length; i++) {
      const lp = leaderPoint(c, v, i);
      expect(teamInput(c, W0, down({ x: lp.x, y: lp.y }), []).win.leader).toBe(v.leaders[i]!.index);
    }
    expect(teamInput(c, W0, down({ x: R.ldrClient.x + 20, y: R.ldr.y + R.ldr.h - 3 }), []).win.leader).toBe(0); // число: низ окна
  });

  it('сетка: нажатие на человеке — тащат и шаблон := −1 (teamGridCustom); отпускание в клетке — 0x2d teamPlace', async () => {
    const { s, c } = await ctx();
    const w = { ...W0, leader: HERO }, v = teamViewOf(s, c.province, 0, w), R = teamRects(c, v);
    expect(v.leads).toBe(true);
    const cell = (x: number, y: number) => ({ x: R.cells.x + x * TH_GRID.cell + 5, y: R.cells.y + y * TH_GRID.cell + 5 }); // число: внутри клетки
    const hx = v.grid.findIndex(m => m?.index === HERO);
    let r = teamInput(c, w, down(cell(hx % 11, Math.trunc(hx / 11))), []); // число: 11 клеток в ряду
    expect(r.win.drag).toBe(HERO);
    expect(r.commands).toEqual([{ type: 'teamGridCustom', tribe: 0, province: 25, leader: HERO }]);
    r = teamInput(c, r.win, up(cell(2, 7)), []); // число: клетка (2, 7)
    expect(r.commands).toEqual([{ type: 'teamPlace', tribe: 0, province: 25, man: HERO, x: 2, y: 7 }]); // число: клетка (2, 7)
    expect(teamInput(c, w, down(cell(0, 0)), []).commands).toEqual([]); // пустая клетка — никого
  });

  it('радио строев: другая сетка — teamSetGrid; с Shift — сначала 0x30 teamCopy; нажатая — ничего', async () => {
    const { s, c } = await ctx();
    const w = { ...W0, leader: HERO }, v = teamViewOf(s, c.province, 0, w);
    const g = v.gridNo, other = (g + 1) % 4; // число: 4 сетки
    const R = teamRects(c, v), p = at(R.forms[other]!);
    expect(teamInput(c, w, up(p), [`th-form${other}`]).commands).toEqual([{ type: 'teamSetGrid', tribe: 0, province: 25, leader: HERO, grid: other }]);
    expect(teamInput(c, w, up(p, SHIFT), [`th-form${other}`]).commands).toEqual([
      { type: 'teamCopy', tribe: 0, province: 25, leader: HERO, from: g, to: other }, { type: 'teamSetGrid', tribe: 0, province: 25, leader: HERO, grid: other }]);
    expect(teamInput(c, w, up(at(R.forms[g]!)), [`th-form${g}`]).commands).toEqual([]);
  });

  it('радио шаблонов: 0x2e teamLayout(шаблон, активная сетка)', async () => {
    const { s, c } = await ctx();
    const w = { ...W0, leader: HERO };
    for (let k = 0; k < 6; k++) // число: 6 шаблонов
      expect(teamInput(c, w, up({ x: 0, y: 0 }), [`th-tpl${k}`]).commands).toEqual([{ type: 'teamLayout', tribe: 0, province: 25, leader: HERO, grid: teamViewOf(s, 25, 0, w).gridNo, template: k }]); // число: провинция 25
  });

  it('выход: Exit, Escape, t — у лидера, ведущего строй, 0x33 teamAssemble; без лидера — без команд', async () => {
    const { c } = await ctx();
    const w = { ...W0, leader: HERO };
    for (const r of [teamInput(c, w, up({ x: 0, y: 0 }), ['th-exit']), teamInput(c, w, { kind: 'key', code: ESC, qualifier: 0 }, []), teamInput(c, w, { kind: 'key', code: TEAM_KEY, qualifier: 0 }, [])]) {
      expect(r.close).toBe(true);
      expect(r.commands).toEqual([{ type: 'teamAssemble', tribe: 0, province: 25, leader: HERO }]);
    }
    const n = teamInput(c, W0, { kind: 'key', code: ESC, qualifier: 0 }, []);
    expect(n.close).toBe(true);
    expect(n.commands).toEqual([]);
  });

  it('полоса: строки объектов под курсором (GetHelpText, «NULL» — пусто)', async () => {
    const { s, c } = await ctx();
    const vn = teamViewOf(s, c.province, 0, W0), vh = teamViewOf(s, c.province, 0, { ...W0, leader: HERO });
    const t = (v: typeof vn, x: number, y: number) => teamHelpText(c, v, x, y);
    expect(t(vn, 100, 200)).toBe('Select warriors you wish to arrange into formation'); // число: точка кадра none-h0
    expect(t(vn, 700, 100)).toBe('Overview Army'); // число: none-h8
    expect(t(vn, 700, 200)).toBe('Select a leader'); // число: none-h3
    expect(t(vn, 700, 12)).toBeNull(); // число: Exit — HTLE_THExitHelp = «NULL»
    expect(t(vh, 100, 200)).toBe('Warriors in formation'); // число: hero-h0
    expect(t(vh, 100, 12)).toBe('Formation 1 (F9)'); // число: кнопка строя 1
    expect(t(vh, 430, 12)).toBe('Default formations'); // число: кнопка шаблона
  });
});

describe('окно построений в оболочке (AppSession)', () => {
  it('Alt+h, t — окно героя; кадр = кадру эталона hero; шаблон, строй, Escape — команды исполнены, выделение — герой', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    key(app, KEY_H, ALT);
    expect(app.shell.prov!.selectedMen).toEqual([HERO]);
    key(app, TEAM_KEY);
    expect(app.shell.team?.leader).toBe(HERO);
    await app.settled();
    app.input({ kind: 'move', x: 4, y: 596 }); app.tick(0); // число: курсор в углу (PARK teamhandler_oracle.py)
    const ref = join(workDir(), '31-ui-tails-2/teamhandler/hero.png');
    if (existsSync(ref)) {
      const b = readFileSync(ref), img = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const res: number[] = [];
      for (let i = 0; i < 2; i++) { // число: две фазы мигания
        res.push(diffArea(app.render(), img, { x: 0, y: 0, w: 800, h: 600 }, [{ x: 4, y: 596, w: 29, h: 26 }]).residual); // число: экран, курсор
        app.shell = { ...app.shell, team: { ...app.shell.team!, blink: !app.shell.team!.blink } };
      }
      expect(Math.min(...res)).toBe(0);
    }
    const p = app.game!.state.save.game.realm.provinces.items[25]!;
    const hero = (): Man => menOf(p.men[0]!).find(m => m.index === HERO)!;
    const ctxNow = app.panelCtx()!;
    const R = teamRects(ctxNow, teamViewOf(app.game!.state, 25, 0, app.shell.team!));
    click(app, at(R.tpls[2]!)); // число: шаблон 2
    app.tick(83_334); // число: кадр провинции — команда трубы исполнена в его начале (этап 50, п. 12; было такт 40 мс)
    expect((hero().grids!.tail[hero().unk1bc]! << 16) >> 16).toBe(2); // число: s16 шаблон
    click(app, at(R.forms[1]!)); // число: строй 2
    app.tick(83_334); // число: кадр провинции (этап 50, п. 12: труба)
    expect(hero().unk1bc).toBe(1);
    key(app, ESC);
    expect(app.shell.team).toBeUndefined();
    expect(app.shell.prov!.selectedMen).toEqual([HERO]);
  }, 60_000);

  it('кнопка form верхней полосы открывает окно; «одинокий» → герой: в отряде', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    const fb = TOP_BUTTONS.find(b => b.id === 'form')!;
    click(app, { x: fb.x + 5, y: fb.y + 5 }); // число: внутри кнопки
    expect(app.shell.team?.leader).toBe(0);
    const c = app.panelCtx()!, v = teamViewOf(app.game!.state, 25, 0, app.shell.team!), R = teamRects(c, v);
    const hi = v.leaders.findIndex(m => m.index === HERO), lp = leaderPoint(c, v, hi);
    const m = v.lonely.find(x => canLead(v.leaders[hi]!, x.casteField))!;
    const k = v.lonely.indexOf(m);
    const from = { x: R.lonelyClient.x + 3 + (k % TH_INF.row) * TH_INF.dx + 5, y: R.lonelyClient.y + 3 + Math.trunc(k / TH_INF.row) * TH_INF.dy + 10 }; // число: внутри значка
    app.input({ kind: 'move', ...from }); app.tick(0);
    app.input({ kind: 'down', ...from, button: 0 }); app.tick(0);
    expect(app.shell.team!.drag).toBe(m.index);
    app.input({ kind: 'move', x: lp.x, y: lp.y - 10 }); app.tick(0); // число: на ряд героя
    app.input({ kind: 'up', x: lp.x, y: lp.y - 10, button: 0 }); app.tick(83_334); // число: отпускание, кадр провинции (этап 50, п. 12: труба)
    const p = app.game!.state.save.game.realm.provinces.items[25]!;
    expect(p.men[0]!.groups.find(g => g.leader.index === HERO)!.members.map(x => x.index)).toContain(m.index);
    expect(app.shell.team!.drag).toBe(0);
  }, 60_000);
});
