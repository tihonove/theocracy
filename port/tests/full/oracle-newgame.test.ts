// check:full (THEO_FULL=1, живой эталон), этап 7, критерии 10 и 11: stages/7-economy/src/province_oracle.py —
// эталон грузит P → Realm → пересохранение Q → вход в провинцию 25 → кадры → Realm → сохранение R.
//   new-province, s6-year-enter — сохранения порта (tests/lib/port-saves.ts — тот же код, что play.html);
//   place-s3-built, place-s6-year — X.tsg каталога этапа 5 как есть (где оригинал ставит людей без места).
// Снимает в work/7-economy/full/newgame-<метка>/ и сверяет там: записи work/7-economy/port-saves/ (манифест
// stages/7-economy/out/manifest-port-saves.sha256) не трогает — R.tsg и кадры провинции от прогона к прогону другие
// (люди ходят в настоящем времени). Пересоздать записи: RECREATE_STAGE7=1 (тогда — в port-saves и манифест).
// По записям без эталона сверяют tests/newgame-oracle.test.ts, tests/placemen.test.ts, tests/port-saves.test.ts.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { buildPortSaves } from '../lib/port-saves.ts';
import { checkProvinceRun, PLACE_STATES, STAGE7_DIR, STAGE7_PORT_SAVES, STAGE7_RECORDS } from '../lib/newgame-oracle.ts';
import { workFile } from '../lib/data.ts';

describe('эталон: сохранения грузятся и входят в провинцию (критерии 10, 11 этапа 7)', () => {
  it('P → Load → Realm → Q; провинция 25 без падения; R', async () => {
    const ps = (await buildPortSaves()).filter(x => STAGE7_PORT_SAVES.includes(x.name));
    const all = [
      ...ps.map(p => ({ name: p.name, bytes: p.bytes, slot: p.slot, note: p.note })),
      ...PLACE_STATES.map(st => ({ name: `place-${st}`, bytes: workFile(`5-core/saves/${st}/X.tsg`), slot: 0, note: `oracle/${st}@X как есть` })),
    ];
    const root = process.env.RECREATE_STAGE7 ? STAGE7_RECORDS : `full/newgame-${Date.now()}`;
    for (const p of all) {
      const d = STAGE7_DIR(p.name, root);
      mkdirSync(d, { recursive: true });
      writeFileSync(join(d, 'P.tsg'), p.bytes);
      writeFileSync(join(d, 'P.json'), JSON.stringify({ slot: p.slot, note: p.note }, null, 1) + '\n');
    }
    execFileSync('python3', ['-I', join(repoRoot, 'stages/7-economy/src/province_oracle.py'), 'shoot', '--into', root, ...all.map(p => p.name)], { stdio: 'inherit', timeout: 1_800_000 });
    for (const p of all) {
      const c = await checkProvinceRun(p.name, p.bytes, root);
      console.log(root, p.name, JSON.stringify(c));
      expect(c.loadingOk && c.province && !c.fatal && c.savingOk === 2).toBe(true);
    }
  }, 2_000_000);
});
