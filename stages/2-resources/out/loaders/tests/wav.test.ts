import { beforeAll, describe, expect, test } from 'vitest';
import { parseWav, wavChannel } from '../src/formats/wav.ts';
import { lookup } from '../src/registry.ts';
import { readGameFile, requireGameDir } from '../src/node/gamedata.ts';
import { level1Row, prophecyResources } from '../src/node/level1.ts';

beforeAll(() => { requireGameDir(); });

describe('.wav (RIFF PCM)', () => {
  test('erdo.wav: fmt, data, LIST/INFO; раскладка, которую требует движок', () => {
    const w = parseWav(readGameFile('data/sounds/ambient/erdo.wav'));
    expect(w.fmt).toEqual({ format: 1, channels: 1, sampleRate: 22050, byteRate: 44100, blockAlign: 2, bitsPerSample: 16 });
    expect(w.samples.length).toBe(524288);
    expect(w.frames).toBe(262144);
    expect(w.info.map(i => i.id)).toEqual(['ICRD', 'IENG', 'ISFT']);
    expect(w.engineLayout).toBe(true);
    const ch = wavChannel(w, 0);
    expect(ch.length).toBe(w.frames);
    expect(ch.every(v => v >= -1 && v < 1)).toBe(true);
  });

  test('cue и adtl; 8 бит', () => {
    const w = parseWav(readGameFile('data/sounds/builds/boath.wav'));
    expect(w.cues).toHaveLength(2);
    expect(w.cues[0].chunk).toBe('data');
    expect(parseWav(readGameFile('data/sounds/men/stone/stone.wav')).fmt.bitsPerSample).toBe(8);
  });

  test('ошибки: размер RIFF, не PCM', () => {
    const b = readGameFile('data/sounds/men/stone/stone.wav').slice();
    expect(() => parseWav(b.subarray(0, b.length - 2))).toThrow(/RIFF/);
    b[20] = 2;
    expect(() => parseWav(b)).toThrow(/PCM/);
  });

  test('все .wav Prophecy — без ошибок и остатков, раскладка движка', () => {
    const paths = prophecyResources().filter(p => lookup(p)?.format === 'wav');
    expect(paths.length).toBe(31);
    for (const p of paths) {
      expect(level1Row(p).status, p).toBe('ok');
      expect(parseWav(readGameFile(p)).engineLayout, p).toBe(true);
    }
  });
});
