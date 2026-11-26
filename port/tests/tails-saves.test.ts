// Этап 31, кусок В (критерий 10): сохранения-входы для кадров эталона, собранные правкой родного .tsg портом (codec — тот же,
// что пишет Save): то, чего нет ни в одном сохранении эталона (сканированы все .tsg work/) и не делается консолью.
//   gov2.tsg       — 14-panels a4-s6, дворец №477 провинции 25 улучшен до Education Centre (Bossbld +0x230 = 1) → кадры
//                    warning_governor2 (stages/31-ui-tails-2/src/tails_frames.py governor2);
//   jag.tsg        — 7-economy e7-lama/t1 (люди + лама), 3 свободных раба → ягуары (каста 2: класс и поле +0xb3; у раба
//                    добавка cWorker, у ягуара — нет) → окно еды «все трое» без мяса (food_frames.py f31-jag);
//   jagmeat.tsg / all.tsg — после f31-meat (эталон назначил рабов на ранчо №480): 3 раба → ягуары (+ 2 → ламы) → «люди +
//                    ягуары» и «все трое» с мясом.
// Консоль `man jaguar 0 N` в провинции начинает бой (этап 24, f24-jag) — потому ягуары правкой, а окно Info — из Realm без входа.
// THEO_WRITE_SAVES=1 — записать в work/31-ui-tails-2/saves/; без — записанные (если есть) равны сборке (воспроизводимость).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILDING_TYPES, readSave, writeSave, type Man, type SaveData } from '../src/core/index.ts';
import { C } from '../src/economy/index.ts';
import { workDir } from './lib/data.ts';

const OUT = join(workDir(), '31-ui-tails-2/saves');
const PROV = 25; // число: провинция Halls of Freedom
const PALACE = 477; // число: Building.index дворца провинции 25 (a4-s6)

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const read = (rel: string): { bytes: Uint8Array; s: SaveData } => {
  const b = readFileSync(join(workDir(), rel));
  const bytes = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  return { bytes, s: readSave(bytes) };
};
/** Свободные рабы игрока провинции (одиночки, живые, без работы и не в постройке) — по порядку списка. */
const idleSlaves = (s: SaveData): Man[] => (s.game.realm.provinces.items[PROV]!.men[s.game.playerTribe]?.singles ?? [])
  .filter(m => m.casteField === C.Slave && !m.workBuilding && !m.building && (m.cur[0] ?? 0) > 0 && m.doing !== 2 && m.doing !== 10); // число: doing 2 — умирает, 10 — призрак
/** Раб → каста (класс +0xb3 и поле): добавки cWorker у новой касты нет — поле убирается. */
function recaste(m: Man, caste: number): void { m.caste = m.casteField = caste; delete m.workBuilding; }

export interface SaveEdit { name: string; from: string; edit: (s: SaveData) => void }
export const SAVE_EDITS: SaveEdit[] = [
  { name: 'gov2', from: '14-panels/a4/saves/a4-s6/X.tsg', edit: s => {
    const b = s.game.realm.provinces.items[PROV]!.buildings.find(x => x.index === PALACE)!;
    expect(BUILDING_TYPES[b.type]).toBe('Bossbld');
    b.upgraded = 1;
  } },
  { name: 'jag', from: '7-economy/scenarios/e7-lama/t1.tsg', edit: s => { for (const m of idleSlaves(s).slice(0, 3)) recaste(m, C.Jaguar); } }, // число: 3 ягуара
  { name: 'jagmeat', from: '31-ui-tails-2/food/f31-meat/t1.tsg', edit: s => { for (const m of idleSlaves(s).slice(0, 3)) recaste(m, C.Jaguar); } }, // число: 3 ягуара
  { name: 'all', from: '31-ui-tails-2/food/f31-meat/t1.tsg', edit: s => {
    const free = idleSlaves(s);
    for (const m of free.slice(0, 3)) recaste(m, C.Jaguar); // число: 3 ягуара
    for (const m of free.slice(3, 5)) recaste(m, C.Lama); // число: 2 ламы
  } },
];

export function buildSave(e: SaveEdit): Uint8Array {
  const { bytes, s } = read(e.from);
  expect(sha(writeSave(s)), `${e.from}: codec — байт в байт`).toBe(sha(bytes));
  e.edit(s);
  const out = writeSave(s);
  readSave(out); // читается
  return out;
}

describe('сохранения-входы куска В (правка .tsg портом)', () => {
  for (const e of SAVE_EDITS) {
    it.skipIf(!existsSync(join(workDir(), e.from)))(e.name, () => {
      const out = buildSave(e), f = join(OUT, `${e.name}.tsg`);
      if (process.env.THEO_WRITE_SAVES) { mkdirSync(OUT, { recursive: true }); writeFileSync(f, out); }
      else if (existsSync(f)) expect(sha(readFileSync(f)), `${f} = сборка`).toBe(sha(out));
      const s = readSave(out), p = s.game.realm.provinces.items[PROV]!;
      if (e.name === 'gov2') expect(p.buildings.find(x => x.index === PALACE)!.upgraded).toBe(1);
      else expect(p.men[s.game.playerTribe]!.singles.filter(m => m.casteField === C.Jaguar).length).toBe(3); // число: 3 ягуара
    });
  }
});
