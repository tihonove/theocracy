// Этап 40, кусок А (критерий 9): звуки оболочки по коду оригинала — переключатели cVOAButton (+0xb2) на горячей клавише и мыши,
// кнопка вида при лагере «в руке» (cVOProvince::Notify 0xc5), команды «трубы» со звуком выбора от мыши (FUN_081de5d0: 0xb/0xd/0xf
// всегда, 8/10 — если человек жив). Разбор — stages/40-shell-tails-3/out/part-a-sound.md; сверка с эталоном — p2-sound (c0, c3).
import { describe, expect, it } from 'vitest';
import { createShell, type ShellState } from '../../src/app/shell.ts';
import { soundInput, viewMessage } from '../../src/app/sound.ts';
import { panelsIdle, TENT } from '../../src/app/panels/input.ts';
import { provInputIdle } from '../../src/app/province-input.ts';
import type { InputEvent } from '../../src/input/index.ts';
import { oracleLengthUs, readRec, replay, verdict } from './replay.ts';
import { AppSession } from '../../src/app/session.ts';
import { loadGame, newGame, PROVINCE_FRAME_US, saveGame, type GameEvent, type GameState, type ModuleRegistry } from '../../src/core/index.ts';
import { originalSound, type Sound } from '../../src/sound/index.ts';
import { REGISTRY } from '../../src/registry.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { MISSION_WINDOW_STATES } from '../../states/built/mission-windows.ts';
import { gameFile } from '../lib/data.ts';
import { oracleConsole } from './console.ts';

const KEY_L = 0x17, KEY_B = 0xd, KEY_O = 0x1a; // число: eKeyCode l, b, o (KeyTableConvert)
const key = (code: number): InputEvent => ({ kind: 'key', code, qualifier: 0 } as InputEvent);
const down: InputEvent = { kind: 'down', x: 0x150, y: 5, button: 0 } as InputEvent;

function game(o: { placing?: number | null; grid?: boolean; selCmds?: number; men?: number[]; pressed?: string | null } = {}): ShellState {
  const s = createShell(1);
  const pn = { ...panelsIdle(true), placing: o.placing ?? null, ...(o.grid ? { side: { open: true, child: 'build' as const } } : {}) };
  return { ...s, screen: 'game', province: 25,
    buttons: o.pressed ? { focus: o.pressed, armed: o.pressed } : { focus: null, armed: null },
    prov: { view: { x: 0, y: 0 }, viewId: 0, panel: true, selectedMen: o.men ?? [], selectedBuilding: null, input: provInputIdle(), panels: pn, selCmds: o.selCmds } };
}

describe('переключатели на горячей клавише (cVOAButton::Process, событие 8: +0xb2 — Press, звук)', () => {
  it('L: лагерь «в руке» — нажатие кнопки sator и кнопки вида (FUN_080befe0) ✅ c0 pf 108', () => {
    const a = game(), b = game({ placing: TENT });
    expect(soundInput(a, b, key(KEY_L))).toEqual([{ kind: 'button', id: 'prov-sator' }, { kind: 'button', id: 'prov-near' }]);
    expect(viewMessage(a, b, key(KEY_L))).toBe(true);
  });
  it('L при лагере в руке — Release, Notify с параметром 0: звука нет', () => {
    expect(soundInput(game({ placing: TENT }), game(), key(KEY_L))).toEqual([]);
  });
  it('B: сетка построек — нажатие кнопки build и кнопки вида (FUN_080fd5d0)', () => {
    expect(soundInput(game(), game({ grid: true }), key(KEY_B))).toEqual([{ kind: 'button', id: 'prov-build' }, { kind: 'button', id: 'prov-near' }]);
  });
  it('обычная кнопка (+0xb2 = 0) на горячей клавише — только сообщение, без звука', () => {
    expect(soundInput(game(), game(), key(KEY_O))).toEqual([]);
  });
});

describe('переключатель мышью: нажатый — Release без звука', () => {
  it('sator нажата (лагерь в руке) — щелчок по ней молчит; не нажата — звучит', () => {
    expect(soundInput(game({ placing: TENT }), game({ placing: TENT, pressed: 'prov-sator' }), down)).toEqual([]);
    expect(soundInput(game(), game({ pressed: 'prov-sator' }), down)).toEqual([{ kind: 'button', id: 'prov-sator' }]);
  });
});

describe('команды «трубы» мыши — звук выбора по их числу', () => {
  it('прирост selCmds — столько же select, даже если выделение не изменилось (щелчок по постройке / пустому месту — 0xf)', () => {
    expect(soundInput(game({ selCmds: 3 }), game({ selCmds: 4 }))).toEqual([{ kind: 'select' }]);
    expect(soundInput(game({ selCmds: 3, men: [7] }), game({ selCmds: 5, men: [7] }))).toEqual([{ kind: 'select' }, { kind: 'select' }]);
  });
  it('без мыши — по смене выделения на непустое (как у этапа 21)', () => {
    expect(soundInput(game({ men: [] }), game({ men: [1] }))).toEqual([{ kind: 'select' }]);
    expect(soundInput(game({ men: [1] }), game({ men: [] }))).toEqual([]);
  });
});

describe('начало боя в открытой провинции — сообщение 0x2c (FUN_081d7e40 «Battle situation begin» → FUN_080befe0)', () => {
  it('combat-1 этапа 21 (враги консолью в своей провинции): сервер интерфейса строка в строку — нажатие кнопки вида на pf 95 ✅', async () => {
    const rec = readRec('combat-1');
    const r = await replay(rec, '8-combat/battles/B1/start.tsg', { console: oracleConsole });
    const v = verdict(rec, r.log);
    expect(v.srv[0].diff).toEqual([]);
    expect(rec.lines.filter(l => l.srv === 0 && l.ev === 'play').map(l => l.pf)).toContain(95); // число: кадр начала боя в записи
  }, 120_000);
});

describe('окно брифинга (MissionInfo_Show): кнопка паузы при открытии и кнопки окна звучат', () => {
  it('mw-m1-eve: открытие при идущем времени — нажатие кнопки паузы (FUN_081f93f0 → «pauser» 0); Ok мышью — button1 окна ✅ c7', { timeout: 120_000 }, async () => {
    const snd = originalSound({ lengthUs: oracleLengthUs, frameClockUs: PROVINCE_FRAME_US });
    const reg: ModuleRegistry = { ...REGISTRY, sound: { ...REGISTRY.sound, test: () => snd } };
    const app = await AppSession.open(diskFiles(), 'missions=original,sound=test', reg);
    app.startGame(saveGame(MISSION_WINDOW_STATES.find(x => x.id === 'mw-m1-eve')!.build(loadGame(gameFile('data/campaign/init.dat')))));
    await app.settled();
    app.shell = { ...app.shell, screen: 'realm' };
    app.game!.runner.send({ type: 'resume' });
    app.tick(PROVINCE_FRAME_US);
    const plays = () => (snd.log as readonly { srv: number; ev: string; file: string }[]).filter(l => l.srv === 0 && l.ev === 'play' && /button1/.test(l.file)).length;
    const before = plays();
    for (let i = 0; i < 40 && !app.missionWins.info; i++) { app.tick(PROVINCE_FRAME_US); await app.settled(); } // число: предел тактов
    for (let i = 0; i < 3; i++) app.tick(PROVINCE_FRAME_US); // число: кадры — окно замечено (missionTick), звук кнопки доиграл
    expect(app.missionWins.info).not.toBeNull();
    expect(plays() - before).toBe(1); // кнопка паузы cVOTime
    const ok = app.missionWins.info!.layout.buttons.find(b => b.id === 'ok')!.rect;
    const at = { x: ok.x + (ok.w >> 1), y: ok.y + (ok.h >> 1) };
    app.input({ kind: 'move', ...at });
    app.input({ kind: 'down', ...at, button: 0 });
    expect(plays() - before).toBe(2); // кнопка Ok окна
    app.input({ kind: 'up', ...at, button: 0 });
    expect(app.missionWins.info).toBeNull();
  });
});

describe('Sun2 (З-9): петля su2fly — до конца заклинания или выхода из провинции', () => {
  const st = () => newGame(gameFile('data/campaign/init.dat'), null);
  const run = (snd: Sound, s: GameState, ev: GameEvent[]) => { snd.play(ev, s); snd.frame!(s, 0, { listener: { view: 0, x: 0, y: 0, w: 800, h: 546 }, terrain: () => null }); };
  const SUN2 = 2; // число: cSpell_Sun2 — номер заклинания (SPELLS table.gen.ts)
  it('фаза 4 без сэмпла (ячейка 0) петлю фазы 3 не глушит — FUN_08159430 проверяет ячейку n до стопа n − 1 ✅ c3', () => {
    const s = st(), snd = originalSound();
    run(snd, s, [{ type: 'spellPhase', province: 0, spell: SUN2, id: 5, phase: 3 }, { type: 'spellPhase', province: 0, spell: SUN2, id: 5, phase: 4 }]);
    expect(snd.log.map(x => `${x.ev} ${x.file.split('/').pop()}`).filter(x => !x.startsWith('vol'))).toEqual(['loop su2fly.wav']);
  });
  it('кусок Г (З-9): звук фазы 0 — при создании (cSpell::cSpell), громкость по месту — с вставки в ufoList (cSpell::vslot2) ✅ c3, spell-moon1', () => {
    const s0 = st();
    const sp = { id: 7, no: SUN2, caster: 1, tribe: 0, posX: 3400, posY: 2100, inserted: false, cancelled: false } as unknown as NonNullable<GameState['save']['game']['realm']['provinces']['items'][0]['magic']>['spells'][0]; // число: позиция объекта (пиксель ближнего вида)
    const p = s0.save.game.realm.provinces.items[25]!; // число: провинция 25
    p.magic = { spells: [sp] };
    const s: GameState = { ...s0, screen: { kind: 'province', province: 25, accUs: 0, frames: 1 } };
    const snd = originalSound();
    const L = { listener: { view: 0, x: 3000, y: 1900, w: 800, h: 546 }, terrain: () => null };
    const lines = () => snd.log.map(x => `${x.ev} ${x.file.split('/').pop()} ${x.L ?? ''}/${x.R ?? ''}`);
    snd.play([{ type: 'spellCreated', province: 25, spell: SUN2, caster: 1, tribe: 0, id: 7 }], s); snd.frame!(s, 0, L);
    expect(lines()).toEqual(['play su0conc.wav 255/255', 'vol su0conc.wav 0/0']); // ctor: SetPhase(0) при позиции (0, 0)
    snd.frame!({ ...s, screen: { ...s.screen, frames: 2 } } as GameState, 0, L);
    expect(lines()).toHaveLength(2); // создан, но не в ufoList (currentSpell жреца) — vslot2 не идёт: громкости нет
    sp.inserted = true;
    snd.frame!({ ...s, screen: { ...s.screen, frames: 3 } } as GameState, 0, L);
    expect(lines()).toHaveLength(3); // вставлен — первый vslot2 в том же кадре: громкость по месту
    expect(lines()[2]).toMatch(/^vol su0conc\.wav \d+\/\d+$/);
    expect(lines()[2]).not.toBe('vol su0conc.wav 0/0');
    sp.cancelled = true; sp.posX += 600; // число: сдвиг позиции — громкость изменилась бы
    snd.frame!({ ...s, screen: { ...s.screen, frames: 4 } } as GameState, 0, L);
    expect(lines()).toHaveLength(3); // отменённый: vslot2 — «if (cancelled == 0)», FUN_08158520 не зовётся
  });
  it.each([['spell-moon1-1', '9-magic/spells/setup/moon/start.tsg', /mo0conc/], ['spell-sun1-1', '9-magic/spells/setup/sun/start.tsg', /su0conc/]] as const)(
    'кусок Г: %s — play фазы 0 в кадре создания (= эталону), громкость по месту — кадром вставки (охрана: Δ ≥ 1) ✅', async (name, save, re) => {
      const rec = readRec(name);
      const r = await replay(rec, save, { console: oracleConsole });
      type L = { ev: string; file: string; pf?: number; L?: number };
      const plays = (ls: readonly L[]) => ls.filter(l => re.test(l.file) && l.ev === 'play').map(l => l.pf!);
      const gaps = (ls: readonly L[]) => plays(ls).map(p => (ls.find(l => re.test(l.file) && l.ev === 'vol' && (l.L ?? 0) > 0 && l.pf! >= p)?.pf ?? -1) - p);
      expect(plays(r.log)[0]).toBe(plays(rec.lines)[0]); // создание (guard 0xd → vslot29) — тот же кадр, что у эталона (236)
      const gp = gaps(r.log), go = gaps(rec.lines);
      expect(go.every(g => g >= 1)).toBe(true); // у эталона вставка в ufoList (и громкость) — не в кадре создания
      expect(gp.every(g => g >= 1)).toBe(true);
      expect(gp.slice(1)).toEqual(go.slice(1)); // повторные касты — Δ как у эталона (1); первый — вставка порта на кадр позже ❓ (part-d-magic.md)
    }, 120_000);
  it('выход из провинции — стоп ячеек заклинания (деструктор FUN_081594f0) раньше стопа фона ✅ c3 pf 515', () => {
    const s = st(), snd = originalSound();
    run(snd, s, [{ type: 'spellPhase', province: 0, spell: SUN2, id: 5, phase: 3 }]);
    run(snd, s, [{ type: 'leftProvince', province: 0 }]);
    expect(snd.log.filter(x => x.ev === 'stop').map(x => x.file.split('/').pop())[0]).toBe('su2fly.wav');
  });
});
