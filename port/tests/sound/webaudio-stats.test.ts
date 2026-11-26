// Микшер WebAudio: сводка для проверки страницы (stats — Playwright, __theo.audio): контекст, мастер, голоса.
import { describe, expect, it } from 'vitest';
import { webAudioMixer, type AudioCtx } from '../../src/platform/webaudio.ts';

function fake(): AudioCtx & { state: string } {
  const node = () => ({ connect: (d: unknown) => d, disconnect: () => {} });
  const param = () => ({ value: 1, setValueAtTime() { return this; }, linearRampToValueAtTime() { return this; }, cancelScheduledValues() { return this; } });
  const ctx = {
    currentTime: 0, sampleRate: 22050, destination: {}, state: 'suspended', // число: частота микшера
    createBuffer: (_c: number, n: number) => ({ duration: n / 22050, getChannelData: () => new Float32Array(n) }), // число: то же
    createBufferSource: () => ({ ...node(), buffer: null, loop: false, onended: null, start() {}, stop() {} }),
    createGain: () => ({ ...node(), gain: param() }),
    createChannelSplitter: node, createChannelMerger: node,
    async resume() { ctx.state = 'running'; },
  };
  return ctx as unknown as AudioCtx & { state: string };
}

describe('webAudioMixer.stats', () => {
  it('до жеста — контекста нет; после — состояние контекста, мастер и усиление; запущенные голоса', async () => {
    const c = fake();
    const m = webAudioMixer({ context: () => c, read: async () => new Uint8Array(4), decode: () => ({ rate: 22050, channels: [new Float32Array(100)] }) }); // число: подделка сэмпла
    m.master(128); // число: Soundfx
    expect(m.stats()).toEqual({ state: 'none', fx: 128, gain: 128 / 256 / 2, playing: 0, started: 0 }); // число: мастер/256/2
    m.unlock();
    await Promise.resolve();
    m.play(1, 0, 'a.wav', 256, 256, true); // число: громкость канала
    await m.settled();
    expect(m.stats()).toMatchObject({ state: 'running', playing: 1, started: 1 });
    m.stop(1, 0);
    expect(m.stats().playing).toBe(0);
  });
});
