// Этап 61: упаковщик WebM (Matroska/EBML): дорожки видео (VP8/VP9) и аудио (Opus), кластеры с SimpleBlock
// с перемежением по времени, Cues и Duration (чтобы <video> знал длительность и перематывал).
// Потоковый: готовые кластеры отдаются колбэком по мере поступления; заголовок (EBML + Segment + SeekHead + Info +
// Tracks) — в finish(), когда известны длительность и размер: файл = head + кластеры по порядку + tail (Cues).
// Размер head от длительности не зависит (поля фиксированной ширины) — позиции кластеров считаются заранее.

export interface WebmVideoTrack { codec: 'V_VP8' | 'V_VP9' | 'V_AV1'; width: number; height: number; frameDurationNs?: number }
export interface WebmAudioTrack { codec: 'A_OPUS'; sampleRate: number; channels: number; codecPrivate: Uint8Array; codecDelayNs: number; seekPreRollNs: number }
export interface WebmTracks { video?: WebmVideoTrack; audio?: WebmAudioTrack }

const ID = {
  EBML: 0x1a45dfa3, EBMLVersion: 0x4286, EBMLReadVersion: 0x42f7, EBMLMaxIDLength: 0x42f2, EBMLMaxSizeLength: 0x42f3,
  DocType: 0x4282, DocTypeVersion: 0x4287, DocTypeReadVersion: 0x4285,
  Segment: 0x18538067, SeekHead: 0x114d9b74, Seek: 0x4dbb, SeekID: 0x53ab, SeekPosition: 0x53ac,
  Info: 0x1549a966, TimecodeScale: 0x2ad7b1, Duration: 0x4489, MuxingApp: 0x4d80, WritingApp: 0x5741,
  Tracks: 0x1654ae6b, TrackEntry: 0xae, TrackNumber: 0xd7, TrackUID: 0x73c5, TrackType: 0x83, FlagLacing: 0x9c,
  CodecID: 0x86, CodecPrivate: 0x63a2, CodecDelay: 0x56aa, SeekPreRoll: 0x56bb, DefaultDuration: 0x23e383,
  Video: 0xe0, PixelWidth: 0xb0, PixelHeight: 0xba, Audio: 0xe1, SamplingFrequency: 0xb5, Channels: 0x9f,
  Cluster: 0x1f43b675, Timecode: 0xe7, SimpleBlock: 0xa3,
  Cues: 0x1c53bb6b, CuePoint: 0xbb, CueTime: 0xb3, CueTrackPositions: 0xb7, CueTrack: 0xf7, CueClusterPosition: 0xf1,
  Void: 0xec,
} as const;
export const WEBM_IDS = ID;

// ---------- EBML ----------
type Part = Uint8Array;
function idBytes(id: number): Part {
  const n = id > 0xffffff ? 4 : id > 0xffff ? 3 : id > 0xff ? 2 : 1;
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i++) b[i] = (id / 2 ** (8 * (n - 1 - i))) & 0xff;
  return b;
}
/** Размер элемента как vint; width — фиксированная ширина (1..8), иначе минимальная. */
export function vint(v: number, width?: number): Part {
  let n = width ?? 1;
  if (!width) while (v >= 2 ** (7 * n) - 1) n++;
  const b = new Uint8Array(n);
  let x = v;
  for (let i = n - 1; i >= 0; i--) { b[i] = x % 256; x = Math.floor(x / 256); }
  b[0] |= 0x80 >> (n - 1);
  return b;
}
function uintBytes(v: number, width?: number): Part {
  let n = width ?? 1;
  if (!width) while (v >= 2 ** (8 * n)) n++;
  const b = new Uint8Array(n);
  let x = v;
  for (let i = n - 1; i >= 0; i--) { b[i] = x % 256; x = Math.floor(x / 256); }
  return b;
}
function join(parts: Part[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const r = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { r.set(p, o); o += p.length; }
  return r;
}
const el = (id: number, ...body: Part[]): Part => { const d = join(body); return join([idBytes(id), vint(d.length), d]); };
const u = (id: number, v: number, width?: number) => el(id, uintBytes(v, width));
const f64 = (id: number, v: number) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return el(id, b); };
const str = (id: number, s: string) => el(id, new TextEncoder().encode(s));

/** OpusHead (RFC 7845, 5.1) — CodecPrivate дорожки Opus. */
export function opusHead(channels: number, preSkip: number, inputRate: number): Uint8Array {
  const b = new Uint8Array(19), d = new DataView(b.buffer);
  b.set(new TextEncoder().encode('OpusHead'));
  b[8] = 1; b[9] = channels;
  d.setUint16(10, preSkip, true); d.setUint32(12, inputRate, true); d.setInt16(16, 0, true); b[18] = 0;
  return b;
}

interface Block { track: number; tsMs: number; key: boolean; data: Uint8Array }

export class WebmMuxer {
  private tracks: WebmTracks;
  private vTrack = 0; private aTrack = 0;
  private queue: Block[][] = [[], [], []]; // по номеру дорожки
  private cluster: Part[] = [];
  private clusterTs = -1; private clusterBytes = 0; private clusterHasKey = false;
  private written = 0; // байт кластеров отдано (позиция от начала данных Segment = headSize + written)
  private cues: { ts: number; pos: number }[] = [];
  private lastTs = 0;
  readonly headSize: number;
  /** Смещение первого кластера от начала данных Segment (позиции в SeekHead и Cues считаются от него). */
  private dataOff: number;
  /** Длина кластера, после которой начинается новый (мс). */
  maxClusterMs = 5000;

  private onChunk: (c: Uint8Array) => void;
  constructor(tracks: WebmTracks, onChunk: (c: Uint8Array) => void) {
    this.tracks = tracks;
    this.onChunk = onChunk;
    let n = 1;
    if (tracks.video) this.vTrack = n++;
    if (tracks.audio) this.aTrack = n++;
    this.headSize = this.segmentHead(0, 0).length;
    this.dataOff = this.headSize - 12; // ID Segment (4) + размер (8)
  }

  /** Кадр видео: время в микросекундах. */
  addVideo(data: Uint8Array, tsUs: number, key: boolean): void { this.add({ track: this.vTrack, tsMs: Math.round(tsUs / 1000), key, data }); }
  /** Пакет аудио: время в микросекундах (все пакеты Opus — ключевые). */
  addAudio(data: Uint8Array, tsUs: number): void { this.add({ track: this.aTrack, tsMs: Math.round(tsUs / 1000), key: true, data }); }

  private add(b: Block): void {
    this.queue[b.track].push(b);
    this.drain(false);
  }

  /** Выпустить блоки по времени, пока у каждой дорожки есть что-то в очереди (перемежение). */
  private drain(all: boolean): void {
    const live = [this.vTrack, this.aTrack].filter(t => t > 0);
    for (;;) {
      let best = -1;
      for (const t of live) {
        const q = this.queue[t];
        if (!q.length) { if (!all) return; continue; }
        if (best < 0 || q[0].tsMs < this.queue[best][0].tsMs) best = t;
      }
      if (best < 0) return;
      this.write(this.queue[best].shift()!);
    }
  }

  private write(b: Block): void {
    const videoKey = b.track === this.vTrack && b.key;
    // новый кластер — на каждом ключевом кадре видео (точка перемотки) и по длине
    const startNew = this.clusterTs < 0 || b.tsMs - this.clusterTs > 32767 || videoKey || b.tsMs - this.clusterTs >= this.maxClusterMs;
    if (startNew) {
      this.closeCluster();
      const first = this.written === 0;
      this.clusterTs = b.tsMs;
      this.clusterHasKey = videoKey || !this.vTrack || first;
      this.cues.push({ ts: first ? 0 : b.tsMs, pos: this.dataOff + this.written });
    }
    const hdr = new Uint8Array(4);
    hdr[0] = 0x80 | b.track;
    new DataView(hdr.buffer).setInt16(1, b.tsMs - this.clusterTs);
    hdr[3] = b.key ? 0x80 : 0;
    const blk = join([idBytes(ID.SimpleBlock), vint(4 + b.data.length), hdr, b.data]);
    this.cluster.push(blk);
    this.clusterBytes += blk.length;
    this.lastTs = Math.max(this.lastTs, b.tsMs);
  }

  private closeCluster(): void {
    if (this.clusterTs < 0) return;
    const body = [u(ID.Timecode, this.clusterTs), ...this.cluster];
    const c = el(ID.Cluster, ...body);
    if (!this.clusterHasKey) { /* кластер без ключевого кадра видео — не точка перемотки */ this.cues.pop(); }
    this.written += c.length;
    this.onChunk(c);
    this.cluster = []; this.clusterBytes = 0; this.clusterTs = -1;
  }

  /** Конец: досбросить очереди и последний кластер; вернуть head (в начало файла) и tail (Cues, в конец). */
  finish(durationMs?: number): { head: Uint8Array; tail: Uint8Array; durationMs: number } {
    this.drain(true);
    this.closeCluster();
    const dur = durationMs ?? this.lastTs;
    const tail = el(ID.Cues, ...this.cues.map(c => el(ID.CuePoint, u(ID.CueTime, c.ts),
      el(ID.CueTrackPositions, u(ID.CueTrack, this.vTrack || this.aTrack), u(ID.CueClusterPosition, c.pos)))));
    const head = this.segmentHead(dur, this.dataOff + this.written, tail.length);
    if (head.length !== this.headSize) throw new Error('webm: размер заголовка изменился');
    return { head: join([ebmlHeader(), head]), tail, durationMs: dur };
  }

  /** Segment (размер 8 байт) + SeekHead + Info + Tracks; позиции — фиксированной ширины. */
  private segmentHead(durationMs: number, cuesPos: number, cuesLen = 0): Uint8Array {
    const info = el(ID.Info, u(ID.TimecodeScale, 1_000_000), str(ID.MuxingApp, 'theocracy-web'), str(ID.WritingApp, 'theocracy-web'),
      f64(ID.Duration, durationMs));
    const entries: Part[] = [];
    const t = this.tracks;
    if (t.video) entries.push(el(ID.TrackEntry, u(ID.TrackNumber, this.vTrack), u(ID.TrackUID, this.vTrack), u(ID.TrackType, 1),
      u(ID.FlagLacing, 0), str(ID.CodecID, t.video.codec),
      ...(t.video.frameDurationNs ? [u(ID.DefaultDuration, Math.round(t.video.frameDurationNs))] : []),
      el(ID.Video, u(ID.PixelWidth, t.video.width), u(ID.PixelHeight, t.video.height))));
    if (t.audio) entries.push(el(ID.TrackEntry, u(ID.TrackNumber, this.aTrack), u(ID.TrackUID, this.aTrack), u(ID.TrackType, 2),
      u(ID.FlagLacing, 0), str(ID.CodecID, t.audio.codec), el(ID.CodecPrivate, t.audio.codecPrivate),
      u(ID.CodecDelay, Math.round(t.audio.codecDelayNs)), u(ID.SeekPreRoll, Math.round(t.audio.seekPreRollNs)),
      el(ID.Audio, f64(ID.SamplingFrequency, t.audio.sampleRate), u(ID.Channels, t.audio.channels))));
    const tracks = el(ID.Tracks, ...entries);
    // SeekHead фиксированной длины: позиции — 8 байт
    const seek = (id: number, pos: number) => el(ID.Seek, el(ID.SeekID, idBytes(id)), u(ID.SeekPosition, pos, 8));
    const seekLen = el(ID.SeekHead, seek(ID.Info, 0), seek(ID.Tracks, 0), seek(ID.Cues, 0)).length;
    const seekHead = el(ID.SeekHead, seek(ID.Info, seekLen), seek(ID.Tracks, seekLen + info.length), seek(ID.Cues, cuesPos));
    const body = join([seekHead, info, tracks]);
    const segSize = cuesPos ? cuesPos + cuesLen : 0;
    return join([idBytes(ID.Segment), vint(segSize, 8), body]);
  }
}

function ebmlHeader(): Uint8Array {
  return el(ID.EBML, u(ID.EBMLVersion, 1), u(ID.EBMLReadVersion, 1), u(ID.EBMLMaxIDLength, 4), u(ID.EBMLMaxSizeLength, 8),
    str(ID.DocType, 'webm'), u(ID.DocTypeVersion, 4), u(ID.DocTypeReadVersion, 2));
}

// ---------- разбор (для тестов и проверки собственного вывода) ----------
export interface EbmlNode { id: number; start: number; size: number; data: number; children?: EbmlNode[] }
const MASTER = new Set<number>([ID.EBML, ID.Segment, ID.SeekHead, ID.Seek, ID.Info, ID.Tracks, ID.TrackEntry, ID.Video, ID.Audio,
  ID.Cluster, ID.Cues, ID.CuePoint, ID.CueTrackPositions]);

export function readVint(b: Uint8Array, i: number, keepMarker = false): [number, number] {
  const first = b[i];
  let n = 1;
  while (n <= 8 && !(first & (0x80 >> (n - 1)))) n++;
  let v = keepMarker ? first : first & (0xff >> n);
  for (let k = 1; k < n; k++) v = v * 256 + b[i + k];
  return [v, n];
}

/** Разобрать EBML-дерево (мастер-элементы — рекурсивно). */
export function parseEbml(b: Uint8Array, s = 0, e = b.length): EbmlNode[] {
  const out: EbmlNode[] = [];
  let i = s;
  while (i < e) {
    const [id, il] = readVint(b, i, true);
    const [size, sl] = readVint(b, i + il);
    const data = i + il + sl;
    const node: EbmlNode = { id, start: i, size, data };
    if (MASTER.has(id)) node.children = parseEbml(b, data, data + size);
    out.push(node);
    i = data + size;
  }
  return out;
}

export function ebmlUint(b: Uint8Array, n: EbmlNode): number {
  let v = 0;
  for (let k = 0; k < n.size; k++) v = v * 256 + b[n.data + k];
  return v;
}
