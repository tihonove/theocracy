// Только node (скрипт gen-music, плагин Vite, тесты): манифест музыки и сжатые дорожки для сборки «файлы с сервера».
//   THEO_RAW_AUDIO — дорожки CD в WAV (track02..08.wav); по умолчанию ~/workspace/theocracy/raw/audio
//   THEO_MUSIC_MDS — разметка образа (.mds; рядом .mdf с тем же именем) — LBA и смещения дорожек в манифест;
//                    по умолчанию ~/workspace/theocracy/raw/images/THEOCRACY_DISC2.mds
//   THEO_MUSIC_DIR — куда класть сжатые дорожки (вне git и вне dist); по умолчанию ~/workspace/theocracy/work/22-music
//   THEO_MUSIC_MANIFEST — манифест; по умолчанию stages/22-music/out/music-manifest.json (в git)
// Манифест (в git) — stages/22-music/out/music-manifest.json. Сжатие — opusenc (opus-tools), Ogg Opus.

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, closeSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { CDDA, CDDA_FRAME, isPcm16, parseWav } from '../music-formats.ts';
import { parseMds } from '../music-image.ts';
import type { MusicManifestJson, MusicManifestTrack } from '../music.ts';
import { repoRoot } from './gamedir.ts';

const ws = join(homedir(), 'workspace/theocracy');
export const rawAudioDir = (): string => process.env.THEO_RAW_AUDIO ?? join(ws, 'raw/audio');
export const rawMdsPath = (): string => process.env.THEO_MUSIC_MDS ?? join(ws, 'raw/images/THEOCRACY_DISC2.mds');
export const musicDir = (): string => process.env.THEO_MUSIC_DIR ?? join(ws, 'work/22-music');
export const musicManifestPath = (): string => process.env.THEO_MUSIC_MANIFEST ?? join(repoRoot, 'stages/22-music/out/music-manifest.json');

/** Сжатие: Ogg Opus, VBR 96 кбит/с (стерео музыка — прозрачно на слух; ≈ 16 МБ на 22 мин). Серийный номер потока =
 *  номер дорожки — вывод opusenc воспроизводим (одна версия opus-tools/libopus → те же байты). */
export const OPUS_KBPS = 96;
const opusArgs = (track: number, wav: string, out: string) =>
  ['--quiet', '--bitrate', String(OPUS_KBPS), '--vbr', '--comp', '10', '--serial', String(track), wav, out];

/** Дорожки в каталоге WAV: track02.wav … → номер → путь. */
export function rawTracks(dir: string = rawAudioDir()): Map<number, string> {
  const out = new Map<number, string>();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) { const m = /^track(\d\d)\.wav$/i.exec(f); if (m) out.set(Number(m[1]), join(dir, f)); }
  return new Map([...out].sort((a, b) => a[0] - b[0]));
}

export interface PcmSums { samples: number; sectors: number; pcmSha256: string; pcmMd5: string }

/** PCM дорожки WAV (CD-DA): длина и суммы данных чанка `data`. */
export function wavPcmSums(path: string): PcmSums {
  const fd = openSync(path, 'r');
  try {
    const head = new Uint8Array(65536);
    const n = readSync(fd, head, 0, head.length, 0);
    const w = parseWav(head.subarray(0, n), statSync(path).size);
    if (!w || !isPcm16(w) || w.rate !== CDDA.rate || w.channels !== CDDA.channels) throw new Error(`${path}: не WAV CD-DA (44100 Гц, 16 бит, стерео)`);
    const sha = createHash('sha256'), md5 = createHash('md5');
    const buf = Buffer.alloc(1 << 22);
    for (let pos = w.dataOffset, left = w.dataSize; left > 0;) {
      const k = readSync(fd, buf, 0, Math.min(buf.length, left), pos);
      if (k <= 0) break;
      sha.update(buf.subarray(0, k)); md5.update(buf.subarray(0, k));
      pos += k; left -= k;
    }
    return { samples: w.dataSize / CDDA_FRAME, sectors: w.dataSize / CDDA.sector, pcmSha256: sha.digest('hex'), pcmMd5: md5.digest('hex') };
  } finally { closeSync(fd); }
}

const fileSha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

export interface BuildOptions {
  /** Сжимать недостающие/устаревшие дорожки (false — только суммы; сжатых нет — size/sha256 из старого манифеста). */
  encode: boolean;
  log?: (s: string) => void;
}

/** Собрать манифест по raw/audio (+ .mds), при `encode` — дожать недостающие файлы в musicDir(). Идемпотентно:
 *  дорожка пересжимается, только если файла нет или его sha256 не совпал со старым манифестом при том же PCM. */
export function buildMusicManifest(o: BuildOptions): MusicManifestJson {
  const log = o.log ?? (() => {});
  const raw = rawTracks();
  if (!raw.size) throw new Error(`Нет дорожек WAV в ${rawAudioDir()}`);
  const old = existsSync(musicManifestPath()) ? JSON.parse(readFileSync(musicManifestPath(), 'utf8')) as MusicManifestJson : null;
  const oldBy = new Map(old?.tracks.map(t => [t.track, t]) ?? []);
  const mds = rawMdsPath(), mdf = mds.replace(/\.mds$/i, '.mdf');
  const mdfSize = existsSync(mdf) ? statSync(mdf).size : undefined;
  const img = existsSync(mds) ? parseMds(new Uint8Array(readFileSync(mds)), basename(mdf), mdfSize) : [];
  const imgBy = new Map(img.map(t => [t.track, t]));
  const dir = musicDir();
  if (o.encode) mkdirSync(dir, { recursive: true });
  const tracks: MusicManifestTrack[] = [];
  for (const [track, wav] of raw) {
    const s = wavPcmSums(wav);
    const file = `track${String(track).padStart(2, '0')}.opus`, out = join(dir, file);
    const prev = oldBy.get(track);
    const same = prev && prev.pcmSha256 === s.pcmSha256;
    if (o.encode && (!existsSync(out) || !same || fileSha(out) !== prev.sha256)) {
      log(`сжимаю ${wav} → ${out}`);
      const r = spawnSync('opusenc', opusArgs(track, wav, out), { stdio: ['ignore', 'inherit', 'inherit'] });
      if (r.error || r.status !== 0) throw new Error(`opusenc: ${r.error?.message ?? `код ${r.status}`} (поставьте opus-tools)`);
    } else log(`дорожка ${track}: без изменений`);
    const have = existsSync(out);
    const t = imgBy.get(track);
    tracks.push({ track, ...s, lba: t?.lba ?? prev?.lba ?? -1, imageOffset: t?.offset ?? prev?.imageOffset ?? -1, file,
      size: have ? statSync(out).size : prev?.size ?? 0, sha256: have ? fileSha(out) : prev?.sha256 ?? '' });
  }
  const ver = spawnSync('opusenc', ['--version'], { encoding: 'utf8' });
  const encoder = ver.status === 0 ? ver.stdout.split('\n')[0].trim() : old?.codec.encoder ?? 'opusenc';
  return {
    format: 1,
    source: 'raw/audio/track02..08.wav (CD2, = дорожки образа THEOCRACY_DISC2.mdf); сжатие — port/scripts/gen-music.ts',
    codec: { name: 'opus', container: 'ogg', bitrateKbps: OPUS_KBPS, encoder },
    pcm: { rate: CDDA.rate, channels: CDDA.channels, bits: CDDA.bits },
    ...(mdfSize !== undefined ? { image: { name: basename(mdf), size: mdfSize, sectorSize: img.find(t => t.audio)?.sectorSize ?? CDDA.sector } }
      : old?.image ? { image: old.image } : {}),
    tracks,
  };
}

export const formatMusicManifest = (m: MusicManifestJson): string => JSON.stringify(m, null, 1) + '\n';
