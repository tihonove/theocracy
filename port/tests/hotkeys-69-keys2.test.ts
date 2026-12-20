// Этап 69, «остальные клавиши, пачка 2» (stages/69-hotkeys/out/hotkeys.md, assumptions.md): x — рассыпаться («труба»
// 0x13, FUN_081c2b90 — команда симуляции menSpread, combat/orders.ts spreadMen); Backspace в провинции — окно паузы cPausePanel
// (FUN_080ff010). Юниты (формула, клавиша → команда / окно) и цепочка страницы игры (AppSession, модули игры): состояние
// каталога hk69-* → Load → вход в 25 → набор (1) → клавиша.
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { cycleScroll, groupKeyOf } from '../src/app/keygroups.ts';
import { battleBlinkOn, battleButtonStep, BATTLE_FRAMES } from '../src/app/battle-button.ts';
import { camWindow, nextScrollType, SCROLL_TYPE_EDGE } from '../src/app/province-input.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { BATTLE_BUTTON, FAR, NEAR } from '../src/view/province/index.ts';
import { BY_SELECTION, PIPE_COMMANDS } from '../src/app/pipe.ts';
import { forcedOff, regionsOf, type ShellHit } from '../src/app/shell.ts';
import { windowsFired, windowsOpen, windowStack } from '../src/app/panels/windows.ts';
import { menOf, rngInit, rndScaled, saveGame, startNewGame, type Command, type GameEvent, type GameState, type Man, type Province } from '../src/core/index.ts';
import { liveOf, spreadMen, SELECTED, type MoveCtx } from '../src/combat/index.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { pausePanel, PAUSE_BG, PAUSE_BUTTON_AT } from '../src/view/panels/windows/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { HK69_STATES, hk69SpreadSets } from '../states/built/hotkeys-69.ts';
import { G69_HERO } from '../states/built/group-g.ts';
import { click, key, OWN_PROVINCE_AT } from './lib/port-saves.ts';
import { field, frame, put } from './lib/move.ts';

const HOME = 25; // число: Halls of Freedom
const FRAME = 83_334; // число: мкс кадра провинции (команды — трубой, в начале кадра)
const files = diskFiles();
const src = { files, work: async () => null, human: () => null };
const fresh = async (): Promise<GameState> => startNewGame(await initEntry.load(src));
const build = async (id: string): Promise<GameState> => HK69_STATES.find(b => b.id === id)!.build(await initEntry.load(src));

async function enter(st: GameState): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // правая кнопка — вход в 25
  expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
  return app;
}
const press = async (app: AppSession, code: number, qualifier = 0) => { key(app, code, qualifier); await app.settled(); app.tick(FRAME); };
function spy(app: AppSession): Command[] {
  const sent: Command[] = [], r = app.game!.runner, send = r.send.bind(r);
  r.send = (c: Command) => { sent.push(c); return send(c); };
  return sent;
}
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();
const pipeOf = (a: AppSession): Command[] => (a as unknown as { pipe: Command[] }).pipe;
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME]!;
const man = (app: AppSession, i: number): Man => menOf(prov(app).men[0]!).find(m => m.index === i)!;
const K = (k: string) => keyCodeOf(k, `Key${k.toUpperCase()}`);
const D = (d: string) => keyCodeOf(d, `Digit${d}`);
const BACKSPACE = keyCodeOf('Backspace', 'Backspace'), RET = keyCodeOf('Enter', 'Enter');
const sorted = (a: readonly number[]) => [...a].sort((x, y) => x - y);
/** Куда идёт человек: приказ, ещё не разобранный (userCmd «идти»), или уже цель MoveTo. */
const goal = (m: Man) => { const mv = liveOf(m).mv, u = mv.userCmd; return u && u.cmd === 1 ? { x: u.x!, y: u.y! } : { x: mv.destX, y: mv.destY }; }; // число: userCmd 1 — идти

/** Независимый пересчёт FUN_081c2b90 для людей не в центре (без ГСЧ): цель = клетка + 5·(d − центр) / ⌊√(dx² + dy²/4)⌋. */
function spreadGoal(at: { x: number; y: number }, c: { x: number; y: number }): { x: number; y: number } | null {
  const dx = at.x - c.x, dy = at.y - c.y;
  if (dx === 0 && Math.trunc(dy / 2) === 0) return null; // число: в центре — случайно
  const d = Math.floor(Math.sqrt(dx * dx + Math.floor(dy * dy / 4))); // число: dy² / 4
  return { x: at.x + Math.trunc(5 * dx / d), y: at.y + Math.trunc(5 * dy / d) }; // число: шаг 5
}
const centerOf = (ms: readonly Man[]) => ({ x: Math.trunc(ms.reduce((a, m) => a + m.x, 0) / ms.length), y: Math.trunc(ms.reduce((a, m) => a + m.y, 0) / ms.length) });

describe('x — рассыпаться: FUN_081c2b90 (combat/orders.ts spreadMen)', () => {
  it('центр (11, 11) трёх: (10, 10) → (5, 5); (14, 10) → (19, 9); (10, 14) → (5, 29) — шаг 5, длина ⌊√(dx² + (dy² >> 2))⌋, деление C', () => {
    const f = field();
    const a = put(f, 'Spearman', 10, 10), b = put(f, 'Spearman', 14, 10), c = put(f, 'Spearman', 10, 14); // число: клетки людей
    const p = f.s.save.game.realm.provinces.items[f.province]!, rng = rngInit();
    spreadMen({ p, rng } as unknown as MoveCtx, [a, b, c]);
    expect([a, b, c].map(m => liveOf(m).mv.userCmd)).toEqual([
      { cmd: 1, x: 5, y: 5, flag: true }, { cmd: 1, x: 19, y: 9, flag: true }, { cmd: 1, x: 5, y: 29, flag: true }, // число: расчёт выше
    ]);
    expect(rng.count).toBe(0); // никто не в центре — ГСЧ не тронут
  });
  it('стоящий в центре (dx = 0, dy / 2 = 0): dx = trunc(3·Rnd − 1), dy = 2·trunc(3·Rnd − 1) — пока не (0, 0); один — всегда в центре', () => {
    const f = field();
    const a = put(f, 'Spearman', 20, 20); // число: клетка
    const p = f.s.save.game.realm.provinces.items[f.province]!, rng = rngInit(), ref = rngInit();
    spreadMen({ p, rng } as unknown as MoveCtx, [a]);
    let dx = 0, dy = 0;
    do { dx = rndScaled(ref, 3, -1); dy = 2 * rndScaled(ref, 3, -1); } while (dx === 0 && dy === 0); // число: trunc(3·Rnd − 1)
    const d = Math.floor(Math.sqrt(dx * dx + (dy * dy >> 2)));
    expect(liveOf(a).mv.userCmd).toEqual({ cmd: 1, x: 20 + Math.trunc(5 * dx / d), y: 20 + Math.trunc(5 * dy / d), flag: true }); // число: шаг 5
    expect(rng.count).toBe(ref.count);
    expect(rng.count % 2).toBe(0); // число: по два Rnd за попытку
    spreadMen({ p, rng } as unknown as MoveCtx, []); // пусто — ничего
    expect(rng.count).toBe(ref.count);
  });
  it('командир (DAT_084c7740): его невыделенные подчинённые входят в центр и рассыпаются после него; выделенный подчинённый — своим ходом', () => {
    const f = field();
    const p = f.s.save.game.realm.provinces.items[f.province]!;
    const L = put(f, 'Comm1', 10, 10), i1 = put(f, 'Archer', 18, 10), i2 = put(f, 'Archer', 10, 18), s = put(f, 'Spearman', 30, 10); // число: клетки
    const l = p.men[0]!;
    l.singles = l.singles.filter(m => m !== i1 && m !== i2);
    l.groups.find(g => g.leader === L)!.members.push(i1, i2); // командирская каста — свой отряд с рождения (createMan)
    L.formationLeading = 0; // строй не ведёт (строевой — orderMove ставит подчинённых по строю: нужен полный MoveCtx)
    i2.unkF8 |= SELECTED; // выделен сам — в центр и в «рассыпаться» только как член набора
    spreadMen({ p, rng: rngInit() } as unknown as MoveCtx, [L, s]);
    const c = centerOf([L, i1, s]); // i2 выделен (+0xf8 & 0x80) — не подчинённый «для рассыпания»
    for (const m of [L, i1, s]) expect(goal(m), m.casteField.toString()).toEqual(spreadGoal(m, c));
    expect(liveOf(i2).mv.userCmd).toBeFalsy(); // нестроевой командир без рекурсии подчинённым не приказывает (FUN_080a85d0)
  });
  it('команда menSpread — модулем боя в кадре провинции (по выделенным живым); другая провинция — unhandled', () => {
    const f = field();
    const a = put(f, 'Spearman', 10, 10), b = put(f, 'Spearman', 20, 10); // число: клетки
    const c = centerOf([a, b]);
    frame(f, [{ type: 'menSpread', tribe: 0, province: f.province, men: [a.index, b.index] }]);
    expect([goal(a), goal(b)]).toEqual([spreadGoal(a, c), spreadGoal(b, c)].map(g => g && { x: g.x, y: g.y }));
    frame(f, [{ type: 'menSpread', tribe: 0, province: f.province + 1, men: [a.index] }]);
    expect(f.events.some(e => e.type === 'unhandled')).toBe(true);
    // провинция открыта, но карты (рельефа) нет — отказ, приказы не тронуты (как manPatrol: ctxFor → null)
    const g = field(), m = put(g, 'Spearman', 10, 10); // число: клетка
    g.world = { terrain: () => null };
    frame(g, [{ type: 'menSpread', tribe: 0, province: g.province, men: [m.index] }]);
    expect(g.events.some(e => e.type === 'unhandled')).toBe(true);
    expect(liveOf(m).mv.userCmd).toBeFalsy();
  });
  it('ввод: x (0x23) без Alt/Ctrl — spread (Shift не проверяется); Alt + x / Ctrl + x — нет; menSpread — «труба», люди — SelectedMen при исполнении', () => {
    expect(K('x')).toBe(0x23); // число: eKeyCode x
    expect([groupKeyOf(K('x'), 0), groupKeyOf(K('x'), 1)]).toEqual([{ kind: 'spread' }, { kind: 'spread' }]);
    expect([groupKeyOf(K('x'), 2), groupKeyOf(K('x'), 4)]).toEqual([null, null]); // число: Alt, Ctrl
    expect(PIPE_COMMANDS.has('menSpread') && BY_SELECTION.has('menSpread')).toBe(true);
  });
});

describe('Backspace в провинции — окно паузы cPausePanel (FUN_080ff010)', () => {
  it('окно: pausepanel.raw 199×116 по центру ((301, 242)), Resume (0x48, 0x4f) — g1.raw, BackSpace / Return; закрыть — pause-resume', () => {
    const p = pausePanel();
    expect(p.rect).toEqual({ x: 301, y: 242, w: 199, h: 116 }); // число: MoveToCenter — (400 − 99, 300 − 58)
    const els = p.elements({} as never);
    expect(els[0]).toMatchObject({ kind: 'image', img: PAUSE_BG, mode: 'key' });
    expect(els.find(e => e.kind === 'button')).toMatchObject({ id: 'pause-resume', ...PAUSE_BUTTON_AT, img: 'data/provinfo/g1.raw', hotkey: 0x36, extraHotkeys: [0x48] }); // число: BackSpace, Return
    expect(windowsOpen({ pause: true })).toBe(true);
    expect(windowStack({ pause: true }).map(x => x.id)).toEqual(['pause']);
    expect(windowsFired({ pause: true }, ['pause-resume'], null).state.pause).toBe(false);
    expect(BACKSPACE).toBe(0x36); // число: eKeyCode BackSpace
  });
});

describe('страница игры: состояние → Load → 25 → набор → клавиша', () => {
  it('состояния hk69-spread, hk69-spread-squad, hk69-pause — в каталоге', () => {
    for (const id of ['hk69-spread', 'hk69-spread-squad', 'hk69-pause']) expect(BUILT_STATES.map(b => b.id)).toContain(id);
  });

  it('hk69-spread: 1 → x — menSpread шестерым («труба»), в кадре — приказ «идти» каждому на 5 клеток от средней клетки', async () => {
    const { crowd } = hk69SpreadSets(await fresh());
    const app = await enter(await build('hk69-spread'));
    await press(app, D('1'));
    expect(sorted(app.shell.prov!.selectedMen)).toEqual(sorted(crowd));
    const before = crowd.map(i => ({ x: man(app, i).x, y: man(app, i).y }));
    const c = centerOf(crowd.map(i => man(app, i)));
    const sent = spy(app);
    key(app, K('x')); await app.settled();
    expect(pipeOf(app).map(x => x.type)).toContain('menSpread'); // «труба» — до кадра
    app.tick(FRAME);
    expect(sent.filter(x => x.type === 'menSpread').map(x => sorted((x as { men: number[] }).men))).toEqual([sorted(crowd)]);
    crowd.forEach((i, k) => {
      const g = spreadGoal(before[k]!, c);
      if (g) expect(goal(man(app, i)), String(i)).toEqual(g);
    });
  }, 120_000);

  it('hk69-spread-squad: 1 (герой + мечник) → x — рассыпаются и трое невыделенных лучников героя', async () => {
    const k = hk69SpreadSets(await fresh());
    const app = await enter(await build('hk69-spread-squad'));
    await press(app, D('1'));
    expect(sorted(app.shell.prov!.selectedMen)).toEqual(sorted(k.squad));
    const all = [G69_HERO, ...k.archers, k.squad[1]!];
    const before = new Map(all.map(i => [i, { x: man(app, i).x, y: man(app, i).y }]));
    const c = centerOf(all.map(i => man(app, i)));
    await press(app, K('x'));
    for (const i of all) { const g = spreadGoal(before.get(i)!, c); if (g) expect(goal(man(app, i)), String(i)).toEqual(g); }
    expect(k.archers.every(i => liveOf(man(app, i)).mv.userCmd || liveOf(man(app, i)).rt.mode === 0)).toBe(true); // число: mode 0 — идёт
  }, 120_000);

  it('hk69-pause: Backspace — окно (кадры партии стоят, клавиши карты — нет); Backspace / Return / щелчок — закрыть', async () => {
    const app = await enter(await build('hk69-pause'));
    await press(app, D('1'));
    const bg = app.res.image(PAUSE_BG);
    expect([bg.width, bg.height]).toEqual([pausePanel().rect.w, pausePanel().rect.h]); // размер окна — картинки (DAT_085a6a80/84)
    const frames = () => app.game!.state.screen.kind === 'province' ? (app.game!.state.screen as { frames: number }).frames : -1;
    for (const close of ['backspace', 'return', 'click'] as const) {
      await press(app, BACKSPACE);
      expect(app.shell.windows?.pause, close).toBe(true);
      const f0 = frames();
      for (let i = 0; i < 5; i++) app.tick(FRAME); // число: 5 кадров
      expect(frames()).toBe(f0);
      const sent = spy(app);
      await press(app, K('x')); // окно модально — карте клавиши не идут
      expect(sent.filter(x => x.type === 'menSpread')).toEqual([]);
      expect(regionsOf(app.shell, app.lay, hit(app)).map(r => r.id)).toEqual(['pause-resume', 'pause-resume']); // кнопка + Return
      if (close === 'backspace') await press(app, BACKSPACE);
      else if (close === 'return') await press(app, RET);
      else {
        const r = regionsOf(app.shell, app.lay, hit(app)).find(x => x.rect.w > 0)!.rect;
        click(app, { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }); await app.settled();
      }
      expect(app.shell.windows?.pause, close).toBeFalsy();
      app.tick(FRAME); app.tick(FRAME);
      expect(frames()).toBeGreaterThan(f0);
    }
  }, 180_000);
});

// ---------------------------------------------------------------- этап 69, пачка 2: F8, F5, w
const F5 = keyCodeOf('F5', 'F5'), F8 = keyCodeOf('F8', 'F8'), W = K('w');
const SHIFT_Q = 1; // число: бит Shift квалификатора
const ARROW_LEFT = keyCodeOf('ArrowLeft', 'ArrowLeft');

describe('F8 в провинции — снимок экрана (FUN_081e2330 case 0x2d)', () => {
  it('имя scr%04d (счётчик DAT_084ca147 растёт и с Shift); без Shift — снимок платформой, Shift + F8 (дамп карты) — нет', async () => {
    expect(F8).toBe(0x2d); // число: eKeyCode F8
    const app = await enter(await fresh());
    const shots: string[] = [];
    app.onScreenshot = n => shots.push(n);
    await press(app, F8);
    await press(app, F8, SHIFT_Q);
    await press(app, F8);
    expect(shots).toEqual(['scr0000.png', 'scr0002.png']);
    expect(app.screenshots).toBe(3);
  }, 120_000);
});

describe('F5 в провинции — Scroll Type (DAT_0865a974, FUN_081e76e0)', () => {
  it('1 (вход) → 2 → 0 → 1; режим 1 — прокрутка у края, 2 — нет, 0 — без перебега тоже нет; новый вход — снова 1', async () => {
    expect(F5).toBe(0x2a); // число: eKeyCode F5
    expect([nextScrollType(undefined), nextScrollType(2), nextScrollType(0), nextScrollType(1)]).toEqual([2, 0, 1, 2]);
    const app = await enter(await fresh());
    const st = () => app.shell.prov?.input?.scrollType ?? SCROLL_TYPE_EDGE;
    const edgeMoves = () => { // курсор у правого края 3 кадра: камера сдвинулась?
      const v0 = { ...app.shell.prov!.view };
      app.input({ kind: 'move', x: 799, y: 300 }); // число: последний столбец кадра 800
      for (let i = 0; i < 3; i++) app.tick(FRAME); // число: 3 кадра
      const moved = app.shell.prov!.view.x !== v0.x;
      app.input({ kind: 'move', x: 400, y: 300 }); for (let i = 0; i < 3; i++) app.tick(FRAME); // число: середина кадра
      app.shell = { ...app.shell, prov: { ...app.shell.prov!, view: v0, input: { ...app.shell.prov!.input!, mv: { x: 0, y: 0 } } } };
      return moved;
    };
    expect(st()).toBe(1);
    expect(edgeMoves()).toBe(true);
    await press(app, F5); expect(st()).toBe(2); expect(edgeMoves()).toBe(false);
    await press(app, F5); expect(st()).toBe(0); expect(edgeMoves()).toBe(false);
    await press(app, F5); expect(st()).toBe(1); expect(edgeMoves()).toBe(true);
    await press(app, F5);
    key(app, keyCodeOf('Escape', 'Escape')); await app.settled(); app.tick(0); // в Realm
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // снова в 25: RealMode — 1
    expect(app.shell.screen).toBe('game');
    expect(st()).toBe(1);
  }, 120_000);
});

describe('w — кнопка боя cVOBattleButton (app/battle-button.ts)', () => {
  const hitEv = (victim: number, x: number, y: number, province = HOME) =>
    ({ type: 'manHit', province, attacker: 1, victim, damage: 3, kind: 'melee', killed: false, x, y }) as GameEvent;
  it('удар по своему — 100 кадров и клетка из события; чужой, другая провинция — нет; убитый свой — по manDied; −кадры, 0 — нет кнопки', async () => {
    const s = await fresh(), p = s.save.game.realm.provinces.items[HOME]!;
    const own = menOf(p.men[0]!)[0]!.index;
    const foe = 60000; // число: номера нет среди своих
    expect(battleButtonStep(undefined, 1, [hitEv(foe, 1, 2)], p, HOME, 0)).toBeUndefined();
    expect(battleButtonStep(undefined, 1, [hitEv(own, 1, 2, 3)], p, HOME, 0)).toBeUndefined();
    const b = battleButtonStep(undefined, 1, [hitEv(own, 7, 9), hitEv(own, 5, 6)], p, HOME, 0);
    expect(b).toEqual({ left: BATTLE_FRAMES, x: 5, y: 6 });
    expect(BATTLE_FRAMES).toBe(100); // число: FUN_080c1860 +0x100 := 100
    expect(battleButtonStep(undefined, 1, [hitEv(foe, 3, 4), { type: 'manDied', province: HOME, man: foe, tribe: 0 } as GameEvent], p, HOME, 0)).toEqual({ left: 100, x: 3, y: 4 });
    expect(battleButtonStep(b, 30, [], p, HOME, 0)).toEqual({ left: 70, x: 5, y: 6 });
    expect(battleButtonStep(b, 100, [], p, HOME, 0)).toBeUndefined();
    expect(battleButtonStep(b, 0, [], p, HOME, 0)).toBe(b);
    expect([0, 1, 2, 3, 4, 5].map(f => battleBlinkOn(b, f))).toEqual([true, true, true, false, false, true]); // % 5 < 3
    expect(battleBlinkOn(undefined, 0)).toBe(false);
    expect(BATTLE_BUTTON).toMatchObject({ x: 0x262, y: 0x240 + 2, img: 'data/panel/battle0.raw', pressedImg: 'data/panel/battle1.raw', hotkey: 0x22 });
    expect(W).toBe(0x22); // число: eKeyCode w
  });
  it('hk69-battle: удар по своему — кнопка (610, 578) на нижней полосе (этап 81) в дереве и мигает; w — камера к клетке раненого (FUN_081e74d0); без кнопки w — ничего', async () => {
    const app = await enter(BUILT_STATES.find(b => b.id === 'hk69-battle')!.build(await initEntry.load(src), await buildEnv(files)));
    const ids = () => regionsOf(app.shell, app.lay, hit(app)).map(r => r.id);
    expect(ids()).not.toContain('prov-battle');
    await press(app, W);
    expect(app.shell.prov!.input?.mv ?? { x: 0, y: 0 }).toEqual({ x: 0, y: 0 });
    let k = 0;
    for (; k < 2000 && !app.shell.prov!.battle; k++) app.tick(FRAME); // число: предел кадров до первого удара
    const b = app.shell.prov!.battle!;
    expect(b, 'удар по своему за 2000 кадров').toBeTruthy();
    expect(b.left).toBeLessThanOrEqual(BATTLE_FRAMES);
    const own = menOf(prov(app).men[0]!);
    expect(own.length).toBeGreaterThan(0);
    const r = regionsOf(app.shell, app.lay, hit(app)).find(x => x.id === 'prov-battle')!;
    expect(r).toMatchObject({ rect: { x: 0x262, y: 0x240 + 2 }, hotkey: 0x22 }); // число: этап 81 — (0x262, 2) от нижней полосы (0, 0x240)
    const blink = new Set<boolean>();
    for (let i = 0; i < 5; i++) { app.tick(FRAME); blink.add(app.provinceScreen()!.top.battle === true); } // число: период мигания
    expect([...blink].sort()).toEqual([false, true]);
    // камеру — стрелкой влево подальше, w — скорость прокрутки к клетке (как Tab)
    app.input({ kind: 'key', code: ARROW_LEFT, qualifier: 0 });
    for (let i = 0; i < 20; i++) app.tick(FRAME); // число: 20 кадров
    app.input({ kind: 'keyup', code: ARROW_LEFT }); app.tick(FRAME);
    const c = app.shell.prov!, cell = c.battle!;
    const want = cycleScroll(cell, c.view, camWindow(c), c.viewId !== 0, NEAR, FAR);
    key(app, W); await app.settled();
    expect(want).not.toBeNull();
    expect(app.shell.prov!.input?.mv).toEqual(want);
  }, 240_000);
});

describe('Shift + правый щелчок — «идти» без рекурсии (труба 0x12, байт +0xc = левый Shift не нажат → FUN_080a85d0)', () => {
  const group = () => {
    const f = field();
    const p = f.s.save.game.realm.provinces.items[f.province]!;
    const L = put(f, 'Comm1', 10, 10), i1 = put(f, 'Archer', 12, 10); // число: клетки
    const l = p.men[0]!;
    l.singles = l.singles.filter(m => m !== i1);
    l.groups.find(g => g.leader === L)!.members.push(i1);
    L.formationLeading = 0; // нестроевой
    return { f, L, i1 };
  };
  it('нестроевой командир: без Shift подчинённому — та же клетка; с Shift (recursion: false) — подчинённому ничего', () => {
    for (const recursion of [undefined, false]) {
      const { f, L, i1 } = group();
      frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [L.index], x: 40, y: 40, ...(recursion === false ? { recursion } : {}) }]);
      expect(goal(L)).toEqual({ x: 40, y: 40 });
      if (recursion === false) expect(goal(i1), 'с Shift — приказа «идти» нет').not.toEqual({ x: 40, y: 40 });
      else expect(goal(i1)).toEqual({ x: 40, y: 40 });
    }
  });
  it('ввод: левый Shift (lshift или квалификатор Shift) — manMove.recursion = false; у прочих приказов поле не ставится', () => {
    const mv: Command = { type: 'manMove', tribe: 0, province: HOME, men: [1], x: 1, y: 2 };
    expect(forcedOff(mv, { qualifier: 1 })).toEqual({ ...mv, recursion: false });
    expect(forcedOff(mv, { qualifier: 1, lshift: false })).toEqual(mv); // только правый Shift
    expect(forcedOff(mv, { qualifier: 0 })).toEqual(mv);
    expect(forcedOff(mv, { qualifier: 5 })).toEqual({ ...mv, recursion: false, flag: false }); // число: Shift + Ctrl
    const at: Command = { type: 'manAttack', tribe: 0, province: HOME, men: [1], target: 2 };
    expect(forcedOff(at, { qualifier: 1 })).toEqual(at);
  });
});
