// Этап 27, критерий 4: лаборатория «заклинание против записи эталона кадр в кадр» — вид `magic-exact`
// (src/app/magic-exact-lab.ts) и общий код записи (src/lab/magic-exact.ts). Синтетика (без work/): воспроизведение консоли и
// ввода на built/fight-5v5. Сцены эталона (work/27-verify-magic/lab/, stages/27-verify-magic/src/lab-slice.ts; нет — пропуск):
// порт ведёт сцену с Load, ставит людей консоли и отдаёт приказы эталона в те же кадры; сверка кадров (ГСЧ, позиции, жизни —
// src/lab/battle-exact.ts) и заклинаний ufoList на каждом кадре.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { buildCatalog, type OracleDesc, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { listedWorkFiles, readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { portFrameOf } from '../src/lab/battle-exact.ts';
import { menByIndex, parseMagicRecord, portSpells, recordSpells, type MagicRecord } from '../src/lab/magic-exact.ts';
import { attachMagic, magicSpellsHtml, MAGIC_VIEW, replayObserver } from '../src/app/magic-exact-lab.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { EXPECT, EXPECT_END, SCENES } from './lib/magic-exact.ts';
import { SPELL_COUNT, spellInfo } from '../src/magic/index.ts';

const files = diskFiles();
const view = findView(MAGIC_VIEW)!;

describe('вид magic-exact: реестр и воспроизведение записи (синтетика, built/fight-5v5)', () => {
  it('в реестре; запись без spawns/inputs/spells не читается', () => {
    expect(view.id).toBe(MAGIC_VIEW);
    expect(() => parseMagicRecord(JSON.stringify({ prov: 25, frames: [] }))).toThrow(/spawns/);
  });
  it('после кадра f — люди консоли кадра f (номер и поля из записи) и ввод кадра f командой следующего такта, без повторов', async () => {
    const cat = buildCatalog([]);
    const s = await openSession(cat, { files, work: async () => null }, parseAddress(`view=${MAGIC_VIEW}&state=built/fight-5v5&modules=combat=original&game=pause&cmd=enterProvince:province=25&t=0`));
    const rec: MagicRecord = {
      battle: 'synth', scene: 'synth', prov: 25, last: 10, frames: [], spells: [[0, []]],
      spawns: [{ frame: 3, men: [{ id: 1999, caste: 26, tribe: 1, x: 60, y: 60, dir: 2, xp: 7, food: 100, cur: [55, 1000, 10, 10], max: [120, -1, 40, 50], bonus: [0, 0, 0, 0], mode: 6, status: 13, frame: 4, endFrame: 20 }] }],
      inputs: [{ frame: 5, cmd: { type: 'manStop', tribe: 0, province: 25, men: [] } }],
    };
    s.observers.push(replayObserver(rec));
    const frames: number[] = [];
    let m: ReturnType<ReturnType<typeof menByIndex>['get']>;
    for (let i = 0; i < 8; i++) {
      s.step(); frames.push(portFrameOf(s.state, 25));
      if (frames.at(-1) === 3) m = menByIndex(s.state, 25).get(1999); // сразу после кадра 3 (дальше бой пересчитывает поля)
    }
    expect([m!.caste, m!.tribe, m!.x, m!.y, m!.xp, m!.cur[0], m!.max[0]]).toEqual([26, 1, 60, 60, 7, 55, 120]);
    expect(m!.max[1]).toBeGreaterThan(0); // −1 в записи — как посчитал createMan
    expect(frames).toContain(3);
    const at = frames.indexOf(5) + 1; // такт после кадра 5
    expect(s.cmds.filter(c => c.cmd.type === 'manStop').map(c => c.tick)).toEqual([at]);
    replayObserver(rec)({ ...s, state: s.state, ticks: at } as typeof s); // повтор того же кадра — не дублирует
    expect(s.cmds.filter(c => c.cmd.type === 'manStop')).toHaveLength(1);
  });
  it('состояние без записи сцены — так и сказано', async () => {
    const s = await openSession(buildCatalog([]), { files, work: async () => null },
      parseAddress(`view=${MAGIC_VIEW}&state=built/fight-5v5&modules=combat=original&game=pause&t=0`), undefined, view.open!.bind(view));
    const lab = await attachMagic(s);
    expect(lab.record).toBeNull();
    expect(magicSpellsHtml(s, lab, 25)).toContain('me-norecord');
  });
});

// ---------------------------------------------------------------- сцены эталона (work/, не в git)

const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const descs = readBattleDescs().filter(d => d.name.startsWith('magic/'));
const ready = descs.filter(d => [...Object.values(d.files), ...Object.values(d.records ?? {})].every(f => workFileStatus(f).status === 'ok'));
const cat = buildCatalog(readOracleDescs(), [], descs);
const openScene = (d: OracleDesc, t: number) => openSession(cat, src, parseAddress(
  `view=${MAGIC_VIEW}&state=${d.name}&modules=${PLAY_MODULES}&game=pause&cmd=enterProvince:province=${d.prov}&t=${t}`), undefined, view.open!.bind(view));

describe('описания сцен (port/states/battles/magic-*.json, lab-slice.ts)', () => {
  it('провинция, start.tsg и срез с sha256; файлы раздаёт дев-сервер; манифест out/manifest-lab.sha256', () => {
    const listed = listedWorkFiles();
    for (const d of descs) {
      expect(d.prov, d.name).toBe(25);
      expect(d.recreate, d.name).toMatch(/lab-slice\.ts/);
      for (const f of [d.files.X, d.records!.frames]) { expect(f.sha256).toMatch(/^[0-9a-f]{64}$/); expect(listed.get(f.file)).toEqual(f); }
    }
    const manifest = parseManifest(readFileSync(join(repoRoot, 'stages/27-verify-magic/out/manifest-lab.sha256'), 'utf8'));
    expect(manifest.map(e => `${e.sha256} ${e.path}`).sort()).toEqual(descs.flatMap(d => [d.files.X, d.records!.frames]).map(f => `${f.sha256} ${f.file}`).sort());
  });
});

// Критерии 3 и 4 этапа 27: каждое из 33 заклинаний таблицы порта (spells.ts, №1…33) снято сценой со строгим тестом
// (EXPECT → magic-exact.test.ts, до конца записи) и открывается в лаборатории состоянием magic/<сцена> (описание в git).
describe('33 из 33: заклинание → сцена строгого теста → состояние лаборатории', () => {
  it('у каждого номера 1…SPELL_COUNT есть сцена, сошедшаяся до конца записи, и состояние magic/<сцена>', () => {
    const lab = new Set(descs.map(d => d.name));
    const covered = new Map<number, string[]>();
    for (const [n, sc] of Object.entries(SCENES)) {
      if (!EXPECT[n] || !EXPECT_END.includes(n) || !lab.has(`magic/${n}`)) continue;
      covered.set(sc.no, [...(covered.get(sc.no) ?? []), n]);
    }
    const missing = Array.from({ length: SPELL_COUNT }, (_, k) => k + 1).filter(no => !covered.has(no)).map(no => `${no} ${spellInfo(no)?.cls}`);
    expect(missing).toEqual([]);
    expect(covered.size).toBe(SPELL_COUNT);
    for (const n of Object.keys(SCENES)) expect(lab.has(`magic/${n}`), n).toBe(true); // и у каждой сцены — состояние
  });
});

describe.skipIf(!ready.length)('сцены заклинаний в лаборатории (work/27-verify-magic; нет — пропуск)', () => {
  it.each(ready.map(d => [d.name, d] as const))('%s: порт ведёт сцену записи, сверены все её кадры и заклинания', async (n, d) => {
    const s = await openScene(d, 0);
    const lab = await attachMagic(s);
    const rec = lab.record!;
    let spellsFirst: number | null = null, spellFrames = 0;
    for (let i = 0; i <= rec.last + 1; i++) {
      s.step();
      const f = portFrameOf(s.state, rec.prov);
      if (f < 1 || f > rec.last) continue;
      const b = recordSpells(rec, f);
      if (!b) continue; // кадра нет в записи
      if (b.length) spellFrames++;
      if (spellsFirst === null && portSpells(s.state, rec.prov).join('|') !== b.join('|')) spellsFirst = f;
    }
    const t = lab.battle.track!;
    console.log(`${n}: сверено ${t.compared}/${rec.frames.length}; первый расходящийся ${t.first ?? 'нет'} (ГСЧ ${t.firstRng ?? 'нет'}, люди ${t.firstMen ?? 'нет'}); заклинания — ${spellsFirst ?? 'до конца'} (кадров с заклинаниями ${spellFrames})`);
    expect([t.from, t.compared, t.skipped]).toEqual([1, rec.frames.length, 0]);
    expect(spellFrames).toBeGreaterThan(0);
    if (EXPECT_END.includes(n.slice('magic/'.length))) expect([t.first, spellsFirst]).toEqual([null, null]); // как строгий тест
  }, 600_000);
});
