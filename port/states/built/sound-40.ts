// Состояния каталога этапа 40, кусок А (звуки оболочки; stages/40-shell-tails-3/out/part-a-sound.md). Как states/built/sound.ts
// этапа 21: состояние — правка полей сохранения поверх «новой партии», у каждого — сценарий звука (SOUND40_SCRIPTS: команды по
// тактам, заготовленные события такта тех же типов, что шлют модули, звуки интерфейса). Вид лаборатории «звук»
// (src/app/sound-lab.ts) исполняет сценарий; в сохранение он не попадает. Модуль `states` — слой sim: знает только ядро.
import { startNewGame, type Command, type GameEvent, type GameState } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';
import type { SoundScript } from './sound.ts';
import { ANIM_STATES } from './anim.ts';

const PROV = 25; // число: провинция игрока в Prophecy (Halls of Freedom)
const FOE_PROV = 32; // число: провинция Axocopan — цель похода c1 этапа 30
const ME = 0; // число: племя игрока (startNewGame)
const SUN2 = 2; // число: cSpell_Sun2 — номер заклинания (таблица звука SPELLS)
const ENTER = { tick: 0, cmd: { type: 'enterProvince', province: PROV } as Command };
const LEAVE_AT = 30; // число: такт выхода из провинции в сценарии Sun2 (своё, для показа)

const barracks = (s: GameState, env?: Parameters<BuiltState['build']>[1]): GameState => {
  const b = ANIM_STATES.find(x => x.id === 'anim-barrack-25');
  if (!b) throw new Error('нет состояния anim-barrack-25');
  return b.build(s, env);
};

export const SOUND40_STATES: readonly BuiltState[] = [
  {
    id: 't40-snd-barracks', title: 'звук: казарма с рабами — петля barmuk2 (З-7)',
    description: 'Как anim-barrack-25 (в Barrack1 провинции 25 — 2 раба внутрь, educateCount 0). Школа звучит при рабе внутри: ' +
      'FUN_081bd290 — (educateForever +0x22c || educateCount) && assignedMen[раб], а educateForever = 1 у всех классов школ ' +
      '(cBldReg_*::vslot1/2) 📖 ✅ c3 этапа 30. Камера (3200, 2400) — над казармой: после входа — loop builds/barmuk2.wav.',
    build: (s, env) => barracks(s, env),
  },
  {
    id: 't40-snd-sun2', title: 'звук: Sun2 — петля su2fly до выхода из провинции (З-9)',
    description: 'Новая партия, провинция 25. Сценарий: фазы Sun2 0 (su0conc), 2 (su2alive), 3 (петля su2fly), 4 — без сэмпла: ' +
      'FUN_08159430 проверяет ячейку фазы до стопа прежней петли, поэтому su2fly звучит дальше 📖 ✅ c3 этапа 30; выход из ' +
      'провинции — стоп ячеек заклинания (деструктор FUN_081594f0) раньше стопа фона ✅ c3 pf 515.',
    build: s => startNewGame(s),
  },
  {
    id: 't40-snd-attacked', title: 'звук: «You have attacked» — tamadas при приходе своего отряда в чужую провинцию (З-4)',
    description: 'Новая партия, Realm. Сценарий: сообщение 1 Realm (Realm_AttackPlayerProvince 0x81fa820 → FUN_0806a170) с племенем ' +
      'отряда игрока в провинции 32 (хозяин — Axocopan): tamadas звучит — FUN_0806a170 племя не проверяет, проверка у вызывающего 📖 ' +
      '✅ c1 этапа 30. То же сообщение без племени (по хозяину провинции) — тихо (так было до этапа 40).',
    build: s => startNewGame(s),
  },
  {
    id: 't40-snd-shell', title: 'звук: клавиша L, щелчок по постройке, начало боя (З-1, З-2, З-5)',
    description: 'Новая партия, провинция 25. Сценарий интерфейса — что даёт оболочка (app/sound.ts soundInput, app/session.ts): L — ' +
      'переключатель sator (cVOAButton::Process, событие 8: Press) и кнопка вида (Notify 0xc5 → FUN_080befe0) ✅ c0 pf 108; щелчок ' +
      'по постройке — команда «трубы» 0xf (button1 сервера игры в следующем кадре провинции) ✅ c0 pf 849; щелчок по своему человеку — ' +
      '0xf и 8 (два button1) ✅ c3 pf 99; начало боя — сообщение 0x2c (нажатие кнопки вида) ✅ c2 pf 1. Проверка самих правил — ' +
      'тесты tests/sound/shell-sounds-40.test.ts и e2e tests/e2e/tails3-sound-game.spec.ts.',
    build: s => startNewGame(s),
  },
];

/** Сценарии звука по id состояния (без `built/`). */
export const SOUND40_SCRIPTS: Readonly<Record<string, (s: GameState) => SoundScript>> = {
  't40-snd-barracks': () => ({ note: 'казарма с 2 рабами внутри: петля barmuk2 (educateForever = 1)', cmds: [ENTER] }),
  't40-snd-sun2': () => {
    const base = { province: PROV, caster: 1, tribe: ME }; // число: условный жрец
    const ph = (n: number): GameEvent => ({ type: 'spellPhase', province: PROV, spell: SUN2, id: 1, phase: n });
    return {
      note: 'Sun2: su0conc → su2alive → петля su2fly → фаза 4 (без сэмпла — петля дальше) → выход из провинции: стоп su2fly, затем фон',
      cmds: [ENTER, { tick: LEAVE_AT, cmd: { type: 'leaveProvince' } }],
      events: [
        { tick: 3, events: [{ type: 'spellCreated', ...base, spell: SUN2, id: 1 }, { type: 'spellStarted', ...base, spell: SUN2, id: 1 }] }, // число: такт сценария (своё, для показа)
        { tick: 6, events: [ph(2)] }, // число: то же
        { tick: 9, events: [ph(3)] }, // число: то же
        { tick: 20, events: [ph(4)] }, // число: то же
      ],
    };
  },
  't40-snd-attacked': () => ({
    note: 'сообщение 1 Realm с племенем отряда игрока (провинция 32 чужая) — tamadas; без племени — тихо',
    events: [
      { tick: 2, events: [{ type: 'realmMessage', code: 1, province: FOE_PROV, tribe: ME }] }, // число: такт сценария, код сообщения 1
      { tick: 4, events: [{ type: 'realmMessage', code: 1, province: FOE_PROV }] }, // число: то же
    ],
  }),
  't40-snd-shell': () => ({
    note: 'L: button1 кнопки лагеря и кнопки вида; щелчок по постройке — button1 сервера игры; по своему человеку — два; начало боя — кнопка вида',
    cmds: [ENTER],
    ui: [
      { tick: 3, ui: [{ kind: 'button', id: 'prov-sator' }, { kind: 'button', id: 'prov-near' }] }, // число: такт сценария (своё, для показа)
      { tick: 6, ui: [{ kind: 'select' }] }, // число: то же
      { tick: 9, ui: [{ kind: 'select' }, { kind: 'select' }] }, // число: то же
      { tick: 12, ui: [{ kind: 'button', id: 'prov-near' }] }, // число: то же
    ],
  }),
};
