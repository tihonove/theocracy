// Только node: кадры эталона для опорных картинок (уровень 4). Каталог — THEO_REFS_DIR
// (по умолчанию ~/workspace/theocracy/work/2-resources/refs), кадры — frames/<имя>.png.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Rgba } from '../render.ts';
import { readPng } from './pngread.ts';

export const refsDir = (): string => process.env.THEO_REFS_DIR ?? join(homedir(), 'workspace/theocracy/work/2-resources/refs');
export const HOWTO_REFS = 'Кадры эталона для опорных картинок делает stages/2-resources/src/refs/make.ts '
  + '(node stages/2-resources/src/refs/make.ts — копирует из прогонов work/0-oracle/runs; с --shoot переснимает эталоном этапа 0).';

export function refFramePath(name: string): string { return join(refsDir(), 'frames', `${name}.png`); }

export function readRefFrame(name: string): Rgba {
  const p = refFramePath(name);
  if (!existsSync(p)) throw new Error(`Нет кадра эталона ${p}. ${HOWTO_REFS}`);
  return readPng(p);
}
