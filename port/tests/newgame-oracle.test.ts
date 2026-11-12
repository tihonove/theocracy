// Новая партия ПОРТА в эталоне — по записям (этап 7, критерий 10; без живого эталона). Записи —
// work/7-economy/port-saves/new-province/ (stages/7-economy/src/province_oracle.py; манифест
// stages/7-economy/out/manifest-port-saves.sha256; пересоздать — RECREATE_STAGE7). P — сохранение порта «new-province»
// (tests/lib/port-saves.ts, тот же код, что play.html).
import { describe, expect, it } from 'vitest';
import { readSave, saveTitle, withTitle, writeSave } from '../src/core/index.ts';
import { screenFromState, screenFiles } from '../src/view/province/index.ts';
import { buildPortSaves } from './lib/port-saves.ts';
import { checkProvinceRun, portEnterLeave, stage7File, stage7Frames, stage7Settings } from './lib/newgame-oracle.ts';
import { provRes, verdict } from './lib/province-frames.ts';
import { diffFrom } from './lib/oracle.ts';
import { loadGame } from '../src/core/index.ts';

const bytes = (n: string) => stage7File('new-province', n);

/** Пути полей, где две модели различаются (индексы → []). */
function changedPaths(a: unknown, b: unknown, path = '', out = new Set<string>()): Set<string> {
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) {
    if (a !== b) out.add(path.replace(/\[\d+\]/g, '[]'));
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) out.add(path.replace(/\[\d+\]/g, '[]') + '.length');
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
    changedPaths((a as any)[k], (b as any)[k], Array.isArray(a) ? `${path}[${k}]` : `${path}.${k}`, out);
  return out;
}

describe('Н2: новая партия порта в эталоне — загрузка, Realm, вход в провинцию 25 без падения', async () => {
  const P = (await buildPortSaves()).find(x => x.name === 'new-province')!;

  it('Loading OK, без заставки, Realm = порт, пересохранение = P (Д-1); провинция — вход и выход, Fatal нет; два Saving OK', async () => {
    const c = await checkProvinceRun('new-province', P.bytes);
    console.log('Н2:', JSON.stringify(c));
    expect(c.loadingOk).toBe(true);
    expect(c.intro).toBe(false); // scenarioFlag 0: оригинал не начинает кампанию заново
    expect(c.qDiff).toBe(0);
    expect(c.realm.matched).toBe(c.realm.total);
    expect(c.province).toBe(true);
    expect(c.fatal).toBeNull();
    expect(c.savingOk).toBe(2); // число: два сохранения прогона (Q и R)
  });

  it('Н3: R (эталон: вход в провинцию 25 и выход) против порта (то же командами ядра) — разница поимённо', () => {
    const gs = stage7Settings('new-province');
    const R = readSave(bytes('R.tsg'));
    const port = withTitle(portEnterLeave(P.bytes, gs), saveTitle(R));
    const paths = [...changedPaths(port, R)].sort();
    console.log('Н3: порт → R эталона:', paths.join(', '), `; байт с 0x40: ${diffFrom(writeSave(port), bytes('R.tsg'))}`);
    // какие люди успели пройти, от прогона к прогону разное (настоящее время) — разница только в их полях ходьбы
    expect(paths.filter(x => !R_RESIDUAL.includes(x))).toEqual([]);
    expect(paths).toContain('.title[]');
    // мана ИИ: P записан портом после входа в провинцию 25 — уже 70000 (cProvince::vslot1), у эталона то же
    expect(readSave(P.bytes).game.tribes.slice(1).every(t => t.mana.every(m => m === 70000))).toBe(true); // число: MAX_MANA
    expect(R.game.tribes.slice(1).every(t => t.mana.every(m => m === 70000))).toBe(true); // число: MAX_MANA selap.txt
  });

  it('Н4: кадр провинции 25 эталона против вида порта для того же сохранения', async () => {
    const { res } = await provRes();
    const s = loadGame(P.bytes);
    const sc = screenFromState(s, 25); // число: Halls of Freedom
    await res.load(screenFiles(sc.province));
    for (const f of ['province', 'province-b']) {
      const { v } = await verdict(sc, stage7Frames('new-province'), f);
      console.log(`Н4 ${f}: совпало ${v.matched}/${v.total} (${(100 * v.matched / v.total).toFixed(3)}%), остаток ${v.residual}, интерфейс ${v.ui}, людей ${v.men}`);
      expect(v.ui).toBe(0);
      expect(v.matched / v.total).toBeGreaterThan(0.99); // число: доля — остаток объяснён в scenarios.md (Н4)
    }
  }, 240_000);
});

/** Остаток «порт → R эталона» после входа и выхода (без хода времени Realm). */
const R_RESIDUAL: string[] = [
  '.game.realm.provinces.items[].men[].groups[].leader.dir',
  '.game.realm.provinces.items[].men[].groups[].leader.unkF8',
  '.game.realm.provinces.items[].men[].groups[].leader.x',
  '.game.realm.provinces.items[].men[].groups[].leader.y',
  '.game.realm.provinces.items[].men[].groups[].leader.unk1a0', // ❓ счётчик людей, идёт, пока открыта провинция
  '.game.realm.provinces.items[].men[].singles[].dir',          // ✅ ≈4 с в провинции у эталона: идущие люди сдвинулись
  '.game.realm.provinces.items[].men[].singles[].unk1a0',       //    (x, y, dir, unkF8 — подклетка) — ходьба, этап 8;
  '.game.realm.provinces.items[].men[].singles[].unkF8',        //    у порта заглушки, время в провинции не идёт
  '.game.realm.provinces.items[].men[].singles[].x',
  '.game.realm.provinces.items[].men[].singles[].y',
  '.title[]',                                                   // после имени позиции — мусор памяти оригинала
];
