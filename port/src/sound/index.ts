// Модуль звука (этап 21) — шов SoundModule ядра: события такта, кадр вида и интерфейс → AO на серверах → команды микшеру и
// журнал звуков (тот же вид, что у эталона). Слой «вид»: знает только ядро, симуляцию не меняет (ГСЧ звука — свой экземпляр
// генератора ядра, cRandom 0x0864826c, зерно 0x2a; звук человека берёт значения из события manSound).
// Устройство и адреса — stages/21-sound/out/sound-code.md; что откуда в событиях — events-gap.md. 📖 код, ✅ эталон, ❓.

import {
  BUILDING_TYPES, rndScaled, rndScaledOf, rngInit, type GameEvent, type GameState, type Province, type ProvinceTerrain,
  type RngState, type SoundFrame, type SoundListener, type SoundModule, type UiSound,
} from '../core/index.ts';
import { ambientStrips, ambientVolume, cellPixel, loudness, manPixel, positional, SILENT, type Vol } from './formulas.ts';
import { buildingClass, buildingOps, insideCount, lairTicks, leaveOps, works, type BuildingOp } from './buildings.ts';
import { muteMixer, type SoundMixer } from './mixer.ts';
import { aoOf, advance, newMixing, play, setVolume, stop, type Ao, type Mixing } from './server.ts';
import { formatLine, type SoundLogLine } from './log.ts';
import {
  AMBIENT, BLIND, BUILD, CALLS, CASTE_PRIORITY, DEFAULTS, EVENT_AO, EVENT_FILES, LAIR, MEN, MESSAGES, ORDER_ACK, POSITIONAL, SERVERS,
  SPELLS, UI_AO, UI_FILES,
} from './table.gen.ts';

export { formatLine, parseLine, type SoundLogLine } from './log.ts';
export { muteMixer, recordingMixer, type MixerCall, type SoundMixer } from './mixer.ts';
export {
  CdMusic, formatCdLine, missionWindowScreen, modeOf, musicInit, POLL_US, musicScreenOf, muteMusicPlayer, parseCdLine, provinceScreen,
  recordingMusicPlayer, CD_TRACKS_DEFAULT, TRACK_LISTS, type CdLogLine, type MusicCall, type MusicPlayer, type MusicScreen, type MusicState,
} from './music.ts'; // этап 22: музыка (cCDPlayer)

export interface SoundOptions {
  /** Микшер платформы; нет — немой. */
  mixer?: SoundMixer;
  /** Длина сэмпла, мкс (освобождение канала по окончании); нет — сэмплы не кончаются сами ❓. */
  lengthUs?(file: string): number | null;
  /** Хранить журнал звуков (лаборатория, сценарии); по умолчанию — да, последние LOG_KEEP строк. */
  keepLog?: number;
  /** Часы звука «кадрами»: за каждый кадр (frame/tick) — столько мкс, независимо от dt. Так работает микшер эталона под
   *  затвором dspshim (кусок 0,1 с на кадр, oracle-soundlog.md) — для сверки с его журналом; по умолчанию — настоящее dt. */
  frameClockUs?: number;
}

/** Модуль звука с доступом к журналу и внутреннему состоянию (лаборатория, тесты). */
export interface Sound extends SoundModule {
  readonly log: readonly SoundLogLine[];
  /** Журнал строками (вид журнала эталона). */
  logText(): string[];
  /** Часы без такта (меню, окно итогов): сэмплы доигрывают, каналы освобождаются; мастер — последний известный (без партии —
   *  из master() или по умолчанию). */
  tick(dtUs: number): void;
  /** Мастер-громкость Soundfx без партии (меню: .gamesettings из хранилища). В партии — из её настроек. */
  master(fx: number): void;
  /** Что звучит сейчас: сервер, канал, сэмпл, громкость. */
  playing(): { srv: number; ch: number; file: string; L: number; R: number; pri: number; loop: boolean }[];
}

const LOG_KEEP = 20000; // число: строк журнала в памяти (не баланс — предел памяти)
const DOING_DYING = 2; // число: doing «умирает» (cMan +0x11c; combat/live.ts DOING.dying) — группа звука смерти
const VIEW_MAP = 2; // число: cProvince+0x40b30 = 2 — карта провинции (отказ стройки звучит при виде < 2, FUN_081e0510 @0x81e1738)
const WIN_W = 800, WIN_PANEL_W = 0x280, WIN_H = 0x222; // число: окно карты 800×546 / с панелью 640×546 (view/province/camera.ts)
const U32 = 0x100000000; // число: 2^32 — слоты скоростей .gamesettings хранятся как u32
const NO_CHANGE = -1; // число: скорость сообщения «не менять» (−1, FUN_08069f40)
const SEC_US = 1e6; // число: мкс в секунде (интервал сообщений — секунды)

/** Событие таблицы по подписи места вызова (CALLS): номер и громкость-константа. */
function call(ev: string, op?: string): { index: number; volume?: readonly number[] } | null {
  const c = CALLS[ev]?.find(x => !op || x.op === op);
  return c ?? null;
}

/** Камера из сохранения провинции (вход — как у оригинала: viewX/viewY/enterView; окно — без/с боковой панелью ❓). */
export function listenerFromSave(p: Province): SoundListener {
  return { view: p.enterView, x: p.viewX, y: p.viewY, w: p.panelToggle ? WIN_PANEL_W : WIN_W, h: WIN_H };
}

/** Модуль звука оригинала. */
export function originalSound(o: SoundOptions = {}): Sound {
  const mx: Mixing = newMixing(o.mixer ?? muteMixer(), o.lengthUs ?? (() => null));
  const keep = o.keepLog ?? LOG_KEEP;
  const rng: RngState = rngInit(); // cRandom DAT_0864826c: зерно 0x2a при старте программы (FUN_081a3d30), не сбрасывается 📖
  let lastState: Readonly<GameState> | null = null;
  let lastFrames = -1;
  let pending: GameEvent[] = [];
  /** Выбор людей ждёт кадра провинции: команды выбора 0xa…0x10 идут «трубой» и исполняются в cProvince::Do (FUN_081de5d0) —
   *  звук в следующем кадре после щелчка ✅ order-1 (button1 на pf+1). */
  let selectPending = 0;
  let listener: SoundListener | null = null;
  let lastView: number | undefined;
  /** Кнопка паузы cVOTime нажата (+0xb6): Press звучит, только если не нажата (cVOAButton::Press libmvos+0x46570). */
  let timeHeld = false;
  let fx = -1;
  const msgLast = new Map<number, number>();
  /** Очереди со случайной паузой (FUN_081a3150): логово ягуаров — по хэндлу постройки. */
  const lairs = new Map<string, { c: number[]; cur: number }>();
  const lairType = BUILDING_TYPES.indexOf(LAIR.type);
  const terrains = new Map<string, ProvinceTerrain | null>();

  const ev = (k: number): Ao | null => {
    const f = EVENT_FILES[k];
    return f ? aoOf(mx, `ev:${k}`, f, SERVERS.game, { L: EVENT_AO.L, R: EVENT_AO.R }, EVENT_AO.priority) : null;
  };
  /** FUN_081a3000 / 3030 / 3070 / 30b0 — таблица событий: play, playVolume, playLoopVolume, stop. */
  const evPlay = (k: number, v?: Vol, loop = false) => { const a = ev(k); if (!a) return; if (v) setVolume(mx, a, v); play(mx, a, loop); };
  const evStop = (k: number) => { const a = ev(k); if (a) stop(mx, a); };
  const byCall = (name: string, v?: Vol) => { const c = call(name); if (c) evPlay(c.index, v); };

  const player = (s: Readonly<GameState>) => s.save.game.playerTribe;
  const provinceOf = (s: Readonly<GameState>, i: number | undefined): Province | undefined =>
    i === undefined ? undefined : s.save.game.realm.provinces.items[i];
  const here = (): SoundListener => listener ?? { view: VIEW_MAP, x: 0, y: 0, w: WIN_W, h: WIN_H };
  const manVol = (x: number, y: number): Vol => { const p = manPixel(x, y); return positional(p.x, p.y, POSITIONAL.man, here()); };

  // ---------------------------------------------------------------- события
  /** Сообщение панели k (FUN_08069fd0/FUN_0806a170 → FUN_08069f40 📖): своё племя, не чаще интервала, звук по скорости. */
  function message(s: Readonly<GameState>, k: number, tribe: number | undefined): void {
    const m = MESSAGES[k];
    if (!m || (tribe !== undefined && tribe !== player(s))) return;
    const last = msgLast.get(k);
    if (last !== undefined && m.interval && mx.now - last < m.interval * SEC_US) return; // ❓ единица — секунды реального времени
    msgLast.set(k, mx.now);
    const raw = s.settings?.slots[k - 1]; // слот .gamesettings = номер − 1 (FUN_0817b230)
    const speed = raw === undefined ? m.speed : raw >= U32 / 2 ? raw - U32 : raw; // число: u32 → int32 (половина 2^32)
    evPlay(speed === NO_CHANGE ? m.noChange : m.other);
  }

  /** Отклик на приказ (FUN_081c1c30 📖 ✅ march-work): своё племя; вне слышимости — событие таблицы; немые касты молчат;
   *  иначе случайный сэмпл группы (ГСЧ звука), громкость по клетке, приоритет. */
  function orderAck(s: Readonly<GameState>, tribe: number, men: readonly { caste: number; x: number; y: number }[]): void {
    if (tribe !== player(s)) return;
    for (const m of men) {
      const v = manVol(m.x, m.y);
      if (loudness(v) === 0) { evPlay(ORDER_ACK.farEvent); continue; }
      if ((ORDER_ACK.silent as readonly number[]).includes(m.caste)) continue;
      const k = rndScaled(rng, ORDER_ACK.files.length) & 0xff; // число: & 0xff — байт (FUN_081a34a0)
      const a = aoOf(mx, `ack:${k}`, ORDER_ACK.files[k], SERVERS.game, SILENT, 0);
      setVolume(mx, a, v);
      a.pri = ORDER_ACK.priority;
      play(mx, a, false);
    }
  }

  /** Команды строя (FUN_081dfdb0 📖, места вызова — CALLS.formation): 0x2f исполнена со строем k < 4 — вне слышимости
   *  ((L+R)/2 = 0) игроку событие 6, иначе событие 0x15 + k с громкостью по клетке (любому племени); затем игроку — 0x12
   *  (и когда команда не исполнена). 0x31 / 0x32 — игроку 0x14 / 0x13 с громкостью. */
  function teamSound(s: Readonly<GameState>, e: { tribe: number; x: number; y: number; act: string; formation?: number; done: boolean }): void {
    const v = manVol(e.x, e.y), mine = e.tribe === player(s);
    const F = CALLS.formation ?? [];
    const idx = (i: number) => F[i]?.index; // порядок CALLS.formation: 0x15…0x18, 6, 0x12, 0x13, 0x14
    const SET_FIRST = 0, FAR = 4, DONE = 5, LEFT = 6, RIGHT = 7; // число: позиции в CALLS.formation (table.gen.ts)
    const GRIDS = 4; // число: строй 0…3 (≥ 4 — без строя)
    const at = (i: number, vol?: Vol) => { const k = idx(i); if (k !== undefined) evPlay(k, vol); };
    if (e.act === 'set') {
      const k = e.formation ?? 0;
      if (e.done && k < GRIDS) { if (loudness(v) === 0) { if (mine) at(FAR); } else at(SET_FIRST + k, v); }
      if (mine) at(DONE, v);
    } else if (mine) at(e.act === 'turnRight' ? RIGHT : LEFT, v);
  }

  /** Звук кадра человека (FUN_0809fec0 📖): группа по виду анимации, сэмпл и «приоритет другого AO» — по значениям ГСЧ события. */
  function manSound(e: Extract<GameEvent, { type: 'manSound' }>): void {
    const cls = MEN[e.caste];
    if (!cls) return;
    const g = e.doing === DOING_DYING ? cls.die : cls.act;
    const G = cls.groups[g - 1];
    if (!G?.length) return;
    const id = (k: number) => `man:${e.province}:${e.man}:${e.caste}:${g}:${k}`;
    const k1 = rndScaledOf(e.r1, G.length), k2 = rndScaledOf(e.r2, G.length);
    const a = aoOf(mx, id(k1), G[k1], SERVERS.game, SILENT, 0);
    setVolume(mx, a, manVol(e.x, e.y));
    const b = mx.aos.get(id(k2));
    a.pri = ((((b?.L ?? 0) + (b?.R ?? 0)) >> 1) + (CASTE_PRIORITY[e.caste] ?? 0)) << 16 >> 16; // число: & 0xffff как short (FUN_080a0150)
    play(mx, a, false);
  }

  /** Ослепление (cMan::Process 0x80a1252 📖): para.wav — когда (T−1) не кратно (index & mask) и не звучит; громкость каждый кадр;
   *  таймер дошёл до 0 — стоп. */
  function blind(e: Extract<GameEvent, { type: 'manBlind' }>): void {
    const a = aoOf(mx, `blind:${e.province}:${e.man}`, BLIND.file, SERVERS.game, SILENT, BLIND.priority);
    const d = e.man & BLIND.mask, t = (e.timer - 1) & 0xffff; // число: u16 (blindTimer)
    if (d !== 0 && a.ch < 0 && t % d !== 0) play(mx, a, false);
    setVolume(mx, a, manVol(e.x, e.y));
    if (t === 0) stop(mx, a);
  }

  // ---------------------------------------------------------------- заклинания
  const spellAo = (province: number, id: number, no: number, slot: number): Ao | null => {
    const f = SPELLS[no]?.slots[slot];
    return f ? aoOf(mx, `spell:${province}:${id}:${slot}`, f, SERVERS.game, { L: EVENT_AO.L, R: EVENT_AO.R }, 0) : null;
  };
  const spellVol = (s: Readonly<GameState>, province: number, id: number, processed = false): Vol | null => {
    const sp = provinceOf(s, province)?.magic?.spells.find(x => x.id === id);
    if (!sp || (processed && (!sp.inserted || sp.cancelled))) return null;
    return positional(sp.posX, sp.posY, POSITIONAL.spell, here());
  };
  /** SetPhase → FUN_08159430 📖: прежняя ячейка с петлёй — стоп; ячейка n: петля — PlayLoop, иначе Play; громкость по
   *  положению (FUN_08158520, делитель заклинания). */
  function spellPhase(s: Readonly<GameState>, province: number, id: number, no: number, n: number): void {
    const loop = SPELLS[no]?.loop;
    if (!loop) return;
    // этап 40: у фазы без сэмпла (ячейка AO = 0) FUN_08159430 ничего не делает — и прежнюю петлю не глушит (проверка
    // `*(this + 4 + n·4) != 0` — до стопа ячейки n − 1) 📖 ✅ c3 этапа 30: su2fly Sun2 звучит и в фазе 4 (до выхода, pf 515)
    const a = spellAo(province, id, no, n);
    if (!a) return;
    if (n > 0 && loop[n - 1]) { const p = spellAo(province, id, no, n - 1); if (p) stop(mx, p); }
    play(mx, a, !!loop[n]);
    // фаза 0 (FUN_08157320 из cSpell::cSpell — позиция ещё (0, 0), место жреца ставится после): FUN_08158520 даёт тишину;
    // громкость по месту — с первого cSpell::vslot2, т. е. с кадра вставки в ufoList (spellVolumes) ✅ spell-moon1, spell-sun1, c3
    const v = n === 0 ? positional(0, 0, POSITIONAL.spell, here()) : spellVol(s, province, id);
    if (v) setVolume(mx, a, v);
  }
  function spellEnd(province: number, id: number): void {
    const pre = `spell:${province}:${id}:`;
    for (const [k, a] of mx.aos) if (k.startsWith(pre)) { stop(mx, a); mx.aos.delete(k); }
  }
  /** cSpell::vslot2 (Process, 0x8158260) — громкость звучащих ячеек каждый кадр 📖: только у заклинаний в ufoList и не
   *  отменённых (`cancelled == 0`). cProvince::Do (0x81da5ae…) обходит ufoList **после** списков людей — заклинание, вставленное
   *  жрецом в этом кадре (prov vslot37), проходит vslot2 в том же кадре; созданное, но ещё не вставленное (currentSpell) — нет.
   *  Этап 40 (кусок Г, З-9): Sun2 горячей клавишей (CastSelf — dest = своя клетка, вставка в кадре создания) — громкость в кадре
   *  создания ✅ c3; Moon1 (вставка на кадр позже), Sun1 (поворот — на два) ✅ spell-moon1, spell-sun1. */
  function spellVolumes(s: Readonly<GameState>, province: number): void {
    for (const [k, a] of mx.aos) {
      if (a.ch < 0 || !k.startsWith(`spell:${province}:`)) continue;
      const v = spellVol(s, province, Number(k.split(':')[2]), true);
      if (v) setVolume(mx, a, v);
    }
  }

  // ---------------------------------------------------------------- логово ягуаров (очередь FUN_081a3150)
  /** Создание очереди (конструктор cBld_Jaguarlair): по Rnd звука на сэмпл — c = trunc(Rnd·(max+1)) + min 📖 ✅ (10 логов init.dat
   *  тратят 10 чисел до первого отклика на приказ — march-work). */
  function lairCreate(province: number, building: number): void {
    const key = `${province}:${building}`;
    if (lairs.has(key)) return;
    lairs.set(key, { c: LAIR.files.map(() => rndScaled(rng, LAIR.max + 1, LAIR.min)), cur: 0 });
  }
  function lairsOnLoad(s: Readonly<GameState>): void {
    lairs.clear();
    s.save.game.realm.provinces.items.forEach((p, i) => { for (const b of p.buildings) if (b.type === lairType) lairCreate(i, b.index); });
  }

  /** Тик очереди FUN_081a3280 📖: счётчик текущего сэмпла 0 — громкость, приоритет, Play, новый счётчик (Rnd звука), следующий
   *  сэмпл; иначе счётчик − 1. */
  function lairTick(province: number, building: number, v: Vol): void {
    const key = `${province}:${building}`;
    let q = lairs.get(key);
    if (!q) { lairCreate(province, building); q = lairs.get(key)!; }
    if (q.c[q.cur] !== 0) { q.c[q.cur]--; return; }
    const a = aoOf(mx, `lair:${key}:${q.cur}`, LAIR.files[q.cur], SERVERS.game, SILENT, 0);
    setVolume(mx, a, v);
    a.pri = LAIR.priority;
    play(mx, a, false);
    q.c[q.cur] = rndScaled(rng, LAIR.max + 1, LAIR.min);
    q.cur = (q.cur + 1) % LAIR.files.length;
  }

  // ---------------------------------------------------------------- постройки (cBuilding::vslot55, vslot54)
  const bldAo = (province: number, b: { index: number; type: number }, op: BuildingOp): Ao | null => {
    const build = op.endsWith('Build');
    const f = build ? BUILD.construction : buildingClass(b.type).work;
    return f ? aoOf(mx, `bld:${province}:${b.index}:${build ? 'c' : 'w'}`, f, SERVERS.game, SILENT, 0) : null;
  };
  function applyOp(province: number, b: { index: number; type: number }, op: BuildingOp, v: Vol): void {
    const a = bldAo(province, b, op);
    if (!a) return;
    if (op === 'volBuild' || op === 'volWork') setVolume(mx, a, v);
    else if (op === 'loopBuild' || op === 'loopWork') play(mx, a, true);
    else stop(mx, a);
  }
  /** Кадр провинции: каждая постройка по порядку списка — vslot55, у логова ягуаров ещё тик очереди (cBld_Jaguarlair::vslot1). */
  // этап 24, кусок Е2: люди внутри — как их видит vslot55: постройки (FUN_0813c1b0) идут в cProvince::Do раньше людей
  // (FUN_08147c40, «-manlist»), поэтому вход человека в кадре f слышен в кадре f+1 ✅ трасса памяти build (вход №1279 в
  // кадре 1008, epites2 — 1009). Порт зовёт звук после всего кадра — берём число внутри на конец прошлого кадра ❓ (смены
  // внутри прохода построек того же кадра — выгон из здания экономикой — так не видны).
  const insidePrev = new Map<string, number>();
  function buildings(s: Readonly<GameState>, province: number): void {
    const p = provinceOf(s, province);
    if (!p) return;
    const now = new Map<string, number>();
    for (const b of p.buildings) now.set(`${province}:${b.index}`, insideCount(b));
    for (const b of p.buildings) {
      const c = buildingClass(b.type);
      const run = works(b, p, c);
      const px = cellPixel(b.x, b.y);
      const v = positional(px.x, px.y, POSITIONAL.building, here(), { x: 0, y: b.h * BUILD.rowPx });
      const on = (op: BuildingOp) => (bldAo(province, b, op)?.ch ?? -1) >= 0;
      const key = `${province}:${b.index}`;
      for (const op of buildingOps(b, c, run, loudness(v) !== 0, on('volBuild'), on('volWork'), insidePrev.get(key) ?? now.get(key))) applyOp(province, b, op, v);
      if (b.type === lairType && lairTicks(b, run)) {
        const lv = positional(px.x, px.y, POSITIONAL.lair, here(), { x: 0, y: b.h * BUILD.rowPx });
        lairTick(province, b.index, lv);
      }
    }
    insidePrev.clear();
    for (const [k, n] of now) insidePrev.set(k, n);
  }
  /** Выход из провинции (0x81c9110 📖): vslot54 каждой постройки, затем стоп петель фона по местности (t = 0…14) ✅ s21-explore. */
  function leave(s: Readonly<GameState>, province: number): void {
    insidePrev.clear();
    for (const b of provinceOf(s, province)?.buildings ?? []) for (const op of leaveOps(b)) applyOp(province, b, op, SILENT);
    // этап 40: заклинания провинции при выходе уничтожаются (cProvince::vslot2 0x81d… — списки объектов, деструктор звука
    // заклинания FUN_081594f0: Stop всех ячеек) раньше стопа фона ✅ c3 этапа 30 (pf 515: stop su2fly, затем фон); относительно
    // построек — ❓ (в записях вместе не встречались)
    const pre = `spell:${province}:`;
    for (const [k, a] of mx.aos) if (k.startsWith(pre)) { stop(mx, a); mx.aos.delete(k); }
    stopAmbient();
  }
  /** Стоп петель фона t = 0…14 (у кого петля есть): выход из провинции (0x81c9110) и переход на карту провинции (FUN_081d8ed0
   *  @0x81d8ff4) 📖 ✅ s21-explore, views. */
  function stopAmbient(): void {
    AMBIENT.loops.forEach((file, ter) => { const a = file ? mx.aos.get(`amb:${ter}`) : undefined; if (a) stop(mx, a); });
  }

  // ---------------------------------------------------------------- фон по местности (FUN_081d5310)
  let ambKey = ''; // ключ карты последнего кадра фона (этап 42: кадр конца боя — уже после выхода, рамка края и правки сняты)
  function ambient(s: Readonly<GameState>, province: number, f: SoundFrame, last = false): void {
    const l = here();
    if (l.view !== 0 && l.view !== 1) return; // число: виды 0/1 (FUN_081d5310)
    const key = last && ambKey.startsWith(`${province}:`) ? ambKey : `${province}:${s.edgeFramed === false ? 0 : 1}:${s.mapEdits?.province === province ? s.mapEdits.cells.length : 0}`; // этап 30: карта с рамкой края и без (бой — без, GameState.edgeFramed) — разные; этап 41: и с правками карты (стена М11)
    ambKey = key;
    let t = terrains.get(key);
    if (t === undefined) { t = f.terrain(province); terrains.set(key, t); }
    if (!t) return;
    const amb = s.settings?.ambient ?? DEFAULTS.ambient;
    const strips = ambientStrips(l, t);
    AMBIENT.loops.forEach((file, ter) => {
      if (!file) return;
      const a = aoOf(mx, `amb:${ter}`, file, SERVERS.game, SILENT, 0);
      setVolume(mx, a, ambientVolume(strips, ter, amb, l.view));
      if (loudness(a) !== 0 && a.ch < 0) play(mx, a, true);
    });
  }

  // ---------------------------------------------------------------- дракон М6 (cDragon::vslot2 0x8178810, этап 23)
  /** Фаза дракона по провинции, в которой vslot2 каждый кадр зовёт FUN_081a30e0 (громкость по месту): show — событие 0x1d,
   *  hide и die — 0x1f (CALLS dragon:vol:*); skip — кадр смены состояния (громкость в нём не ставится) 📖. */
  const dragons = new Map<number, { phase: 'show' | 'hide' | 'die'; skip: boolean }>();
  const dragonVol = (x: number, y: number): Vol => positional(x, y, POSITIONAL.dragon, here()); // FUN_08178d80 → FUN_081a2900
  /** Смена состояния (событие dragon): Play с громкостью по месту (FUN_081a3030) — none → show и fly → hide: dattack,
   *  fly → attack: dragon, «Dragon DIE»: ddeath; фаза покадровой громкости. В кадре смерти vslot2 после Play проходит в
   *  case 4 и тут же ставит громкость (кадр анимации < последнего) — skip нет 📖. */
  function dragon(e: Extract<GameEvent, { type: 'dragon' }>): void {
    const c = call(`dragon:${e.action}`, 'playVolume');
    if (c) evPlay(c.index, dragonVol(e.x, e.y));
    if (e.action === 'show' || e.action === 'hide' || e.action === 'die') dragons.set(e.province, { phase: e.action, skip: e.action !== 'die' });
    else if (e.action === 'fly' || e.action === 'attack' || e.action === 'none' || e.action === 'gone') dragons.delete(e.province);
  }
  /** Кадр провинции: громкость звучащего события фазы по месту дракона (объект ufoList провинции — состояние боя в ядре). */
  function dragonFrame(s: Readonly<GameState>, province: number): void {
    const t = dragons.get(province);
    if (!t) return;
    if (t.skip) { t.skip = false; return; }
    const d = provinceOf(s, province)?.combat?.ufos?.find(u => 'kind' in u && u.kind === 'dragon');
    if (!d || !('x' in d)) { dragons.delete(province); return; }
    const VOL = 'dragon:vol:'; // подписи веток вызова 0x08178d3c (annotations.tsv): фазы через «|»
    const c = Object.entries(CALLS).find(([k]) => k.startsWith(VOL) && k.slice(VOL.length).split('|').includes(t.phase))?.[1];
    for (const x of c ?? []) { const a = ev(x.index); if (a) setVolume(mx, a, dragonVol(d.x, d.y)); }
  }

  // ---------------------------------------------------------------- кнопка паузы Realm (cVOTime, «timevo»)
  function timeButton(act: 'press' | 'release' | 'click'): void {
    if (act === 'release' || (act === 'click' && timeHeld)) { timeHeld = false; return; } // Release — без звука
    if (!timeHeld) play(mx, aoOf(mx, 'ui:button:realm-time', UI_FILES.button, SERVERS.ui, { L: UI_AO.L, R: UI_AO.R }, UI_AO.priority), false);
    timeHeld = true;
  }

  // ---------------------------------------------------------------- такт
  function apply(s: Readonly<GameState>, e: GameEvent, phase: 'pre' | 'post'): void {
    const post = e.type === 'manSound' || e.type === 'manBlind' || e.type === 'missileHit' || e.type === 'dragon' || e.type === 'spellPhase'
      || e.type === 'spellCreated' || e.type === 'spellCast' || e.type === 'spellEnded' || e.type === 'spellCancelled';
    if (post !== (phase === 'post')) return;
    switch (e.type) {
      case 'economyMessage': message(s, e.code, provinceOf(s, e.province)?.owner); break;
      case 'realmMessage': message(s, e.code, e.tribe ?? provinceOf(s, e.province)?.owner); break;
      case 'orderAck': orderAck(s, e.tribe, e.men); break;
      case 'buildingPlaced':
        if (e.btype === lairType) lairCreate(e.province, e.building);
        if (e.tribe === player(s)) byCall('build');
        break;
      case 'buildRefused': if (here().view < VIEW_MAP) byCall('buildRefused'); break; // ❓ племя не проверяется — команда игрока
      case 'buildingDemolished': if (e.tribe === player(s)) byCall('demolish'); break;
      // запирание времени Realm: FUN_081f93f0 → «timevo» 0 → Press кнопки паузы; отпирание → 1 → Release (FUN_081af410) 📖
      case 'paused': timeButton('press'); break;
      case 'resumed': timeButton('release'); break;
      case 'enteredProvince': case 'leftProvince': {
        const c = call(e.type, 'stop'); if (c) evStop(c.index);
        if (e.type === 'leftProvince') leave(s, e.province);
        break;
      }
      case 'wallDestroyed': byCall('wallDestroyed'); break;
      case 'manSound': manSound(e); break;
      case 'manBlind': blind(e); break;
      case 'teamSound': teamSound(s, e); break; // этап 32: команды строя 0x2f / 0x31 / 0x32
      case 'missileHit': { const p = manPixel(e.x, e.y); byCall('NEW:missileHit', positional(p.x, p.y, POSITIONAL.bullet, here())); break; }
      case 'dragon': dragon(e); break; // ufoList (как снаряды) — после построек
      // SetPhase(0) — в конструкторе (FUN_08157320 из cSpell::cSpell 0x8155a60), т. е. при создании объекта (vslot29), а не при
      // вставке в ufoList (этап 40, кусок Г: у охраны и BloodThirst вставка — кадром позже, у CastSelf — в том же кадре) ✅ c3, spell-moon1/sun1
      case 'spellCreated': spellPhase(s, e.province, e.id, e.spell, 0); break;
      case 'spellCast': if (e.id) spellPhase(s, e.province, e.id, e.spell, 1); break;
      case 'spellPhase': spellPhase(s, e.province, e.id, e.spell, e.phase); break;
      case 'spellEnded': if (e.id) spellEnd(e.province, e.id); break;
      default: break;
    }
  }
  const flush = (s: Readonly<GameState>, phase: 'pre' | 'post') => { for (const e of pending) apply(s, e, phase); };
  const trim = () => { if (mx.log.length > keep) mx.log.splice(0, mx.log.length - keep); };

  const self: Sound = {
    impl: 'original',
    get log() { return mx.log; },
    logText: () => mx.log.map(formatLine),
    playing() {
      const out: ReturnType<Sound['playing']> = [];
      mx.servers.forEach((chs, srv) => chs.forEach((a, ch) => { if (a && a.ch === ch) out.push({ srv, ch, file: a.file, L: a.L, R: a.R, pri: a.pri, loop: a.loop }); }));
      return out;
    },
    tick(dtUs) { if (fx < 0) self.master(DEFAULTS.fx); advance(mx, o.frameClockUs ?? dtUs); trim(); },
    master(v) { if (v !== fx) { fx = v; mx.mixer.master(v); } },
    play(events, s) {
      if (pending.length) { flush(s, 'pre'); flush(s, 'post'); pending = []; } // кадр не пришёл — события прошлого такта
      pending = [...events];
    },
    frame(s, dtUs, f) {
      if (s !== lastState) { lastState = s; lastFrames = -1; lairsOnLoad(s); terrains.clear(); dragons.clear(); insidePrev.clear(); } // новая партия/загрузка
      const v = s.settings?.volume ?? DEFAULTS.fx;
      if (v !== fx) { fx = v; mx.mixer.master(v); }
      advance(mx, o.frameClockUs ?? dtUs);
      const sc = s.screen;
      const inProvince = sc.kind === 'province';
      const p = inProvince ? provinceOf(s, sc.province) : undefined;
      listener = f.listener ?? (p ? listenerFromSave(p) : null);
      const view = inProvince ? listener?.view : undefined;
      if (view === VIEW_MAP && lastView !== undefined && lastView !== VIEW_MAP) stopAmbient(); // вид 2 — FUN_081d8ed0
      lastView = view;
      if (inProvince) mx.pf = sc.frames;
      else { // вышли в этом такте (конец боя — после кадра провинции): счётчик кадров — как у выхода (глобальный 0x84ca135 не
        // сбрасывается) ✅ c2 этапа 30: звуки кадра конца боя и Realm после него — pf 1458 (этап 42)
        const left = pending.find(e => e.type === 'leftProvince') as { province: number; frames?: number } | undefined;
        if (left?.frames !== undefined) mx.pf = left.frames;
        // кадр конца боя (FUN_081d7e40 → FUN_081d85d0 → FUN_081d81d0, шаг 4 cProvince::Do): окно итогов шлёт «sidepanel» 2
        // (cMsgSender DAT_0865a96c — боковая панель закрыта, окно карты 800), модальный цикл до Ok, затем тот же кадр идёт дальше —
        // фон FUN_081d5310 по окну 800 (громкость), и только после кадра выход (флаг +0x40aad) — стоп петель 📖 ✅ c2, b32 этапа 30
        // (pf 1458 / 2358: vol ×3, затем stop ×3; ev=cam w=800 в том же кадре). Этап 42.
        if (left && pending.some(e => e.type === 'battleEnd' && e.province === left.province)) {
          listener = { ...(listener ?? listenerFromSave(provinceOf(s, left.province)!)), w: WIN_W };
          ambient(s, left.province, f, true);
        }
      }
      flush(s, 'pre');
      if (inProvince && sc.frames !== lastFrames) for (; selectPending > 0; selectPending--) byCall('UI:select');
      if (!inProvince) selectPending = 0;
      const provinceFrame = inProvince && sc.frames !== lastFrames;
      if (provinceFrame) { // кадр провинции (cProvince::Do: фон до построек и людей)
        lastFrames = sc.frames;
        ambient(s, sc.province, f);
        buildings(s, sc.province);
      }
      flush(s, 'post');
      if (provinceFrame) dragonFrame(s, sc.province);
      pending = [];
      if (inProvince) spellVolumes(s, sc.province);
      trim();
    },
    ui(u: UiSound, s) {
      switch (u.kind) {
        case 'button': // cVOAButton::Press: AO кнопки — свой у каждой (журнал эталона: ao= разные, was=−1) ✅
          play(mx, aoOf(mx, `ui:button:${u.id ?? ''}`, UI_FILES.button, SERVERS.ui, { L: UI_AO.L, R: UI_AO.R }, UI_AO.priority), false); break;
        case 'slider': { // cVOSlider::vslot2 0x82ceee0: PlayLoop, пока тащат ❓ громкость — как у кнопки
          const a = aoOf(mx, 'ui:slider', UI_FILES.slider, SERVERS.ui, { L: UI_AO.L, R: UI_AO.R }, UI_AO.priority);
          if (u.on) { if (a.ch < 0) play(mx, a, true); } else stop(mx, a);
          break;
        }
        case 'sidePanel': {
          const c = call('UI:sidePanel', 'playLoopVolume');
          if (!c) break;
          // cVOSidePanel::vslot2 0x080fd1e0: ensure — FUN_081a3110 (звучит ли) + FUN_081a3070; play — FUN_081a3070 (первый кадр
          // выезда — второй PlayLoop, ✅ build-1: loop ch 4, loop ch 5 was=4); stop — FUN_081a30b0 (этап 24)
          const v = c.volume ? { L: c.volume[0], R: c.volume[1] } : undefined;
          if (u.act === 'stop') evStop(c.index);
          else if (u.act === 'play') evPlay(c.index, v, true);
          else { const a = ev(c.index); if (a && a.ch < 0) evPlay(c.index, v, true); }
          break;
        }
        case 'timeButton': timeButton(u.act); break;
        case 'select': selectPending++; break; // в ближайший кадр провинции (команда «трубы»)
        case 'realmClick': byCall('UI:realmClick'); break;
        case 'debugKeyN': byCall('UI:debugKeyN'); break;
        case 'governor': byCall('UI:buttonPress+buyGovernor'); break;
        case 'ceremony': byCall('highPriest|ceremony'); break;
        case 'demolish': byCall('demolish'); break;
        case 'cannot': byCall('buildRefused'); break; // FUN_081e0510 case 5 — отказ места на нажатие (этап 24, кусок Г)
      }
      void s;
      trim();
    },
  };
  return self;
}
