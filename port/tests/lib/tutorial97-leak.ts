// Этап 97: расшифрованные тексты (описания уроков, субтитры) и картинки туториала не должны попасть ни в git, ни в сборку.
// Признак текста — строка файла data/tutorial/panel/<язык>/*.txt или data/tutorial/scripting/<язык>/*.txt (расшифрованная) длиной
// от 40 знаков; короткие (названия уроков) не признак. Картинки и сами файлы (data/tutorial, картинки экрана выбора из
// data/scenario/panel) — по sha256. Источник признаков — файлы игры на этой машине; нет их — сверять не с чем (пусто).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';
import { gameDir } from '../../src/platform/node/gamedir.ts';
import { TUTORIAL_BG, TUTORIAL_BTN, TUTORIAL_BTN_DOWN, TUTORIAL_EXIT, TUTORIAL_EXIT_DOWN } from '../../src/view/tutorial/select.ts';

const MIN = 40; // число: знаков в строке-признаке
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const u8 = (p: string) => new Uint8Array(readFileSync(p));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

let marks: { lines: string[]; shas: Map<string, string> } | null = null;
export function tutorialMarks(): { lines: string[]; shas: Map<string, string> } {
  if (marks) return marks;
  const dir = join(gameDir(), 'data/tutorial'), lines = new Set<string>(), shas = new Map<string, string>();
  const panel = [TUTORIAL_BG, TUTORIAL_BTN, TUTORIAL_BTN_DOWN, TUTORIAL_EXIT, TUTORIAL_EXIT_DOWN].map(p => join(gameDir(), p)).filter(p => existsSync(p));
  for (const p of [...(existsSync(dir) ? walk(dir) : []), ...panel]) {
    const b = u8(p);
    if (!b.length) continue;
    shas.set(sha(b), p);
    if (!p.endsWith('.txt')) continue;
    const plain = parseTextFile(b).data;
    if (plain.length) shas.set(sha(plain), p);
    for (const l of Buffer.from(plain).toString('latin1').split(/[\r\n#]+/)) if (l.trim().length >= MIN) lines.add(l.trim());
  }
  return marks = { lines: [...lines], shas };
}

/** Файлы, в которых есть текст или картинка туториала. */
export async function tutorialLeaks(files: readonly string[]): Promise<string[]> {
  const { lines, shas } = tutorialMarks(), out: string[] = [];
  if (!lines.length) return out;
  const KEY = 16, heads = new Map<string, string[]>(); // число: длина ключа отбора
  const three = new Uint8Array(1 << 24); // число: все тройки байт — первый отбор без строк
  for (const l of lines) { const k = l.slice(0, KEY); heads.set(k, [...(heads.get(k) ?? []), l]); three[l.charCodeAt(0) | l.charCodeAt(1) << 8 | l.charCodeAt(2) << 16] = 1; } // число: сборка тройки
  for (const p of files) {
    if (!statSync(p).isFile()) continue;
    const b = u8(p);
    if (shas.has(sha(b))) { out.push(`${p}: это ${shas.get(sha(b))}`); continue; }
    const s = Buffer.from(b).toString('latin1');
    let hit = '';
    for (let i = 0; !hit && i + KEY <= s.length; i++) if (three[b[i]! | b[i + 1]! << 8 | b[i + 2]! << 16]) for (const l of heads.get(s.slice(i, i + KEY)) ?? []) if (s.startsWith(l, i)) { hit = l; break; }
    if (hit) out.push(`${p}: строка туториала длиной ${hit.length}`);
  }
  return out;
}
