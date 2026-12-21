// Этап 88, критерий 4: состояния вторжений e88/<сцена> в каталоге лаборатории (port/states/battles/e88-*.json, пишет `oracle88.py lab`;
// файлы — work/88-enemy-tactics/oracle/<сцена>/start.tsg, sha256 в описании). Открываются видом `combat` со входом в провинцию;
// боевой ИИ есть, кроме провинций с запретом миссией (26 и 5 — первый вход, cMissionHandler::vslot5 0x8217cd0).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { listedWorkFiles, readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { rowOf } from './lib/enemy-88.ts';

const NO_AI = new Set([5, 26]); // число: провинции запрета в этих сценах
const descs = readBattleDescs().filter(d => d.name.startsWith('e88/'));
const ready = descs.filter(d => workFileStatus(d.files.X).status === 'ok');
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs(), [], descs);

it('описания e88/*: провинция, start.tsg, пересоздание; файлы раздаёт дев-сервер', () => {
  expect(descs.map(d => d.name)).toEqual(expect.arrayContaining(['e88/h35', 'e88/h12', 'e88/p0', 'e88/p30', 'e88/p41', 'e88/p26a', 'e88/p5a', 'e88/hero']));
  const listed = listedWorkFiles();
  for (const d of descs) { expect(d.prov, d.name).toBeTypeOf('number'); expect(d.recreate).toMatch(/oracle88\.py start/); expect(listed.get(d.files.X.file)).toEqual(d.files.X); }
});

describe.skipIf(!ready.length)('открываются в лаборатории (work/88-enemy-tactics; нет — пропуск)', () => {
  it.each(ready.map(d => [d.name, d.prov!] as const))('%s: вход в %i, обе стороны на карте', { timeout: 120_000 }, async (name, prov) => {
    const s = await openSession(cat, src, parseAddress(`view=combat&state=${name}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${prov}&t=3`));
    expect(s.state.screen.kind).toBe('province');
    const men = Object.values(rowOf(s.state, prov)).filter(m => m.hp > 0 && m.x >= 0);
    expect(men.some(m => m.tribe === 0)).toBe(true);
    expect(men.some(m => m.tribe > 0 && m.tribe < 8)).toBe(true);
    expect(!!(s.state as { battleAi?: unknown }).battleAi).toBe(!NO_AI.has(prov));
  });
});
