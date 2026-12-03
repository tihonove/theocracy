// Состояния каталога этапа 21 (звук), собранные кодом поверх «новой партии» (startNewGame ядра: playerTribe 0).
// Состояние — правка полей сохранения: камера провинции 25 (Province.viewX/viewY +0x40dc0/+0x40dc4, вид Province.enterView
// +0x40dd0 📖), громкости игрока (GameState.settings — .gamesettings, Д-20). Звуку нужны события такта, а модули-заглушки
// их не порождают — поэтому у состояния есть **сценарий звука** (SOUND_SCRIPTS): команды по тактам (вход в провинцию),
// заготовленные события такта (те же типы, что шлют модули: manSound, orderAck, buildingPlaced, spellPhase …) и звуки
// интерфейса (UiSound). Сценарий исполняет вид лаборатории «звук» (src/app/sound-lab.ts) в своём прогоне: события
// сценария подмешиваются к событиям такта, как будто их прислала симуляция. В сохранение сценарий не попадает.
// Положения людей — клетки около центра камеры (FUN_080a0030: пиксель клетки ((a−b)·16, (a+b)·10) 📖); номера людей
// условные (звуку номер нужен только как ключ AO и маска ослепления). Модуль `states` — слой sim: знает только ядро.

import { CASTES, startNewGame, type Command, type GameEvent, type GameState, type SoundListener, type UiSound } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

/** Сценарий звука состояния: что подать в каком такте (такт = сделано шагов до него, как `cmd=` адреса). */
export interface SoundScript {
  /** Что показывает и слышно (вид печатает). */
  note: string;
  cmds?: { tick: number; cmd: Command }[];
  events?: { tick: number; events: GameEvent[] }[];
  ui?: { tick: number; ui: UiSound[] }[];
  /** Камера звука вместо камеры из сохранения провинции (null — из сохранения). */
  listener?: SoundListener;
}

const PROV = 25; // число: провинция игрока в Prophecy (Halls of Freedom)
const ME = 0, FOE = 1; // число: племя игрока (startNewGame) и чужое
const ENTER = { tick: 0, cmd: { type: 'enterProvince', province: PROV } as Command };
const VIEW_FAR = 1, VIEW_MAP = 2; // число: Province.enterView — 1 дальний, 2 карта провинции
const WIN = { w: 800, h: 546 }; // число: окно карты без боковой панели (cVOProvinceMap 800×546)
const FAR_CAM = { x: 340, y: 192 }; // число: камера дальнего вида сохранений эталона («Coord1 340;192» ✅, как states/built/index.ts)
/** Камеры над местностями провинции 25 (подобраны по карте: полоса окна почти целиком одной местности, FUN_081d5310). */
const AMB_CAMS: readonly { ter: number; file: string; x: number; y: number }[] = [
  { ter: 2, file: 'siksag2', x: 2400, y: 2880 }, // число: камера, пиксели ближнего вида (подбор по карте провинции 25)
  { ter: 3, file: 'erdo', x: 5568, y: 1020 }, // число: то же
  { ter: 4, file: 'opart', x: 1728, y: 720 }, // число: то же
  { ter: 5, file: 'wind1', x: 1824, y: 3360 }, // число: то же
  { ter: 6, file: 'mocsar2', x: 1440, y: 1380 }, // число: то же
];
// касты (CASTES ядра) со звуками в таблице звука людей (группы действия и смерти — MEN модуля звука)
const SPEARMAN = CASTES.indexOf('Spearman'), SWORDSMAN = CASTES.indexOf('Swordsman'), ARCHER = CASTES.indexOf('Archer');
const DOING_ACT = 3, DOING_DYING = 2; // число: cMan.doing — действие (не смерть) и «умирает»
const MOON2 = 8, SOUL1 = 25; // число: номера заклинаний (cSpell_Moon2 — петли фаз 2/3, cSpell_Soul1 — звук фазы 1)
const RND = [0x10000000, 0x50000000, 0x90000000, 0xd0000000]; // число: значения ГСЧ события manSound (четверти диапазона)

const home = (s: GameState) => s.save.game.realm.provinces.items[PROV];

/** Клетка человека около центра окна камеры провинции 25: смещение (dx, dy) в пикселях от центра; y — чётная полустрока. */
function cellNear(s: GameState, dx = 0, dy = 0): { x: number; y: number } {
  const p = home(s), far = p.enterView === VIEW_FAR;
  // дальний вид: центр слуха — клетка под камерой (полуклетки 9×6 → пиксели ближнего ·96/18 и ·30/6) + (2100, 1300) (FUN_081a2900 📖)
  const cx = far ? Math.round((p.viewX * 96) / 18) + 2100 : p.viewX + (WIN.w >> 1); // число: FUN_081a2900 (клетки 18 и 96, смещение 2100)
  const cy = far ? Math.round((p.viewY * 30) / 6) + 1300 : p.viewY + (WIN.h >> 1); // число: FUN_081a2900 (полуклетка 6, строка 30, смещение 1300)
  const px = cx + dx, py = cy + dy;
  const y = 2 * Math.round((py / 10 + 1) / 2); // число: FUN_080a0030 — py = (y − 1)·10 при чётном y
  return { x: Math.round((px / 16 - 1) / 2), y }; // число: px = (2x + 1)·16 при чётном y
}

function camera(s: GameState, x: number, y: number, view = 0): GameState {
  const p = home(s);
  p.viewX = x; p.viewY = y; p.enterView = view;
  return s;
}

const man = (s: GameState, i: number, caste: number, doing: number, dx: number, dy: number, r = i): Extract<GameEvent, { type: 'manSound' }> => {
  const c = cellNear(s, dx, dy);
  return { type: 'manSound', province: PROV, man: i, caste, shape: 0, doing, row: 0, x: c.x, y: c.y, r1: RND[r % RND.length], r2: RND[(r + 1) % RND.length] };
};
const ack = (s: GameState, n: number, spread: number): GameEvent => ({
  type: 'orderAck', province: PROV, tribe: ME,
  men: Array.from({ length: n }, (_, i) => ({ man: 100 + i, caste: SWORDSMAN, ...cellNear(s, ((i % 5) - 2) * spread, (Math.trunc(i / 5) - 2) * spread) })), // число: сетка 5 в ряд
});

const ambient = (a: (typeof AMB_CAMS)[number]): BuiltState => ({
  id: `sound-amb-${a.ter}`,
  title: `звук: фон местности ${a.ter} (${a.file}.wav)`,
  description: `Новая партия, камера провинции 25 в (${a.x}, ${a.y}) — ближний вид над местностью ${a.ter} (Province.viewX/viewY 📖). Сценарий: ` +
    `вход в провинцию 25 в такте 0; дальше каждый кадр провинции FUN_081d5310 считает местность трёх полос окна и ставит громкость ` +
    `петли ${a.file}.wav (Ambient 204 — умолчание FUN_0817b410 📖). Имя местности по файлу ❓.`,
  build: s => camera(startNewGame(s), a.x, a.y),
});

export const SOUND_STATES: readonly BuiltState[] = [
  ...AMB_CAMS.map(ambient),
  {
    id: 'sound-far', title: 'звук: дальний вид',
    description: 'Новая партия, провинция 25 в дальнем виде (Province.enterView = 1 📖, камера как у сохранений эталона 340;192 ✅). Сценарий: вход; ' +
      'отклик на приказ 5 людей и удары мечников — громкость FUN_081a2900 по дальнему виду (радиус 1344, делитель ×40 📖); фон — /4 (DAT_084c9752/10).',
    build: s => camera(startNewGame(s), FAR_CAM.x, FAR_CAM.y, VIEW_FAR),
  },
  {
    id: 'sound-map', title: 'звук: карта провинции — тишина',
    description: 'Новая партия, провинция 25 в виде-карте (Province.enterView = 2 📖). Сценарий: вход, приказ 5 людям, удары. На карте фона нет ' +
      '(FUN_081d5310 — только виды 0/1), звуки по положению молчат; отклик на приказ вне слышимости — button3 таблицы событий (FUN_081c1c30 📖 ✅).',
    build: s => camera(startNewGame(s), home(s).viewX, home(s).viewY, VIEW_MAP),
  },
  {
    id: 'sound-fx0', title: 'звук: громкость эффектов 0',
    description: 'Новая партия с настройками игрока Soundfx 0, Ambient 204 (GameState.settings — .gamesettings Д-20; Soundfx — мастер микшера, ' +
      'cOptionsPanel::Notify 0x816a990 📖). Сценарий: вход, приказ 3 людям. Журнал звуков тот же (каналы заняты), мастер 0 — не слышно.',
    build(s) {
      const g = startNewGame(s);
      g.settings = { mouse: 0, value51: g.save.game.settings51, volume: 0, ambient: 0xcc, slots: new Array<number>(17).fill(0xffffffff), unkLast: 1 }; // число: Ambient 204 (FUN_0817b410), 17 слотов «не менять» (−1 u32)
      return g;
    },
  },
  {
    id: 'sound-orders20', title: 'звук: отклик на приказ 20 людей (вытеснение каналов)',
    description: 'Новая партия, провинция 25, ближний вид. Сценарий: вход; в такте 3 — 10 звуков боя у центра (manSound), в такте 4 — приказ ' +
      '20 мечникам (orderAck): на каждого — случайный parancs*.wav по ГСЧ звука (FUN_081c1c30 📖 ✅ march-work), приоритет отклика; ' +
      'свободных каналов сервера игры мало — отклик берёт канал с меньшим ключом pri·65536+(L+R)/2 (cSoundServer::GetFreeChannel 📖 ✅): ' +
      'фон вытесняется, звуки боя — нет (ключ больше), лишним откликам канала нет.',
    build: s => startNewGame(s),
  },
  {
    id: 'sound-channels-full', title: 'звук: все 16 каналов заняты',
    description: 'Новая партия, провинция 25. Сценарий: вход; в такте 3 — 18 звуков людей (manSound: мечники, копейщики, лучники у центра) — ' +
      'заняты все 16 каналов сервера игры; в такте 4 — 6 звуков далеко от центра (тише): ключ меньше всех занятых — канала нет (ch=−1 в журнале; ' +
      'cSoundServer::GetFreeChannel 📖 ✅).',
    build: s => startNewGame(s),
  },
  {
    id: 'sound-battle', title: 'звук: бой',
    description: 'Новая партия, провинция 25. Сценарий: вход; удары мечников и копейщиков, выстрелы лучников (кадр анимации со звуком — manSound, ' +
      'группа действия; FUN_0809fec0 📖), попадания снарядов (missileHit, gbullet), смерти (doing 2 — группа смерти касты), разрушение стены (wallUfoCreated — конструктор cWallDestruct, этап 51).',
    build: s => startNewGame(s),
  },
  {
    id: 'sound-blind', title: 'звук: ослепление',
    description: 'Новая партия, провинция 25. Сценарий: вход; 40 тактов событие manBlind (таймер ослепления 40…1, человек № 5): para.wav, когда ' +
      '(T−1) не кратно (номер & 63) и не звучит; громкость — по клетке; на 1 — стоп (cMan::Process 0x80a1252 📖).',
    build: s => startNewGame(s),
  },
  {
    id: 'sound-build', title: 'звук: постройка — поставлена, нельзя, снос',
    description: 'Новая партия, провинция 25. Сценарий: вход; постройка игрока поставлена — place.wav (FUN_081e0510 @0x81e13c5 📖); отказ места — ' +
      'cannot.wav (вид < 2); снос подтверждён — demolish.wav (cVOBldPanel::Notify 📖; в порте — по событию buildingDemolished); постройка ' +
      'чужого племени — тихо.',
    build: s => startNewGame(s),
  },
  {
    id: 'sound-spell', title: 'звук: заклинание по фазам',
    description: 'Новая партия, провинция 25. Сценарий: вход; Moon2 (№ 8): фаза 0 — mo0conc.wav, фаза 1 — нет звука, фазы 2 и 3 — петля mo2alive ' +
      '(смена фазы: прежняя петля — стоп, FUN_08159430 📖), фаза 4 — mo2alive один раз, конец — стоп всех ячеек; Soul1 (№ 25) — звук фазы 1 (Spell_Finish).',
    build: s => startNewGame(s),
  },
  {
    id: 'sound-dragon', title: 'звук: дракон М6 — заход, атака, уход, смерть',
    description: 'Новая партия, провинция 25, ближний вид. Сценарий — события дракона (тип `dragon` боя, этап 23): заход (none → show) — ' +
      'dattack.wav, атака — dragon.wav, уход (fly → hide) — dattack.wav, смерть — ddeath.wav; громкость по месту дракона, делитель 1 ' +
      '(FUN_081a3030 → FUN_08178d80 → FUN_081a2900, cDragon::vslot2 0x8178810 📖). Покадровой громкости (FUN_081a30e0) на заглушках нет: ' +
      'она читает дракона из ufoList провинции — его ставит только настоящий бой (адрес с modules=combat=original,missions=original и ' +
      'состоянием built/dragon-m6).',
    build: s => startNewGame(s),
  },
  {
    id: 'sound-messages', title: 'звук: сообщения панели',
    description: 'Новая партия, Realm. Сценарий: сообщения своему племени — «постройка готова» (2: message1), «голод» (3: скорость 0 — timestop1), ' +
      'повтор «склад полон» (4) раньше интервала 60 с — молчит (FUN_08069f40/FUN_08069fd0 📖), сообщения Realm 0/1 (tamadas), чужому племени — тихо.',
    build: s => startNewGame(s),
  },
  {
    id: 'sound-ui', title: 'звук: интерфейс',
    description: 'Новая партия, Realm. Сценарий — звуки интерфейса (SoundModule.ui): кнопка (button1, сервер интерфейса), ползунок тянут/отпустили ' +
      '(slider3 петлёй), щелчок по провинции на карте Realm (button3), выбор людей (button1 таблицы событий), Governor (governor.wav), Ceremony ' +
      '(fopap.wav), выезд боковой панели (slider3 100/100 петлёй ❓ анимации в порте нет).',
    build: s => startNewGame(s),
  },
];

/** Сценарии звука по id состояния (без `built/`). */
export const SOUND_SCRIPTS: Readonly<Record<string, (s: GameState) => SoundScript>> = {
  ...Object.fromEntries(AMB_CAMS.map(a => [`sound-amb-${a.ter}`, (): SoundScript => ({
    note: `фон: петля ${a.file}.wav громче остальных (камера над местностью ${a.ter})`, cmds: [ENTER],
  })])),
  'sound-far': s => ({
    note: 'дальний вид: отклик и удары тише и с другой панорамой, фон делится на 4',
    cmds: [ENTER],
    events: [{ tick: 3, events: [ack(s, 5, 40)] }, { tick: 6, events: [man(s, 1, SWORDSMAN, DOING_ACT, -60, 0), man(s, 2, SWORDSMAN, DOING_ACT, 60, 0)] }], // число: смещения от центра, пикс.
  }),
  'sound-map': s => ({
    note: 'карта провинции: фона нет, приказ — button3 на каждого (вне слышимости), удары молчат',
    cmds: [ENTER],
    events: [{ tick: 3, events: [ack(s, 5, 40)] }, { tick: 6, events: [man(s, 1, SWORDSMAN, DOING_ACT, 0, 0)] }], // число: смещения от центра
  }),
  'sound-fx0': s => ({ note: 'Soundfx 0: журнал как обычно, мастер 0', cmds: [ENTER], events: [{ tick: 3, events: [ack(s, 3, 40)] }] }), // число: 3 человека, шаг 40 пикс.
  'sound-orders20': s => ({
    note: 'бой у центра занял 10 каналов, затем приказ 20 людям: отклики вытесняют фон (ключ меньше), лишним — нет канала',
    cmds: [ENTER],
    events: [
      { tick: 3, events: Array.from({ length: 10 }, (_, i) => man(s, 10 + i, [SWORDSMAN, SPEARMAN, ARCHER][i % 3], DOING_ACT, ((i % 5) - 2) * 40, (Math.trunc(i / 5) - 1) * 40, i)) }, // число: 10 человек, сетка 5×2, шаг 40 пикс.
      { tick: 4, events: [ack(s, 20, 24)] }, // число: 20 человек, шаг 24 пикс.
    ],
  }),
  'sound-channels-full': s => ({
    note: '18 звуков людей — все 16 каналов; затем тихие — без канала (ch=−1)',
    cmds: [ENTER],
    events: [
      { tick: 3, events: Array.from({ length: 18 }, (_, i) => man(s, 10 + i, [SWORDSMAN, SPEARMAN, ARCHER][i % 3], DOING_ACT, ((i % 6) - 3) * 30, (Math.trunc(i / 6) - 1) * 30, i)) }, // число: 18 человек, сетка 6×3, шаг 30 пикс.
      { tick: 4, events: Array.from({ length: 6 }, (_, i) => man(s, 40 + i, SWORDSMAN, DOING_ACT, 200 + i * 10, 150, i)) }, // число: 6 человек далеко от центра
    ],
  }),
  'sound-battle': s => {
    const hit = (dx: number, dy: number): GameEvent => { const c = cellNear(s, dx, dy); return { type: 'missileHit', province: PROV, caste: ARCHER, ...c }; };
    return {
      note: 'бой: удары, выстрелы, попадания, смерти, стена',
      cmds: [ENTER],
      events: [
        { tick: 3, events: [man(s, 1, SWORDSMAN, DOING_ACT, -80, 0), man(s, 2, SPEARMAN, DOING_ACT, 80, 0)] }, // число: смещения, пикс.
        { tick: 5, events: [man(s, 3, ARCHER, DOING_ACT, -150, 40), man(s, 4, ARCHER, DOING_ACT, -150, 80, 2)] }, // число: то же
        { tick: 8, events: [hit(60, 0), hit(100, 20)] }, // число: то же
        { tick: 10, events: [man(s, 5, ARCHER, DOING_DYING, 60, 0), man(s, 6, SPEARMAN, DOING_DYING, 100, 20, 3)] }, // число: то же
        { tick: 12, events: [{ type: 'wallUfoCreated', province: PROV }] }, // число: такт сценария / условные номера (своё, для показа); звук стены — конструктор cWallDestruct (этап 51)
      ],
    };
  },
  'sound-blind': s => {
    const c = cellNear(s, 40, 0); // число: смещение, пикс.
    const T = 40; // число: таймер ослепления (своё, для показа)
    return {
      note: 'ослепление: para.wav по таймеру, стоп на 1',
      cmds: [ENTER],
      events: Array.from({ length: T }, (_, i) => ({ tick: 2 + i, events: [{ type: 'manBlind', province: PROV, man: 5, timer: T - i, ...c } as GameEvent] })), // число: № 5 — маска 5
    };
  },
  'sound-build': s => {
    const c = cellNear(s);
    return {
      note: 'постройки: place, cannot, demolish; чужая постройка — тихо',
      cmds: [ENTER],
      events: [
        { tick: 3, events: [{ type: 'buildingPlaced', province: PROV, building: 900, btype: 1, tribe: ME, ...c }] }, // число: условный номер постройки, тип 1
        { tick: 6, events: [{ type: 'buildRefused', province: PROV, building: 1, ...c, code: 1, warning: '' }] }, // число: тип и код отказа (условные)
        { tick: 9, events: [{ type: 'buildingDemolished', province: PROV, building: 900, tribe: ME }] }, // число: такт сценария / условные номера (своё, для показа)
        { tick: 12, events: [{ type: 'buildingPlaced', province: PROV, building: 901, btype: 1, tribe: FOE, ...c }] }, // число: такт сценария / условные номера (своё, для показа)
      ],
    };
  },
  'sound-spell': () => {
    const base = { province: PROV, caster: 1, tribe: ME }; // число: условный жрец
    return {
      note: 'Moon2 по фазам: conc → (1 тихо) → петля фазы 2 → петля фазы 3 (2 — стоп) → фаза 4 → конец; Soul1 — фаза 1',
      cmds: [ENTER],
      events: [
        { tick: 3, events: [{ type: 'spellCreated', ...base, spell: MOON2, id: 1 }, { type: 'spellStarted', ...base, spell: MOON2, id: 1 }] }, // число: такт сценария / условные номера (своё, для показа)
        { tick: 5, events: [{ type: 'spellCast', ...base, spell: MOON2, id: 1, cost: 0, xp: 0 }] }, // число: такт сценария / условные номера (своё, для показа)
        { tick: 8, events: [{ type: 'spellPhase', province: PROV, spell: MOON2, id: 1, phase: 2 }] }, // число: такт сценария / условные номера (своё, для показа)
        { tick: 14, events: [{ type: 'spellPhase', province: PROV, spell: MOON2, id: 1, phase: 3 }] }, // число: такт сценария / условные номера (своё, для показа)
        { tick: 20, events: [{ type: 'spellPhase', province: PROV, spell: MOON2, id: 1, phase: 4 }] }, // число: такт сценария / условные номера (своё, для показа)
        { tick: 26, events: [{ type: 'spellEnded', ...base, spell: MOON2, id: 1, damage: 0 }] }, // число: такт сценария / условные номера (своё, для показа)
        { tick: 28, events: [{ type: 'spellCreated', ...base, spell: SOUL1, id: 2 }, { type: 'spellStarted', ...base, spell: SOUL1, id: 2 }, { type: 'spellCast', ...base, spell: SOUL1, id: 2, cost: 0, xp: 0 }] }, // число: такт сценария / условные номера (своё, для показа)
        { tick: 34, events: [{ type: 'spellEnded', ...base, spell: SOUL1, id: 2, damage: 0 }] }, // число: такт сценария / условные номера (своё, для показа)
      ],
    };
  },
  'sound-dragon': s => {
    const p = home(s);
    const at = (dx: number, dy: number) => ({ x: p.viewX + (WIN.w >> 1) + dx, y: p.viewY + (WIN.h >> 1) + dy }); // пиксели вида от центра окна
    const d = (action: Extract<GameEvent, { type: 'dragon' }>['action'], dx: number, dy: number, sound?: 'dattack' | 'dragon' | 'ddeath'): GameEvent =>
      ({ type: 'dragon', province: PROV, action, ...at(dx, dy), ...(sound ? { sound } : {}) });
    return {
      note: 'дракон: заход слева сверху (dattack, тише и левее), атака у центра (dragon), уход справа (dattack), смерть у центра (ddeath)',
      cmds: [ENTER],
      events: [
        { tick: 3, events: [d('show', -300, -150, 'dattack')] }, // число: такт сценария / смещение от центра, пикс. (своё, для показа)
        { tick: 10, events: [d('fly', -150, -60)] }, // число: то же
        { tick: 14, events: [d('attack', -40, -20, 'dragon')] }, // число: то же
        { tick: 20, events: [d('fly', -40, -20)] }, // число: то же
        { tick: 26, events: [d('hide', 250, 100, 'dattack')] }, // число: то же
        { tick: 30, events: [d('none', 330, 140)] }, // число: то же
        { tick: 33, events: [d('die', 0, 0, 'ddeath')] }, // число: то же
        { tick: 37, events: [d('gone', 0, 0)] }, // число: то же
      ],
    };
  },
  'sound-messages': s => {
    const foe = s.save.game.realm.provinces.items.findIndex(p => p.owner !== ME);
    return {
      note: 'сообщения: своему — звучат по скорости, повтор раньше интервала — тихо, чужому — тихо',
      events: [
        { tick: 1, events: [{ type: 'economyMessage', province: PROV, code: 2 }] }, // число: «постройка готова»
        { tick: 3, events: [{ type: 'economyMessage', province: PROV, code: 3 }] }, // число: «голод»
        { tick: 5, events: [{ type: 'economyMessage', province: PROV, code: 4 }] }, // число: «склад полон»
        { tick: 7, events: [{ type: 'economyMessage', province: PROV, code: 4 }] }, // число: повтор раньше 60 с
        { tick: 9, events: [{ type: 'realmMessage', code: 0, tribe: ME }, { type: 'realmMessage', code: 1, tribe: ME }] }, // число: сообщения Realm 0/1
        { tick: 11, events: [{ type: 'economyMessage', province: foe, code: 2 }] }, // число: чужая провинция
      ],
    };
  },
  'sound-ui': () => ({
    note: 'интерфейс: кнопка, ползунок, карта Realm, выбор, Governor, Ceremony, боковая панель',
    ui: [
      { tick: 1, ui: [{ kind: 'button' }] },
      { tick: 3, ui: [{ kind: 'slider', on: true }] }, // число: такт сценария / условные номера (своё, для показа)
      { tick: 8, ui: [{ kind: 'slider', on: false }] }, // число: такт сценария / условные номера (своё, для показа)
      { tick: 10, ui: [{ kind: 'realmClick' }] }, // число: такт сценария / условные номера (своё, для показа)
      { tick: 12, ui: [{ kind: 'select' }] }, // число: такт сценария / условные номера (своё, для показа)
      { tick: 14, ui: [{ kind: 'button' }, { kind: 'governor' }] }, // число: такт сценария / условные номера (своё, для показа)
      { tick: 16, ui: [{ kind: 'button' }, { kind: 'ceremony' }] }, // число: такт сценария / условные номера (своё, для показа)
      { tick: 18, ui: [{ kind: 'sidePanel', act: 'ensure' }] }, // число: такт сценария / условные номера (своё, для показа)
      { tick: 22, ui: [{ kind: 'sidePanel', act: 'stop' }] }, // число: такт сценария / условные номера (своё, для показа)
    ],
  }),
};
