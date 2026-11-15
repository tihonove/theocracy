// Расстановка людей миссий — data/mission/mancfg/misiNNN.man (ManCfg_Load 0x8214ac0) 📖 formulas.md §2.0.
// Файл — текст RSA4096 (расшифровку делает шов файлов игры: SimContext.gameText); строка «каста племя x y количество».

/** Строка .man: каста (+8, u8), племя (+0xd, u8), точка (+0, +4), количество (+9). */
export interface ManCfgLine { caste: number; tribe: number; x: number; y: number; count: number }

const MAX_LINE = 0x3ff; // число: буфер ReadLine 0x400 байт (n − 1 символ)
const U8 = 0xff; // число: каста и племя — байты записи
const NL = 0x0a, CR = 0x0d; // число: '\n', '\r' (cTextFile::ReadLine выбрасывает '\r')

/** Путь файла миссии N (sprintf «misi%03d.man» ❓ формат — по именам файлов игры). */
export const manCfgPath = (n: number): string => `data/mission/mancfg/misi${String(n).padStart(3, '0')}.man`; // число: три цифры номера
/** Миссии с файлом расстановки (М3, М4, М5, М8, М10, М11). */
export const MAN_CFG_MISSIONS: readonly number[] = [3, 4, 5, 8, 10, 11]; // число: номера миссий, у которых есть misiNNN.man
export const MAN_CFG_FILES: readonly string[] = MAN_CFG_MISSIONS.map(manCfgPath);

/** strtol(…, 10): ведущие пробелы, знак, цифры; нет цифр — 0. */
function strtol(t: string): number {
  const m = /^\s*([+-]?\d+)/.exec(t);
  return m ? parseInt(m[1], 10) : 0; // число: основание 10
}

/** ManCfg_Load: CountLines + 1 строк ReadLine; пропуск строк с первым символом \0, ' ', '#', '\t'; strtok по ' ' — нет
 *  очередного числа — чтение обрывается («ERROR: In Mission Config File»). Каста и племя — младший байт. */
export function parseManCfg(bytes: Uint8Array): ManCfgLine[] {
  const lines: string[] = [];
  let cur = '';
  for (const b of bytes) {
    if (b === CR) continue;
    if (b === NL) { lines.push(cur); cur = ''; continue; }
    if (cur.length < MAX_LINE) cur += String.fromCharCode(b);
  }
  lines.push(cur); // последняя строка без '\n' читается (CountLines + 1)
  const out: ManCfgLine[] = [];
  for (const line of lines) {
    const c0 = line[0];
    if (c0 === undefined || c0 === '\0' || c0 === ' ' || c0 === '#' || c0 === '\t') continue;
    const tok = line.split(' ').filter(t => t.length > 0);
    if (tok.length < 5) break; // число: пять полей строки
    const [caste, tribe, x, y, count] = tok.slice(0, 5).map(strtol); // число: пять полей строки
    out.push({ caste: caste & U8, tribe: tribe & U8, x, y, count });
  }
  return out;
}

/** Строки файла миссии N через шов (нет файла — null). */
export function manCfgOf(gameText: ((p: string) => Uint8Array | null) | undefined, n: number): ManCfgLine[] | null {
  const b = gameText?.(manCfgPath(n));
  return b ? parseManCfg(b) : null;
}
