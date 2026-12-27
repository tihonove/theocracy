// Этап 77, критерий 4: «скачать сохранение» на странице игры — байты слота из хранилища (IndexedDB) файлом saveNN.tsg, чтобы
// человек мог приложить сохранение к замечанию. Вне кадра (DOM рядом с «свой .tsg в слот»), симуляцию и кадр не трогает.
// Логика (имя файла, байты, подписи слотов) — здесь, без DOM (node-тест tests/save-download.test.ts); кнопка — main.ts;
// путь целиком — tests/e2e/save-download-77-game.spec.ts.

import { sameContent, type FileStore } from '../platform/store.ts';
import { crc32, readZip, type RandomAccess } from '../platform/zip.ts';
import { SAVE_SLOTS, slotTitle } from '../view/index.ts';
import { slotPath } from './session.ts';
import { cleanTitle } from './launcher/route.ts';

/** Имя файла для слота i (0…9) — то же, под которым слот лежит в хранилище: save00.tsg … save09.tsg. */
export const slotFileName = (i: number): string => slotPath(i).slice(slotPath(i).lastIndexOf('/') + 1);

/** Байты слота i и имя файла; пустой слот — null. */
export async function slotFile(store: Pick<FileStore, 'get'>, i: number): Promise<{ name: string; bytes: Uint8Array } | null> {
  const bytes = await store.get(slotPath(i));
  return bytes && bytes.length > 0 ? { name: slotFileName(i), bytes } : null;
}

/** Подписи пунктов выбора слота: «N — имя позиции» или «N — пусто» (номер — как в окне Load, с 1). */
export async function slotOptionLabels(store: Pick<FileStore, 'get'>): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < SAVE_SLOTS; i++) {
    const b = await store.get(slotPath(i));
    out.push(`${i + 1} — ${b && b.length > 0 ? (cleanTitle(slotTitle(b) ?? '') || '(без имени)') : 'пусто'}`);
  }
  return out;
}

/** Отдать байты браузеру файлом (Blob + <a download>). Только браузер. */
export function downloadFile(name: string, bytes: Uint8Array): void {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }));
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // число: мс — ссылка живёт, пока браузер забирает файл
}

// ---------------------------------------------------------------- замечание 64: все сохранения одним файлом

/** Zip без сжатия (stored) — своим кодом, без зависимостей: имена ASCII, файлы < 4 ГБ. */
export function zipStored(files: readonly { name: string; bytes: Uint8Array }[], when = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const dosTime = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1); // число: поля времени DOS
  const dosDate = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(); // число: поля даты DOS
  const locals: Uint8Array[] = [], centrals: Uint8Array[] = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.bytes), n = f.bytes.length;
    const head = (sig: number, central: boolean) => {
      const h = new Uint8Array((central ? 46 : 30) + name.length), v = new DataView(h.buffer); // число: размеры заголовков zip
      let o = 0;
      const u32 = (x: number) => { v.setUint32(o, x, true); o += 4; }, u16 = (x: number) => { v.setUint16(o, x, true); o += 2; }; // число: размеры полей zip
      u32(sig); if (central) u16(20); u16(20); u16(0); u16(0); u16(dosTime); u16(dosDate); u32(crc); u32(n); u32(n); u16(name.length); u16(0); // число: версия 2.0
      if (central) { u16(0); u16(0); u16(0); u32(0); u32(off); }
      h.set(name, o);
      return h;
    };
    const lh = head(0x04034b50, false); // число: сигнатура локального заголовка
    centrals.push(head(0x02014b50, true)); // число: сигнатура центрального каталога
    locals.push(lh, f.bytes);
    off += lh.length + n;
  }
  const cdSize = centrals.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22), v = new DataView(end.buffer); // число: размер конца каталога
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); // число: сигнатура и поля
  v.setUint32(12, cdSize, true); v.setUint32(16, off, true); // число: смещения полей конца каталога
  const out = new Uint8Array(off + cdSize + end.length);
  let p = 0;
  for (const part of [...locals, ...centrals, end]) { out.set(part, p); p += part.length; }
  return out;
}

/** Все сохранения хранилища: слоты (saveNN.tsg) и резервы облака (cloud-backup/saveNN.tsg) — для архива. */
export async function allSaves(store: Pick<FileStore, 'get'>): Promise<{ name: string; bytes: Uint8Array }[]> {
  const out: { name: string; bytes: Uint8Array }[] = [];
  for (let i = 0; i < SAVE_SLOTS; i++) {
    const s = await slotFile(store, i).catch(() => null);
    if (s) out.push(s);
    const b = await store.get(`cloud-backup/${slotFileName(i)}`).catch(() => undefined);
    if (b && b.length) out.push({ name: `cloud-backup/${slotFileName(i)}`, bytes: b });
  }
  return out;
}

/** «Скачать все сохранения»: theocracy-saves-ГГГГ-ММ-ДД.zip → сколько файлов (0 — нечего скачивать). */
export async function downloadAllSaves(store: Pick<FileStore, 'get'>): Promise<number> {
  const files = await allSaves(store);
  if (!files.length) return 0;
  const d = new Date(), two = (n: number) => String(n).padStart(2, '0'); // число: две цифры
  downloadFile(`theocracy-saves-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.zip`, zipStored(files, d));
  return files.length;
}

// ---------------------------------------------------------------- этап 106: архив «все сохранения» — обратно в слоты

/** Слоты из архива «все сохранения»: saveNN.tsg (сам архив или распакованный и сжатый заново — с папкой); резервы облака — нет. */
export async function savesFromZip(src: RandomAccess): Promise<{ slot: number; bytes: Uint8Array }[]> {
  const out = new Map<number, Uint8Array>();
  for (const e of await readZip(src)) {
    const m = /(?:^|\/)save(\d\d)\.tsg$/i.exec(e.path), slot = m ? Number(m[1]) : -1;
    if (!m || slot >= SAVE_SLOTS || /(^|\/)(cloud-backup|__MACOSX)\//.test(e.path) || out.has(slot)) continue;
    out.set(slot, await e.read());
  }
  return [...out].map(([slot, bytes]) => ({ slot, bytes })).sort((a, b) => a.slot - b.slot);
}

/** Куда положить сохранения архива, ничего не затирая: свой слот, если он пуст; занят — первый свободный (сначала слоты, которых
 *  нет в архиве); те же байты уже лежат — пропустить; места нет — left. */
export function planSlots(files: readonly { slot: number; bytes: Uint8Array }[], have: readonly (Uint8Array | undefined)[]):
  { put: { slot: number; bytes: Uint8Array }[]; same: number; left: number } {
  const taken = have.map(b => !!b && b.length > 0), put: { slot: number; bytes: Uint8Array }[] = [], wait: Uint8Array[] = [];
  let same = 0, left = 0;
  for (const f of files) {
    if (have.some(b => b && b.length > 0 && sameContent(b, f.bytes))) same++;
    else if (!taken[f.slot]) { taken[f.slot] = true; put.push(f); } else wait.push(f.bytes);
  }
  for (const bytes of wait) {
    const slot = taken.indexOf(false);
    if (slot < 0) { left++; continue; }
    taken[slot] = true; put.push({ slot, bytes });
  }
  return { put, same, left };
}
