// Сверка логики музыки с журналом CD эталона (stages/22-music/out/records/*.cd.log, формат — out/oracle-cdlog.md).
//
// Вход порта — только то, что видит оболочка: шаги записи (экраны и CD Tracks вкл/выкл, строка «# steps» — сценарий эталона),
// время шагов и моменты опроса потока. Время шага берётся из эталона: шаг применяется, когда эталон показал смену режима/флажка
// (первая строка главного потока с другими cat/on); опрос — когда в журнале эталона строка потока (th=cd) после паузы. Всё
// остальное — что спросить у привода, какой Rnd, какая дорожка, CDROMSTOP — считает порт и сверяется строка в строку:
// поток, событие, дорожка (play — t0, subchnl — ответ GetActualTrack), режим, флажок, счётчик ГСЧ cCDPlayer.
// Привод порта — записывающий проигрыватель с длинами дорожек из заголовка записи: подмена dspshim (THEO_CD_TIMEEND=1) сообщает
// конец дорожки, когда прошло nsec·1000/75 мс (stages/0-oracle/src/env/shim/dspshim.c, poll_player).
import { CdMusic, parseCdLine, recordingMusicPlayer, type CdLogLine, type MusicScreen } from '../../src/sound/index.ts';
import { SCREEN_MODE } from '../../src/sound/music.gen.ts';

const MS = 1000; // число: мкс в мс
const SECTORS_PER_SEC = 75; // число: секторов CD-DA в секунду
const POLL_GAP_MS = 1000; // число: строки потока ближе этого — один опрос (опрос + выбор идут подряд, < 1 мс)

export interface Record {
  name: string;
  steps: string[];
  /** Длина дорожки в секторах (заголовок «# tracks»). */
  sectors: Map<number, number>;
  lines: CdLogLine[];
}

export function parseRecord(name: string, text: string): Record {
  const steps: string[] = [], sectors = new Map<number, number>(), lines: CdLogLine[] = [];
  for (const s of text.split('\n')) {
    if (s.startsWith('# steps ')) steps.push(...s.slice('# steps '.length).trim().split(/\s+/));
    else if (s.startsWith('# tracks ')) for (const t of s.slice('# tracks '.length).trim().split(/\s+/)) {
      const [n, , len] = t.split(':');
      sectors.set(Number(n), Number(len));
    }
    else { const l = parseCdLine(s); if (l) lines.push(l); }
  }
  return { name, steps, sectors, lines };
}

export interface Mismatch { at: number; oracle: string; port: string }
export interface ReplayResult { compared: number; mismatches: Mismatch[]; port: CdLogLine[]; extra: CdLogLine[]; stepsLeft: string[] }

const key = (l: CdLogLine, o?: CdLogLine) =>
  `${l.th} ${l.ev}${l.track !== undefined ? `:${l.track}` : ''} cat=${o && o.cat < 0 ? '-' : l.cat} on=${o && o.cat < 0 ? '-' : l.on ? 1 : 0} rnd=${l.rnd}`;

export function replay(r: Record): ReplayResult {
  const player = recordingMusicPlayer(t => { const n = r.sectors.get(t); return n === undefined ? null : Math.floor(n * MS / SECTORS_PER_SEC) * MS; });
  const t0 = r.lines[0]?.ms ?? 0;
  const m = new CdMusic(player);
  const steps = [...r.steps];
  let screen: MusicScreen | null = null, nowMs = t0, lastCd = -Infinity, pi = 0;
  const mismatches: Mismatch[] = [];
  let compared = 0;
  const portEvents = () => m.log.filter(l => l.ev !== 'cat');
  const advance = (ms: number) => { if (ms > nowMs) { player.advance!((ms - nowMs) * MS); m.state.nowUs += (ms - nowMs) * MS; nowMs = ms; } };
  const step = () => {
    const s = steps.shift();
    if (s === undefined) return false;
    if (s === 'on' || s === 'off') m.enable(s === 'on');
    else { screen = s as MusicScreen; m.frame(screen); }
    return true;
  };
  for (const o of r.lines) {
    advance(o.ms);
    if (o.th === 'main' && o.cat >= 0 && (o.cat !== m.state.mode || o.on !== m.state.on)) {
      // кадр того же экрана вернул режим (после выкл CD Tracks) — не шаг; иначе следующий шаг сценария
      if (screen && o.on === m.state.on && o.cat === SCREEN_MODE[screen]) m.frame(screen);
      else for (let k = 0; k < 4 && (o.cat !== m.state.mode || o.on !== m.state.on); k++) if (!step()) break;
    }
    if (o.th === 'cd') {
      if (o.ms - lastCd > POLL_GAP_MS) m.poll();
      lastCd = o.ms;
    }
    if (o.ev === 'cat') continue;
    const pe = portEvents();
    const p = pe[pi++];
    compared++;
    if (!p || key(p, o) !== key(o, o)) mismatches.push({ at: o.ms - t0, oracle: key(o, o), port: p ? key(p, o) : '—' });
  }
  return { compared, mismatches, port: m.log, extra: portEvents().slice(pi), stepsLeft: steps };
}
