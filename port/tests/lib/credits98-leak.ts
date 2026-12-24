// Этап 98, критерий 3: картинок титров (data/credits/1…9.raw — текст нарисован в них) нет ни в git, ни в сборке. Признаки — из
// файлов игры на этой машине (нет их — сверять не с чем, пусто): sha256 файла и куски пикселей (сырыми байтами и base64 при
// любом выравнивании) — ловят и копию файла, и вшитые в код или JSON данные картинки.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gameDir } from '../../src/platform/node/gamedir.ts';
import { CREDITS_FILES } from '../../src/view/index.ts';

const CHUNK = 48, PER_FILE = 24, MIN_DISTINCT = 12; // число: байт в куске; кусков с картинки; разных байт в куске (не ровный фон)
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

let marks: { shas: Map<string, string>; chunks: Map<string, string> } | null = null;
export function creditsMarks(): { shas: Map<string, string>; chunks: Map<string, string> } {
  if (marks) return marks;
  const shas = new Map<string, string>(), chunks = new Map<string, string>();
  let dir = '';
  try { dir = gameDir(); } catch { /* нет игры */ }
  for (const f of CREDITS_FILES) {
    const p = join(dir, f);
    if (!dir || !existsSync(p)) continue;
    const b = new Uint8Array(readFileSync(p));
    shas.set(sha(b), f);
    const start = b.length >> 2, step = Math.max(CHUNK, ((b.length - start - CHUNK) / PER_FILE) | 0); // пиксели — после заголовка и палитры
    for (let o = start; o + CHUNK <= b.length && chunks.size < PER_FILE * CREDITS_FILES.length * 4; o += step) {
      const c = b.subarray(o, o + CHUNK);
      if (new Set(c).size < MIN_DISTINCT) continue;
      chunks.set(Buffer.from(c).toString('latin1'), f);
      for (let k = 0; k < 3; k++) chunks.set(Buffer.from(c.subarray(k, k + 42)).toString('base64'), `${f} (base64)`); // число: 42 байта — 56 знаков без хвоста
    }
  }
  return marks = { shas, chunks };
}

/** Файлы, в которых есть картинка титров (копия файла или кусок её данных). */
export function creditsLeaks(files: readonly string[]): string[] {
  const { shas, chunks } = creditsMarks(), out: string[] = [];
  if (!shas.size) return out;
  for (const p of files) {
    if (!statSync(p).isFile()) continue;
    const b = new Uint8Array(readFileSync(p));
    const h = shas.get(sha(b));
    if (h) { out.push(`${p}: это ${h}`); continue; }
    const s = Buffer.from(b).toString('latin1');
    for (const [c, f] of chunks) if (s.includes(c)) { out.push(`${p}: кусок ${f}`); break; }
  }
  return out;
}
