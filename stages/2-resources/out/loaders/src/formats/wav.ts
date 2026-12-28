// .wav: RIFF WAVE, PCM. Разобрано по файлам и коду libmvos (📖), проверено на всех 140 файлах data/.
//
//   0x00 "RIFF" u32 size (= длина файла − 8) "WAVE"
//   чанки: 4cc id, u32 size, данные size байт, байт выравнивания (0), если size нечётный.
//     "fmt " (16 байт): u16 format (1 = PCM), u16 channels, u32 sampleRate, u32 byteRate, u16 blockAlign, u16 bitsPerSample
//     "data": сэмплы (8 бит — беззнаковые, 16 бит — знаковые LE; каналы чередуются)
//     "LIST": 4cc тип + подчанки: INFO (ICRD дата, IENG автор, ISFT программа — строки с \0),
//             adtl (labl/note: u32 cueId + строка; ltxt: u32 cueId, u32 sampleLength, 4cc purpose,
//             u16 country, u16 language, u16 dialect, u16 codePage, [текст])
//     "cue ": u32 count + count × 24 байта (u32 id, u32 position, 4cc chunk, u32 chunkStart, u32 blockStart, u32 sampleOffset)
//   В файлах игры встречается порядок fmt, data, [LIST], [cue, LIST]. LIST/cue игре не нужны (метки Sound Forge).
//
// Родной загрузчик (libmvos.so.0.9):
//   cData_Sample::Load()             Load__12cData_Sample          0x506d0 — cFile::Load всего файла; sRiff::Filter («RIFF»);
//   sWave::Filter()                  Filter__5sWave                0x90540 — «WAVE» @8, «fmt » @12 (sWave::sFormat::Filter 0x904e0),
//                                                                             «data» @36 (sWave::sData::Filter 0x90510) — т. е.
//                                                                             движок требует fmt длиной 16 сразу за заголовком и data сразу за ним;
//   sWave::MakeSample(cSample&)      MakeSample__5sWaveR7cSample   0x905a0 — формат/частота/стерео и данные data → cSample.
// Уровень 2: сравнить данные cSample (адрес/длина = data) и формат (GetSampleRate/IsStereo/GetFormat) с `samples`/`fmt`.
// `engineLayout` — выполнено ли жёсткое требование движка (fmt @12 длиной 16, data @36).

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export interface WavFmt { format: number; channels: number; sampleRate: number; byteRate: number; blockAlign: number; bitsPerSample: number }
export interface WavCue { id: number; position: number; chunk: string; chunkStart: number; blockStart: number; sampleOffset: number }
export interface WavListItem { id: string; cueId?: number; text?: string; sampleLength?: number; purpose?: string; country?: number; language?: number; dialect?: number; codePage?: number }
export interface WavChunk { id: string; offset: number; size: number; padded: boolean }
export interface Wav {
  fmt: WavFmt;
  samples: Uint8Array;          // байты чанка data (подмассив файла)
  frames: number;               // число отсчётов на канал
  info: WavListItem[];          // LIST/INFO
  adtl: WavListItem[];          // LIST/adtl
  cues: WavCue[];
  chunks: WavChunk[];           // порядок чанков в файле
  engineLayout: boolean;
}

const fourcc = (r: ByteReader) => r.str(4, false);

function zstr(r: ByteReader, n: number, what: string): string {
  if (n === 0) return '';
  const at = r.pos;
  const s = r.str(n, false);
  const z = s.indexOf('\0');
  if (z < 0) throw new FormatError(`${what}: string without \\0`, at);
  if (/[^\0]/.test(s.slice(z))) throw new FormatError(`${what}: garbage after \\0`, at + z);
  return s.slice(0, z);
}

function readListItems(r: ByteReader, end: number, type: string): WavListItem[] {
  const items: WavListItem[] = [];
  while (r.pos < end) {
    const at = r.pos;
    if (end - r.pos < 8) throw new FormatError('truncated LIST subchunk', at);
    const id = fourcc(r); const size = r.u32();
    if (r.pos + size > end) throw new FormatError(`subchunk ${id} runs past LIST`, at);
    const stop = r.pos + size;
    if (type === 'INFO') items.push({ id, text: zstr(r, size, id) });
    else if (id === 'labl' || id === 'note') { const cueId = r.u32(); items.push({ id, cueId, text: zstr(r, size - 4, id) }); }
    else if (id === 'ltxt') {
      const it: WavListItem = { id, cueId: r.u32(), sampleLength: r.u32(), purpose: fourcc(r), country: r.u16(), language: r.u16(), dialect: r.u16(), codePage: r.u16() };
      it.text = zstr(r, size - 20, id);
      items.push(it);
    } else throw new FormatError(`unknown subchunk ${type}/${id}`, at);
    if (r.pos !== stop) throw new FormatError(`subchunk ${id}: parsed ${r.pos - at - 8} of ${size}`, at);
    if (size & 1) r.zeros(1);
  }
  return items;
}

export function readWav(r: ByteReader): Wav {
  r.expectMagic('RIFF');
  const riffSize = r.u32();
  if (riffSize + 8 !== r.length) throw new FormatError(`RIFF size ${riffSize} + 8 ≠ file length ${r.length}`, 4);
  r.expectMagic('WAVE');
  let fmt: WavFmt | undefined, samples: Uint8Array | undefined;
  const info: WavListItem[] = [], adtl: WavListItem[] = [], cues: WavCue[] = [], chunks: WavChunk[] = [];
  while (!r.eof) {
    const offset = r.pos;
    if (r.remaining < 8) throw new FormatError('truncated chunk header', offset);
    const id = fourcc(r); const size = r.u32();
    if (size > r.remaining) throw new FormatError(`chunk ${id}: size ${size} exceeds the remaining ${r.remaining}`, offset);
    const end = r.pos + size;
    if (id === 'fmt ') {
      if (size !== 16) throw new FormatError(`fmt is ${size} bytes long, expected 16`, offset);
      fmt = { format: r.u16(), channels: r.u16(), sampleRate: r.u32(), byteRate: r.u32(), blockAlign: r.u16(), bitsPerSample: r.u16() };
      if (fmt.format !== 1) throw new FormatError(`format ${fmt.format} is not PCM`, offset + 8);
      if (fmt.blockAlign !== fmt.channels * fmt.bitsPerSample / 8 || fmt.byteRate !== fmt.blockAlign * fmt.sampleRate)
        throw new FormatError('fmt: blockAlign/byteRate do not match the channels/bit depth/sample rate', offset + 8);
    } else if (id === 'data') {
      samples = r.take(size);
    } else if (id === 'LIST') {
      const type = fourcc(r);
      if (type === 'INFO') info.push(...readListItems(r, end, type));
      else if (type === 'adtl') adtl.push(...readListItems(r, end, type));
      else throw new FormatError(`unknown LIST/${type}`, offset);
    } else if (id === 'cue ') {
      const n = r.u32();
      if (4 + n * 24 !== size) throw new FormatError(`cue: ${n} points do not match size ${size}`, offset);
      for (let i = 0; i < n; i++) cues.push({ id: r.u32(), position: r.u32(), chunk: fourcc(r), chunkStart: r.u32(), blockStart: r.u32(), sampleOffset: r.u32() });
    } else throw new FormatError(`unknown chunk ${JSON.stringify(id)}`, offset);
    if (r.pos !== end) throw new FormatError(`chunk ${id}: parsed ${r.pos - offset - 8} of ${size}`, offset);
    const padded = (size & 1) === 1;
    if (padded) r.zeros(1);
    chunks.push({ id, offset, size, padded });
  }
  if (!fmt) throw new FormatError('no fmt chunk');
  if (!samples) throw new FormatError('no data chunk');
  if (samples.length % fmt.blockAlign) throw new FormatError(`data: ${samples.length} bytes is not a multiple of blockAlign ${fmt.blockAlign}`);
  const engineLayout = chunks[0]?.id === 'fmt ' && chunks[0].offset === 12 && chunks[1]?.id === 'data' && chunks[1].offset === 36;
  return { fmt, samples, frames: samples.length / fmt.blockAlign, info, adtl, cues, chunks, engineLayout };
}

export function parseWav(bytes: Uint8Array): Wav { return parseStrict(bytes, readWav, '.wav'); }

/** Отсчёты канала в [-1, 1] (для веба / проверки). */
export function wavChannel(w: Wav, ch: number): Float32Array {
  const out = new Float32Array(w.frames);
  const v = new DataView(w.samples.buffer, w.samples.byteOffset, w.samples.byteLength);
  const bps = w.fmt.bitsPerSample / 8;
  for (let i = 0; i < w.frames; i++) {
    const p = i * w.fmt.blockAlign + ch * bps;
    out[i] = bps === 1 ? (v.getUint8(p) - 128) / 128 : v.getInt16(p, true) / 32768;
  }
  return out;
}
