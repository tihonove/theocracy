// Этап 54, критерий 7: Resources.load помнит загрузки в полёте. Пока файл грузится, повторный load того же пути не идёт
// в источник файлов, а ждёт ту же загрузку (иначе каждый кадр вида заново запрашивает недогруженное — шторм запросов,
// stages/54-e2e-stable/out/part-a.md, раздел 2). Неудачная загрузка не залипает: следующий load пробует снова.
import { describe, expect, it } from 'vitest';
import { diskFiles } from '../src/platform/node/disk.ts';
import { LOCALE_SDB, Resources, type FileSource } from '../src/view/resources.ts';

const disk = diskFiles();

/** Источник, который считает чтения и отдаёт ответ только по `release()`; `fail` — сколько первых чтений бросают. */
function gated(fail = 0): FileSource & { reads: string[]; release(): void } {
  let open!: () => void;
  let gate = new Promise<void>(r => { open = r; });
  const reads: string[] = [];
  return {
    reads,
    release() { open(); gate = new Promise<void>(r => { open = r; }); },
    async read(p) {
      reads.push(p);
      const n = reads.length;
      await gate;
      if (n <= fail) throw new Error(`нет связи: ${p}`);
      return disk.read(p);
    },
  };
}

const tick = () => new Promise(r => setTimeout(r, 0));

describe('Resources.load: загрузки в полёте', () => {
  it('два одновременных load одного пути — один запрос к источнику, оба получают тот же результат', async () => {
    const src = gated(), res = new Resources(src);
    const a = res.load([LOCALE_SDB]);
    await tick();
    const b = res.load([LOCALE_SDB, LOCALE_SDB]);
    await tick();
    expect(src.reads).toEqual([LOCALE_SDB]);
    expect(res.has(LOCALE_SDB)).toBe(false);
    src.release();
    await Promise.all([a, b]);
    expect(src.reads).toEqual([LOCALE_SDB]);
    // результат тот же, что у обычной загрузки
    const ref = new Resources(disk);
    await ref.load([LOCALE_SDB]);
    expect(res.sdb().entries).toEqual(ref.sdb().entries);
    // загружено — больше не читает
    await res.load([LOCALE_SDB]);
    expect(src.reads).toEqual([LOCALE_SDB]);
  });

  it('ошибка загрузки достаётся всем ждущим и не залипает: следующий load читает снова', async () => {
    const src = gated(1), res = new Resources(src);
    const a = res.load([LOCALE_SDB]), b = res.load([LOCALE_SDB]);
    const ea = a.catch((e: Error) => e.message), eb = b.catch((e: Error) => e.message);
    await tick();
    expect(src.reads).toEqual([LOCALE_SDB]);
    src.release();
    expect(await ea).toMatch(/нет связи/);
    expect(await eb).toMatch(/нет связи/);
    expect(res.has(LOCALE_SDB)).toBe(false);
    const c = res.load([LOCALE_SDB]);
    await tick();
    expect(src.reads).toEqual([LOCALE_SDB, LOCALE_SDB]);
    src.release();
    await c;
    expect(res.has(LOCALE_SDB)).toBe(true);
  });

  it('необязательный .anim, которого нет, — null, и тоже один запрос', async () => {
    const reads: string[] = [];
    let open!: () => void;
    const gate = new Promise<void>(r => { open = r; });
    const res = new Resources({ async read(p) { reads.push(p); await gate; throw new Error('нет файла'); } });
    const p = 'data/maps/nope.anim';
    const a = res.load([p]), b = res.load([p]);
    await tick();
    expect(reads).toEqual([p]);
    open();
    await Promise.all([a, b]);
    expect(res.mapAnim(p)).toBeNull();
  });
});
