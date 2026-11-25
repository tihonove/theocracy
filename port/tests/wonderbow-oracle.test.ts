// Сценарии цикла Wonderbow против эталона (этап 23, stages/23-mechanics/out/scenarios.md, раздел «Wonderbow»).
// «До» — порт из сохранения эталона a4-s3 (tests/lib/wonderbow-oracle.ts); эталон грузит его и пускает время Realm
// (stages/23-mechanics/src/wonderbow/oracle.py); порт идёт по тем же суткам (economy=original, остальное — заглушки).
// WB_RECREATE=1 — только записать «до» (затем съёмка эталона).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { workDir } from './lib/data.ts';
import { formatDay, loadGame, provinceStock, saveGame } from '../src/core/index.ts';
import { armouryDaysLeftOf, armourySlavesShort, armouryWorking, ARM, C, R } from '../src/economy/index.ts';
import { showDiff, selapParams } from './lib/economy-oracle.ts';
import {
  aliveOf, ARMOURER, HOME, runWb, WB_RECREATE, WB_SCENARIOS, wbBefore, wbFile, wbMeta, wbSave, writeBefores, type WbStep,
} from './lib/wonderbow-oracle.ts';

/** Строки чисел панели оружейной на экране эталона (y центра строки OCR). */
const PANEL_Y = { daysLeft: 333, slavesNeeded: 374, working: 393, woodLeft: 412, provinceWood: 487 }; // число: пиксели кадра эталона (panel.png)

const report = (id: string, r: WbStep[]): string =>
  r.map(o => `${id} ${o.file} ${formatDay(o.day)}: разница ${Object.keys(o.diff).length}` +
    (o.made.length ? `; Wonderbow порта ${o.made.map(m => `№${m.index} ${formatDay(m.day)} сытость ${m.food0}`).join(', ')}` : '') +
    (Object.keys(o.diff).length ? '\n' + showDiff(o.diff, 15) : '')).join('\n');

if (process.env.WB_RECREATE) {
  it('записать «до» сценариев Wonderbow', () => { console.log(writeBefores().join('\n')); });
} else {
  describe('«до» в записи = «до», которое собирает порт (подмостки воспроизводимы)', () => {
    for (const sc of WB_SCENARIOS)
      it(sc.id, () => { expect(saveGame(wbBefore(sc))).toEqual(wbFile(sc.id, 'before.tsg')); });
  });

  for (const sc of WB_SCENARIOS)
    describe(`${sc.id}: ${sc.title}`, () => {
      it('порт = эталон на каждой вехе (срез экономики этапа 7 + поля оружейной)', () => {
        const r = runWb(sc.id);
        console.log(report(sc.id, r));
        expect(r.map(o => showDiff(o.diff, 10)).filter(Boolean)).toEqual([]);
      });
    });

  describe('манифест записей (stages/23-mechanics/out/manifest-wonderbow.sha256)', () => {
    it('каждый файл на месте и с тем sha256', () => {
      const lines = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../stages/23-mechanics/out/manifest-wonderbow.sha256'), 'utf8')
        .split('\n').filter(l => l && !l.startsWith('#'));
      expect(lines.length).toBeGreaterThan(0);
      const bad = lines.filter(l => {
        const [h, path] = l.split(/\s+/);
        return createHash('sha256').update(readFileSync(join(workDir(), path))).digest('hex') !== h;
      });
      expect(bad).toEqual([]);
    });
  });

  describe('эталон: что видно в записях (для scenarios.md)', () => {
    it('woodUsed, рабы, Wonderbow по вехам; строки «Slave died» журнала; числа панели в конце = порт', () => {
      const P = selapParams();
      for (const sc of WB_SCENARIOS) {
        const meta = wbMeta(sc.id);
        const rows = ['before.tsg', ...meta.saves.map(s => s.file)].map(f => {
          const sv = wbSave(sc.id, f), p = sv.game.realm.provinces.items[HOME], b = p.buildings.find(x => x.index === ARMOURER)!;
          return `${f} ${formatDay(sv.game.realm.day)}: armoury ${b.armoury!.join(',')}, рабов назначено ${b.assignedMen[C.Slave]}, ` +
            `Wonderbow ${aliveOf(sv, C.Dragonkiller).map(m => `№${m.index}`).join(' ') || '—'}, дерево ${provinceStock(p)[R.wood]}`;
        });
        console.log(`${sc.id}:\n  ${rows.join('\n  ')}\n  журнал: ${(meta.log ?? []).filter(l => /Slave died/.test(l)).length} строк «Slave died»`);
        // панель оружейной эталона в конце (после последней вехи; вход в провинцию время не двигает)
        const last = loadGame(wbFile(sc.id, meta.saves.at(-1)!.file));
        const p = last.save.game.realm.provinces.items[HOME], b = p.buildings.find(x => x.index === ARMOURER)!;
        const a = b.armoury!, wood = provinceStock(p)[R.wood];
        const woodLeft = P.H_ARMOURER_WoodToCatapult - a[ARM.woodUsed], dl = armouryDaysLeftOf(b, P, wood);
        const port: Record<string, string> = {
          daysLeft: dl < 0 ? '----' : String(dl), slavesNeeded: String(armourySlavesShort(P.H_ARMOURER_SLAVE_IN_CATAPULT, a[ARM.slavesUsed], b.assignedMen[C.Slave])),
          woodLeft: String(woodLeft), provinceWood: String(wood), working: armouryWorking(woodLeft, wood, b.assignedMen[C.Slave]) ? '1' : '0',
        };
        // числа панели cVOBldHWeap эталона (OCR шрифтом игры) по строке y: Days left (0x12, 0x128), рабы (10, 0x151),
        // «работает» (0x6e, 0x164), дерево осталось (3, 0x177), дерево в провинции (0x2d, 0x1c2) — экран = панель + (640, 30)
        const at = (y: number) => meta.panel?.nums.find(n => Math.abs(n[1] - y) <= 3)?.[2]; // число: допуск строки, пикс.
        const oracle = { daysLeft: at(PANEL_Y.daysLeft), slavesNeeded: at(PANEL_Y.slavesNeeded), woodLeft: at(PANEL_Y.woodLeft), provinceWood: at(PANEL_Y.provinceWood), working: at(PANEL_Y.working) };
        console.log(`  панель по последней вехе: порт ${JSON.stringify(port)}; эталон (OCR) ${JSON.stringify(oracle)}`);
        expect(oracle, sc.id).toEqual(port);
      }
      expect(WB_RECREATE).toContain('oracle.py');
    });
  });
}
