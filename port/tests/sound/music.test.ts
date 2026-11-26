// Музыка (port/src/sound/music.ts) — правила cCDPlayer, по тесту на правило. Ссылки «§N» — stages/22-music/out/music-code.md.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { rndScaled } from '../../src/core/index.ts';
import {
  CdMusic, formatCdLine, missionWindowScreen, modeOf, musicInit, musicScreenOf, muteMusicPlayer, parseCdLine, provinceScreen,
  recordingMusicPlayer, TRACK_LISTS, type CdLogLine, type MusicPlayer,
} from '../../src/sound/index.ts';
import { CD_RNG_INIT, CD_TRACKS_DEFAULT, CD_VOLUME_RANGE, NO_MUSIC_WINDOWS, POLL, SCREEN_MODE, STOP_MODE } from '../../src/sound/music.gen.ts';
import { genMusic, JSON_PATH, OUT_PATH } from '../../../stages/22-music/src/gen_music.ts';

const SEC = 1_000_000; // число: мкс в секунде
const POLL_US = POLL.sleepUs * POLL.times;
const plays = (m: CdMusic) => m.log.filter(l => l.ev === 'play').map(l => l.track);
const evs = (m: CdMusic) => m.log.map(l => l.ev === 'play' || l.ev === 'subchnl' ? `${l.ev}:${l.track}` : l.ev);
/** Rnd() cCDPlayer подряд — те же значения, что у эталона (rnd= в журнале). */
const rndSeq = (n: number, k: number) => { const r = { ...CD_RNG_INIT }; return Array.from({ length: k }, () => rndScaled(r, n)); };

describe('таблица (music.gen.ts) — из дизассемблера, §2', () => {
  it('генератор воспроизводит файл из out/music-table.json', () => {
    expect(genMusic(JSON.parse(readFileSync(JSON_PATH, 'utf8')))).toBe(readFileSync(OUT_PATH, 'utf8'));
  });
  it('списки дорожек: меню 3, Realm 8, бой/брифинг 6 7, провинция 2 5; стоп 4 (конструктор 0x81a35a0) §2', () => {
    expect(TRACK_LISTS).toEqual([[3], [8], [6, 7], [2, 5]]);
    expect(STOP_MODE).toBe(4);
    expect(SCREEN_MODE).toMatchObject({ menu: 0, realm: 1, briefing: 2, battle: 2, province: 3 });
  });
  it('ГСЧ cCDPlayer: зерно 0x7b9f846, свой поток (не RandomServer) §7; опрос 50 × 100 мс §5; CD Tracks по умолчанию вкл §4', () => {
    expect(CD_RNG_INIT).toEqual({ count: 0, x: 0x7b9f846 });
    expect(POLL_US).toBe(5 * SEC);
    expect(CD_TRACKS_DEFAULT).toBe(true);
    expect(CD_VOLUME_RANGE).toEqual({ min: 0, max: 0xff });
  });
});

describe('экран → режим §2, §8', () => {
  it('экраны оболочки порта', () => {
    expect(musicScreenOf('menu')).toBe('menu');
    expect(musicScreenOf('intro')).toBe('briefing');
    expect(musicScreenOf('realm')).toBe('realm');
    expect(musicScreenOf('game')).toBe('province');
    expect(musicScreenOf('game', { hostiles: true })).toBe('battle');
    expect(musicScreenOf('game', { battle: true })).toBe('battle');
    expect(musicScreenOf('load')).toBeNull();
    expect(musicScreenOf('save')).toBeNull();
  });
  it('провинция: hostilesPresent ∨ battleSituation → бой (FUN_080bb590 0x80bbe54) §2', () => {
    expect(provinceScreen(false, false)).toBe('province');
    expect(provinceScreen(true, false)).toBe('battle');
    expect(provinceScreen(false, true)).toBe('battle');
  });
  it('окна миссий: MissionInfo_Show — брифинг (режим 2), FUN_0820f500 — музыку не трогают §8', () => {
    expect(missionWindowScreen('mission01_info')).toBe('briefing');
    expect(missionWindowScreen('mission06_info')).toBe('briefing');
    expect(missionWindowScreen('mission05_text_s0')).toBe('briefing');
    expect(missionWindowScreen('mission03_info')).toBeNull();
    expect(missionWindowScreen('missionSpain_info_0')).toBeNull();
    expect(missionWindowScreen('gameover_2')).toBeNull();
    expect(musicScreenOf('realm', { window: 'mission01_info' })).toBe('briefing');
    expect(musicScreenOf('game', { window: 'missionSpain_info_1' })).toBeNull();
    expect(NO_MUSIC_WINDOWS.length).toBe(3);
    expect(modeOf(null)).toBeNull();
    expect(modeOf('battle')).toBe(2);
  });
});

describe('cCDPlayer', () => {
  it('конструктор: режим 4, CD Tracks вкл, CDROMSTOP (cVCD vslot +0x1c, 0x81a3630) §2', () => {
    const p = recordingMusicPlayer();
    const m = new CdMusic(p);
    expect(m.state).toMatchObject({ mode: STOP_MODE, on: true, rng: CD_RNG_INIT });
    expect(p.calls).toEqual([{ op: 'stop' }]);
    expect(evs(m)).toEqual(['stop']);
  });

  it('смена режима — выбор: SUBCHNL, Rnd, TOCHDR, PLAYTRKIND t..t, один раз, без повтора (FUN_081a3a70 → FUN_081a3b80) §2 §3', () => {
    const p = recordingMusicPlayer();
    const m = new CdMusic(p);
    m.frame('menu');
    expect(evs(m)).toEqual(['stop', 'cat', 'subchnl:0', 'tochdr', 'play:3']);
    expect(p.calls.at(-1)).toEqual({ op: 'play', track: 3, loop: false });
    expect(m.state.rng.count).toBe(1);
    m.frame('menu'); m.frame(null); // тот же режим / экран без музыки — ничего
    expect(m.log.length).toBe(5);
  });

  it('индекс — (int)(Rnd()·n) с отсечением (RC=11, 0x81a3c11), заставка после меню — 7 (✅ эталон, prophecy.md п. 2) §3 §7', () => {
    expect(rndSeq(2, 3)).toEqual([0, 1, 1]); // Rnd 0.047, 0.791, 0.638
    const m = new CdMusic(recordingMusicPlayer());
    m.frame('menu'); m.frame('briefing'); m.frame('province');
    expect(plays(m)).toEqual([3, 7, 5]);
    expect(m.state.rng.count).toBe(3);
  });

  it('играет дорожка режима — не прерывать и Rnd не брать (бой после брифинга) §3', () => {
    const m = new CdMusic(recordingMusicPlayer());
    m.frame('menu'); m.frame('briefing');
    const n = m.log.length;
    m.frame('battle'); // режим тот же (2) — ничего
    expect(m.log.length).toBe(n);
    m.setMode(3); m.setMode(2); // 7 → провинция (новая) → бой
    expect(m.log.slice(n).filter(l => l.ev === 'subchnl').length).toBe(2);
  });

  it('Rnd() = 1.0 (x = 0xffffffff): индекс = n, дорожки нет — ничего не играет (0x81a3c54) §3', () => {
    const st = musicInit();
    st.rng = { count: 0, x: 0x80000000 }; // число: следующее x = 0xffffffff
    const p = recordingMusicPlayer();
    const m = new CdMusic(p, { state: st });
    m.frame('province');
    expect(p.calls).toEqual([]);
    expect(evs(m)).toEqual(['cat', 'subchnl:0']);
    expect(m.state.rng.count).toBe(1);
  });

  it('конец дорожки: опрос раз в 5 с, GetActualTrack = 0 → новый выбор из того же списка («зацикливание») §5', () => {
    const p = recordingMusicPlayer(t => (t === 3 ? 7 * SEC : null));
    const m = new CdMusic(p);
    m.frame('menu');
    m.tick(POLL_US - 1); // ещё не опрос
    expect(m.log.filter(l => l.th === 'cd')).toEqual([]);
    m.tick(1); // опрос 1 (5 с): играет
    expect(m.log.filter(l => l.th === 'cd').map(l => `${l.ev}:${l.track}`)).toEqual(['subchnl:3']);
    m.tick(POLL_US); // опрос 2 (10 с): дорожка кончилась в 7 с → выбор
    expect(m.log.filter(l => l.th === 'cd').map(l => l.ev === 'play' || l.ev === 'subchnl' ? `${l.ev}:${l.track}` : l.ev))
      .toEqual(['subchnl:3', 'subchnl:0', 'subchnl:0', 'tochdr', 'play:3']);
    expect(p.calls.filter(c => c.op === 'play').length).toBe(2);
  });

  it('опрос молчит при CD Tracks выкл и в режиме 4 §5', () => {
    const m = new CdMusic(recordingMusicPlayer());
    m.tick(POLL_US * 2); // режим 4 (до меню)
    expect(m.log.filter(l => l.th === 'cd')).toEqual([]);
    m.frame('menu');
    m.enable(false);
    m.tick(POLL_US * 2);
    expect(m.log.filter(l => l.th === 'cd')).toEqual([]);
    expect(m.state.pollUs).toBe(0);
    expect(m.state.nowUs).toBe(POLL_US * 4);
  });

  it('CD Tracks выкл: режим 4, CDROMSTOP; кадр экрана меняет режим без музыки; вкл — выбор (FUN_081a3ae0) §4', () => {
    const p = recordingMusicPlayer();
    const m = new CdMusic(p);
    m.frame('realm');
    m.enable(true); // уже вкл — ничего
    const n = m.log.length;
    m.enable(false);
    expect(m.state).toMatchObject({ mode: STOP_MODE, on: false });
    expect(p.calls.at(-1)).toEqual({ op: 'stop' });
    m.frame('realm');
    expect(m.state.mode).toBe(1);
    expect(m.log.slice(n).filter(l => l.ev !== 'cat').map(l => l.ev)).toEqual(['stop']);
    m.enable(true);
    expect(plays(m)).toEqual([8, 8]);
  });

  it('CD Tracks вкл в режиме 4 — только CDROMSTOP (FUN_081a3ae0, ветка this+0x18 = 4) §4', () => {
    const p = recordingMusicPlayer();
    const m = new CdMusic(p);
    m.enable(false); m.enable(true); // конструктор, выкл (CDROMSTOP всегда), вкл в режиме 4
    expect(p.calls.map(c => c.op)).toEqual(['stop', 'stop', 'stop']);
  });

  it('CD Tracks выкл — смена экрана не играет §4', () => {
    const p = recordingMusicPlayer();
    const m = new CdMusic(p);
    m.enable(false);
    m.frame('menu'); m.frame('realm');
    expect(p.calls.map(c => c.op)).toEqual(['stop', 'stop']); // конструктор и выкл
    expect(m.state.mode).toBe(1);
  });

  it('выход (деструктор FUN_08145480 → ~cCDPlayer): режим 4 и ещё CDROMSTOP §2', () => {
    const p = recordingMusicPlayer();
    const m = new CdMusic(p);
    m.frame('menu');
    m.shutdown();
    expect(p.calls.map(c => c.op)).toEqual(['stop', 'play', 'stop', 'stop']);
    expect(m.state.mode).toBe(STOP_MODE);
  });

  it('пауза и громкость: логика оригинала их не зовёт (мёртвый код 0x81a3c80/0x81a3cc0, ползунок CD не показан) §6', () => {
    const p = recordingMusicPlayer();
    const m = new CdMusic(p);
    m.frame('menu'); m.frame('briefing'); m.tick(POLL_US * 3); m.enable(false); m.enable(true);
    expect(p.calls.some(c => c.op === 'pause' || c.op === 'resume' || c.op === 'volume')).toBe(false);
    m.volume(0.5); // громкость порта — прямо проигрывателю
    expect(p.calls.at(-1)).toEqual({ op: 'volume', v: 0.5 });
  });

  it('журнал ограничен keepLog', () => {
    const m = new CdMusic(muteMusicPlayer(), { keepLog: 2 });
    m.frame('menu');
    expect(m.log.length).toBe(2);
  });
});

describe('проигрыватели', () => {
  it('немой: дорожка не кончается (перевыбора нет)', () => {
    const p: MusicPlayer = muteMusicPlayer();
    p.play(3, false);
    expect(p.actualTrack()).toBe(3);
    p.pause(); p.resume(); p.volume(1);
    p.stop();
    expect(p.actualTrack()).toBe(0);
    const m = new CdMusic(muteMusicPlayer());
    m.frame('menu'); m.tick(POLL_US * 10);
    expect(plays(m)).toEqual([3]);
  });
  it('записывающий: пауза останавливает часы дорожки', () => {
    const p = recordingMusicPlayer(() => 2 * SEC);
    p.play(5, false);
    p.pause(); p.advance!(3 * SEC);
    expect(p.actualTrack()).toBe(5);
    p.resume(); p.advance!(3 * SEC);
    expect(p.actualTrack()).toBe(0);
    p.pause(); // нет дорожки — пауза ничего
    expect(p.calls.map(c => c.op)).toEqual(['play', 'pause', 'resume', 'pause']);
  });
});

describe('журнал: вид строк эталона (out/oracle-cdlog.md)', () => {
  it('формат ↔ разбор; строки эталона читаются (лишние поля отброшены)', () => {
    const ls: CdLogLine[] = [
      { ms: 68, th: 'main', cat: 0, on: true, rnd: 1, ev: 'play', track: 3 },
      { ms: 5070, th: 'cd', cat: 0, on: true, rnd: 1, ev: 'subchnl', track: 3 },
      { ms: 1, th: 'main', cat: 4, on: false, rnd: 0, ev: 'stop' },
    ];
    for (const l of ls) expect(parseCdLine(formatCdLine(l))).toEqual(l);
    expect(parseCdLine('f=1 pf=0 ms=67 th=main cat=0 on=1 rnd=0 ev=subchnl st=0x15 trk=1 act=0 r=0'))
      .toEqual({ ms: 67, th: 'main', cat: 0, on: true, rnd: 0, ev: 'subchnl', track: 0 });
    expect(parseCdLine('f=1 pf=0 ms=68 th=main cat=0 on=1 rnd=1 ev=play t0=3 i0=0 t1=3 i1=0 r=0')?.track).toBe(3);
    expect(parseCdLine('# tracks')).toBeNull();
    expect(parseCdLine('')).toBeNull();
    expect(parseCdLine('ms=1 ev=volread')).toBeNull();
  });
});
