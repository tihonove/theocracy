// Этап 26: ссылки на людей cManREF / счётчик manRefs (0x8601108) — держатели, обмен счётчиков при повышении, узлы боевого ИИ
// и закрытая провинция. Разбор и адреса — stages/26-battle-exact/out/notes-manrefs.md; запись эталона (c2 этапа 13 в памяти,
// без Load) — stages/26-battle-exact/out/records/c2-manrefs.json (пересоздать: python3 -I
// stages/26-battle-exact/src/refs_oracle.py && python3 -I stages/26-battle-exact/src/refs_analyze.py --write).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CASTES, loadGame, saveGame, type GameState, type Man } from '../src/core/index.ts';
import {
  addInferior, clearRangeAttacker, cloneAsCaste, fightOf, gridFor, holders, liveOf, menOfFrame, moveCtx, noteRangeAttacker,
  provLive, referenced, referencedIn, refCount, type Missile,
} from '../src/combat/index.ts';
import { aiRefCount, battleAiRefs, type BattleAi } from '../src/ai/tactics/index.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';
import { apply, frames, hasPlay, marks, playState, playWorld, runChunk } from './playthrough/lib/play.ts';
import { provinceMen } from './playthrough/lib/control.ts';

const C = (n: string) => CASTES.indexOf(n);
const cOf = (f: Field, aiRefs?: (i: number) => number) => {
  const c = moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
  if (aiRefs) c.aiRefs = aiRefs;
  return c;
};
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
const toRealm = (s: GameState) => { s.screen = { kind: 'realm' }; };
const missile = (shooter: number, target: number): Missile => ({ kind: 0, shooter, target, caste: 0, bx: 0, by: 0, tx: 0, ty: 0, sx: 0, sy: 0, dx: 0, dy: 0, len: 1, done: 0, speed: 1, att: -1, first: false });

describe('держатели cManREF (notes-manrefs.md §1)', () => {
  it('📖 поля человека: +0x10d target, +0x10f attackTarget, +0x187 shooter, +0x9c userCmdMan, осмотр +0x19c → +0x39; снаряд cMissile +0xc/+0xe (ctor 0x814c190, dtor 0x814c910)', () => {
    const f = field();
    const a = put(f, 'Swordsman', 10, 10), b = put(f, 'Swordsman', 12, 10, 1), x = put(f, 'Archer', 14, 10, 1);
    const c = cOf(f);
    expect(refCount(c, b.index)).toBe(0);
    fightOf(a).target = b.index; // cMan::BloodThirst 0x809dd30
    fightOf(a).attackTarget = b.index; // Man_CmdAttackPerson 0x80a9ce0
    liveOf(a).rt.shooter = b.index; // Man_TakeMissileHit 0x8097c90
    liveOf(a).mv.userCmd = { cmd: 7, man: b.index, flag: false }; // команда 7 «атаковать» 0x80a8a80 (UserCmd_Clear 0x80aa9c0 отпускает)
    fightOf(a).look.found = b.index; // cLookAroundInterface +0x39 (dtor 0x80663a0)
    (provLive(prov(f)).ufos ??= []).push(missile(b.index, b.index));
    expect(holders(prov(f), b.index, true)).toBe(7);
    expect(refCount(c, b.index)).toBe(7);
    // look.man (+0x24 осмотра типа 6) — не cManREF: деструктор осмотра отпускает только +0x39 📖
    fightOf(a).look.found = 0; fightOf(a).look.man = x.index;
    expect(refCount(c, x.index)).toBe(0);
  });

  it('📖 выход игрока (FUN_081c9da0 → ChangeToEmuMode 0x80965a0): закрытая провинция — только rangeAttacker +0x213 и осмотр иезуита +0x249', () => {
    const f = field();
    const a = put(f, 'Comm1', 10, 10, 1), b = put(f, 'Archer', 20, 10);
    fightOf(a).attackTarget = b.index;
    liveOf(a).rt.shooter = b.index;
    liveOf(a).rangeAttacker = b.index;
    expect(referencedIn(f.s, f.province, b.index)).toBe(true);
    expect(holders(prov(f), b.index, true)).toBe(3);
    toRealm(f.s);
    expect(holders(prov(f), b.index, false)).toBe(1); // только rangeAttacker (vslot15(0) у cFormationLeader ничего не делает)
    liveOf(a).rangeAttacker = 0;
    expect(referencedIn(f.s, f.province, b.index)).toBe(false);
    fightOf(a).look2 = { ...fightOf(a).look, found: b.index }; // cMan_ChPriest +0x249 — только деструктор 0x8245840
    expect(referencedIn(f.s, f.province, b.index)).toBe(true);
  });

  it('📖 rangeAttacker: Man_TakeMissileHit 0x8097c90 → vslot15 0x80aee50 (живой стрелок; командир в строю — vslot36); ClearManArrays 0x80b2000 отпускает', () => {
    const f = field();
    const l = put(f, 'Comm1', 10, 10, 1), m = put(f, 'Swordsman', 11, 10, 1), sh = put(f, 'Archer', 20, 10);
    const c = cOf(f);
    addInferior(c, l, m, true);
    c.relink?.();
    l.formationLeading = 0;
    noteRangeAttacker(c, m, sh);
    expect(liveOf(l).rangeAttacker ?? 0).toBe(0); // не в строю — vslot36 = 0
    l.formationLeading = 1;
    noteRangeAttacker(c, m, sh); // подчинённый — командиру
    expect(liveOf(l).rangeAttacker).toBe(sh.index);
    expect(refCount(c, sh.index)).toBe(1);
    clearRangeAttacker(l);
    expect(refCount(c, sh.index)).toBe(0);
    noteRangeAttacker(c, l, sh); // сам командир в строю
    expect(liveOf(l).rangeAttacker).toBe(sh.index);
    clearRangeAttacker(l);
    sh.cur[0] = 0; // мёртвый стрелок — vslot15 не зовётся
    noteRangeAttacker(c, l, sh);
    expect(liveOf(l).rangeAttacker).toBe(0);
  });

  it('📖 узлы боевого ИИ cAIMan (ctor 0x8054670 ++, dtor 0x8054770 --): команды, собранные, кластеры; ИИ другой провинции — 0', () => {
    const node = (man: number) => ({ man, flag: 2 });
    const ai: BattleAi = {
      province: 32, aiTribe: 1, player: 0, fresh: true, defender: true, entry: [0, 0], state: 1, nextGroupId: 1, forms: [],
      groups: [{ type: 1, target: 0, route: [], cur: -1, moveTimer: 0, moveTries: 0, teams: [{ type: 9, timer: 0, men: [node(276), node(280)] }] }],
      enemies: [node(760)], old: [{ id: 1, x: 0, y: 0, w: 1, h: 1, men: [node(768)] }], clusters: [{ id: 2, x: 0, y: 0, w: 1, h: 1, men: [node(768), node(760)] }],
    };
    expect([276, 280, 760, 768, 5].map(i => aiRefCount(ai, i))).toEqual([1, 1, 2, 2, 0]);
    const s = { battleAi: ai } as GameState;
    expect([battleAiRefs(s, 32, 768), battleAiRefs(s, 25, 768)]).toEqual([2, 0]);
    expect(aiRefCount(null, 768)).toBe(0);
  });
});

describe('обмен счётчиков при повышении — Man_CloneAsCaste 0x81bed40 (manRefs[новый] ⇄ manRefs[старый], держатели при номерах)', () => {
  it('📖 ✅ c2: призрак повышенного получает его счётчик без держателей (вечный до Load), номер нового — отрицательный после ухода держателей', () => {
    const f = field();
    const s = put(f, 'Swordsman', 10, 10, 1), e = put(f, 'Archer', 20, 10);
    let ai = 1; // узел команды ИИ держит повышаемого (как №286/287 на Init: счётчик 1)
    const c = cOf(f, i => (i === s.index ? ai : 0));
    fightOf(e).attackTarget = s.index;
    liveOf(s).rt.shooter = e.index; // призрак держит стрелка: Man_Die/Man_Vaporize +0x187 не отпускают
    const kept = s.index;
    expect(refCount(c, kept)).toBe(2);
    const n = cloneAsCaste(c, s, C('Comm1'));
    const ghost = [...menOfFrame(prov(f))].map(x => x.man).find(m => m.doing === 10)!;
    expect(n.index).toBe(kept);
    expect(ghost.index).not.toBe(kept);
    expect(refCount(c, ghost.index)).toBe(2); // счётчик старого номера — у призрака
    expect(holders(prov(f), ghost.index, true)).toBe(0);
    expect(refCount(c, kept)).toBe(0); // у нового — 0 при двух держателях
    expect(liveOf(ghost).rt.shooter).toBe(e.index);
    fightOf(e).attackTarget = 0; ai = 0; // держатели ушли (смерть, выход — ИИ удалён)
    expect(refCount(c, kept)).toBe(-2);
    expect(referenced(c, kept)).toBe(true); // удаление — только при == 0
    toRealm(f.s);
    expect([referencedIn(f.s, f.province, ghost.index), referencedIn(f.s, f.province, kept)]).toEqual([true, true]);
    n.heroId = C('Swordsman'); // cMan_Comm1::vslot56: troopCaste (ставит tactics-ops; нужно для записи)
    const back = loadGame(saveGame(f.s)); // в .tsg ссылок нет
    expect([referencedIn(back, f.province, ghost.index), referencedIn(back, f.province, kept)]).toEqual([false, false]);
  });
});

// ------------------------------------------------------------------ запись эталона won → won2 в памяти
interface RefRow { refs: number; holders: string[] }
interface Point { ghosts: number[]; refs: Record<string, RefRow>; unexplained: number[]; inProvince: boolean; ai: boolean }
const REC = (): { points: Record<string, Point>; swaps: { frame: number; ghost: number; count: number; kept: number[] }[] } =>
  JSON.parse(readFileSync(join(repoRoot, 'stages/26-battle-exact/out/records/c2-manrefs.json'), 'utf8'));
const PROV = 32; // число: провинция боя c2 (Axocopan)
const LEFT = [276, 285, 286, 287, 298, 308, 321, 760]; // число: номера призраков won2.tsg эталона
const ghostsOf = (s: GameState) => provinceMen(s.save.game.realm.provinces.items[PROV]).filter(m => m.doing === 10).map(m => m.index).sort((a, b) => a - b); // число: doing 10

/** Состояние памяти эталона на «won» (после выхода в Realm): держатели rangeAttacker — в поля, остаток счётчика — сдвиг. */
function inject(s: GameState, p: Point): void {
  const byNum = new Map<number, Man>();
  for (const pr of s.save.game.realm.provinces.items) for (const { man } of menOfFrame(pr)) byNum.set(man.index, man);
  const bias: Record<number, number> = {};
  for (const [k, r] of Object.entries(p.refs)) {
    let known = 0;
    for (const h of r.holders) {
      const m = /^(\d+)†?\.rangeAttacker$/.exec(h);
      if (!m) throw new Error(`держатель ${h} не из закрытой провинции`);
      liveOf(byNum.get(+m[1])!).rangeAttacker = +k;
      known++;
    }
    if (r.refs - known) bias[+k] = r.refs - known;
  }
  s.manRefBias = bias;
}

describe.skipIf(!hasPlay('c2', 'won2.tsg'))('✅ c2: won → won2 в памяти (records/c2-manrefs.json)', () => {
  it('запись: 13 призраков в 32 на won; 8 со счётчиком ≠ 0 — 5 повышений (+), 2 Comm1 (−1), №760 у rangeAttacker призрака №285', () => {
    const r = REC();
    const won = r.points.won, d3 = r.points.day3;
    expect([won.inProvince, won.ai]).toEqual([false, false]); // ИИ удалён при выходе
    const in32 = [275, 276, 284, 285, 286, 287, 298, 308, 311, 320, 321, 322, 760]; // число: призраки 32 в won.tsg
    expect(in32.every(i => won.ghosts.includes(i))).toBe(true);
    const refs = (p: Point, i: number) => p.refs[i]?.refs ?? 0;
    expect(in32.filter(i => refs(won, i) !== 0)).toEqual(LEFT);
    expect(LEFT.map(i => refs(won, i))).toEqual([-1, -1, 1, 1, 1, 2, 3, 1]); // число: manRefs эталона
    expect(won.refs['760'].holders).toEqual(['285†.rangeAttacker']);
    expect(in32.filter(i => d3.ghosts.includes(i))).toEqual(LEFT); // через 3 суток в памяти
    expect(r.swaps.map(x => [x.ghost, x.count, x.kept.includes(x.ghost === 298 ? 280 : 281)])).toEqual([[298, 1, true], [308, 2, true], [321, 3, true]]); // число: кадры 1281, 1348, 1384
    // на кадре конца боя ИИ держит своих (команды) и врагов (кластер), призраки — с держателями боя
    expect(r.points.end.ai).toBe(true);
  });

  it('порт на состоянии эталона won (+ счётчики из памяти) → 3 суток Realm: остаются ровно 8 призраков эталона, won2 сходится (records 33)', () => {
    const s = playState('c2', 'won.tsg');
    inject(s, REC().points.won);
    expect(ghostsOf(s)).toEqual([275, 276, 284, 285, 286, 287, 298, 308, 311, 320, 321, 322, 760]);
    const r = runChunk('c2', s, marks('c2').at(-1)!.day, { from: 'won.tsg' });
    expect(r.marks.map(m => [m.file, m.diff])).toEqual([['won2.tsg', []]]);
    expect(ghostsOf(s)).toEqual(LEFT);
  });

  it('без счётчиков (как после Load) — все 13 уходят: шов manReferenced решает (records 25 ≠ 33)', () => {
    const s = playState('c2', 'won.tsg');
    const r = runChunk('c2', s, marks('c2').at(-1)!.day, { from: 'won.tsg' });
    expect(r.marks.map(m => [m.file, m.diff])).toEqual([['won2.tsg', ['player.32.records.0: 25 ≠ 33']]]);
    expect(ghostsOf(s)).toEqual([]);
  });
});

// Сквозной: порт своим боем before → won → won2 (в памяти, без Load). Зависит от боя c2 кадр в кадр (реализатор А этапа 26:
// ГСЧ входа и лишний ГСЧ боя) — до него состав погибших другой. Включить: THEO_MANREFS_E2E=1.
describe.skipIf(!process.env.THEO_MANREFS_E2E || !hasPlay('c2', 'before.tsg'))('c2 сквозной: порт своим боем before → won → won2', () => {
  it('после 3 суток в 32 — те же 8 призраков, что у эталона', async () => {
    const s = playState('c2', 'before.tsg');
    const w = await playWorld(s, [PROV]);
    apply(s, [{ type: 'enterProvince', province: PROV }], w);
    frames(s, 6000, w, undefined, (_s, e) => e.some(x => x.type === 'battleEnd')); // число: предел кадров (эталон ≈ 1394)
    frames(s, 60, w); // число: кадры окна итогов
    apply(s, [{ type: 'leaveProvince' }], w);
    expect(ghostsOf(s)).toEqual([275, 276, 284, 285, 286, 287, 298, 308, 311, 320, 321, 322, 760]); // число: won.tsg эталона
    runChunk('c2', s, marks('c2').at(-1)!.day, { from: 'won.tsg' });
    expect(ghostsOf(s)).toEqual(LEFT);
  }, 600000);
});
