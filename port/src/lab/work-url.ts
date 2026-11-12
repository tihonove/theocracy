// Сохранения эталона в браузере: адреса плагина node/work-plugin.ts (дев-сервер) и источник StateSource.work.

import { sha256Hex } from '../platform/files.ts';
import type { WorkFile } from './catalog.ts';

export const WORK_URL = '/lab-work/';
export type WorkStatus = 'ok' | 'missing' | 'sha256';

/** Состояние файлов work/ по данным сервера; сервера нет (статическая сборка) — пусто. */
export async function fetchWorkIndex(base = ''): Promise<Record<string, WorkStatus>> {
  try {
    const r = await fetch(`${base}${WORK_URL}index.json`);
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return {};
    return await r.json() as Record<string, WorkStatus>;
  } catch { return {}; }
}

/** Файл work/ с сервера; сверка sha256 ещё и здесь. Нет — null. */
export async function fetchWorkFile(f: WorkFile, base = ''): Promise<Uint8Array | null> {
  try {
    const r = await fetch(`${base}${WORK_URL}files/${f.file.split('/').map(encodeURIComponent).join('/')}`);
    if (!r.ok) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    return (await sha256Hex(b)) === f.sha256 ? b : null;
  } catch { return null; }
}
