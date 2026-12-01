// Этап 41, кусок А, критерий 9 (stages/41-verify-tails/out/part-a-annex.md): мирное присоединение — Province_ChangeOwner
// с флагом 0 (люди прежних племён переходят как есть, без понижения) против эталона. Сцены сняты
// stages/41-verify-tails/src/annex_oracle.py (work/41-verify-tails/a/scenes/<сцена>/, срез — out/records-a/<сцена>.json):
//   a-m9    — развязка М9 в открытой провинции с чужими (Start М9: ChangeOwner(38, игрок, 0));
//   a-annex — союзник ≥ ALLIED_JOIN_YEARS лет отдаёт провинцию (Realm_DailyTick → Province_Annex: AISpawnArmy, AIPlaceWorkers,
//             ChangeOwner(…, 0), Governor_Run) — закрытая провинция; annexed.tsg — сохранение эталона сразу после.
// Порт — все настоящие модули (PLAY_MODULES) от того же before.tsg (харнесс этапа 28 tests/lib/late.ts). Нет work/ — пропуск.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadGame, menOf, type GameState } from '../src/core/index.ts';
import { replayScene, type SceneRecord } from './lib/late.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { listedWorkFiles, readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { workDir } from './lib/data.ts';

const RECS = resolve(dirname(fileURLToPath(import.meta.url)), '../../stages/41-verify-tails/out/records-a');
const SCENES = join(workDir(), '41-verify-tails/a/scenes');
type Snap = { lists: Record<string, { groups: number[][]; singles: number[] }>; men: Record<string, number[]> };
type Rec = SceneRecord & { people: Record<string, Snap & { frame: number[] }> };
const rec = (id: string): Rec => JSON.parse(readFileSync(join(RECS, `${id}.json`), 'utf8')) as Rec;
const have = (id: string, f = 'before.tsg') => existsSync(join(SCENES, id, f)) && existsSync(join(RECS, `${id}.json`));

/** Люди провинции порта в формате среза: списки племён (отряды — командир и члены, одиночки) и человек — [племя, каста,
 *  жив, постройка (0 — нет)]. */
export function peopleOf(s: GameState, i: number): Snap {
  const lists: Snap['lists'] = {}, men: Snap['men'] = {};
  s.save.game.realm.provinces.items[i].men.forEach((l, t) => {
    const all = menOf(l);
    if (!all.length) return;
    lists[t] = { groups: l.groups.map(g => [g.leader.index, ...g.members.map(m => m.index)]), singles: l.singles.map(m => m.index) };
    for (const m of all) men[m.index] = [m.tribe, m.caste, m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10 ? 1 : 0, m.building ?? 0]; // число: doing 2, 10 — мёртв, призрак
  });
  return { lists, men };
}
/** Касты по племени (живые): «племя:каста» → число. */
export const castesOf = (p: Snap): Record<string, number> => {
  const o: Record<string, number> = {};
  for (const [t, c, a] of Object.values(p.men)) if (a) o[`${t}:${c}`] = (o[`${t}:${c}`] ?? 0) + 1;
  return o;
};

describe('кр. 9: развязка М9 в открытой провинции (ChangeOwner(38, игрок, 0)) — люди как есть ✅ a-m9', () => {
  it.skipIf(!have('a-m9'))('вход в 38 с нейтралами: Start М9 → все люди 38 — игроку без понижения; списки и люди = эталону', async () => {
    const r = rec('a-m9');
    let got: Snap | null = null;
    const run = await replayScene('a-m9', { dir: join(SCENES, 'a-m9'), rec: r, onEnter: (s, p) => { got = peopleOf(s, p); } });
    const want = r.people['province-enter38-0'];
    expect(got).not.toBeNull();
    // у эталона воины остаются воинами: 26 мечников, 12 лучников, 5 копейщиков, 3 жреца, 5 Comm1, 16 рабов — все племени 0
    expect(castesOf(want)).toEqual({ '0:26': 26, '0:6': 12, '0:1': 5, '0:24': 3, '0:10': 5, '0:25': 16 });
    expect(castesOf(got!)).toEqual(castesOf(want));
    // каждый человек: племя, жив, постройка — как у эталона; каста — тоже, кроме того, КОГО тактический ИИ нейтралов при входе
    // (до Start М9) сделал командиром Comm1 (10) из мечников (26): у эталона Comm1 1178 разжалован, командиры — 657, 667, 668,
    // 671, 1175; у порта — иные (ГСЧ входа у порта −96…+10 к эталону — Р-ГСЧ этапа 28; cBattleAI, этапы 17/42)
    const norm = (m: Record<string, number[]>) => Object.fromEntries(Object.entries(m).map(([k, [t, c, a, b]]) => [k, [t, c === 10 || c === 26 ? 26 : c, a, b]])); // число: Comm1, Swordsman
    expect(norm(got!.men)).toEqual(norm(want.men));
    const sets = (l: Snap['lists']) => Object.fromEntries(Object.entries(l).map(([t, x]) => [t, [...x.groups.flat(), ...x.singles].sort((a, b) => a - b)]));
    expect(sets(got!.lists)).toEqual(sets(want.lists));
    expect(run.visits[0].ownersAfter).toEqual(run.visits[0].ownersAfterOracle);
    // Р-ГСЧ этапа 28 (визит в провинцию; у его m9 — −26): сутки после выхода расходятся только ГСЧ, −6 вызовов
    expect(run.daily.flatMap(d => d.diff.filter(x => !x.startsWith('rng.')))).toEqual([]);
    expect(run.daily.map(d => d.day)).toEqual([518079]);
  }, 300_000);
});

describe('кр. 9: Province_Annex — союзник отдаёт провинцию (закрытую) ✅ a-annex', () => {
  it.skipIf(!have('a-annex', 'annexed.tsg'))('сутки до присоединения: провинция, люди (племя, каста, постройка) и списки = annexed.tsg эталона', async () => {
    const r = rec('a-annex');
    const st = r.steps.find(x => x.step[0] === 'until_annex')!;
    const prov = st.step[1] as number;
    const oracle = loadGame(new Uint8Array(readFileSync(join(SCENES, 'a-annex', 'annexed.tsg'))));
    const run = await replayScene('a-annex', { dir: join(SCENES, 'a-annex'), rec: { ...r, steps: [st] } });
    expect(run.s.save.game.realm.day).toBe(oracle.save.game.realm.day);
    expect(run.s.save.game.realm.provinces.items.map(p => p.owner)).toEqual(oracle.save.game.realm.provinces.items.map(p => p.owner));
    expect(run.s.save.game.realm.provinces.items[prov].owner).toBe(0);
    expect(castesOf(peopleOf(run.s, prov))).toEqual(castesOf(peopleOf(oracle, prov)));
    expect(peopleOf(run.s, prov)).toEqual(peopleOf(oracle, prov));
    const work = (s: GameState) => Object.fromEntries(menOf(s.save.game.realm.provinces.items[prov].men[0]).map(m => [m.index, [m.workBuilding ?? 0, m.x, m.y, m.voidPosReason, m.unk100, m.unkB1, m.unkF8]]));
    expect(work(run.s)).toEqual(work(oracle));
    const bld = (s: GameState) => s.save.game.realm.provinces.items[prov].buildings.map(b => [b.index, b.type, b.tribe, [...b.workers], b.menInside, [...b.assignedMen]]);
    expect(bld(run.s)).toEqual(bld(oracle));
    expect(run.s.rng.main).toEqual(st.rng); // ГСЧ эталона в момент сохранения (loadGame annexed.tsg — заново (0, 42), как Load)
    expect(run.daily).toEqual([]);
  }, 300_000);
  it.skipIf(!have('a-annex', 'annexed.tsg'))('вход в присоединённую провинцию (что видит играющий): люди и списки = снимку эталона; сутки после — побитово', async () => {
    const r = rec('a-annex');
    const prov = r.steps.find(x => x.step[0] === 'until_annex')!.step[1] as number;
    let got: Snap | null = null;
    const run = await replayScene('a-annex', { dir: join(SCENES, 'a-annex'), rec: r, onEnter: (s, p) => { got = peopleOf(s, p); } });
    const want = r.people[`province-enter${prov}-0`];
    // 40 воинов (армия ИИ 40 → люди): 18 копейщиков, 14 мечников, 8 лучников; работники 6 Farmer + 2 Woodc и 8 рабов — все игрока
    expect(castesOf(want)).toEqual({ '0:1': 18, '0:26': 14, '0:6': 8, '0:15': 6, '0:19': 2, '0:25': 8 });
    expect(got!.men).toEqual(want.men);
    expect(got!.lists).toEqual(want.lists);
    expect(run.visits.map(v => v.ownersAfter)).toEqual(run.visits.map(v => v.ownersAfterOracle));
    // известное (Р-ГСЧ этапа 28: ГСЧ после визита в провинцию — вход/кадры/выход, не присоединение): сутки после выхода
    // расходятся только ГСЧ, +37 вызовов
    expect(run.daily.flatMap(d => d.diff.filter(x => !x.startsWith('rng.')))).toEqual([]);
    expect(run.daily.map(d => d.day)).toEqual([518082]);
  }, 300_000);
});

// Состояния воспроизведения (каталог, лаборатория): port/states/battles/a41-<сцена>.json (annex_oracle.py lab), варианты X — до,
// annexed — сразу после присоединения, after — после прогона эталона; файлы — work/41-verify-tails/a (манифест out/manifest-part-a.sha256).
const descs = readBattleDescs().filter(d => d.name.startsWith('a41/'));
const ready = descs.filter(d => Object.values(d.files).every(f => workFileStatus(f).status === 'ok'));
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
};
const cat = buildCatalog(readOracleDescs(), [], descs);

describe('кр. 9: состояния a41/* в каталоге и лаборатории', () => {
  it('a41/a-annex (X, annexed, after), a41/a-m9 (X, after), a41/win-19 (X, after — С12 этапа 12): файлы с sha256 манифеста куска А, их раздаёт дев-сервер', () => {
    expect(descs.map(d => d.name).sort()).toEqual(['a41/a-annex', 'a41/a-m9', 'a41/win-19']);
    const listed = listedWorkFiles();
    const man = (f: string) => parseManifest(readFileSync(join(repoRoot, f), 'utf8')).map(e => [e.path, e.sha256] as const);
    const manifest = new Map([...man('stages/41-verify-tails/out/manifest-part-a.sha256'), ...man('stages/12-missions/out/manifest-scenarios.sha256')]);
    for (const d of descs) {
      expect(d.recreate, d.name).toMatch(d.name === 'a41/win-19' ? /mission_oracle\.py/ : /annex_oracle\.py/);
      for (const f of Object.values(d.files)) {
        expect(listed.get(f.file), f.file).toEqual(f);
        expect(manifest.get(`work/${f.file}`), f.file).toBe(f.sha256);
      }
      expect(cat.find(e => e.id === d.name)?.variants[0]).toBe('X');
    }
    expect(cat.find(e => e.id === 'a41/a-annex')?.variants).toEqual(['X', 'annexed', 'after']);
  });
  it.skipIf(!ready.some(d => d.name === 'a41/a-annex'))('a41/a-annex@annexed — провинция 33 игрока, люди как есть; X + сутки адресом — то же присоединение', { timeout: 300_000 }, async () => {
    const a = await openSession(cat, src, parseAddress(`view=province&state=a41/a-annex@annexed&modules=${PLAY_MODULES}`));
    expect(castesOf(peopleOf(a.state, 33))).toEqual({ '0:1': 18, '0:26': 14, '0:6': 8, '0:15': 6, '0:19': 2, '0:25': 8 }); // число: провинция 33
    const x = await openSession(cat, src, parseAddress(`view=missions&state=a41/a-annex&modules=${PLAY_MODULES}&t=20`)); // число: 20 тактов ≈ 8 суток по 200 мс
    expect(x.state.save.game.realm.provinces.items[33].owner).toBe(0);
    expect(x.log.flatMap(r => r.events).some(e => e.type === 'annexed')).toBe(true);
  });
  it.skipIf(!ready.some(d => d.name === 'a41/a-m9'))('a41/a-m9: 38 игрока, люди 38 — нейтралы (до входа)', { timeout: 120_000 }, async () => {
    const x = await openSession(cat, src, parseAddress(`view=missions&state=a41/a-m9&modules=${PLAY_MODULES}`));
    const p = x.state.save.game.realm.provinces.items[38];
    expect(p.owner).toBe(0);
    expect(menOf(p.men[7]).filter(m => m.cur[0] > 0).length).toBe(67); // число: живых нейтралов 38
  });
  it.skipIf(!ready.some(d => d.name === 'a41/win-19'))('a41/win-19@after — в 19 у игрока 118 рабов (Pueblo понижены консольным win эталона)', { timeout: 120_000 }, async () => {
    const x = await openSession(cat, src, parseAddress(`view=missions&state=a41/win-19@after&modules=${PLAY_MODULES}`));
    expect(castesOf(peopleOf(x.state, 19))['0:25']).toBe(118); // число: рабов (35 + 23 + 56 + 4)
  });
});
