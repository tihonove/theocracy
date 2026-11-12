// Только браузер: файлы из перетаскивания (каталог или zip) и из File System Access (showDirectoryPicker).
// Отдаёт UploadEntry (upload.ts). Покрывается Playwright, не vitest.

import { normPath } from './files.ts';
import { entriesFromFiles, type UploadEntry } from './upload.ts';

interface FsEntry { isFile: boolean; isDirectory: boolean; name: string; fullPath: string }
interface FsFileEntry extends FsEntry { file(ok: (f: File) => void, fail: (e: unknown) => void): void }
interface FsDirEntry extends FsEntry { createReader(): { readEntries(ok: (es: FsEntry[]) => void, fail: (e: unknown) => void): void } }

async function walkEntry(e: FsEntry, out: UploadEntry[]): Promise<void> {
  if (e.isFile) {
    const fe = e as FsFileEntry;
    const path = normPath(fe.fullPath || fe.name);
    if (/\.zip$/i.test(path)) {
      const f = await new Promise<File>((ok, fail) => fe.file(ok, fail));
      out.push(...await entriesFromFiles([f]));
    } else out.push({ path, read: async () => new Uint8Array(await (await new Promise<File>((ok, fail) => fe.file(ok, fail))).arrayBuffer()) });
    return;
  }
  if (!e.isDirectory) return;
  const reader = (e as FsDirEntry).createReader();
  for (;;) { // readEntries отдаёт порциями (Chrome — по 100), пустая — конец
    const batch = await new Promise<FsEntry[]>((ok, fail) => reader.readEntries(ok, fail));
    if (!batch.length) break;
    for (const c of batch) await walkEntry(c, out);
  }
}

/** Перетаскивание: каталоги обходятся рекурсивно, zip раскрываются. */
export async function entriesFromDrop(dt: DataTransfer): Promise<UploadEntry[]> {
  const out: UploadEntry[] = [];
  const roots: FsEntry[] = [];
  const loose: File[] = [];
  for (const it of Array.from(dt.items)) {
    if (it.kind !== 'file') continue;
    const e = (it as DataTransferItem & { webkitGetAsEntry?: () => FsEntry | null }).webkitGetAsEntry?.();
    if (e) roots.push(e); else { const f = it.getAsFile(); if (f) loose.push(f); }
  }
  for (const r of roots) await walkEntry(r, out);
  out.push(...await entriesFromFiles(loose));
  return out;
}

interface DirHandle { kind: 'directory'; name: string; values(): AsyncIterable<DirHandle | FileHandle> }
interface FileHandle { kind: 'file'; name: string; getFile(): Promise<File> }

export const canPickDirectory = (): boolean => typeof (globalThis as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

/** File System Access: выбрать каталог игры (Chrome/Edge). */
export async function entriesFromDirectoryPicker(): Promise<UploadEntry[]> {
  const pick = (globalThis as unknown as { showDirectoryPicker: (o?: object) => Promise<DirHandle> }).showDirectoryPicker;
  const root = await pick({ mode: 'read' });
  const out: UploadEntry[] = [];
  const walk = async (d: DirHandle, pre: string): Promise<void> => {
    for await (const h of d.values()) {
      const path = pre + h.name;
      if (h.kind === 'directory') await walk(h, path + '/');
      else if (/\.zip$/i.test(h.name)) out.push(...await entriesFromFiles([await h.getFile()]));
      else out.push({ path, read: async () => new Uint8Array(await (await h.getFile()).arrayBuffer()) });
    }
  };
  await walk(root, root.name + '/');
  return out;
}
