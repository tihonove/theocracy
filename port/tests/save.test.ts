// Кодек сохранения: запись(чтение(байты)) ≡ байты; именованные поля против чисел, сверенных в эталоне
// (stages/4-balance/out/verified.md S1–S9, balance/start.md; Д-38 — мана).
import { describe, expect, it } from 'vitest';
import {
  BUILDING_TYPES, CASTES, formatDay, menOf, peopleByCaste, provinceStock, readSave, readSaveWithStats, saveTitle, summary,
  writeSave, SaveFormatError, type Man, type SaveData,
} from '../src/core/index.ts';
import { gameFile, MANA_SAVE, ORACLE_SAVE, readAbs, workDir, workFile } from './lib/data.ts';
import {
  allWorkTsg, manifestFiles, portText, readManifest, SAVE_MANIFEST, selectSaves, sha256, type PoolFile,
} from './lib/save-manifest.ts';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SAVE_ALL = !!process.env.SAVE_ALL;
const GEN = process.env.SAVE_MANIFEST === 'gen';

const INIT_DATS = ['data/campaign/init.dat', ...[1, 2, 3, 4, 5, 6, 7, 8].map(i => `data/scenario/scn${i}/init.dat`)];

const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
const pct = (x: number, t: number) => `${(100 * x / t).toFixed(1)}%`;

describe('запись(чтение(байты)) побайтно равна байтам', () => {
  it.each(INIT_DATS)('%s', p => {
    const b = gameFile(p);
    expect(same(writeSave(readSave(b)), b)).toBe(true);
  });

  it('сохранение эталона prophecy-1419-07-08/save00.tsg', () => {
    const b = workFile(ORACLE_SAVE);
    const { data, stats } = readSaveWithStats(b);
    expect(same(writeSave(data), b)).toBe(true);
    const t = stats.named + stats.struct + stats.unknown + stats.opaque;
    expect(t).toBe(b.length);
    console.log(`save00.tsg ${b.length} байт: именовано ${stats.named} (${pct(stats.named, t)}), служебные ${stats.struct} (${pct(stats.struct, t)}), ` +
      `без смысла ${stats.unknown} (${pct(stats.unknown, t)}), непрозрачно ${stats.opaque} (${pct(stats.opaque, t)})`);
  });

  // Этап 74: перечень tests/save-manifest.json (фиксирован — время не растёт с числом прогонов эталона; правило отбора —
  // tests/lib/save-manifest.ts). Замер (stages/74-tails/out/research.md, «3»): 13–25 с, худший под нагрузкой 35 с; предел 150 с (×4,3).
  it.skipIf(SAVE_ALL || GEN)('перечень .tsg из work/ (tests/save-manifest.json: сохранения человека, записи этапов, семьи прогонов)', () => {
    const files = manifestFiles();
    expect(files.length).toBe(readManifest().entries.length);
    expect(files.some(f => f.entry.path.startsWith('0-oracle/runs/x39-human/'))).toBe(true);
    const bad = files.filter(({ bytes }) => !same(writeSave(readSave(bytes)), bytes)).map(f => f.entry.path);
    expect(bad).toEqual([]);
  }, 150_000); // число: мс — предел перечня (запас к замеру — research.md этапа 74)

  // Полный перебор всех .tsg под work/ — отдельной командой `npm run test:saves-all` (SAVE_ALL=1).
  it.runIf(SAVE_ALL)('все .tsg под work/ (SAVE_ALL=1)', () => {
    const files = allWorkTsg();
    expect(files.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const f of files) {
      const b = readAbs(join(workDir(), f));
      try { if (!same(writeSave(readSave(b)), b)) bad.push(`${f}: байты не те`); } catch (e) { bad.push(`${f}: ${(e as Error).message.split('\n')[0]}`); }
    }
    console.log(`SAVE_ALL: ${files.length} файлов, не сошлись ${bad.length}`);
    expect(bad).toEqual([]);
  }, 3_600_000); // число: мс — час на полный перебор (растёт с work/)

  // Пересоздать перечень: `npm run gen:save-manifest` (SAVE_MANIFEST=gen) — пишет tests/save-manifest.json.
  it.runIf(GEN)('пересоздать tests/save-manifest.json (SAVE_MANIFEST=gen)', () => {
    const pool: PoolFile[] = allWorkTsg().map(path => {
      const b = readAbs(join(workDir(), path));
      let day: number | null = null;
      try { day = readSave(b).game.realm.day; } catch { /* кодек не читает — в перечень не идёт */ }
      return { path, sha256: sha256(b), size: b.length, day };
    });
    const m = selectSaves(pool, portText());
    writeFileSync(SAVE_MANIFEST, JSON.stringify(m, null, 1) + '\n');
    console.log(`перечень: ${m.entries.length} файлов, ${(m.entries.reduce((a, e) => a + e.size, 0) / 1e6).toFixed(0)} МБ; пул ${m.pool.files} файлов, ` +
      `уникальных ${m.pool.unique}, семей ${m.pool.families}; кодек не читает: ${pool.filter(f => f.day === null).map(f => f.path).join(', ') || 'нет'}`);
  }, 3_600_000); // число: мс — как полный перебор

  it('модель — простые данные: JSON туда-обратно даёт те же байты', () => {
    const b = gameFile('data/campaign/init.dat');
    const copy = JSON.parse(JSON.stringify(readSave(b))) as SaveData;
    expect(same(writeSave(copy), b)).toBe(true);
    expect(same(writeSave(structuredClone(readSave(b))), b)).toBe(true);
  });
});

describe('именованные поля init.dat (✅ эталон: verified.md S1–S9, start.md)', () => {
  const s = readSave(gameFile('data/campaign/init.dat'));
  const g = s.game;
  const home = g.realm.provinces.items.find(p => p.owner === 0 && p.mapFile.includes('map25'))!;

  it('дата 1419/07/04, кампания, 44 провинции', () => {
    expect(g.realm.day).toBe(518058);
    expect(formatDay(g.realm.day)).toBe('1419/07/04');
    expect(g.scenarioId).toBe(0);
    expect(g.realm.campaignDir).toBe('data/campaign');
    expect(g.realm.provinces.items.length).toBe(44);
    expect(g.realm.msPerDay).toBe(1000);
  });

  it('казна игрока 450 (S7)', () => { expect(g.tribes[0].jewel).toBe(450); expect(summary(s, 0).treasury).toBe(450); });

  it('запасы провинции игрока: кукуруза 310, мясо 180, дерево 780, камень 680, золото и нефрит 0 (S1–S5)', () => {
    expect(home).toBeDefined();
    expect(provinceStock(home).slice(0, 6)).toEqual([310, 180, 780, 680, 0, 0]);
  });

  it('склад Store1 40/0/570/680; вместимость складов 2300 = 1400 + 3·300 (S6, S8)', () => {
    const name = (t: number) => BUILDING_TYPES[t];
    const store = home.buildings.filter(b => name(b.type) === 'Store1');
    expect(store.length).toBe(1);
    expect(store[0].stock.slice(0, 4)).toEqual([40, 0, 570, 680]);
    const stores = home.buildings.filter(b => ['Store1', 'Mstore'].includes(name(b.type)));
    expect(stores.map(b => b.capacity).reduce((a, x) => a + x, 0)).toBe(2300);
  });

  it('постройки: 20, каменоломня с остатком 6000 (📖 start.md)', () => {
    expect(home.buildings.length).toBe(20);
    const q = home.buildings.find(b => BUILDING_TYPES[b.type] === 'Quarry')!;
    expect(q.deposit).toBe(6000);
  });

  it('люди: 110 — рабы 63, копейщики 18, лучники 12, мечники 12, командиры 2, разведчики 2, герой-копейщик 1', () => {
    const by = peopleByCaste(home, 0);
    const n = (c: string) => by.get(CASTES.indexOf(c)) ?? 0;
    expect([...by.values()].reduce((a, x) => a + x, 0)).toBe(110);
    expect([n('Slave'), n('Spearman'), n('Archer'), n('Swordsman'), n('Comm1'), n('Spy'), n('Spearman_Hero')]).toEqual([63, 18, 12, 12, 2, 2, 1]);
    for (const m of menOf(home.men[0])) { expect(m.tribe).toBe(0); expect(m.casteField).toBe(m.caste); }
  });
});

describe('именованные поля .tsg', () => {
  it('save00.tsg: дата 1419/07/08 в Realm и в заголовке', () => {
    const s = readSave(workFile(ORACLE_SAVE));
    expect(formatDay(s.game.realm.day)).toBe('1419/07/08');
    expect(saveTitle(s)).toBe('1419/07/08');
    expect(s.game.playerTribe).toBe(0);
  });
  it('мана племени игрока по сферам Sun, Moon, Stars, Nature, Soul (Д-38): 1000/1000/1000/1424/1000', () => {
    const s = readSave(workFile(MANA_SAVE));
    expect(s.game.tribes[s.game.playerTribe].mana).toEqual([1000, 1000, 1000, 1424, 1000]);
    expect(summary(s).mana).toEqual([1000, 1000, 1000, 1424, 1000]);
  });
});

describe('запись изменённой модели (списки меняют длину)', () => {
  it('добавить человека и постройку, поменять казну → прочитать обратно то же', () => {
    const s = readSave(gameFile('data/campaign/init.dat'));
    const p = s.game.realm.provinces.items.find(x => x.owner === 0)!;
    const slave: Man = structuredClone(menOf(p.men[0]).find(m => CASTES[m.caste] === 'Slave')!);
    slave.index = 4000; slave.cur = [10, 20, 30, 40];
    p.men[0].singles.push(slave);
    p.buildings.push(structuredClone(p.buildings[0]));
    s.game.tribes[0].jewel = 12345;
    const back = readSave(writeSave(s));
    expect(back).toEqual(s);
    expect(back.game.tribes[0].jewel).toBe(12345);
  });

  it('человек с сеткой, предметом на земле и предметами; постройки всех видов добавок', () => {
    // В init.dat нет cMitemObj и части добавок — собираем их кодом и проверяем запись ↔ чтение.
    const s = readSave(gameFile('data/campaign/init.dat'));
    const p = s.game.realm.provinces.items[0];
    const base = structuredClone(menOf(s.game.realm.provinces.items.find(x => x.owner === 0)!.men[0])[0]);
    const mitem: Man = { ...structuredClone(base), caste: CASTES.indexOf('MitemObj'), items: [{ type: 3, flag: 1, handle: 7 }],
      grids: { w: 2, h: 1, cells: [[1, 2], [3, 4], [5, 6], [7, 8]], tail: [9, 10, 11, 12] } };
    delete mitem.workBuilding; delete mitem.isHighPriest; delete mitem.formationLeading; delete mitem.heroId;
    mitem.mitem = { unk: 5, item: { type: 50, flag: 0, handle: 9 } };
    p.men[3].groups.push({ leader: mitem, members: [{ ...structuredClone(mitem), mitem: { unk: 1, item: null } }] });
    const kinds = ['Armourer', 'Bossbld', 'Jaguarlair', 'PyramidA1', 'GoldMine', 'Hosp1'];
    const proto = s.game.realm.provinces.items.flatMap(x => x.buildings).find(b => b.pyramid)!;
    for (const k of kinds) {
      const b = structuredClone(proto);
      b.type = BUILDING_TYPES.indexOf(k);
      delete b.pyramid; delete b.school;
      if (k === 'Armourer') b.armoury = [1, 2, 3, 4];
      if (k === 'Bossbld') { b.school = { learnTimer: 1, educatedCaste: 2, educateCount: 3 }; b.upgraded = 1; }
      if (k === 'Jaguarlair') { b.school = { learnTimer: 1, educatedCaste: 2, educateCount: 3 }; b.birthTimer = 77; }
      if (k === 'PyramidA1') { b.school = proto.school; b.pyramid = proto.pyramid; }
      if (k === 'GoldMine') { b.progress = 5; b.deposit = 6; }
      p.buildings.push(b);
    }
    s.game.realm.msgBar.lists[0].push(
      { type: 0, flag: 0, left: 1, history: 2, text: 'hello', extra: [] },
      { type: 1, flag: 1, left: 2, history: 3, text: '', extra: [1, 2, 3, 4, 5] },
      { type: 2, flag: 0, left: 3, history: 4, text: 'x', extra: [6, 7] },
    );
    expect(readSave(writeSave(s))).toEqual(s);
  });
});

describe('ошибки формата и состояния', () => {
  const b = gameFile('data/campaign/init.dat');
  it('обрезанный файл', () => { expect(() => readSave(b.subarray(0, 1000))).toThrow(SaveFormatError); });
  it('лишние байты в конце', () => {
    const x = new Uint8Array(b.length + 3); x.set(b);
    expect(() => readSave(x)).toThrow(/3 bytes left/);
  });
  it('нет сигнатуры', () => { const x = b.slice(); x[0x40] = 0x58; expect(() => readSave(x)).toThrow(/theosg42/); });
  it('неизвестный scenarioId', () => { const x = b.slice(); x[0x48] = 99; expect(() => readSave(x)).toThrow(/scenarioId 99/); });
  it('запись: значение вне типа поля, не то число племён, нет поля', () => {
    const s = readSave(b);
    const bad1 = structuredClone(s); bad1.game.tribes[0].relation[0] = 300;
    expect(() => writeSave(bad1)).toThrow(/outside \[0, 255\]/);
    const bad2 = structuredClone(s); bad2.game.tribes.pop();
    expect(() => writeSave(bad2)).toThrow(/tribes/);
    const bad3 = structuredClone(s); (bad3.game.tribes[0] as { jewel?: number }).jewel = undefined;
    expect(() => writeSave(bad3)).toThrow(/missing field value/);
    const bad4 = structuredClone(s); bad4.game.realm.spellStat.pop();
    expect(() => writeSave(bad4)).toThrow(/expected 2992 bytes/);
    const bad5 = structuredClone(s); bad5.game.realm.campaignDir = 'Ж';
    expect(() => writeSave(bad5)).toThrow(/latin1/);
    const bad6 = structuredClone(s); bad6.game.tribes[0].unkRect.push(1);
    expect(() => writeSave(bad6)).toThrow(/expected 4 numbers/);
  });
});
