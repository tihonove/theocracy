// Музыка (этап 22) — cCDPlayer оригинала: экран → режим → дорожка CD; поток опроса раз в 5 с перевыбирает дорожку, когда
// прежняя кончилась. Чистая логика без браузера: команды — абстрактному проигрывателю (шов MusicPlayer), журнал — в том же
// виде, что журнал CD эталона (stages/22-music/out/oracle-cdlog.md). Слой «вид»: знает только ядро (ГСЧ), симуляцию не меняет.
// Разбор и адреса — stages/22-music/out/music-code.md (§ — разделы там). Метки — как там.
//
// Как устроено в оригинале (§2–§5):
//   • Режимы cCDPlayer (+0x18): 0 меню [3], 1 Realm [8], 2 бой/брифинг [6, 7], 3 провинция [2, 5], 4 стоп — TRACK_LISTS.
//   • Каждый кадр цикла экрана зовёт FUN_081a3a70(режим экрана) — `frame(screen)`: тот же режим — ничего; иначе режим
//     меняется и, если CD Tracks вкл, «выбор» FUN_081a3b80 (для 4 — CDROMSTOP).
//   • Выбор FUN_081a3b80: текущая дорожка привода (CDROMSUBCHNL → GetActualTrack: номер, если играет или на паузе, иначе 0)
//     уже в списке режима — ничего (музыка не прерывается); иначе i = (int)(Rnd()·n) отсечением (свой ГСЧ cCDPlayer, зерно
//     0x7b9f846 — не ГСЧ игры), CDROMREADTOCHDR + CDROMPLAYTRKIND i-й дорожки списка (одна дорожка, без повтора).
//   • Конца дорожки никто не ждёт: поток cCDPlayer::vslot9 каждые 50 × 100 мс спрашивает GetActualTrack; 0 (доиграла,
//     стоп) при CD Tracks вкл и режиме ≠ 4 — снова выбор. Поэтому «зацикливание» = новый случайный выбор из того же списка
//     не позже чем через 5 с после конца — `tick(dtUs)`.
//   • CD Tracks (Settings, флажок id 6; последний байт .gamesettings, читается при новой партии и загрузке) — `enable(on)`
//     (FUN_081a3ae0): выкл — режим 4 и CDROMSTOP; вкл — выбор (или CDROMSTOP, если режим 4).
//   • Пауза/возобновление CD (CDROMPAUSE/RESUME) — только в мёртвом коде (0x81a3cc0/0x81a3c80 не вызываются): окна, пауза
//     Realm, Save/Load, итоги музыку не трогают. Громкость CD (CDROMVOLCTRL) — ползунок создан, но не показан: недостижима.
//
// Что нужно от проигрывателя и сборки:
//   • MusicPlayer.play(t, false) — CDROMPLAYTRKIND t..t: играть дорожку t один раз (loop оригинал не ставит никогда);
//     stop() — CDROMSTOP; actualTrack() — CDROMSUBCHNL/GetActualTrack: t, пока играет или на паузе, иначе 0 (доиграла,
//     остановлена, нет музыки). Этим опросом логика узнаёт конец дорожки (как оригинал) — проигрыватель сам ничего не шлёт.
//     advance(dtUs) — необязательно: проигрывателю без своих часов (немой/записывающий) — время для actualTrack.
//   • Сборка: каждый кадр экрана — `frame(экран)` (musicScreenOf: меню, заставка/брифинг, Realm, провинция мир/бой; окна
//     Save/Load и FUN_0820f500 — null, музыку не трогают); каждый такт — `tick(dt)`; флажок CD Tracks и .gamesettings —
//     `enable(on)`; громкость музыки порта (Settings порта; в оригинале её нет) — `volume(0…1)` прямо проигрывателю.

import { rndScaled, type RngState } from '../core/index.ts';
import { CD_RNG_INIT, CD_TRACKS_DEFAULT, NO_MUSIC_WINDOWS, POLL, SCREEN_MODE, STOP_MODE, TRACK_LISTS } from './music.gen.ts';

export { CD_TRACKS_DEFAULT, TRACK_LISTS };

/** Проигрыватель дорожек CD (шов с платформой). Номера — дорожки диска (2…8). */
export interface MusicPlayer {
  /** CDROMPLAYTRKIND t..t: играть дорожку t; `loop` — повтор силами проигрывателя (логика оригинала всегда false). */
  play(track: number, loop: boolean): void;
  /** CDROMSTOP. */
  stop(): void;
  /** CDROMPAUSE (оригинал не зовёт; платформе — например, вкладка скрыта). */
  pause(): void;
  /** CDROMRESUME. */
  resume(): void;
  /** Громкость 0…1 (порт; в оригинале недостижима). */
  volume(v: number): void;
  /** CDROMSUBCHNL → GetActualTrack: дорожка, пока играет или на паузе; иначе 0. */
  actualTrack(): number;
  /** Время для проигрывателя без своих часов (немой, записывающий): прошло dtUs. */
  advance?(dtUs: number): void;
}

/** Экран для музыки: места вызова FUN_081a3a70 (SCREEN_MODE). */
export type MusicScreen = keyof typeof SCREEN_MODE;

/** Строка журнала CD (как у эталона, без счётчиков кадров): поток, режим, CD Tracks, счётчик ГСЧ cCDPlayer, событие. */
export interface CdLogLine {
  ms: number;
  th: 'main' | 'cd';
  cat: number;
  on: boolean;
  rnd: number;
  ev: 'play' | 'stop' | 'subchnl' | 'tochdr' | 'cat';
  /** play — дорожка; subchnl — act (ответ GetActualTrack). */
  track?: number;
}

/** Состояние cCDPlayer (сериализуемое). */
export interface MusicState {
  /** +0x18 режим (STOP_MODE — стоп). */
  mode: number;
  /** +0x90 CD Tracks. */
  on: boolean;
  /** +0x7c ГСЧ cCDPlayer. */
  rng: RngState;
  /** Поток опроса: мкс с прошлой проверки. */
  pollUs: number;
  /** Мкс с создания (журнал). */
  nowUs: number;
}

const MS = 1000; // число: мкс в мс
const BYTE = 0xff; // число: индекс выбора — байт (and $0xff, 0x81a3c22: mov %al,%dl)
/** Период потока опроса cCDPlayer::vslot9: 50 × Sleep(100 000 мкс) 📖 §5. */
export const POLL_US = POLL.sleepUs * POLL.times;

/** Режим экрана (null — экран музыку не трогает). */
export function modeOf(screen: MusicScreen | null): number | null {
  return screen === null ? null : SCREEN_MODE[screen];
}

/** Экран провинции: бой (vslot43 hostilesPresent ∨ battleSituation) → режим боя, иначе мир (FUN_080bb590 0x80bbe54) 📖. */
export function provinceScreen(hostiles: boolean, battle: boolean): MusicScreen {
  return hostiles || battle ? 'battle' : 'province';
}

/** Окно cVOMissionInfo по ключу текста: MissionInfo_Show (брифинг — режим 2) или FUN_0820f500 (музыку не трогает) 📖. */
export function missionWindowScreen(text: string): MusicScreen | null {
  return NO_MUSIC_WINDOWS.some(p => text.startsWith(p)) ? null : 'briefing';
}

/** Экран оболочки → экран музыки. `shell` — экран порта (view/shell ScreenId); `window` — открытое окно миссии (ключ текста),
 *  оно модально и своим циклом ведёт режим (MissionInfo_Show) или никак (FUN_0820f500); `province` — бой в провинции. */
export function musicScreenOf(shell: string, o: { window?: string | null; hostiles?: boolean; battle?: boolean } = {}): MusicScreen | null {
  if (o.window != null) return missionWindowScreen(o.window);
  switch (shell) {
    case 'menu': return 'menu';
    case 'intro': return 'briefing'; // заставка Prophecy — MissionInfo_Show (cScenarioCampaign::vslot1 0x82297b0) 📖 ✅
    case 'realm': return 'realm';
    case 'game': return provinceScreen(!!o.hostiles, !!o.battle);
    default: return null; // load/save: свой модальный цикл без FUN_081a3a70 📖
  }
}

/** cCDPlayer::cCDPlayer: режим 4, CD Tracks вкл, ГСЧ с зерна, поток запущен. */
export function musicInit(): MusicState {
  return { mode: STOP_MODE, on: true, rng: { ...CD_RNG_INIT }, pollUs: 0, nowUs: 0 };
}

/** Немой проигрыватель: «диск» без звука, дорожки бесконечны (не кончаются — перевыбора нет). */
export function muteMusicPlayer(): MusicPlayer {
  let cur = 0;
  return {
    play: t => { cur = t; }, stop: () => { cur = 0; }, pause() {}, resume() {}, volume() {},
    actualTrack: () => cur,
  };
}

export type MusicCall = { op: 'play'; track: number; loop: boolean } | { op: 'stop' } | { op: 'pause' } | { op: 'resume' } | { op: 'volume'; v: number };

/** Записывающий проигрыватель со своими часами (advance): дорожка кончается через lengthUs(t) (нет длины — никогда). Пауза
 *  останавливает часы дорожки. Для тестов и сценариев. */
export function recordingMusicPlayer(lengthUs: (track: number) => number | null = () => null): MusicPlayer & { calls: MusicCall[] } {
  const calls: MusicCall[] = [];
  let cur = 0, left = 0, paused = false;
  return {
    calls,
    play: (t, loop) => { calls.push({ op: 'play', track: t, loop }); cur = t; left = lengthUs(t) ?? Infinity; paused = false; },
    stop: () => { calls.push({ op: 'stop' }); cur = 0; paused = false; },
    pause: () => { calls.push({ op: 'pause' }); if (cur) paused = true; },
    resume: () => { calls.push({ op: 'resume' }); paused = false; },
    volume: v => { calls.push({ op: 'volume', v }); },
    actualTrack: () => cur,
    advance: dt => { if (cur && !paused) { left -= dt; if (left <= 0) cur = 0; } },
  };
}

/** Музыка партии/оболочки: состояние cCDPlayer + проигрыватель + журнал. */
export class CdMusic {
  readonly state: MusicState;
  readonly log: CdLogLine[] = [];
  readonly player: MusicPlayer;
  private readonly keepLog: number;

  /** Конструктор cCDPlayer: CDROMSTOP (cVCD vslot +0x1c, 0x81a3630) 📖 ✅ первая строка журнала эталона. */
  constructor(player: MusicPlayer, opts: { keepLog?: number; state?: MusicState } = {}) {
    this.player = player;
    this.keepLog = opts.keepLog ?? Infinity;
    this.state = opts.state ?? musicInit();
    if (!opts.state) this.stopCd('main');
  }

  private put(th: CdLogLine['th'], ev: CdLogLine['ev'], track?: number): void {
    const m = this.state;
    const l: CdLogLine = { ms: Math.floor(m.nowUs / MS), th, cat: m.mode, on: m.on, rnd: m.rng.count, ev };
    if (track !== undefined) l.track = track;
    this.log.push(l);
    if (this.log.length > this.keepLog) this.log.splice(0, this.log.length - this.keepLog);
  }

  private stopCd(th: CdLogLine['th']): void { this.player.stop(); this.put(th, 'stop'); }

  private actual(th: CdLogLine['th']): number {
    const t = this.player.actualTrack();
    this.put(th, 'subchnl', t);
    return t;
  }

  /** FUN_081a3b80: выбор дорожки режима 📖 §3. */
  private pick(th: CdLogLine['th']): void {
    const m = this.state, list = TRACK_LISTS[m.mode] ?? [];
    const cur = this.actual(th);
    if (list.includes(cur)) return; // уже играет дорожка режима — не прерывать
    // VM_GetCDRomName() ≠ 0 — привод есть (в порте всегда: нет музыки — немой проигрыватель) ❓
    const i = rndScaled(m.rng, list.length) & BYTE;
    const t = list[i];
    if (t === undefined) return; // i = n (Rnd = 1.0): дорожки нет — ничего (0x81a3c54)
    this.put(th, 'tochdr'); // cVCD::Play → GetCDInfo (CDROMREADTOCHDR)
    this.player.play(t, false);
    this.put(th, 'play', t);
  }

  /** FUN_081a3a70(режим): каждый кадр цикла экрана 📖 §2. null — экран музыку не трогает. */
  frame(screen: MusicScreen | null): void {
    const mode = modeOf(screen);
    this.setMode(mode);
  }

  /** FUN_081a3a70 по номеру режима. */
  setMode(mode: number | null): void {
    const m = this.state;
    if (mode === null || mode === m.mode) return;
    m.mode = mode;
    this.put('main', 'cat');
    if (!m.on) return;
    if (mode === STOP_MODE) this.stopCd('main');
    else this.pick('main');
  }

  /** FUN_081a3ae0: CD Tracks (флажок Settings id 6; .gamesettings при новой партии и загрузке — FUN_0817b410) 📖 §4. */
  enable(on: boolean): void {
    const m = this.state;
    if (on === m.on) return;
    m.on = on;
    if (!on) {
      m.mode = STOP_MODE;
      this.put('main', 'cat');
      this.stopCd('main');
      return;
    }
    this.put('main', 'cat');
    if (m.mode === STOP_MODE) this.stopCd('main');
    else this.pick('main');
  }

  /** Поток cCDPlayer::vslot9: время идёт; каждые POLL.times × POLL.sleepUs — проверка конца дорожки 📖 §5. */
  tick(dtUs: number): void {
    const m = this.state;
    let left = dtUs;
    while (left > 0) {
      const step = Math.min(left, POLL_US - m.pollUs);
      this.player.advance?.(step);
      m.nowUs += step; m.pollUs += step; left -= step;
      if (m.pollUs >= POLL_US) { m.pollUs = 0; this.poll(); }
    }
  }

  /** Одна проверка потока (после сна): CD Tracks вкл (и DAT_084c9762 = 0 — всегда, его ставит мёртвый код), режим ≠ 4,
   *  GetActualTrack = 0 → выбор. */
  poll(): void {
    const m = this.state;
    if (!m.on || m.mode === STOP_MODE) return;
    if (this.actual('cd') === 0) this.pick('cd');
  }

  /** Деструктор (выход из игры, FUN_08145480): FUN_081a3a70(4), затем ещё CDROMSTOP 📖 §2. */
  shutdown(): void {
    this.setMode(STOP_MODE);
    this.stopCd('main');
  }

  /** Громкость музыки порта 0…1 — прямо проигрывателю (в оригинале CD volume недостижим ❓ §6). */
  volume(v: number): void { this.player.volume(v); }
}

/** Строка журнала CD — тот же вид, что у эталона (поля счётчиков кадров f/pf у порта нет). */
export function formatCdLine(l: CdLogLine): string {
  const head = `ms=${l.ms} th=${l.th} cat=${l.cat} on=${l.on ? 1 : 0} rnd=${l.rnd} ev=${l.ev}`;
  if (l.ev === 'play') return `${head} t0=${l.track} t1=${l.track}`;
  if (l.ev === 'subchnl') return `${head} act=${l.track}`;
  return head;
}

/** Разбор строки журнала CD (порта или эталона; поля эталона, которых нет у порта, отбрасываются). null — не событие. */
export function parseCdLine(s: string): CdLogLine | null {
  if (!s || s.startsWith('#')) return null;
  const f: Record<string, string> = {};
  for (const kv of s.trim().split(/\s+/)) { const i = kv.indexOf('='); if (i > 0) f[kv.slice(0, i)] = kv.slice(i + 1); }
  const ev = f.ev as CdLogLine['ev'];
  if (!['play', 'stop', 'subchnl', 'tochdr', 'cat'].includes(ev)) return null;
  const l: CdLogLine = { ms: Number(f.ms), th: f.th === 'cd' ? 'cd' : 'main', cat: Number(f.cat), on: f.on === '1', rnd: Number(f.rnd), ev };
  if (ev === 'play') l.track = Number(f.t0);
  if (ev === 'subchnl') l.track = Number(f.act);
  return l;
}
