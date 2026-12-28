// Музыка (этап 22): проигрыватель на поддельных <audio> и AudioContext; хранилище IndexedDB на поддельной IDB.
import { describe, expect, it } from 'vitest';
import { browserMusicPlayer, MUSIC_VOL_MAX, webMusicPlayer, type MediaLike, type MusicCtx } from '../../src/platform/webmusic.ts';
import { memoryMusic, noMusic, type MusicSource } from '../../src/platform/music.ts';
import { idbMusicStore } from '../../src/platform/music-idb.ts';

class FakeMedia implements MediaLike {
  src = ''; loop = false; volume = 1; currentTime = 0; duration = NaN;
  onended: (() => void) | null = null; onerror: (() => void) | null = null;
  log: string[] = [];
  reject: unknown = null;
  async play() { this.log.push(`play ${this.src.slice(0, 5)} loop=${this.loop}`); if (this.reject) throw this.reject; this.duration = 120; }
  pause() { this.log.push('pause'); }
  load() { this.log.push('load'); }
  removeAttribute(n: string) { if (n === 'src') this.src = ''; }
}

function ctx() {
  const log: string[] = [];
  const gain = { gain: { value: 1 }, connect: (d: unknown) => { log.push(`gain→${String(d)}`); } };
  const c: MusicCtx = {
    destination: 'out',
    createMediaElementSource: () => ({ connect: () => { log.push('el→gain'); } }),
    createGain: () => gain,
    resume: async () => { log.push('resume'); },
  };
  return { c, log, gain };
}

const src = (): MusicSource => memoryMusic({ 2: { data: new Uint8Array([1]), type: 'audio/ogg' }, 3: { data: new Blob(['x']) } });

function setup(o: { context?: boolean; source?: MusicSource } = {}) {
  const media: FakeMedia[] = [];
  const missing: string[] = [], ended: number[] = [];
  const k = ctx();
  const p = webMusicPlayer({
    source: o.source ?? src(), media: () => { const m = new FakeMedia(); media.push(m); return m; },
    ...(o.context ? { context: () => k.c } : {}),
    onMissing: (t, why) => missing.push(`${t}: ${why}`), onEnded: t => ended.push(t),
  });
  return { p, media, missing, ended, k };
}

describe('проигрыватель музыки', () => {
  it('до жеста: play запоминает, элемента нет; unlock — создаёт и играет запомненное с начала', async () => {
    const { p, media } = setup();
    p.play(2, true);
    expect(media.length).toBe(0);
    expect(p.state()).toMatchObject({ status: 'playing', track: 2, loop: true, unlocked: false, position: 0, duration: 0 });
    p.unlock(); p.unlock();
    await p.settled();
    expect(media.length).toBe(1);
    expect(media[0].log).toEqual(['play blob: loop=true']);
    expect(p.state()).toMatchObject({ status: 'playing', unlocked: true, duration: 120 });
    expect(p.unlocked).toBe(true);
  });
  it('смена дорожки, пауза/дальше, стоп; один элемент на всё время', async () => {
    const { p, media } = setup();
    p.unlock();
    p.play(2, false); await p.settled();
    p.play(3, true); await p.settled();
    p.pause(); p.pause();
    expect(p.state().status).toBe('paused');
    p.resume(); p.resume(); await p.settled();
    expect(p.state().status).toBe('playing');
    media[0].currentTime = 42;
    expect(p.state().position).toBe(42);
    p.stop();
    expect(p.state()).toMatchObject({ status: 'stopped', track: null, position: 0 });
    expect(media.length).toBe(1);
    expect(media[0].log).toEqual(['pause', 'load', 'play blob: loop=false', 'pause', 'load', 'play blob: loop=true', 'pause', 'play blob: loop=true', 'pause', 'load']);
    p.resume(); // не на паузе — ничего
    expect(p.state().status).toBe('stopped');
  });
  it('дорожка без повтора доиграла — completed и onEnded; с повтором — loop у элемента', async () => {
    const { p, media, ended } = setup();
    p.unlock(); p.play(2, false); await p.settled();
    media[0].onended!();
    expect(p.state().status).toBe('completed');
    expect(ended).toEqual([2]);
    media[0].onended!(); // уже не играет
    expect(ended).toEqual([2]);
  });
  it('нет дорожки — тишина и onMissing; нет музыки вообще — то же; ошибка элемента / play — error', async () => {
    const { p, missing, media } = setup();
    p.unlock();
    p.play(5, true);
    expect(p.state()).toMatchObject({ status: 'error', track: 5, missing: [5] });
    expect(missing).toEqual(['5: memory']);
    p.play(2, true); await p.settled();
    media[0].onerror!();
    expect(p.state().status).toBe('error');
    expect(missing[1]).toMatch(/^2: memory: the track does not play/);
    media[0].onerror!(); // уже не играет — молча
    expect(missing.length).toBe(2);
    media[0].reject = new Error('NotSupportedError');
    p.play(3, false); await p.settled();
    expect(p.state().status).toBe('error');
    expect(missing[2]).toMatch(/NotSupportedError/);
    media[0].reject = null;
    p.play(2, false); await p.settled();
    p.pause(); media[0].reject = 'boom'; p.resume(); await new Promise(r => setTimeout(r, 0));
    expect(missing[3]).toMatch(/boom/);
    const none = setup({ source: noMusic('музыки нет: HTTP 404') });
    none.p.unlock(); none.p.play(3, true);
    expect(none.missing).toEqual(['3: музыки нет: HTTP 404']);
    expect(none.p.state().origin).toMatch(/404/);
  });
  it('источник бросает при open — error; play до готовности сменился — старое открытие освобождается', async () => {
    const released: string[] = [];
    let open!: (v: { url: string; type: string; release(): void }) => void;
    const slow: MusicSource = { ...noMusic('медленный'), tracks: () => [2, 3], has: () => true,
      open: t => t === 3 ? Promise.reject(new Error('сломан')) : new Promise(r => { open = r; }) };
    const { p, media, missing } = setup({ source: slow });
    p.unlock(); p.play(2, true);
    p.stop();
    open({ url: 'blob:x', type: 'audio/ogg', release: () => released.push('x') });
    await p.settled();
    expect(released).toEqual(['x']);
    expect(media[0].log).toEqual(['pause', 'load', 'pause', 'load']);
    p.play(3, true); await p.settled();
    expect(missing).toEqual(['3: сломан']);
  });
  it('пауза до жеста: после unlock дорожка открыта, но не играет; resume — играет', async () => {
    const { p, media } = setup();
    p.play(2, true); p.pause();
    p.unlock(); await p.settled();
    expect(media[0].log).toEqual([]);
    expect(media[0].src).toMatch(/^blob:/);
    p.resume(); await p.settled();
    expect(media[0].log).toEqual(['play blob: loop=true']);
  });
  it('громкость 0…255: без контекста — element.volume, с контекстом — Gain (MediaElementSource); вне диапазона — зажим', async () => {
    const a = setup();
    a.p.volume(51);
    a.p.unlock();
    expect(a.media[0].volume).toBeCloseTo(0.2);
    a.p.volume(999);
    expect(a.media[0].volume).toBe(1);
    expect(a.p.state().volume).toBe(999);
    const b = setup({ context: true });
    b.p.volume(0);
    b.p.unlock();
    expect(b.k.gain.gain.value).toBe(0);
    b.p.volume(MUSIC_VOL_MAX);
    expect(b.k.gain.gain.value).toBe(1);
    expect(b.media[0].volume).toBe(1);
    expect(b.k.log).toEqual(['el→gain', 'gain→out', 'resume']);
  });
  it('setSource: играющее стоп, missing сброшен, новые дорожки', async () => {
    const { p, media } = setup({ source: noMusic() });
    p.unlock(); p.play(2, true);
    expect(p.state().missing).toEqual([2]);
    p.setSource(src());
    expect(p.state()).toMatchObject({ status: 'stopped', missing: [], origin: 'memory' });
    p.play(2, true); await p.settled();
    expect(media[0].log.at(-1)).toBe('play blob: loop=true');
  });
  it('browserMusicPlayer: <audio> из глобального Audio', () => {
    const g = globalThis as { Audio?: unknown };
    const prev = g.Audio;
    g.Audio = FakeMedia;
    try {
      const p = browserMusicPlayer(src());
      p.unlock();
      expect(p.state().unlocked).toBe(true);
    } finally { g.Audio = prev; }
  });
});

// ---------------------------------------------------------------- поддельная IndexedDB (минимум, который зовёт music-idb.ts)

function fakeIdb(): IDBFactory {
  const dbs = new Map<string, Map<string, Map<unknown, unknown>>>();
  const later = (f: () => void) => setTimeout(f, 0);
  const request = <T>(run: () => T) => {
    const r = { result: undefined as T, error: null, onsuccess: null as null | (() => void), onerror: null as null | (() => void) };
    later(() => { try { r.result = run(); r.onsuccess?.(); } catch (e) { (r as { error: unknown }).error = e; r.onerror?.(); } });
    return r;
  };
  const dbObj = (stores: Map<string, Map<unknown, unknown>>) => ({
    createObjectStore: (n: string) => { stores.set(n, new Map()); },
    transaction(names: string[]) {
      const tx = { oncomplete: null as null | (() => void), onerror: null, onabort: null, error: null,
        objectStore: (n: string) => {
          if (!names.includes(n)) throw new Error('не в транзакции');
          const s = stores.get(n)!;
          return { get: (k: unknown) => request(() => s.get(k)), put: (v: unknown, k: unknown) => { s.set(k, v); }, clear: () => { s.clear(); } };
        } };
      later(() => tx.oncomplete?.());
      return tx;
    },
  });
  return {
    open(name: string) {
      const fresh = !dbs.has(name);
      if (fresh) dbs.set(name, new Map());
      const r = { result: dbObj(dbs.get(name)!), error: null, onsuccess: null as null | (() => void), onerror: null, onupgradeneeded: null as null | (() => void) };
      later(() => { if (fresh) r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    },
  } as unknown as IDBFactory;
}

describe('хранилище музыки в IndexedDB', () => {
  it('put/get Blob по номеру, мета, clear; своя база (не файлы игры); данные переживают повторное открытие', async () => {
    const idb = fakeIdb();
    const s = await idbMusicStore(undefined, idb);
    expect(s.kind).toBe('IndexedDB theocracy-music');
    expect(await s.get(2)).toBeUndefined();
    expect(await s.getMeta()).toBeUndefined();
    const b = new Blob(['abc']);
    await s.put(2, b);
    await s.setMeta({ manifestId: 'm', tracks: { 2: { status: 'ok', method: 'sha256', from: 'x.wav', type: 'audio/wav' } } });
    const s2 = await idbMusicStore('theocracy-music', idb);
    expect(await s2.get(2)).toBe(b);
    expect((await s2.getMeta())!.tracks[2].status).toBe('ok');
    await s2.clear();
    expect(await s.get(2)).toBeUndefined();
    expect(await s.getMeta()).toBeUndefined();
  });
});
