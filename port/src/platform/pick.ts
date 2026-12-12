// Только браузер: файлы из перетаскивания (каталог, zip, образ) и из File System Access (showDirectoryPicker).
// Этап 59: отдаёт SourceEntry (source.ts) — раскрытие zip, образов и инсталляторов — в expandSource. Покрывается Playwright, не vitest.

import { normPath } from './files.ts';
import { sourceEntriesFromFiles, type SourceEntry } from './source.ts';

interface FsEntry { isFile: boolean; isDirectory: boolean; name: string; fullPath: string }
interface FsFileEntry extends FsEntry { file(ok: (f: File) => void, fail: (e: unknown) => void): void }
interface FsDirEntry extends FsEntry { createReader(): { readEntries(ok: (es: FsEntry[]) => void, fail: (e: unknown) => void): void } }

interface DirHandle { kind: 'directory'; name: string; values(): AsyncIterable<DirHandle | FileHandle> }
interface FileHandle { kind: 'file'; name: string; getFile(): Promise<File> }

export const canPickDirectory = (): boolean => typeof (globalThis as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

// ---------------------------------------------------------------- этап 59: записи для цепочки источников (source.ts)
// zip, образы и инсталляторы не раскрываются здесь — это делает expandSource; файлы остаются File (чтение кусками).

type Named = { name: string; blob: Blob };

async function collectEntry(e: FsEntry, out: Named[]): Promise<void> {
  if (e.isFile) {
    const f = await new Promise<File>((ok, fail) => (e as FsFileEntry).file(ok, fail));
    out.push({ name: normPath(e.fullPath || e.name), blob: f });
    return;
  }
  if (!e.isDirectory) return;
  const reader = (e as FsDirEntry).createReader();
  for (;;) {
    const batch = await new Promise<FsEntry[]>((ok, fail) => reader.readEntries(ok, fail));
    if (!batch.length) break;
    for (const c of batch) await collectEntry(c, out);
  }
}

/** Перетаскивание → записи источника: каталоги обходятся, файлы — как есть. */
export async function sourceEntriesFromDrop(dt: DataTransfer): Promise<SourceEntry[]> {
  const out: Named[] = [];
  const roots: FsEntry[] = [];
  for (const it of Array.from(dt.items)) {
    if (it.kind !== 'file') continue;
    const e = (it as DataTransferItem & { webkitGetAsEntry?: () => FsEntry | null }).webkitGetAsEntry?.();
    if (e) roots.push(e); else { const f = it.getAsFile(); if (f) out.push({ name: f.name, blob: f }); }
  }
  for (const r of roots) await collectEntry(r, out);
  return sourceEntriesFromFiles(out);
}

/** File System Access → записи источника. */
export async function sourceEntriesFromDirectoryPicker(): Promise<SourceEntry[]> {
  const pick = (globalThis as unknown as { showDirectoryPicker: (o?: object) => Promise<DirHandle> }).showDirectoryPicker;
  const root = await pick({ mode: 'read' });
  const out: Named[] = [];
  const walk = async (d: DirHandle, pre: string): Promise<void> => {
    for await (const h of d.values()) {
      if (h.kind === 'directory') await walk(h, pre + h.name + '/');
      else out.push({ name: pre + h.name, blob: await h.getFile() });
    }
  };
  await walk(root, root.name + '/');
  return sourceEntriesFromFiles(out);
}
