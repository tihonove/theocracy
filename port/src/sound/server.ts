// Серверы и каналы (libmvos: cSoundServer, cSoundServerChannel, cAO) — sound-code.md §1 📖, журнал эталона ✅.
// AO — «что играть»: сэмпл, громкость L/R, приоритет, канал (−1 — не звучит). Один AO звучит не больше чем на одном канале.

import { importance, type Vol } from './formulas.ts';
import type { SoundMixer } from './mixer.ts';
import type { SoundLogLine } from './log.ts';
import { SERVERS } from './table.gen.ts';

export interface Ao {
  id: string; file: string; L: number; R: number; pri: number;
  /** Сервер AO (SERVERS.ui / SERVERS.game). */
  srv: number;
  /** Канал, где звучит; −1 — не звучит (cAO +4 = 0). */
  ch: number;
  loop: boolean;
  /** Время запуска (мкс часов модуля): конец не-петли — запуск + длина сэмпла (длину спрашивают каждый ход: она может
   *  стать известна позже — сэмпл грузится лениво). */
  startedAt: number;
}

export interface Mixing {
  servers: (Ao | null)[][];
  aos: Map<string, Ao>;
  mixer: SoundMixer;
  log: SoundLogLine[];
  /** Кадр провинции для журнала (pf). */
  pf: number;
  /** Часы модуля, мкс (сумма dt тактов). */
  now: number;
  /** Длина сэмпла в мкс (нет — не кончается сам). */
  lengthUs(file: string): number | null;
}

export function newMixing(mixer: SoundMixer, lengthUs: (file: string) => number | null = () => null): Mixing {
  return {
    servers: Array.from({ length: SERVERS.count }, () => new Array<Ao | null>(SERVERS.channels).fill(null)),
    aos: new Map(), mixer, log: [], pf: 0, now: 0, lengthUs,
  };
}

/** AO по ключу: нет — создать (громкость и приоритет конструктора). */
export function aoOf(m: Mixing, id: string, file: string, srv: number, v: Vol, pri: number): Ao {
  let a = m.aos.get(id);
  if (!a) { a = { id, file, L: v.L, R: v.R, pri, srv, ch: -1, loop: false, startedAt: 0 }; m.aos.set(id, a); }
  return a;
}

const keyOf = (a: Ao) => importance(a.pri, a.L, a.R);
const bound = (m: Mixing, srv: number, k: number): Ao | null => { const a = m.servers[srv][k]; return a && a.ch === k ? a : null; };

/** cSoundServer::GetFreeChannel libmvos+0x82ac0 📖 ✅: первый свободный; иначе канал с наименьшим ключом строго меньше `limit`
 *  (при равенстве — первый); нет — −1. */
export function freeChannel(chs: readonly (Ao | null)[], limit: number): number {
  let best = -1, bestKey = 0;
  for (let i = 0; i < chs.length; i++) {
    const a = chs[i];
    if (!a || a.ch !== i) return i;
    const k = keyOf(a);
    if (k < limit && (best < 0 || k < bestKey)) { best = i; bestKey = k; }
  }
  return best;
}

/** cSoundServer::Play / PlayLoop (libmvos+0x82b40 / +0x82ba0) → cSoundServerChannel::Play: канал по ключу; прежний звук канала
 *  и прежний канал этого AO снимаются; с начала. Нет канала — звук не играет (ch=−1 в журнале). */
export function play(m: Mixing, a: Ao, loop: boolean): void {
  const chs = m.servers[a.srv];
  const k = freeChannel(chs, keyOf(a));
  const line: SoundLogLine = { pf: m.pf, ev: loop ? 'loop' : 'play', srv: a.srv, ch: k, file: a.file, L: a.L, R: a.R, pri: a.pri, key: keyOf(a), evict: '-', was: a.ch };
  if (k < 0) { m.log.push(line); return; }
  const old = bound(m, a.srv, k);
  if (old && old !== a) { old.ch = -1; line.evict = old.file; } else if (old === a) line.evict = 'self';
  if (a.ch >= 0 && a.ch !== k) { chs[a.ch] = null; m.mixer.stop(a.srv, a.ch); }
  chs[k] = a; a.ch = k; a.loop = loop; a.startedAt = m.now;
  m.mixer.play(a.srv, k, a.file, a.L, a.R, loop);
  m.log.push(line);
}

/** cAO::SetVolume libmvos+0x82840: меняет и звучащий канал (журнал — только если звучит и громкость другая). */
export function setVolume(m: Mixing, a: Ao, v: Vol): void {
  const changed = a.L !== v.L || a.R !== v.R;
  a.L = v.L; a.R = v.R;
  if (a.ch >= 0 && changed) {
    m.mixer.volume(a.srv, a.ch, v.L, v.R);
    m.log.push({ pf: m.pf, ev: 'vol', srv: a.srv, ch: a.ch, file: a.file, L: v.L, R: v.R });
  }
}

/** cAO::Stop libmvos+0x82820: звучит — снять канал (журнал — только у звучавшего). */
export function stop(m: Mixing, a: Ao): void {
  if (a.ch < 0) return;
  m.servers[a.srv][a.ch] = null;
  m.mixer.stop(a.srv, a.ch);
  m.log.push({ pf: m.pf, ev: 'stop', srv: a.srv, ch: a.ch, file: a.file });
  a.ch = -1;
}

/** Ход часов: не-петли, чья длина вышла, освобождают канал (cSoundServerChannel::Notify(0) — «доиграл»; журнал — end). */
export function advance(m: Mixing, dtUs: number): void {
  m.now += dtUs;
  m.servers.forEach((chs, srv) => chs.forEach((a, k) => {
    if (!a || a.ch !== k || a.loop) return;
    const len = m.lengthUs(a.file);
    if (len !== null && a.startedAt + len <= m.now) {
      chs[k] = null; a.ch = -1;
      m.log.push({ pf: m.pf, ev: 'end', srv, ch: k, file: a.file });
    }
  }));
}
