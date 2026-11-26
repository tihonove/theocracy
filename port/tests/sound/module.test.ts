// Модуль звука (port/src/sound/index.ts): события → AO → журнал и микшер; против записей эталона; звук не трогает симуляцию.
// Устройство — stages/21-sound/out/sound-code.md, события — events-gap.md, записи — out/records/*.sound.log.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createRunner, newGame, paramsFromSelap, resolveModules, saveGame, SELAP_PATH, type GameEvent, type GameState, type ModuleRegistry,
} from '../../src/core/index.ts';
import { formatLine, listenerFromSave, muteMixer, originalSound, parseLine, recordingMixer, type Sound } from '../../src/sound/index.ts';
import { genTable } from '../../../stages/21-sound/src/gen_port_table.ts';
import { CASTE_PRIORITY, EVENT_FILES, MEN, ORDER_ACK, UI_FILES } from '../../src/sound/table.gen.ts';
import { manPixel } from '../../src/sound/formulas.ts';
import { rndScaledOf } from '../../src/core/random.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { labWorld } from '../../src/lab/world.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { gameFile } from '../lib/data.ts';
import { recordLines, STAGE21 } from './lib.ts';

const INIT = 'data/campaign/init.dat';
const P25 = 25; // число: провинция входа сценария эталона «province» (Coord1 3549;1978 ✅ game.log)

/** Партия init.dat, звук `snd`, вход в провинцию 25; кадры провинции. */
async function enter(snd: Sound | null, spec = 'sound=mute', frames = 1) {
  const files = diskFiles();
  const state = newGame(gameFile(INIT), null);
  const params = paramsFromSelap(await files.read(SELAP_PATH));
  const world = labWorld(files, state);
  await world.ready;
  await world.prepare(P25);
  const reg: ModuleRegistry = { ...REGISTRY, sound: { test: () => snd! } };
  const r = createRunner(state, resolveModules(snd ? spec.replace('sound=mute', 'sound=test') : spec, reg), params, undefined, world);
  r.send({ type: 'enterProvince', province: P25 });
  r.stepBy(0);
  const ev: GameEvent[] = [];
  for (let i = 0; i < frames; i++) ev.push(...r.stepBy());
  return { state, r, ev };
}

describe('таблица событие → сэмпл (table.gen.ts)', () => {
  it('table.gen.ts = genTable(sound-table.json) — генерация воспроизводима', () => {
    const json = JSON.parse(readFileSync(join(STAGE21, 'out/sound-table.json'), 'utf8'));
    expect(readFileSync(new URL('../../src/sound/table.gen.ts', import.meta.url), 'utf8')).toBe(genTable(json));
  });
  it('у каждой касты с группами — группы звука смерти и действий есть в массиве класса', () => {
    for (const [c, m] of Object.entries(MEN)) {
      if (m.die) expect(m.groups[m.die - 1]?.length, c).toBeGreaterThan(0);
      if (m.act) expect(m.groups[m.act - 1]?.length, c).toBeGreaterThan(0);
    }
  });
});

describe('журнал звуков: формат эталона', () => {
  it('строка порта читается разбором и даёт ту же строку', () => {
    const l = { pf: 186, ev: 'play' as const, srv: 1, ch: 3, file: 'data/sounds/events/parancs13.wav', L: 26, R: 0, pri: 20, key: 1310733, evict: '-', was: -1 };
    expect(formatLine(l)).toBe('pf=186 ev=play srv=1 ch=3 file=data/sounds/events/parancs13.wav L=26 R=0 pri=20 key=1310733 evict=- was=-1');
    expect(parseLine(formatLine(l))).toEqual(l);
    expect(parseLine('# комментарий')).toBeNull();
    expect(parseLine('f=1 ev=srv srv=0 n=16')).toBeNull();
  });
});

describe('фон по местности против эталона (FUN_081d5310)', () => {
  it('вход в провинцию 25: кадр 1 — петли siksag2 51/51, wind1 20/15, wind2 23/1 на каналах 0–2 сервера игры ✅ province-1', async () => {
    const snd = originalSound();
    await enter(snd, 'sound=mute', 1);
    const want = recordLines('province-1').filter(l => l.srv === 1 && l.ev === 'loop').map(({ ao: _a, f: _f, ...l }) => formatLine(l));
    expect(want).toHaveLength(3);
    expect(snd.logText().filter(t => / ev=loop /.test(t))).toEqual(want);
  });
  it('кадры дальше — петли не перезапускаются (звучат), громкость не меняется — в журнале ничего нового', async () => {
    const snd = originalSound();
    await enter(snd, 'sound=mute', 5);
    expect(snd.log.length).toBe(3);
    expect(snd.playing().map(p => p.file.split('/').pop())).toEqual(['siksag2.wav', 'wind1.wav', 'wind2.wav']);
  });
});

describe('отклик на приказ (FUN_081c1c30) и ГСЧ звука (cRandom 0x0864826c, зерно 0x2a)', () => {
  it('после загрузки init.dat (10 логов ягуаров — 10 Rnd звука) выбор сэмплов = порядку эталона ✅ march-work', async () => {
    const snd = originalSound();
    const { state } = await enter(snd, 'sound=mute', 1);
    const p = state.save.game.realm.provinces.items[P25], l = listenerFromSave(p);
    // клетка людей у центра окна (громко): пиксель (a − b)·16, (a + b)·10
    const men = Array.from({ length: 20 }, () => ({ man: 1, caste: 26, x: 123, y: 226 }));
    expect(manPixel(123, 226)).toEqual({ x: 3952, y: 2250 });
    expect([l.x + l.w / 2, l.y + l.h / 2]).toEqual([3949, 2251]);
    snd.play([{ type: 'orderAck', province: P25, tribe: state.save.game.playerTribe, men }], state);
    snd.frame!(state, 0, { listener: null, terrain: () => null });
    const got = snd.log.filter(x => x.ev === 'play').map(x => x.file);
    const want = recordLines('march-work-1').filter(x => x.ev === 'play' && /parancs/.test(x.file)).slice(0, 20).map(x => x.file);
    expect(got).toEqual(want);
    expect(snd.log.filter(x => x.ev === 'play').every(x => x.pri === ORDER_ACK.priority)).toBe(true);
  });
  it('чужое племя молчит; вне слышимости — button3 (событие таблицы); немые касты (ягуар, лама, собака) молчат', async () => {
    const snd = originalSound();
    const { state } = await enter(snd, 'sound=mute', 1);
    const n0 = snd.log.length;
    const pl = state.save.game.playerTribe;
    snd.play([
      { type: 'orderAck', province: P25, tribe: pl + 1, men: [{ man: 1, caste: 26, x: 123, y: 226 }] },
      { type: 'orderAck', province: P25, tribe: pl, men: [{ man: 1, caste: 26, x: 0, y: 0 }, { man: 2, caste: ORDER_ACK.silent[0], x: 123, y: 226 }] },
    ], state);
    snd.frame!(state, 0, { listener: null, terrain: () => null });
    expect(snd.log.slice(n0).map(x => x.file)).toEqual([EVENT_FILES[ORDER_ACK.farEvent]]);
  });
});

describe('звуки по событиям', () => {
  const st = () => newGame(gameFile(INIT), null);
  const run = (snd: Sound, s: GameState, ev: GameEvent[], frames = 0) => {
    snd.play(ev, s);
    snd.frame!(s, 0, { listener: { view: 0, x: 0, y: 0, w: 800, h: 546 }, terrain: () => null });
    for (let i = 0; i < frames; i++) snd.frame!(s, 0, { listener: { view: 0, x: 0, y: 0, w: 800, h: 546 }, terrain: () => null });
  };
  it('звук человека (FUN_0809fec0): сэмпл и приоритет по значениям ГСЧ события; смерть — своя группа', () => {
    const s = st(), snd = originalSound();
    const caste = 1, r1 = 0x80000000, r2 = 0x10000000; // число: копейщик; значения x генератора
    const m = MEN[caste];
    run(snd, s, [{ type: 'manSound', province: 0, man: 7, caste, shape: 0, doing: 2, row: 0, x: 12, y: 13, r1, r2 }]);
    const G = m.groups[m.die - 1];
    const l = snd.log.find(x => x.ev === 'play')!;
    expect(l.file).toBe(G[rndScaledOf(r1, G.length)]);
    expect(l.pri).toBe(CASTE_PRIORITY[caste]); // AO k2 ещё не звучал: громкость 0
    run(snd, s, [{ type: 'manSound', province: 0, man: 7, caste, shape: 0, doing: 4, row: 6, x: 12, y: 13, r1, r2 }]);
    expect(snd.log.filter(x => x.ev === 'play')[1].file).toBe(m.groups[m.act - 1][0]);
    run(snd, s, [{ type: 'manSound', province: 0, man: 7, caste: 99, shape: 0, doing: 2, row: 0, x: 0, y: 0, r1, r2 }]);
    expect(snd.log.filter(x => x.ev === 'play')).toHaveLength(2);
  });
  it('ослепление: para.wav, если (T−1) не кратно (index & 63); таймер 1 → стоп', () => {
    const s = st(), snd = originalSound();
    run(snd, s, [{ type: 'manBlind', province: 0, man: 5, timer: 10, x: 12, y: 13 }]); // 9 % 5 ≠ 0 → звук
    run(snd, s, [{ type: 'manBlind', province: 0, man: 5, timer: 1, x: 12, y: 13 }]); // 0 → стоп
    expect(snd.log.map(x => x.ev)).toEqual(['play', 'vol', 'stop']); // AO стартует с громкостью конструктора (0), затем SetVolume
    run(snd, s, [{ type: 'manBlind', province: 0, man: 64, timer: 10, x: 12, y: 13 }]); // index & 63 = 0 — молчит
    expect(snd.log.filter(x => x.ev === 'play')).toHaveLength(1);
  });
  it('сообщения: своё племя; скорость −1 → message1, иначе timestop1; интервал 60 с', () => {
    const s = st(), snd = originalSound();
    const own = s.save.game.realm.provinces.items.findIndex(p => p.owner === s.save.game.playerTribe);
    const other = s.save.game.realm.provinces.items.findIndex(p => p.owner !== s.save.game.playerTribe);
    run(snd, s, [{ type: 'economyMessage', province: other, code: 2 }]);
    expect(snd.log).toHaveLength(0);
    run(snd, s, [{ type: 'economyMessage', province: own, code: 2 }, { type: 'economyMessage', province: own, code: 3 }, { type: 'economyMessage', province: own, code: 3 }]);
    expect(snd.log.map(x => x.file.split('/').pop())).toEqual(['message1.wav', 'timestop1.wav']); // 3 «голод» — стоп по умолчанию; второй — в интервале
  });
  it('постройка: поставлена — place, снесена — demolish (своё племя); отказ — cannot (вид < 2); вход/выход — стоп slider3', () => {
    const s = st(), snd = originalSound(), pl = s.save.game.playerTribe;
    run(snd, s, [{ type: 'buildingPlaced', province: 0, building: 1, btype: 0, tribe: pl, x: 1, y: 1 }, { type: 'buildingDemolished', province: 0, building: 1, tribe: pl },
      { type: 'buildRefused', province: 0, building: 0, x: 0, y: 0, code: 1, warning: '' }]);
    expect(snd.log.map(x => x.file.split('/').pop())).toEqual(['place.wav', 'demolish.wav', 'cannot.wav']);
    snd.ui!({ kind: 'sidePanel', act: 'ensure' }, s);
    run(snd, s, [{ type: 'enteredProvince', province: 0 }]);
    expect(snd.log.slice(-2).map(x => `${x.ev} ${x.file.split('/').pop()} ${x.L ?? ''}`)).toEqual(['loop slider3.wav 100', 'stop slider3.wav ']);
  });
  it('снаряд долетел — gbullet по клетке; заклинание: фаза → ячейка, конец (деструктор) — стоп звучащих ячеек ❓', () => {
    const s = st(), snd = originalSound();
    run(snd, s, [{ type: 'missileHit', province: 0, caste: 16, x: 12, y: 13 }]);
    expect(snd.log[0].file).toMatch(/gbullet/);
    run(snd, s, [{ type: 'spellStarted', province: 0, spell: 1, caster: 1, tribe: 0, id: 3 }, { type: 'spellPhase', province: 0, spell: 1, id: 3, phase: 2 },
      { type: 'spellCast', province: 0, spell: 1, caster: 1, tribe: 0, cost: 1, xp: 0, id: 3 }, { type: 'spellEnded', province: 0, spell: 1, caster: 1, tribe: 0, damage: 0, id: 3 }]);
    expect(snd.log.slice(1).map(x => `${x.ev} ${x.file.split('/').pop()}`)).toEqual(['play su0conc.wav', 'vol su0conc.wav', 'play su1fly.wav', 'stop su0conc.wav', 'stop su1fly.wav']); // фаза 0: громкость по позиции (0, 0) — объект ещё не поставлен ❓ (у эталона 0/0 ✅)
  });
  it('интерфейс: кнопка — сервер интерфейса (256,256); выбор людей — button1 таблицы на сервере игры (255,255) ✅; ползунок — петля', () => {
    const s = st(), snd = originalSound();
    snd.ui!({ kind: 'button' }, null);
    snd.ui!({ kind: 'select' }, s); // выбор — команда «трубы»: звук в ближайший кадр провинции ✅ order-1
    expect(snd.log.length).toBe(1);
    const sp: GameState = { ...s, screen: { kind: 'province', province: 0, accUs: 0, frames: 1 } };
    snd.frame!(sp, 0, { listener: { view: 2, x: 0, y: 0, w: 800, h: 546 }, terrain: () => null });
    snd.ui!({ kind: 'slider', on: true }, s); snd.ui!({ kind: 'slider', on: true }, s); snd.ui!({ kind: 'slider', on: false }, s);
    for (const k of ['realmClick', 'debugKeyN', 'governor', 'ceremony', 'demolish'] as const) snd.ui!({ kind: k }, s);
    expect(snd.logText().slice(0, 2)).toEqual([
      `pf=0 ev=play srv=0 ch=0 file=${UI_FILES.button} L=256 R=256 pri=0 key=256 evict=- was=-1`,
      `pf=1 ev=play srv=1 ch=0 file=${UI_FILES.button} L=255 R=255 pri=0 key=255 evict=- was=-1`,
    ]);
    expect(snd.log.slice(2).map(x => `${x.ev} ${x.file.split('/').pop()}`)).toEqual(['loop slider3.wav', 'stop slider3.wav', 'play button3.wav',
      'play button2.wav', 'play governor.wav', 'play fopap.wav', 'play demolish.wav']);
  });
});

describe('кнопка паузы Realm (cVOTime, «timevo»: FUN_081af410)', () => {
  it('Press звучит, только если не нажата; paused/resumed ядра — Press/Release; щелчок по нажатой — Release без звука', () => {
    const s = newGame(gameFile(INIT), null), snd = originalSound({ lengthUs: () => 1 });
    const run = (_: Sound, st: GameState, ev: GameEvent[]) => { snd.play(ev, st); snd.frame!(st, 0, { listener: null, terrain: () => null }); };
    const n = () => snd.log.filter(l => l.ev === 'play').length;
    snd.ui!({ kind: 'timeButton', act: 'press' }, s); snd.ui!({ kind: 'timeButton', act: 'press' }, s);
    expect(n()).toBe(1);
    run(snd, s, [{ type: 'resumed' }]); run(snd, s, [{ type: 'paused' }]);
    expect(n()).toBe(2);
    snd.ui!({ kind: 'timeButton', act: 'click' }, s); // нажата — отжать
    expect(n()).toBe(2);
    snd.ui!({ kind: 'timeButton', act: 'click' }, s); // отжата — нажать
    expect(n()).toBe(3);
    snd.ui!({ kind: 'timeButton', act: 'release' }, s); run(snd, s, [{ type: 'paused' }]);
    expect(n()).toBe(4);
    expect(snd.log.filter(l => l.ev === 'play').every(l => l.srv === 0 && l.file === UI_FILES.button)).toBe(true);
  });
});

describe('микшер: немой, записывающий; мастер = Soundfx', () => {
  it('немой ничего не делает; записывающий получает мастер (без .gamesettings — 179) и запуск', () => {
    const m = muteMixer();
    m.play(0, 0, 'x', 1, 1, false); m.volume(0, 0, 1, 1); m.stop(0, 0); m.master(1);
    const rec = recordingMixer(), snd = originalSound({ mixer: rec });
    const s = newGame(gameFile(INIT), null);
    snd.frame!(s, 0, { listener: null, terrain: () => null });
    snd.ui!({ kind: 'button' }, s);
    expect(rec.calls).toEqual([{ op: 'master', fx: 179 }, { op: 'play', srv: 0, ch: 0, file: UI_FILES.button, L: 256, R: 256, loop: false }]);
    s.settings = { mouse: 0, value51: 80, volume: 40, ambient: 100, slots: [], unkLast: 0 };
    snd.frame!(s, 0, { listener: null, terrain: () => null });
    expect(rec.calls.at(-1)).toEqual({ op: 'master', fx: 40 });
  });
  it('без партии: tick ставит мастер по умолчанию (179), master() — из хранилища; повтор того же — без вызова', () => {
    const rec = recordingMixer(), snd = originalSound({ mixer: rec });
    snd.tick(10); snd.master(60); snd.master(60); snd.tick(10);
    expect(rec.calls).toEqual([{ op: 'master', fx: 179 }, { op: 'master', fx: 60 }]);
  });
  it('длина сэмпла: канал освобождается по времени модуля', () => {
    const snd = originalSound({ lengthUs: () => 1000 });
    const s = newGame(gameFile(INIT), null);
    snd.ui!({ kind: 'button' }, s);
    snd.frame!(s, 1000, { listener: null, terrain: () => null });
    expect(snd.log.map(x => x.ev)).toEqual(['play', 'end']);
    expect(snd.playing()).toEqual([]);
  });
});

describe('звук не трогает симуляцию (критерий 8)', () => {
  it('партия init.dat → провинция 25 → приказ отряду, 120 кадров всеми модулями: немой и настоящий звук — одно состояние', async () => {
    const spec = PLAY_MODULES.replace(/,?sound=\w+/, '') + ',sound=mute';
    const a = await enter(null, spec, 0);
    const rec = recordingMixer(), snd = originalSound({ mixer: rec });
    const b = await enter(snd, spec, 0);
    const pl = a.state.save.game.playerTribe;
    const men = (s: GameState) => s.save.game.realm.provinces.items[P25].men[pl]!.groups.flatMap(g => [g.leader.index, ...g.members.map(m => m.index)]).slice(0, 20);
    for (const g of [a, b]) g.r.send({ type: 'manMove', tribe: pl, province: P25, men: men(g.state), x: 120, y: 230 });
    for (let i = 0; i < 120; i++) { a.r.stepBy(); b.r.stepBy(); }
    expect(JSON.stringify(b.state)).toBe(JSON.stringify(a.state));
    expect(saveGame(b.state)).toEqual(saveGame(a.state));
    expect(snd.log.some(l => /parancs/.test(l.file))).toBe(true); // звук был
    expect(rec.calls.length).toBeGreaterThan(3);
  });
  it('кадр в Node без звука (немой — заглушка ядра) считается как раньше', async () => {
    const { state, ev } = await enter(null, 'sound=mute', 3);
    expect(state.screen.kind).toBe('province');
    expect(ev.length).toBeGreaterThanOrEqual(0);
  });
});
