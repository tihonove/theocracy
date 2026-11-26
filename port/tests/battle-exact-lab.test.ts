// Этап 26, критерий 4: лаборатория «бой против записи эталона кадр в кадр» — сверка кадра (src/lab/battle-exact.ts) и вид
// `battle-exact` (src/app/battle-exact-lab.ts). Синтетика (без work/): запись снята с самого порта на built/fight-5v5, затем
// в ней испорчен кадр — вид обязан показать «совпадает» до него, «расходится» на нём, первый расходящийся кадр и список
// расхождений; снимки кадра и панели — регрессия. Записи эталона (work/26-battle-exact/lab/, lab_slice.py; нет — пропуск):
// порт ведёт тот же бой, что tests/lib/rng-battles.ts (номер первого расхождения не зашит — он растёт с исправлениями).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { loadGame, saveGame, type GameState } from '../src/core/index.ts';
import { buildCatalog, type CatalogEntry, type OracleDesc, type StateSource, type WorkFile } from '../src/lab/catalog.ts';
import { formatAddress, parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView, VIEWS } from '../src/lab/views.ts';
import { listedWorkFiles, readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import {
  checkFrame, diffFrame, diffText, divergentMen, newTrack, parseBattleRecord, portFrameOf, portMenOf, recordFrame, trackStep,
  type BattleRecord, type BattleRecordFrame,
} from '../src/lab/battle-exact.ts';
import { attachBattle, battleExactFrame, battleExactHtml, battleExactView, BATTLE_VIEW, loadBattleRecord } from '../src/app/battle-exact-lab.ts';
import { PLAY_MODULES } from '../src/registry.ts';

const files = diskFiles();
const PROV = 25; // число: провинция built/fight-5v5
const FRAMES = 40; // число: кадров синтетической записи
const BAD = 17; // число: испорченный кадр синтетики

// ---------------------------------------------------------------- синтетика: запись с самого порта

const builtCat = buildCatalog([]);
const SYNTH_START = 'synth/start.tsg', SYNTH_REC = 'synth/frames.json', SYNTH_OK = 'synth/frames-ok.json';
const wf = (file: string): WorkFile => ({ file, sha256: '0'.repeat(64) });
const synthDesc = (rec: string, name = 'battle/synth'): OracleDesc => ({
  name, description: 'синтетика: запись снята с порта', origin: 'oracle', recreate: 'tests/battle-exact-lab.test.ts',
  files: { X: wf(SYNTH_START) }, records: { frames: wf(rec) }, prov: PROV,
});
const addr = (state: string, t: number, modules = 'combat=original') =>
  parseAddress(`view=${BATTLE_VIEW}&state=${state}&modules=${modules}&game=pause&cmd=enterProvince:province=${PROV}&t=${t}`);

/** Запись с порта: после каждого шага — ГСЧ и люди провинции [x, y, hp]. */
async function recordPort(): Promise<{ start: Uint8Array; rec: BattleRecord }> {
  const s0 = await builtCat.find(e => e.id === 'built/fight-5v5')!.load({ files, work: async () => null });
  const start = saveGame(s0);
  const s = await openSession(buildCatalog([], [], [synthDesc(SYNTH_OK)]), { files, work: async f => (f.file === SYNTH_START ? start : null) }, addr('battle/synth', 0));
  const frames: BattleRecordFrame[] = [];
  for (let i = 0; i < FRAMES; i++) {
    s.step();
    const men: BattleRecordFrame['men'] = {};
    for (const [id, m] of portMenOf(s.state, PROV)) men[id] = [m.x === 0xffff ? -1 : m.x, m.y === 0xffff ? -1 : m.y, m.cur[0]]; // число: u16 −1
    frames.push({ f: portFrameOf(s.state, PROV), rng: [s.state.rng.main.count, s.state.rng.main.x >>> 0], men });
  }
  return { start, rec: { battle: 'synth', prov: PROV, last: FRAMES, source: 'синтетика', frames } };
}
const synth = await recordPort();
/** Испорченная копия: на кадре BAD у одного живого — клетка x + 1 и жизни − 5, ГСЧ x другой; кадр BAD + 3 выпал. */
const victim = Number(Object.entries(synth.rec.frames[BAD - 1].men).find(([, m]) => m[2] > 0 && m[0] >= 0)![0]);
const broken: BattleRecord = structuredClone(synth.rec);
{
  const f = broken.frames[BAD - 1];
  f.men[victim] = [f.men[victim][0] + 1, f.men[victim][1], f.men[victim][2] - 5]; // число: порча записи
  f.rng[1] = (f.rng[1] + 1) >>> 0;
  broken.frames.splice(BAD + 2, 1); // кадр BAD + 3 — нет в записи
}
const enc = (r: BattleRecord) => new TextEncoder().encode(JSON.stringify(r));
const synthSrc: StateSource = {
  files,
  async work(f) { return f.file === SYNTH_START ? synth.start : f.file === SYNTH_REC ? enc(broken) : f.file === SYNTH_OK ? enc(synth.rec) : null; },
};
const synthCat = buildCatalog([], [], [synthDesc(SYNTH_REC), synthDesc(SYNTH_OK, 'battle/synth-ok'), synthDesc('synth/нет.json', 'battle/synth-none')]);
const view = findView(BATTLE_VIEW)!;
const openSynth = (state: string, t: number, modules?: string) => openSession(synthCat, synthSrc, addr(state, t, modules), undefined, view.open!.bind(view));

describe('сверка кадра (src/lab/battle-exact.ts) на синтетике', () => {
  const rf = (over: Partial<BattleRecordFrame> = {}): BattleRecordFrame => ({ f: 1, rng: [10, 20], men: {}, ...over });
  const man = (index: number, x: number, y: number, hp: number) => ({ index, x, y, cur: [hp] }) as never;
  it('совпал — пусто; ГСЧ count и x — отдельные поля; люди — x, y, hp; нет у порта; мёртвые с обеих сторон не сверяются', () => {
    const men = new Map([[1, man(1, 5, 6, 30)], [2, man(2, 0xffff, 0xffff, 0)], [3, man(3, 7, 7, 10)], [9, man(9, 1, 1, 1)]]);
    expect(diffFrame({ count: 10, x: 20 }, men, rf({ men: { 1: [5, 6, 30], 2: [-1, -1, 0] } }))).toEqual([]);
    expect(diffFrame({ count: 11, x: 21 }, men, rf())).toEqual([
      { man: -1, field: 'rng.count', port: 11, oracle: 10 }, { man: -1, field: 'rng.x', port: 21, oracle: 20 }]);
    expect(diffFrame({ count: 10, x: 20 }, men, rf({ men: { 1: [4, 7, 25], 2: [3, 3, 0], 3: [7, 7, 0], 4: [1, 2, 5], 5: [-1, -1, 9], 6: [1, 1, 0] } }))).toEqual([
      { man: 1, field: 'x', port: 5, oracle: 4 }, { man: 1, field: 'y', port: 6, oracle: 7 }, { man: 1, field: 'hp', port: 30, oracle: 25 },
      { man: 3, field: 'hp', port: 10, oracle: 0 }, { man: 4, field: 'missing', port: null, oracle: 5 }]); // число: синтетика
    expect(diffFrame({ count: 10, x: 0xfffffffe }, men, rf({ rng: [10, -2 >>> 0] }))).toEqual([]); // x — беззнаковое
  });
  it('кадр записи по номеру (с пропусками); разбор; тексты; номера расходящихся', () => {
    const r: BattleRecord = { battle: 'x', prov: 1, last: 9, frames: [1, 2, 4, 7, 9].map(f => rf({ f })) };
    expect([1, 2, 3, 4, 7, 8, 9, 0, 10].map(f => recordFrame(r, f)?.f ?? null)).toEqual([1, 2, null, 4, 7, null, 9, null, null]);
    expect(parseBattleRecord(JSON.stringify(r)).frames).toHaveLength(5);
    expect(() => parseBattleRecord('{}')).toThrow(/prov/);
    expect(diffText({ man: -1, field: 'rng.x', port: 1, oracle: 2 })).toBe('ГСЧ rng.x: порт 1 / эталон 2');
    expect(diffText({ man: 7, field: 'missing', port: null, oracle: 30 })).toBe('№7: нет у порта (у эталона hp 30)');
    expect(divergentMen([{ man: -1, field: 'rng.x', port: 1, oracle: 2 }, { man: 3, field: 'x', port: 1, oracle: 2 }, { man: 3, field: 'hp', port: 1, oracle: 2 }])).toEqual([3]);
  });
  it('ход сверки: совпадает до испорченного кадра, первый расходящийся — он (ГСЧ и люди), пропуски кадров, повтор кадра', async () => {
    const s = loadGame(synth.start);
    const at = (f: number, rec: BattleRecord) => {
      s.screen = { kind: 'province', province: PROV, accUs: 0, frames: f, owner: 0 } as GameState['screen'];
      const fr = recordFrame(rec, f);
      if (fr) s.rng.main = { count: fr.rng[0], x: fr.rng[1] };
      const men = portMenOf(s, PROV); // люди — как в записи
      for (const [id, m] of Object.entries((recordFrame(synth.rec, f) ?? synth.rec.frames[0]).men)) {
        const p = men.get(+id); if (p) { p.x = m[0] < 0 ? 0xffff : m[0]; p.y = m[1] < 0 ? 0xffff : m[1]; p.cur[0] = m[2]; } // число: u16 −1
      }
      return s;
    };
    const t = newTrack(broken);
    s.screen = { kind: 'realm' } as GameState['screen'];
    expect(trackStep(t, s).f).toBe(-1); // не в провинции — не сверяется
    for (let f = 1; f < BAD; f++) expect(trackStep(t, at(f, synth.rec)).diffs).toEqual([]);
    expect(t.first).toBeNull();
    const c = trackStep(t, at(BAD, synth.rec));
    expect(c.diffs.map(d => `${d.man}:${d.field}`)).toEqual(['-1:rng.x', `${victim}:x`, `${victim}:hp`]);
    expect([t.first, t.firstRng, t.firstMen]).toEqual([BAD, BAD, BAD]);
    trackStep(t, at(BAD, synth.rec)); // тот же кадр — не считается дважды
    expect(t.compared).toBe(BAD);
    trackStep(t, at(BAD + 2, synth.rec)); // кадр BAD + 1 перескочен
    expect(t.skipped).toBe(1);
    const no = trackStep(t, at(BAD + 3, synth.rec));
    expect(no.recorded).toBe(false);
    expect([t.first, t.checked, t.compared]).toEqual([BAD, BAD + 3, BAD + 1]);
    const late = newTrack(synth.rec, 5); // подключился на кадре 5
    trackStep(late, at(5, synth.rec));
    expect([late.from, late.checked, late.compared, late.skipped]).toEqual([5, 5, 1, 0]);
  });
});

describe('вид battle-exact на синтетике (бой — модуль combat, остальное — заглушки)', () => {
  it('в реестре; состояние каталога battle/… с записью; адрес задаёт всё', async () => {
    expect(VIEWS.filter(v => v.id === BATTLE_VIEW)).toHaveLength(1);
    const e = synthCat.find(x => x.id === 'battle/synth') as CatalogEntry;
    expect([e.origin, e.prov, e.records?.frames.file, e.variants]).toEqual(['oracle', PROV, SYNTH_REC, ['X']]);
    const q = formatAddress(addr('battle/c2', 7));
    expect(parseAddress(q)).toEqual(addr('battle/c2', 7));
    expect(q).toContain('view=battle-exact&state=battle/c2&t=7&modules=combat=original&game=pause&cmd=enterProvince:province=25');
  });
  it('запись снята с порта — порт повторяет её кадр в кадр (детерминизм), «совпадает» на каждом кадре', async () => {
    const s = await openSynth('battle/synth-ok', FRAMES);
    const t = (await attachBattle(s)).track!;
    expect([t.from, t.checked, t.compared, t.first, t.skipped]).toEqual([1, FRAMES, FRAMES, null, 0]);
    const html = battleExactHtml(s, await attachBattle(s));
    expect(html).toContain('data-v="match"');
    expect(html).toContain(`id="be-first-any">нет<`);
    expect(synth.rec.frames.at(-1)!.rng[0]).toBeGreaterThan(synth.rec.frames[0].rng[0]); // бой тратит ГСЧ
  });
  it('испорченная запись: до кадра — совпадает, на нём — расходится, список расхождений, первый расходящийся остаётся', async () => {
    const s = await openSynth('battle/synth', BAD - 1);
    let html = battleExactHtml(s, await attachBattle(s));
    expect(html).toContain('data-v="match"');
    s.step();
    html = battleExactHtml(s, await attachBattle(s));
    expect(html).toContain('data-v="diverge"');
    expect(html).toContain(`id="be-first-any">${BAD}<`);
    expect(html).toContain(`<tr data-man="${victim}"><td data-k="man">${victim}</td><td data-k="field">x</td>`);
    expect(html).toContain('<td data-k="man">ГСЧ</td><td data-k="field">rng.x</td>');
    s.step(); s.step(); s.step();
    html = battleExactHtml(s, await attachBattle(s));
    expect(html).toContain(`кадра ${BAD + 3} нет в записи`);
    expect(html).toContain(`id="be-first-any">${BAD}<`);
    expect(html).toContain('be-first-details');
  });
  it('вид подключён после шагов (без open) — сверка с текущего кадра, честно сказано', async () => {
    const s = await openSession(synthCat, synthSrc, addr('battle/synth-ok', 5));
    const lab = await attachBattle(s);
    expect(lab.track!.from).toBe(5);
    expect(battleExactHtml(s, lab)).toContain('сверка с кадра 5');
  });
  it('записи нет — «записи эталона нет», не падает; состояние без записи — так и сказано; до входа — «бой не начат»', async () => {
    const none = await openSynth('battle/synth-none', 2);
    const lab = await attachBattle(none);
    expect(lab.record).toBeNull();
    expect(battleExactHtml(none, lab)).toMatch(/id="be-norecord".*записи эталона нет/);
    const f = await battleExactFrame(none.files, none.state, PROV, null);
    expect(f.width).toBe(800);
    const init = await openSession(synthCat, synthSrc, parseAddress(`view=${BATTLE_VIEW}&state=init`));
    expect((await loadBattleRecord(init)).why).toMatch(/нет записи эталона/);
    const zero = await openSynth('battle/synth-ok', 0);
    expect(battleExactHtml(zero, await attachBattle(zero))).toContain('data-v="outside"');
  });
  it('кадр: расходящийся помечен рамками (порт — красная, эталон — жёлтая), совпавший — без рамок; рендер в DOM-заглушку', async () => {
    const s = await openSynth('battle/synth', BAD);
    const lab = await attachBattle(s);
    const marked = await battleExactFrame(s.files, s.state, PROV, lab.record);
    const plain = await battleExactFrame(s.files, s.state, PROV, synth.rec);
    const count = (f: typeof marked, c: number) => f.px.reduce((a, v) => a + (v === c ? 1 : 0), 0);
    expect(count(marked, 0xf800) - count(plain, 0xf800)).toBeGreaterThan(20); // число: красные пиксели рамки (RGB565)
    expect(count(marked, 0xffe0) - count(plain, 0xffe0)).toBeGreaterThan(20); // число: жёлтые
    const side = { innerHTML: '' }, box = { innerHTML: '' }, wrap = { innerHTML: '' };
    const el = { ...wrap, querySelector: (q: string) => (q === '#be-wrap' ? (wrap.innerHTML ? {} : null) : q === '#be-side' ? side : box) } as unknown as HTMLElement;
    let called = 0;
    battleExactView(async (_e, fr) => { called++; const r = await fr(); expect(r.screen).toBe(BATTLE_VIEW); }).render(el, s);
    await new Promise(r => setTimeout(r, 50));
    for (let i = 0; i < 100 && !called; i++) await new Promise(r => setTimeout(r, 50));
    expect(side.innerHTML).toContain('data-v="diverge"');
    expect(called).toBe(1);
  });
  it('снимки (регрессия): кадр и панель — совпавший кадр и испорченный', async () => {
    const out: Record<string, string> = {};
    for (const t of [BAD - 1, BAD]) {
      const s = await openSynth('battle/synth', t);
      const lab = await attachBattle(s);
      out[`synth@${t}`] = createHash('sha256').update((await battleExactFrame(s.files, s.state, PROV, lab.record)).px).digest('hex');
      await expect(battleExactHtml(s, lab)).toMatchFileSnapshot(`./__snapshots__/battle-exact-lab/synth-${t}.html`);
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/battle-exact-lab/frames.json');
  });
});

// ---------------------------------------------------------------- записи эталона (work/, не в git)

const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const battles = readBattleDescs().filter(d => d.name.startsWith('battle/')); // magic/… — сцены заклинаний этапа 27 (tests/magic-exact-lab.test.ts)
const ready = battles.filter(d => [...Object.values(d.files), ...Object.values(d.records ?? {})].every(f => workFileStatus(f).status === 'ok'));
const cat = buildCatalog(readOracleDescs(), [], battles);
const openBattle = (d: OracleDesc, t: number) => openSession(cat, src, parseAddress(
  `view=${BATTLE_VIEW}&state=${d.name}&modules=${PLAY_MODULES}&game=pause&cmd=enterProvince:province=${d.prov}&t=${t}`), undefined, view.open!.bind(view));

describe('описания боёв (port/states/battles, lab_slice.py)', () => {
  it('c2 и другие бои: провинция, start.tsg и срез с sha256; файлы раздаёт дев-сервер', () => {
    expect(battles.map(d => d.name)).toContain('battle/c2');
    const listed = listedWorkFiles();
    for (const d of battles) {
      expect(d.prov, d.name).toBeTypeOf('number');
      expect(d.recreate, d.name).toMatch(/lab_slice\.py/);
      for (const f of [d.files.X, d.records!.frames]) { expect(f.sha256).toMatch(/^[0-9a-f]{64}$/); expect(listed.get(f.file)).toEqual(f); }
    }
    const manifest = parseManifest(readFileSync(join(repoRoot, 'stages/26-battle-exact/out/manifest-lab.sha256'), 'utf8'));
    expect(manifest.map(e => `${e.sha256} ${e.path}`).sort()).toEqual(battles.flatMap(d => [d.files.X, d.records!.frames]).map(f => `${f.sha256} ${f.file}`).sort());
  });
});

describe.skipIf(!ready.length)('бои эталона в лаборатории (work/26-battle-exact; нет — пропуск)', () => {
  it.each(ready.map(d => [d.name, d] as const))('%s: порт ведёт бой записи, сверены все её кадры, ГСЧ кадра 1 совпал', async (_n, d) => {
    const s = await openBattle(d, 0);
    const lab = await attachBattle(s);
    const rec = lab.record!;
    for (let i = 0; i <= rec.last + 1; i++) s.step();
    const t = lab.track!;
    console.log(`${d.name}: сверено ${t.compared}/${rec.frames.length}; первый расходящийся ${t.first ?? 'нет'} (ГСЧ ${t.firstRng ?? 'нет'}, люди ${t.firstMen ?? 'нет'})`);
    expect([t.from, t.compared, t.skipped]).toEqual([1, rec.frames.length, 0]);
    expect(t.firstRng === null || t.firstRng > 100).toBe(true); // число: тот же бой, что у эталона (не зашит кадр расхождения)
    if (t.first !== null) {
      const at = await openBattle(d, t.first);
      const c = checkFrame(at.state, rec);
      expect([c.f, c.recorded, c.diffs.length > 0]).toEqual([t.first, true, true]);
      expect(battleExactHtml(at, await attachBattle(at))).toContain('data-v="diverge"');
    }
  }, 600_000);
});
