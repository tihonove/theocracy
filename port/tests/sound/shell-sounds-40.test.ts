// Этап 40, кусок А (критерий 9): звуки оболочки по коду оригинала — переключатели cVOAButton (+0xb2) на горячей клавише и мыши,
// кнопка вида при лагере «в руке» (cVOProvince::Notify 0xc5), команды «трубы» со звуком выбора от мыши (FUN_081de5d0: 0xb/0xd/0xf
// всегда, 8/10 — если человек жив). Разбор — stages/40-shell-tails-3/out/part-a-sound.md; сверка с эталоном — p2-sound (c0, c3).
import { describe, expect, it } from 'vitest';
import { createShell, type ShellState } from '../../src/app/shell.ts';
import { soundInput, viewMessage } from '../../src/app/sound.ts';
import { panelsIdle, TENT } from '../../src/app/panels/input.ts';
import { provInputIdle } from '../../src/app/province-input.ts';
import type { InputEvent } from '../../src/input/index.ts';
import { readRec, replay, verdict } from './replay.ts';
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
