// Замечание 64 (этап 102, критерий 6): «сохранил игру, вышел — всё пропало, сохранение не срабатывало молча». Очередь действий
// страницы игры AppSession.pending: один отказавший шаг (запись слота: IndexedDB отказала — квота, закрытое соединение) не
// должен глушить все следующие шаги (сохранения, загрузку) до перезагрузки вкладки; отказ записи — в список ошибок для игрока.
// Нужны файлы игры (не CI-набор).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { slotPath } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore, type FileStore } from '../src/platform/store.ts';
import { gameFile } from './lib/data.ts';

type Act = { act(a: { type: string; slot?: number; name?: string }): void };
const act = (a: AppSession, x: { type: string; slot?: number; name?: string }) => (a as unknown as Act).act(x);

/** Хранилище, у которого запись отказывает, пока fail > 0. */
function flaky(): FileStore & { fail: number } {
  const m = memoryStore();
  const s = { ...m, fail: 0, async putMany(fs: ReadonlyArray<readonly [string, Uint8Array]>) {
    if (s.fail > 0) { s.fail--; throw new DOMException('квота', 'QuotaExceededError'); }
    return m.putMany(fs);
  } };
  return s;
}

describe('замечание 64: очередь страницы игры не отравляется отказом записи', () => {
  it('запись слота отказала → видимая ошибка; следующее сохранение записывается', async () => {
    const store = flaky();
    await store.putMany([[slotPath(0), gameFile('data/campaign/init.dat')]]);
    const app = await AppSession.open(diskFiles(), {}, {}, store);
    expect(await app.loadAtStart(0)).toBe(true);
    await app.settled();
    store.fail = 1;
    act(app, { type: 'saveSlot', slot: 1, name: 'fails' });
    await app.settled(); // очередь не отклоняется — ошибка шага поймана
    expect(await store.get(slotPath(1))).toBeUndefined();
    expect(app.saveErrors.length).toBe(1);
    expect(app.saveErrors[0].message).toMatch(/квот|места|Quota/i);
    act(app, { type: 'saveSlot', slot: 2, name: 'works' });
    await app.settled();
    expect(await store.get(slotPath(2))).toBeDefined();
  });

  it('отказал любой другой шаг (чтение слотов для окна Load) — следующее сохранение и загрузка идут; запись проверяется чтением', async () => {
    const m = memoryStore();
    await m.putMany([[slotPath(0), gameFile('data/campaign/init.dat')]]);
    let getFail = false, lie = false;
    const store: FileStore = { ...m, get: async p => { if (getFail) { getFail = false; throw new Error('соединение закрыто'); } return m.get(p); },
      putMany: async fs => { if (lie) { lie = false; return; } return m.putMany(fs); } }; // «записал», а в базе пусто
    const app = await AppSession.open(diskFiles(), {}, {}, store);
    await app.loadAtStart(0); await app.settled();
    getFail = true;
    act(app, { type: 'listSlots' });
    await app.settled();
    expect(app.stepErrors.map(e => e.kind)).toEqual(['step']);
    lie = true; // первая запись «пропала» — проверка чтением видит и повторяет
    act(app, { type: 'saveSlot', slot: 4, name: 'checked' });
    await app.settled();
    expect(await m.get(slotPath(4))).toBeDefined();
    expect(app.saveErrors).toEqual([]);
  });

  it('saveGame бросил (поле состояния вне формата) → ошибка «encode» со слотом и именем, слот не тронут, байтов нет; следующее сохранение тоже честно отказывает, а после починки — пишется', async () => {
    const store = memoryStore();
    await store.putMany([[slotPath(0), gameFile('data/campaign/init.dat')], [slotPath(3), Uint8Array.of(1, 2, 3)]]);
    const app = await AppSession.open(diskFiles(), {}, {}, store);
    await app.loadAtStart(0); await app.settled();
    const realm = app.game!.state.save.game.realm as unknown as { day: number };
    const day = realm.day;
    realm.day = -100; // число: как у человека — значение вне диапазона поля (SaveFormatError ядра)
    act(app, { type: 'saveSlot', slot: 3, name: 'dragon' });
    act(app, { type: 'saveSlot', slot: 5, name: 'again' });
    await app.settled();
    expect(app.saveErrors.map(e => [e.slot, e.name, e.encode, e.quota, e.bytes])).toEqual([[3, 'dragon', true, false, undefined], [5, 'again', true, false, undefined]]);
    expect(app.saveErrors[0].message).toMatch(/^SaveFormatError: .*-100/);
    expect(await store.get(slotPath(3))).toEqual(Uint8Array.of(1, 2, 3)); // прежнее сохранение цело
    expect(await store.get(slotPath(5))).toBeUndefined();
    expect(() => app.currentSave()).toThrow(/-100/); // «скачать текущую партию» — тоже нельзя (save-alert.ts ловит и говорит)
    realm.day = day;
    act(app, { type: 'saveSlot', slot: 5, name: 'fixed' });
    await app.settled();
    expect(await store.get(slotPath(5))).toBeDefined();
    expect(app.saveErrors.length).toBe(2);
  });
});
