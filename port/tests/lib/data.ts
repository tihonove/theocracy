// Данные для тестов: файлы игры (каталог эталона) и сохранения из work/ (общие, только читать).
//   THEO_WORK — каталог work/ основного репозитория; по умолчанию ~/workspace/theocracy/work.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { requireGameDir } from '../../src/platform/node/gamedir.ts';

export const workDir = (): string => process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work');

const bytes = (p: string) => { const b = readFileSync(p); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };

/** Файл игры по пути от каталога игры; нет — понятная ошибка. */
export function gameFile(rel: string): Uint8Array {
  const p = join(requireGameDir(), rel);
  if (!existsSync(p)) throw new Error(`Нет файла игры ${p}`);
  return bytes(p);
}

/** Файл из work/; нет — понятная ошибка (тест не пропускается молча). */
export function workFile(rel: string): Uint8Array {
  const p = join(workDir(), rel);
  if (!existsSync(p)) throw new Error(`Нет ${p} (общий work/ основного каталога; THEO_WORK)`);
  return bytes(p);
}

/** Сохранение эталона из out/saves этапа 0. */
export const ORACLE_SAVE = '0-oracle/saves/prophecy-1419-07-08/save00.tsg';
/** Сохранение с маной (этап 3, часть D; Д-38): 1000/1000/1000/1424/1000. */
export const MANA_SAVE = '3-cross-check/d/live1-s1.tsg';

/** Все .tsg под work/ (прогоны эталона и копии этапа 3) — для сплошной проверки кодека. */
export function allTsg(): string[] {
  const out: string[] = [];
  const walk = (d: string, depth: number) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { if (depth < 6 && e !== 'chroot' && e !== 'rootfs') walk(p, depth + 1); }
      else if (e.endsWith('.tsg')) out.push(p);
    }
  };
  for (const r of ['0-oracle/runs', '0-oracle/saves', '3-cross-check']) if (existsSync(join(workDir(), r))) walk(join(workDir(), r), 0);
  return out.sort();
}
export const readAbs = bytes;
