// Этап 42, реализатор Б (кр. 11): сцены поздней игры против покадровой записи ГСЧ эталона (rndshim) —
// stages/42-battle-exact-2/src/rng_late.py (запись work/42-battle-exact-2/b/<сцена>/, манифест out/manifest-oracle-b.sha256),
// срез в git — stages/42-battle-exact-2/out/records/rng-late.json: count последнего вызова ГСЧ каждого кадра провинции и канон
// людей по кадрам (живые: клетка, mode, status, doing). Порт повторяет сцену харнессом late-missions (tests/lib/late.ts) от того же
// before.tsg этапа 28. Разбор — stages/42-battle-exact-2/out/part-b-rng-m11.md.
//   Сопоставление кадров: такт входа у порта уже исполняет кадр 1 (FUN_080bb590 → первый cProvince::Do), поэтому onFrame(k) —
//   состояние после кадра k + 1; у эталона кадр k записи — тело кадра k и контрольная сумма кадра k + 1 (1 Rnd).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { menOf, type GameState } from '../src/core/index.ts';
import { liveOf } from '../src/combat/live.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { hasScene, replayScene, type SceneRecord } from './lib/late.ts';
import { bRecord } from './lib/b41.ts';
import { workDir } from './lib/data.ts';

interface RecScene { prov: number; fEsc: number; modal: number[]; frames: [number, number][]; enter: [number, number, string, string][]; men: [number, string][] }
const REC = JSON.parse(readFileSync(join(repoRoot, 'stages/42-battle-exact-2/out/records/rng-late.json'), 'utf8')) as Record<string, RecScene>;

/** Канон людей кадра — как rng_late.py men_key: FNV-1a 32 строки «номер:x,y,mode,status,doing» живых по номеру. */
export function menKey(s: GameState, prov: number): string {
  const rows: [number, string][] = [];
  for (const l of s.save.game.realm.provinces.items[prov].men) for (const m of l ? menOf(l) : []) {
    if (m.cur[0] <= 0) continue;
    const rt = m.combat ? liveOf(m).rt : { mode: 6, status: 0xd }; // число: Man_ResetRuntime — mode 6, status 0xd
    rows.push([m.index, `${m.index}:${pos(m.x)},${pos(m.y)},${rt.mode},${rt.status},${m.doing}`]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  let h = 0x811c9dc5; // число: FNV-1a offset basis
  for (const ch of Buffer.from(rows.map(r => r[1]).join('|'))) h = Math.imul(h ^ ch, 0x01000193) >>> 0; // число: FNV prime
  return h.toString(16).padStart(8, '0'); // число: 8 hex-цифр
}
const pos = (v: number) => (v === 0xffff ? -1 : v << 16 >> 16); // число: short +0xeb/+0xed (нет места — −1)

/** Первый кадр расхождения ГСЧ (count) и людей (канон) — до кадра выхода записи эталона; Infinity — сошлось. */
async function firstDiff(id: string, src: { dir?: string; rec?: SceneRecord } = {}): Promise<{ rng: number; men: number; frames: number }> {
  const r = REC[id];
  const last = new Map(r.frames), men = new Map(r.men);
  let rng = Infinity, mm = Infinity, n = 0;
  const at = (s: GameState, prov: number, f: number) => {
      if (f >= r.fEsc) return; // Escape записи — дальше у сцены этапа 28 свои кадры выхода
      n++;
      const want = last.get(f);
      if (want !== undefined && rng === Infinity && s.rng.main.count + 1 !== want) rng = f; // число: +1 — контрольная сумма кадра f + 1
      const mk = men.get(f);
      // снимок кадра окна-свитка (модальное, открыто посреди кадра — шаг 13 миссий) — у эталона кадр недоделан: не сверяется
      if (mk !== undefined && mm === Infinity && !r.modal.includes(f) && menKey(s, prov) !== mk) mm = f;
  };
  await replayScene(id, { ...src, onEnter: (s, prov) => at(s, prov, 1), onFrame: (s, prov, k) => at(s, prov, k + 1) }); // кадр эталона = кадров порта после входа
  return { rng, men: mm, frames: n };
}

describe('b42: сцены поздней игры против покадровой записи ГСЧ эталона (rng_late.py)', () => {
  it('срез: m11 — вход 92 112 вызовов (51 Man_PlaceOnMap из FUN_081ca040 до людей ManCfg и радара), кадров до Escape 51', () => {
    const m11 = REC.m11;
    expect(m11.frames.find(f => f[0] === 0)![1]).toBe(92112); // число: ✅ ГСЧ входа эталона
    const place = m11.enter.find(e => e[2] === 'Man_PlaceOnMap')!;
    expect([place[0], place[1], place[3]]).toEqual([1479, 51, 'FUN_081cd500']); // число: ✅ ветка патруля при входе
    expect(m11.enter.findIndex(e => e[2] === 'Man_PlaceOnMap')).toBeLessThan(m11.enter.findIndex(e => e[2] === 'cMan::ctorNew')); // до ManCfg
    expect(m11.fEsc).toBe(51); // число: кадр Escape записи (= exitStart этапа 28)
  });
  // Finish М11 в кадре 1: MissionList_AnyKeepsBattle держит бой (охрана, капитуляция) — до этапа 42 порт расходился с кадра 1
  it.skipIf(!hasScene('m11'))('m11: ГСЧ и люди = эталону в каждом кадре 1…50', { timeout: 600_000 }, async () => {
    const d = await firstDiff('m11');
    expect(d.frames).toBe(50); // число: кадры 1…50 (51 — Escape)
    expect({ rng: d.rng, men: d.men }).toEqual({ rng: Infinity, men: Infinity });
  });
  // Man_PlaceOnMap ветки патруля при входе: место — точка пути (FUN_08151160), rsFrom := место, причина места 3, +0x100 := 0;
  // затем Man_GoToWork — патруль (mode 8) 📖 Man_PlaceOnMap 0x8095860; ✅ m11 — 29 патрульных
  it.skipIf(!hasScene('m11'))('m11: патрульные после входа — mode 8, причина места 3, +0x100 = 0', { timeout: 600_000 }, async () => {
    const got: string[] = [];
    await replayScene('m11', { onEnter: (s, prov) => {
      for (const l of s.save.game.realm.provinces.items[prov].men) for (const m of l ? menOf(l) : []) {
        if (!m.patrol[0] || m.cur[0] <= 0) continue;
        got.push(`${liveOf(m).rt.mode}:${m.voidPosReason}:${m.unk100}`);
      }
    } });
    expect(got.length).toBe(29); // число: ✅ 29 патрульных (mode 8 у эталона в снимке входа; 51 вызов Man_PlaceOnMap)
    expect([...new Set(got)]).toEqual(['8:3:0']); // число: mode 8 — патруль, причина места 3 — поставлен, +0x100 = 0
  });
  // m8 (вход отрядом в 11, 304 человека): до этапа 42 ГСЧ расходился с кадра 1 (патруль в кадре 1); теперь ГСЧ сходится до
  // кадра 91, люди — до кадра 7: в кадре 8 испанский мечник 332 (охрана) у порта бежит к цели (status 4), у эталона стоит —
  // сервер осмотра шага 18 в кадре 6 у эталона потратил 1095, у порта 0 (очередь та же) — остаток, part-b-rng-m11.md
  it.skipIf(!hasScene('m8'))('m8: известное расхождение — люди с кадра 8 (осмотр), ГСЧ с кадра 92', { timeout: 600_000 }, async () => {
    const d = await firstDiff('m8');
    expect({ rng: d.rng, men: d.men }).toEqual({ rng: 92, men: 8 }); // число: первые кадры расхождения (храповик)
  });

  // сцены этапа 41 (остаток п. 1, Р-ГСЧ визита): вход без консоли и приказов. Порт — от того же сохранения, что эталон записи
  // (work/42-battle-exact-2/b/<сцена>/before.tsg → start.tsg; a-annex — annexed.tsg, после Province_Annex), шаги — среза этапа 41
  const B = join(workDir(), '42-battle-exact-2/b');
  const RA = join(repoRoot, 'stages/41-verify-tails/out/records-a');
  const S41: [string, { rng: number; men: number }, string][] = [ // число: первые кадры расхождения (храповик)
    ['a-annex', { rng: Infinity, men: Infinity }, 'вход в присоединённую 33 — ГСЧ и люди = эталону во всех кадрах (+37 этапа 41 — не визит)'],
    ['a-m9', { rng: 3, men: 1 }, 'вход в 38 (М9): 6 человек у точки входа стоят иначе с кадра 1 — расстановка входа (этап 50)'],
    ['b-m2', { rng: 1, men: 1 }, 'вход в 26 (М2): отряд хозяина ягуаров 879 с приказом из сохранения (mode 0, путь 17) у порта без рантайма (этап 50)'],
  ];
  for (const [id, want, why] of S41) {
    const rec = (): SceneRecord => {
      const r = (id.startsWith('a-') ? JSON.parse(readFileSync(join(RA, `${id}.json`), 'utf8')) : bRecord(id)) as SceneRecord;
      return { ...r, steps: r.steps.filter(st => st.step[0] !== 'until_annex') };
    };
    it.skipIf(!existsSync(join(B, id, 'before.tsg')) || !REC[id])(`${id}: ${why}`, { timeout: 600_000 }, async () => {
      const d = await firstDiff(id, { dir: join(B, id), rec: rec() });
      expect({ rng: d.rng, men: d.men }).toEqual(want);
    });
  }
});
