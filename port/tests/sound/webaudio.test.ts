// Микшер WebAudio (port/src/platform/webaudio.ts) на подделке AudioContext: autoplay (контекст — после жеста), ленивая
// загрузка и разбор wav загрузчиком этапа 2, громкости L/R канала и сползание (cSoundChannel_SoftwareMix::SetVolume —
// на 1 за отсчёт), мастер Soundfx·1/2 (cMixer::ConvertSW), «без звука». sound-code.md §1.
import { describe, expect, it } from 'vitest';
import { MIX_RATE, webAudioMixer, type AudioBuf, type AudioCtx, type AudioGain, type AudioNodeLike, type AudioParamLike, type AudioSrc } from '../../src/platform/webaudio.ts';
import { decodeWav, pageSound, soundInput, soundListenerOf } from '../../src/app/sound.ts';
import { gameFile } from '../lib/data.ts';
import { REGISTRY } from '../../src/registry.ts';
import { createShell, type ShellState } from '../../src/app/shell.ts';

type Ev = [string, number, number?];
function fakeCtx() {
  const log: string[] = [];
  let t = 0;
  const node = (name: string): AudioNodeLike => ({ connect: (d: unknown) => { log.push(`${name}→${(d as { name?: string }).name ?? '?'}`); return d; }, disconnect: () => {} });
  const param = (name: string): AudioParamLike & { ev: Ev[] } => {
    const p = { value: 1, ev: [] as Ev[],
      setValueAtTime(v: number, at: number) { p.ev.push(['set', v, at]); p.value = v; return p; },
      linearRampToValueAtTime(v: number, at: number) { p.ev.push(['ramp', v, at]); p.value = v; return p; },
      cancelScheduledValues() { return p; } };
    void name;
    return p;
  };
  const gains: (AudioGain & { name: string })[] = [], srcs: (AudioSrc & { started: boolean; stopped: boolean })[] = [];
  const ctx: AudioCtx & { resumed: number } = {
    get currentTime() { return t; }, sampleRate: MIX_RATE, destination: { name: 'out' }, resumed: 0,
    createBuffer(ch, len, rate): AudioBuf { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { duration: len / rate, getChannelData: (i: number) => d[i] }; },
    createBufferSource() { const s = { ...node('src'), buffer: null, loop: false, onended: null, started: false, stopped: false, start() { s.started = true; }, stop() { s.stopped = true; } } as AudioSrc & { started: boolean; stopped: boolean }; srcs.push(s); return s; },
    createGain() { const g = { ...node('gain'), name: `g${gains.length}`, gain: param('gain') }; gains.push(g); return g; },
    createChannelSplitter: () => node('split'), createChannelMerger: () => node('merge'),
    async resume() { ctx.resumed++; },
  };
  return { ctx, gains, srcs, log, at: (v: number) => { t = v; } };
}

const WAV = 'data/sounds/events/button1.wav';
const files = (): ((p: string) => Promise<Uint8Array>) => async p => gameFile(p);

describe('микшер WebAudio', () => {
  it('до жеста пользователя — тишина; unlock создаёт контекст 22050 Гц, мастер = Soundfx/256/2, «без звука» — 0', async () => {
    const f = fakeCtx();
    let made = 0;
    const m = webAudioMixer({ context: () => { made++; return f.ctx; }, read: files(), decode: decodeWav });
    m.master(200);
    m.play(1, 0, WAV, 100, 100, false);
    expect([m.unlocked, made, f.srcs.length]).toEqual([false, 0, 0]);
    m.unlock(); m.unlock();
    expect([m.unlocked, made, f.ctx.resumed]).toEqual([true, 1, 2]);
    const master = f.gains[0];
    expect(master.gain.value).toBeCloseTo(200 / 256 / 2);
    m.setMuted(true); expect(master.gain.value).toBe(0);
    m.setMuted(false); m.master(100); expect(master.gain.value).toBeCloseTo(100 / 256 / 2);
  });
  it('ленивая загрузка: первый play грузит и разбирает wav, звук стартует по готовности; длина — мкс', async () => {
    const f = fakeCtx();
    const m = webAudioMixer({ context: () => f.ctx, read: files(), decode: decodeWav });
    m.unlock();
    expect(m.lengthUs(WAV)).toBeNull();
    m.play(1, 3, WAV, 256, 128, false);
    await m.settled();
    expect(f.srcs).toHaveLength(1);
    expect(f.srcs[0].started).toBe(true);
    const n = decodeWav(gameFile(WAV));
    expect(m.lengthUs(WAV)).toBe(Math.round((n.channels[0].length / n.rate) * 1e6));
    // L/R — свои усиления канала: 256 → 1, 128 → 0,5
    const [gl, gr] = f.gains.slice(1, 3);
    expect([gl.gain.value, gr.gain.value]).toEqual([1, 0.5]);
    // повторный play того же файла — сразу (буфер готов); прежний источник канала снят
    m.play(1, 3, WAV, 10, 10, true);
    expect(f.srcs).toHaveLength(2);
    expect(f.srcs[0].stopped).toBe(true);
    expect(f.srcs[1].loop).toBe(true);
    m.stop(1, 3);
    expect(f.srcs[1].stopped).toBe(true);
    f.srcs[1].onended?.();
  });
  it('новая громкость сползает: рампа |Δ| отсчётов при 22050 Гц; больше 256 — обрезка', async () => {
    const f = fakeCtx();
    const m = webAudioMixer({ context: () => f.ctx, read: files(), decode: decodeWav });
    m.unlock();
    m.play(0, 0, WAV, 0, 0, false);
    f.at(1);
    m.volume(0, 0, 220, 300);
    const [gl, gr] = f.gains.slice(1, 3) as unknown as { gain: { ev: Ev[] } }[];
    expect(gl.gain.ev.at(-1)).toEqual(['ramp', 220 / 256, 1 + 220 / MIX_RATE]);
    expect(gr.gain.ev.at(-1)).toEqual(['ramp', 1, 1 + 256 / MIX_RATE]);
  });
  it('нет файла — молчит; канал занят другим до загрузки — старый запрос не стартует', async () => {
    const f = fakeCtx();
    const m = webAudioMixer({ context: () => f.ctx, read: async p => { if (p === 'x') throw new Error('нет'); return gameFile(p); }, decode: decodeWav });
    m.unlock();
    m.play(0, 0, 'x', 1, 1, false);
    m.play(0, 1, WAV, 1, 1, false);
    m.stop(0, 1);
    await m.settled();
    expect(f.srcs).toHaveLength(0);
  });
});

describe('звук страницы: связка с оболочкой (app/sound.ts)', () => {
  it('реестр страницы: sound=original — модуль звука с этим микшером', () => {
    const p = pageSound(files(), () => fakeCtx().ctx, REGISTRY);
    const s = p.registry.sound!.original();
    expect(s.impl).toBe('original');
  });
  it('слушатель — камера экрана провинции; не провинция — null', () => {
    const sh = createShell(1);
    expect(soundListenerOf(sh)).toBeNull();
    const g: ShellState = { ...sh, screen: 'game', prov: { view: { x: 10, y: 20 }, viewId: 1, panel: true, selectedMen: [], selectedBuilding: null } };
    expect(soundListenerOf(g)).toEqual({ view: 1, x: 10, y: 20, w: 640, h: 546 });
  });
  it('звуки интерфейса: нажатие кнопки (взведена в фокусе), ползунок времени — без звука, выделение людей', () => {
    const a = createShell(1);
    const b: ShellState = { ...a, buttons: { focus: 'x', armed: 'x' } };
    expect(soundInput(a, b)).toEqual([{ kind: 'button', id: 'x' }]); // id — свой AO у каждой кнопки
    expect(soundInput(b, b)).toEqual([]);
    // кнопка Pause Realm — cVOTime: щелчок (нажата — отжать без звука, иначе нажать)
    const ra: ShellState = { ...a, screen: 'realm' }, rb: ShellState = { ...ra, buttons: { focus: 'pause', armed: 'pause' } };
    expect(soundInput(ra, rb)).toEqual([{ kind: 'timeButton', act: 'click' }]);
    const c: ShellState = { ...a, sliderDrag: 50 };
    expect(soundInput(a, c)).toEqual([]); // ползунок времени Realm — без звука ✅ (этап 60, замечание 26)
    expect(soundInput(c, a)).toEqual([]);
    const prov = { view: { x: 0, y: 0 }, viewId: 0 as const, panel: false, selectedMen: [] as number[], selectedBuilding: null };
    const d: ShellState = { ...a, screen: 'game', prov }, e: ShellState = { ...d, prov: { ...prov, selectedMen: [3, 4] } };
    expect(soundInput(d, e)).toEqual([{ kind: 'select' }]);
    expect(soundInput(e, d)).toEqual([]);
    // смена вида (FUN_080befe0 по 0x2d): нажатие кнопки нового вида; F1–F3 — всегда (функции вида шлют 0x2d и без смены)
    const far: ShellState = { ...d, prov: { ...prov, viewId: 1 } };
    expect(soundInput(d, far)).toEqual([{ kind: 'button', id: 'prov-far' }]);
    expect(soundInput(far, far, { kind: 'key', code: 0x27, qualifier: 0 })).toEqual([{ kind: 'button', id: 'prov-far' }]);
    expect(soundInput(d, d, { kind: 'key', code: 0x26, qualifier: 1 })).toEqual([]); // Shift+F1 — справка
  });
});

describe('страница: модуль звука один на сессию, громкость меню — из .gamesettings', () => {
  it('AppSession: звук из набора модулей, master из хранилища; в меню часы звука идут; партии — тот же модуль', async () => {
    const { AppSession, GAMESETTINGS_PATH } = await import('../../src/app/session.ts');
    const { memoryStore } = await import('../../src/platform/store.ts');
    const { diskFiles } = await import('../../src/platform/node/disk.ts');
    const { writeGameSettings } = await import('../../src/core/index.ts');
    const { originalSound, recordingMixer } = await import('../../src/sound/index.ts');
    const saves = memoryStore();
    await saves.putMany([[GAMESETTINGS_PATH, writeGameSettings({ mouse: 0, value51: 80, volume: 77, ambient: 100, slots: new Array(17).fill(0), unkLast: 1 })]]);
    const rec = recordingMixer();
    const reg = { ...REGISTRY, sound: { original: () => originalSound({ mixer: rec }) } };
    const app = await AppSession.open(diskFiles(), 'sound=original', reg, saves);
    expect(rec.calls[0]).toEqual({ op: 'master', fx: 77 });
    app.input({ kind: 'move', x: 60, y: 261 }); app.tick(1000); // фокус кнопки — по кадру оболочки
    app.input({ kind: 'down', x: 60, y: 261, button: 0, qualifier: 0 });
    expect(app.sound!.log.some(l => l.srv === 0 && /button1/.test(l.file))).toBe(true); // кнопка меню — сервер интерфейса
    const noSound = await AppSession.open(diskFiles(), 'economy=stub', REGISTRY, saves);
    expect(noSound.sound).toBeNull();
  });
});
