// Каналы и вытеснение (port/src/sound/server.ts) против журналов эталона: тот же поток вызовов AO (адрес ao= — один AO) →
// тот же канал, вытесненный сэмпл и прежний канал. sound-code.md §1 (cSoundServer::GetFreeChannel libmvos+0x82ac0, Play
// +0x82b40, cSoundServerChannel::Play +0x82860) 📖; записи — stages/21-sound/out/records ✅.
import { describe, expect, it } from 'vitest';
import { aoOf, advance, freeChannel, newMixing, play, setVolume, stop, type Ao } from '../../src/sound/server.ts';
import { recordingMixer } from '../../src/sound/mixer.ts';
import { recordLines } from './lib.ts';
import { gameFile } from '../lib/data.ts';
import { parseWav } from '@loaders/formats/wav.ts';

const SAMPLE_RATE = 22050; // число: частота микшера OSS (cSoundCard_Linux, README)

/** Длина сэмпла в кадрах f эталона: shim микширует «затвором» по куску 2205 отсчётов (22050 Гц / 10) на кадр, поэтому сэмпл
 *  звучит ⌈отсчётов/2205⌉ кадров f (oracle-soundlog.md «Ограничения»). Отсчёты — заголовок wav (загрузчик этапа 2). */
const CHUNK = 2205; // число: кусок микшера 22050/10 (libmvos+0x92ba0, README)
const frames = new Map<string, number>();
function lengthF(file: string): number {
  let n = frames.get(file);
  if (n === undefined) { const w = parseWav(gameFile(file)); n = Math.ceil((w.frames * SAMPLE_RATE) / w.fmt.sampleRate / CHUNK); frames.set(file, n); }
  return n;
}

/** Прогнать запись через модель серверов: AO — по адресу ao=, громкость/приоритет — из строки, конец сэмпла — по длине wav.
 *  Вернуть число запусков и расхождения (канал, вытесненный, прежний канал). */
function replay(name: string): { n: number; diffs: string[] } {
  const m = newMixing(recordingMixer());
  const by = new Map<string, Ao>(), endF = new Map<Ao, number>();
  const diffs: string[] = [];
  let n = 0;
  for (const l of recordLines(name)) {
    for (const [a, e] of endF) if ((l.f ?? 0) >= e && a.ch >= 0) { m.servers[a.srv][a.ch] = null; a.ch = -1; endF.delete(a); }
    if (!l.ao) { if (l.ev === 'stopall') for (const chs of m.servers) chs.fill(null); continue; }
    let a = by.get(l.ao);
    if (!a) { a = aoOf(m, l.ao, l.file, l.srv, { L: l.L ?? 0, R: l.R ?? 0 }, l.pri ?? 0); by.set(l.ao, a); }
    if (l.ev === 'vol') { setVolume(m, a, { L: l.L!, R: l.R! }); continue; }
    if (l.ev === 'stop') { stop(m, a); continue; }
    if (l.ev === 'end') continue; // момент end — реальное время (не сверяется)
    a.L = l.L!; a.R = l.R!; a.pri = l.pri!;
    play(m, a, l.ev === 'loop');
    const got = m.log[m.log.length - 1];
    n++;
    if (got.ch >= 0 && l.ev === 'play') endF.set(a, (l.f ?? 0) + lengthF(l.file));
    const want = { ch: l.ch, evict: l.evict, was: l.was };
    const have = { ch: got.ch, evict: got.evict, was: got.was };
    if (JSON.stringify(want) !== JSON.stringify(have)) diffs.push(`${l.pf} ${l.file}: эталон ${JSON.stringify(want)}, порт ${JSON.stringify(have)}`);
  }
  return { n, diffs };
}

describe('серверы: 2 × 16 каналов, ключ pri·65536 + (L+R)/2, вытеснение (журнал эталона)', () => {
  it('menu-click, province (× 2 прогона): кнопки меню (srv 0), петли фона на каналах 0–2 — каналы и «was» совпали ✅', () => {
    for (const k of ['menu-click-1', 'menu-click-2', 'province-1', 'province-2']) {
      const r = replay(k);
      expect(r.n, k).toBeGreaterThanOrEqual(3);
      expect(r.diffs, k).toEqual([]);
    }
  });
  it('march-work: 20 откликов вытесняют фон (wind2 → parancs8 и т. д.), петли фона без канала (ch=−1) ✅', () => {
    for (const k of ['march-work-1', 'march-work-2']) {
      const r = replay(k);
      expect(r.n).toBeGreaterThan(100);
      expect(r.diffs).toEqual([]);
    }
  });
  it('GetFreeChannel: первый свободный; иначе наименьший ключ строго меньше нового (при равенстве — первый); нет — −1', () => {
    const ao = (key: number, ch: number): Ao => ({ id: String(ch), file: '', L: key, R: key, pri: 0, srv: 0, ch, loop: false, endsAt: Infinity });
    expect(freeChannel([ao(5, 0), null, ao(3, 2)], 100)).toBe(1);
    expect(freeChannel([ao(5, 0), ao(3, 1), ao(3, 2)], 100)).toBe(1);
    expect(freeChannel([ao(5, 0), ao(3, 1)], 3)).toBe(-1);
    expect(freeChannel([ao(5, 0), { ...ao(3, 1), ch: -1 }], 0)).toBe(1); // AO канала больше не звучит (+4 = 0) — свободен
  });
  it('конец сэмпла освобождает канал (Notify(0)); петля не кончается', () => {
    const m = newMixing(recordingMixer(), () => 1000);
    const a = aoOf(m, 'a', 'x.wav', 1, { L: 1, R: 1 }, 0), b = aoOf(m, 'b', 'y.wav', 1, { L: 1, R: 1 }, 0);
    play(m, a, false); play(m, b, true);
    advance(m, 999); expect(a.ch).toBe(0);
    advance(m, 1); expect([a.ch, b.ch]).toEqual([-1, 1]);
    expect(m.log.map(l => l.ev)).toEqual(['play', 'loop', 'end']);
  });
});
