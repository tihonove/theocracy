// Журнал звуков порта — в том же виде, что журнал эталона (stages/21-sound/out/oracle-soundlog.md): строка на запуск/остановку
// сэмпла. Поля сверки: pf (кадр провинции), ev, srv, ch, file, L, R, pri, key, evict, was. Счётчики эталона f/day/rnd/ms и
// адреса ao/ret у порта не пишутся.

export type SoundEv = 'play' | 'loop' | 'vol' | 'stop' | 'stopall' | 'end';

export interface SoundLogLine {
  pf: number; ev: SoundEv; srv: number; ch: number; file: string;
  L?: number; R?: number; pri?: number; key?: number;
  /** Вытесненный сэмпл ('-' — канал был свободен, 'self' — тот же AO). */
  evict?: string;
  /** Канал, где AO звучал до перезапуска (−1 — не звучал). */
  was?: number;
}

const ORDER = ['pf', 'ev', 'srv', 'ch', 'file', 'L', 'R', 'pri', 'key', 'evict', 'was'] as const;

/** Строка журнала: `ключ=значение` через пробел, порядок как у эталона. */
export function formatLine(l: SoundLogLine): string {
  return ORDER.filter(k => l[k] !== undefined).map(k => `${k}=${l[k]}`).join(' ');
}

const NUM = new Set(['pf', 'srv', 'ch', 'L', 'R', 'pri', 'key', 'was']);

/** Разбор строки журнала (эталона или порта) в поля сверки; комментарии, `load`, `srv` и пустые — null. */
export function parseLine(text: string): SoundLogLine | null {
  if (!text.trim() || text.startsWith('#')) return null;
  const f: Record<string, string> = {};
  for (const m of text.matchAll(/(\w+)=(\S+)/g)) f[m[1]] = m[2];
  if (!f.ev || f.ev === 'load' || f.ev === 'srv') return null;
  const out: Record<string, string | number> = {};
  for (const k of ORDER) if (f[k] !== undefined) out[k] = NUM.has(k) ? Number(f[k]) : f[k];
  return out as unknown as SoundLogLine;
}
