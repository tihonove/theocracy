// Состояния каталога этапа 22 (музыка), собранные кодом поверх «новой партии» (startNewGame ядра). Музыке нужен экран оболочки
// (меню, заставка, окна миссий — не состояния партии), поэтому у состояния есть **сценарий музыки** (MUSIC_SCRIPTS): с какого
// такта какой экран видит cCDPlayer (имя экрана musicScreenOf; 'state' — по состоянию сессии: Realm / провинция мир или бой;
// null — экран своим циклом музыку не трогает), команды (вход и выход провинции), флажок CD Tracks, громкость порта, длины
// дорожек (конец дорожки → перевыбор). Исполняет вид лаборатории «музыка» (src/app/music-lab.ts). В сохранение сценарий не
// попадает. Разбор — stages/22-music/out/music-code.md (§). Модуль `states` — слой sim: знает только ядро.

import { startNewGame, type Command, type GameState } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';
import { COMBAT_STATES } from './combat.ts';

/** Экран для музыки (как MusicScreen модуля звука; здесь — строкой: states не знает модуля звука). */
export type MusicScreenName = 'menu' | 'briefing' | 'realm' | 'province' | 'battle';

export interface MusicScript {
  /** Что видно и слышно (вид печатает). */
  note: string;
  cmds?: { tick: number; cmd: Command }[];
  /** С такта tick — экран: имя, 'state' — по состоянию сессии, null — не трогает; window — окно миссии (ключ текста). */
  screens?: { tick: number; screen: MusicScreenName | 'state' | null; window?: string }[];
  /** Флажок CD Tracks (Settings, Notify case 6) с такта tick. */
  enable?: { tick: number; on: boolean }[];
  /** Громкость музыки порта 0…255 с такта tick. */
  volume?: { tick: number; v: number }[];
  /** Длины дорожек, с (нет — дорожки «бесконечны», как у немого проигрывателя; в браузере — из манифеста музыки). */
  lengthsS?: Readonly<Record<number, number>>;
}

const PROV = 25; // число: провинция игрока в Prophecy (Halls of Freedom) — Ok заставки (cScenarioCampaign::vslot1 0x82297b0)
const enter = (tick: number) => ({ tick, cmd: { type: 'enterProvince', province: PROV } as Command });
const leave = (tick: number) => ({ tick, cmd: { type: 'leaveProvince' } as Command });
const SHORT = { 2: 3, 3: 3, 5: 3, 6: 3, 7: 3, 8: 3 } as const; // число: дорожки по 3 с — конец виден за минуту прогона (своё)

const fresh = (s: GameState) => startNewGame(s);
const fight = COMBAT_STATES.find(b => b.id === 'fight-1v1')!;

export const MUSIC_STATES: readonly BuiltState[] = [
  { id: 'music-menu', title: 'музыка: главное меню (дорожка 3)', description: 'Новая партия; сценарий: экран — главное меню (FUN_0812e980 → режим 0 📖 ✅ records/menu). ' +
    'Первая строка журнала — CDROMSTOP конструктора cCDPlayer, затем SUBCHNL, TOCHDR, PLAY 3.', build: fresh },
  { id: 'music-intro', title: 'музыка: меню → заставка Prophecy → провинция 25', description: 'Сценарий как records/prophecy эталона ✅: меню (3), ' +
    'заставка MissionInfo_Show (режим 2 — 6 или 7 по ГСЧ cCDPlayer), Ok — вход в провинцию 25 (режим 3 — 2 или 5), без кадра Realm между ними.', build: fresh },
  { id: 'music-realm', title: 'музыка: Realm (дорожка 8)', description: 'Новая партия, экран Realm (FUN_081a67a0 → режим 1 📖 ✅ records/realm).', build: fresh },
  { id: 'music-province', title: 'музыка: мирная провинция (2 или 5)', description: 'Вход в провинцию 25 в такте 0: чужих нет — режим 3 (FUN_080bb590 📖 ✅ records/province).', build: fresh },
  { id: 'music-battle', title: 'музыка: провинция с боем (6 или 7)', description: 'Состояние fight-1v1 этапа 8 (свой и чужой мечник в провинции 25) и вход: ' +
    'hostilesPresent (vslot43) — режим 2 📖 ✅ records/battle (там чужой — консолью).', build: (s, env) => fight.build(s, env) },
  { id: 'music-cd-off', title: 'музыка: CD Tracks выкл., затем вкл.', description: 'GameState.settings (.gamesettings) с последним байтом 0 — CD Tracks выкл. ' +
    '(FUN_0817b410 при загрузке 📖 §4): Realm без музыки (режим 4, CDROMSTOP); сценарий в такте 24 включает флажок — сразу выбор 8 ✅ records/settings.',
  build: s => { const g = startNewGame(s); g.settings = { mouse: 0, value51: g.save.game.settings51, volume: 0xb3, ambient: 0xcc, slots: new Array<number>(17).fill(0xffffffff), unkLast: 0 }; return g; } }, // число: умолчания FUN_0817b410 (Soundfx 179, Ambient 204, 17 слотов −1), CD Tracks 0
  { id: 'music-track-end', title: 'музыка: конец дорожки → перевыбор (опрос раз в 5 с)', description: 'Realm; дорожки по 3 с (сценарий): дорожка 8 доиграла — ' +
    'поток cCDPlayer::vslot9 на ближайшем опросе (каждые 50 × 100 мс) видит GetActualTrack = 0 и выбирает снова 📖 §5 ✅ records/loop.', build: fresh },
  { id: 'music-back-forth', title: 'музыка: Realm ↔ провинция (перевыбор 2/5 на каждом входе)', description: 'Вход в провинцию 25 и выход несколько раз: каждый ' +
    'вход — новый выбор 2/5 (ГСЧ cCDPlayer), выход — 8 ✅ records/reenter, records/back.', build: fresh },
  { id: 'music-volume0', title: 'музыка: громкость порта 0', description: 'Realm; громкость музыки порта 0 (ползунок Settings порта; в оригинале CD volume ' +
    'недостижим ❓ §6): журнал CD тот же, проигрыватель молчит.', build: fresh },
  { id: 'music-window', title: 'музыка: окна миссий — с музыкой и без', description: 'Realm (8); окно mission03_info (FUN_0820f500 — свой цикл без FUN_081a3a70: ' +
    'музыка не меняется 📖); снова Realm; окно брифинга (MissionInfo_Show — режим 2: 6/7 📖); снова Realm — 8.', build: fresh },
  { id: 'music-cd-toggle', title: 'музыка: CD Tracks выкл./вкл. в провинции', description: 'Провинция 25 (2/5); флажок выкл. — режим 4 и CDROMSTOP; ' +
    'кадры провинции ставят режим 3 без музыки; вкл. — выбор сразу ✅ records/settings (там — Realm).', build: fresh },
];

/** Сценарии музыки по id состояния (без `built/`). */
export const MUSIC_SCRIPTS: Readonly<Record<string, () => MusicScript>> = {
  'music-menu': () => ({ note: 'меню: дорожка 3', screens: [{ tick: 0, screen: 'menu' }] }),
  'music-intro': () => ({
    note: 'меню (3) → такт 12 заставка (6/7) → такт 36 Ok: провинция 25 (2/5)',
    screens: [{ tick: 0, screen: 'menu' }, { tick: 12, screen: 'briefing' }, { tick: 36, screen: 'state' }], cmds: [enter(36)], // число: такты сценария
  }),
  'music-realm': () => ({ note: 'Realm: дорожка 8' }),
  'music-province': () => ({ note: 'провинция 25 без чужих: 2 или 5', cmds: [enter(0)] }),
  'music-battle': () => ({ note: 'провинция 25, свой и чужой мечник: бой — 6 или 7', cmds: [enter(0)] }),
  'music-cd-off': () => ({ note: 'CD Tracks выкл.: Realm молчит; такт 24 — вкл.: 8', enable: [{ tick: 24, on: true }] }), // число: такт сценария
  'music-track-end': () => ({ note: 'дорожки по 3 с: после конца — перевыбор на опросе (каждые 5 с = 60 тактов по 83 мс)', lengthsS: SHORT }),
  'music-back-forth': () => ({
    note: 'вход (2/5) → выход (8) → вход (2/5) → выход → вход: каждые 12 тактов',
    cmds: [enter(0), leave(12), enter(24), leave(36), enter(48)], // число: такты сценария
  }),
  'music-volume0': () => ({ note: 'громкость музыки порта 0: журнал тот же, тишина', volume: [{ tick: 0, v: 0 }] }),
  'music-window': () => ({
    note: 'Realm (8) → такт 10 окно mission03_info (не меняет) → такт 20 Realm → такт 30 брифинг (6/7) → такт 40 Realm (8)',
    screens: [{ tick: 10, screen: null, window: 'mission03_info' }, { tick: 20, screen: 'state' }, { tick: 30, screen: 'briefing', window: 'mission01_info' }, { tick: 40, screen: 'state' }], // число: такты сценария
  }),
  'music-cd-toggle': () => ({ note: 'провинция (2/5) → такт 12 CD Tracks выкл. (стоп) → такт 24 вкл. (2/5)', cmds: [enter(0)], enable: [{ tick: 12, on: false }, { tick: 24, on: true }] }), // число: такты сценария
};
