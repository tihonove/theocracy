// Перечень «❓ в коде» для stages/5-core/out/assumptions.md: каждая строка port/src/**/*.ts и port/states/**/*.ts с пометкой ❓.
// Запуск: `npm run gen:assumptions` — переписывает блок между маркерами в assumptions.md.
// Тест tests/assumptions.test.ts падает, если блок отстал от кода (новое ❓ без записи в допущениях).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const PORT = resolve(here, '..');
export const ASSUMPTIONS = resolve(PORT, '../stages/5-core/out/assumptions.md');
export const BEGIN = '<!-- ❓ в коде: начало (npm run gen:assumptions) -->';
export const END = '<!-- ❓ в коде: конец -->';
const DIRS = ['src', 'states'];

function walk(d: string, out: string[]): void {
  for (const e of readdirSync(d).sort()) {
    const p = join(d, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts')) out.push(p);
  }
}

/** Строки с ❓: «`файл` — текст строки» (без номера строки, чтобы правки выше не ломали перечень). */
export function codeMarks(): string[] {
  const files: string[] = [];
  for (const d of DIRS) walk(join(PORT, d), files);
  const out: string[] = [];
  for (const f of files) {
    const rel = relative(PORT, f).split(sep).join('/');
    for (const line of readFileSync(f, 'utf8').split('\n'))
      if (line.includes('❓')) out.push(`- \`port/${rel}\` — \`${line.trim().replace(/`/g, "'")}\``);
  }
  return out;
}

export function block(): string { return [BEGIN, ...codeMarks(), END].join('\n'); }

/** Блок из файла допущений (между маркерами включительно) или null. */
export function blockIn(text: string): string | null {
  const a = text.indexOf(BEGIN), b = text.indexOf(END);
  return a < 0 || b < a ? null : text.slice(a, b + END.length);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = readFileSync(ASSUMPTIONS, 'utf8');
  const old = blockIn(text);
  if (!old) throw new Error(`в ${ASSUMPTIONS} нет маркеров ${BEGIN} … ${END}`);
  writeFileSync(ASSUMPTIONS, text.replace(old, block()));
  console.log(`${codeMarks().length} строк с ❓ → ${ASSUMPTIONS}`);
}
