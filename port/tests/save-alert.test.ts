// Замечание 64 (этап 102, критерий 6): тексты полосы ошибок страницы игры (save-alert.ts) и «скачать все сохранения» одним
// zip (save-download.ts: свой писатель zip без сжатия; читается своим же readZip). Идёт без файлов игры (CI-набор).
import { describe, expect, it } from 'vitest';
import { saveAlertText } from '../src/app/save-alert.ts';
import { allSaves, zipStored } from '../src/app/save-download.ts';
import { slotPath } from '../src/app/session.ts';
import { memoryStore } from '../src/platform/store.ts';
import { bytesSource, readZip } from '../src/platform/zip.ts';

describe('полоса ошибок: что видит игрок', () => {
  it('сохранение не записано — слот, причина «нет места» и совет освободить место и скачать партию', () => {
    const t = saveAlertText({ kind: 'save', message: 'QuotaExceededError', quota: true, slot: 3 });
    expect(t.title).toBe('Saving to slot 4 FAILED');
    expect(t.advice).toMatch(/storage is full/);
    expect(t.advice).toMatch(/Delete movies/);
    expect(t.advice).toMatch(/download your game as a file/);
    expect(saveAlertText({ kind: 'save', message: 'x' }).advice).toMatch(/again/);
    expect(saveAlertText({ kind: 'storage', message: 'x' }).title).toBe('Your saves are NOT being kept in this browser');
    expect(saveAlertText({ kind: 'settings', message: 'x' }).title).toBe('The settings were NOT saved');
  });
  it('партию не удалось записать (saveGame бросил) — слот, имя, «ошибка формата: текст»; совет: ошибка игры, сообщить, прежние целы; не «места»', () => {
    const msg = 'SaveFormatError: значение -100 вне [0, 65535] (смещение 0x7b870)';
    const t = saveAlertText({ kind: 'save', message: msg, slot: 2, name: 'дракон 1420/01/02', encode: true });
    expect(t.title).toBe(`Saving to slot 3 (“дракон 1420/01/02”) FAILED: the game could not be written (format error: ${msg})`);
    expect(t.advice).toMatch(/bug in the game/);
    expect(t.advice).toMatch(/report it/);
    expect(t.advice).toMatch(/earlier saves are intact/);
    expect(t.advice).toMatch(/Download all saves/);
    expect(t.advice).not.toMatch(/Free up/);
  });
});

describe('все сохранения одним zip', () => {
  it('слоты и резервы облака → zip → читается обратно байт в байт', async () => {
    const st = memoryStore();
    const a = Uint8Array.from({ length: 5000 }, (_, i) => i * 7), b = new TextEncoder().encode('резерв');
    await st.putMany([[slotPath(1), a], [slotPath(9), a.slice(0, 10)], ['cloud-backup/save01.tsg', b], ['.gamesettings', Uint8Array.of(1)]]);
    const files = await allSaves(st);
    expect(files.map(f => f.name)).toEqual(['save01.tsg', 'cloud-backup/save01.tsg', 'save09.tsg']);
    const zip = zipStored(files, new Date(2026, 11, 25, 13, 5, 10));
    const back = await readZip(bytesSource(zip));
    expect(back.map(e => e.path)).toEqual(['save01.tsg', 'cloud-backup/save01.tsg', 'save09.tsg']);
    for (const [i, e] of back.entries()) expect(await e.read()).toEqual(files[i].bytes);
  });
  it('пусто — пустой список', async () => { expect(await allSaves(memoryStore())).toEqual([]); });
});
