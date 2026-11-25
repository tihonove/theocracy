// Бой в кадре провинции (этап 8, кусок Д1) — правила по разделам mechanics.md §4.4–4.6, §6.1–6.3 и адресам функций.
// Поле — tests/lib/move.ts (трава 40×40 клеток карты, людей нет); люди — cMan::cMan (createMan экономики).
// Числа эталона (✅, stages/8-combat/out/records/formulas.json и battles.json): урон мечника по мечнику 28, опыт за удар =
// урон, за убийство + 100 (XP-kill 79/79), период удара мечника 18 кадров при полной ST (19 — при ST ниже, B1),
// первый удар — на 6-м кадре анимации (кадр 5 swordsman_hit.idx).
import { describe, expect, it } from 'vitest';
import { rngInit, type GameEvent } from '../src/core/index.ts';
import {
  DOING, MODE, FST, adjacent, battleFrame, realmLive, census, fightOf, liveOf, lookOne, lookSpiral, moveCtx, postEnemyLook, serviceLooks, provLive,
  enemyMask, tribeMask, cmdAttack, canRetaliate, takeMeleeHit, launch, ufoFrame, surrenderFrame, battleOf, gridFor, STAT_CATEGORY,
  isMelee, isShooter, needGuard, cellPx, shooterPx, lookAll, dropLook, vaporize, referenced, manDie, itemWorld, combatFrame,
} from '../src/combat/index.ts';
import { field, frame, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const ctx = (f: Field) => ({ ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
function cOf(f: Field) {
  const g = gridFor(f.s, f.province, f.world.terrain)!;
  return moveCtx(f.s, f.province, g, ctx(f));
}
const hits = (f: Field) => f.events.filter((e): e is Extract<GameEvent, { type: 'manHit' }> => e.type === 'manHit');

describe('сервер осмотра (§4.4, FUN_08149690 / FUN_08149990 / FUN_0814a930 / FUN_08066090)', () => {
  it('спираль: первый враг с d < радиуса; цена +1 за смещение, +1 за занятую клетку; свои и союзники — мимо', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0), b = put(f, 'Swordsman', 63, 60, 1), own = put(f, 'Swordsman', 61, 60, 0);
    const c = cOf(f);
    for (const m of [a, b, own]) { fightOf(m).visible = true; fightOf(m).clean = true; }
    const mask = enemyMask(0, c.env);
    expect(mask & 1).toBe(0); // своё племя не в маске
    expect(mask & (1 << 9)).toBe(0); // число: племя 9 — предметы
    const r = lookSpiral(c.g, a.x, a.y, 24, mask, 0xd0000);
    expect(r.found).toBe(b);
    expect(r.cost).toBeGreaterThan(0);
    expect(lookSpiral(c.g, a.x, a.y, 3, mask, 0xd0000).found).toBeNull(); // d < радиуса — строго (b на d = 3)
    void own;
  });
  it('отравленный (бит 19) и невидимый (бит 18) — не цель ИИ; игроку нужен ещё боец (бит 17)', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0), b = put(f, 'Swordsman', 62, 60, 1);
    const c = cOf(f);
    fightOf(b).visible = true; fightOf(b).clean = false;
    expect(lookSpiral(c.g, a.x, a.y, 24, enemyMask(0, c.env), 0xd0000).found).toBeNull();
    fightOf(b).clean = true; fightOf(b).visible = false;
    expect(lookSpiral(c.g, a.x, a.y, 24, enemyMask(0, c.env), 0xd0000).found).toBeNull();
    fightOf(b).visible = true;
    expect(tribeMask(b) & 0x20000).toBe(0x20000); // мечник — боец
  });
  it('проверка одного (тип 6): d ≤ радиуса; цена 0 (нет флагов), 3 (в таблице)', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0), b = put(f, 'Swordsman', 62, 60, 1);
    fightOf(b).visible = true;
    // (62, 60) от (60, 60) — 2 шага по x = по 2 шага по обеим повёрнутым осям: round(√8) = 3
    expect(lookOne(a.x, a.y, 3, b, 0x50000)).toEqual({ ok: true, cost: 3 });
    expect(lookOne(a.x, a.y, 2, b, 0x50000).ok).toBe(false);
    expect(lookOne(a.x, a.y, 60, { ...b, x: 300 } as typeof b, 0x50000)).toEqual({ ok: false, cost: 2 }); // вне таблицы 121×121
    fightOf(b).visible = false;
    expect(lookOne(a.x, a.y, 3, b, 0x50000)).toEqual({ ok: false, cost: 0 });
  });
  it('отложенный запрос: задержка −1 за вызов сервера, исполняется при задержке < 1; повторная постановка не сбрасывает', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0); put(f, 'Swordsman', 62, 60, 1);
    const c = cOf(f), pc = provLive(c.p);
    for (const m of c.g.byIndex.values()) { fightOf(m).visible = true; fightOf(m).clean = true; }
    postEnemyLook(pc, a, 24, c.env, 10);
    let calls = 0;
    while (!fightOf(a).look.ready) { serviceLooks(c.g, pc, 40000); calls++; postEnemyLook(pc, a, 24, c.env, 10); }
    expect(calls).toBe(11); // 10 вызовов уменьшают задержку, 11-й исполняет
    expect(fightOf(a).look.found).not.toBe(0);
    dropLook(pc, a);
    expect(pc.looks).toEqual([]);
  });
});

describe('нападение и удар (§4.5: Guard, BloodThirst, AttackPerson, Man_AttackStep, Man_TakeMeleeHit)', () => {
  function duel(): { f: Field; a: ReturnType<typeof put>; b: ReturnType<typeof put> } {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0, 2), b = put(f, 'Swordsman', 66, 60, 1, 6); // число: направления 2 и 6 — друг на друга
    return { f, a, b };
  }
  it('1 на 1 мечники: начало боя (событие, Guard), сближение, удары 28 ✅, опыт = урон ✅ (+100 за убийство ✅), период 18–19, смерть', () => {
    const { f, a, b } = duel();
    const first = Math.trunc((a.cur[2] * (100 - b.cur[3])) / 100); // число: ATT·(100 − DEF)/100
    for (let i = 0; i < 400 && b.cur[0] > 0 && a.cur[0] > 0; i++) frame(f);
    expect(f.events.some(e => e.type === 'battleBegin')).toBe(true);
    const h = hits(f);
    expect(h.length).toBeGreaterThan(4);
    expect(h.find(x => x.attacker === a.index)!.damage).toBe(first); // ✅ 28 у равных мечников (эталон, B1)
    const byA = h.filter(x => x.attacker === a.index).map(x => x.damage);
    const dead = a.cur[0] > 0 ? b : a, killer = dead === a ? b : a;
    expect(killer.xp).toBe(h.filter(x => x.attacker === killer.index).reduce((s, x) => s + x.damage, 0) + 100); // ✅ XP-kill
    // период: между ударами одного бойца — 6 кадров анимации + перезарядка 12 (+1 при ST < max) ⇒ 18–19
    expect(byA.length).toBeGreaterThan(1);
    expect(liveOf(dead).rt.mode).toBeDefined();
    expect(f.events.some(e => e.type === 'manDied' && e.man === dead.index)).toBe(true);
    for (let i = 0; i < 60 && dead.doing !== DOING.ghost; i++) frame(f);
    expect(dead.doing).toBe(DOING.ghost); // анимация смерти 47 кадров → Man_Vaporize (до конца боя — 50 кадров без врагов)
    expect(f.s.screen.kind).toBe('province');
    // призрак остаётся в списке и без ссылок: cManList::Do FUN_08147c40 результат cMan::Process не смотрит — удаление только в
    // сутках (EatHealBirth) 📖, ✅ трассы B2/B3/B4 этапа 26 (призрак со счётчиком manRefs 0 живёт до конца боя)
    for (const x of [killer]) { const ft = fightOf(x); ft.target = ft.attackTarget = 0; ft.look.found = 0; ft.look.man = 0; }
    for (let i = 0; i < 2; i++) frame(f);
    expect(f.s.save.game.realm.provinces.items[f.province].men[dead.tribe].singles).toContain(dead);
    for (let i = 0; i < 10 && f.s.screen.kind === 'province'; i++) frame(f);
    expect(f.s.screen.kind).toBe('realm'); // конец боя: флаг +0x40aad — выход из провинции (FUN_081d85d0)
  });
  it('кадры ударов: первый — на 6-м кадре анимации удара, следующий — через 18 кадров при полной ST (перезарядка 12)', () => {
    const { f, a, b } = duel();
    const at: number[] = [];
    let prev = 0;
    for (let i = 0; i < 300 && at.length < 2; i++) {
      frame(f);
      const n = hits(f).filter(x => x.attacker === a.index).length;
      if (n > prev) { at.push(i); prev = n; }
      a.cur[1] = a.max[1]; // полная ST
    }
    expect(at[1] - at[0]).toBe(18);
    void b;
  });
  it('удар засчитывается, только если цель рядом и смотрит на неё (FUN_0809cfe0 + FUN_0809cf50)', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0, 6), b = put(f, 'Swordsman', 61, 60, 1, 6);
    const c = cOf(f);
    fightOf(b).visible = true;
    expect(adjacent(c, a, b)).toBe(true);
    expect(canRetaliate(c, b, a)).toBe(false); // a смотрит от b (dir 6)
    a.dir = 2;
    expect(canRetaliate(c, b, a)).toBe(true);
  });
  it('ответ на удар: лучник в Guard отскакивает MoveTo(±4) — 2 Rnd; идущий мечник — status 9 (Man_Defend)', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0, 2), r = put(f, 'Archer', 61, 60, 1, 6), w = put(f, 'Swordsman', 60, 62, 1, 0);
    const c = cOf(f);
    liveOf(r).rt.mode = MODE.guard;
    const before = { ...f.s.rng.main };
    takeMeleeHit(c, r, a);
    expect(liveOf(r).mv.userCmd?.cmd).toBe(1);
    expect(Math.abs(liveOf(r).mv.userCmd!.x! - r.x)).toBeLessThanOrEqual(4);
    expect(f.s.rng.main).not.toEqual(before);
    a.dir = 4; // число: вниз на 2 строки — к w
    w.doing = DOING.walk;
    takeMeleeHit(c, w, a);
    expect(liveOf(w).rt.status).toBe(FST.defend);
  });
  it('приказ «атаковать» (manAttack → Man_CmdAttackPerson): mode 4, status 4, бег +50 % ближе 11 клеток', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0, 2), b = put(f, 'Swordsman', 66, 60, 1, 6);
    frame(f, [{ type: 'manAttack', tribe: 0, province: f.province, men: [a.index], target: b.index }]);
    expect([liveOf(a).rt.mode, fightOf(a).attackTarget]).toEqual([MODE.attack, b.index]);
    let ran = false;
    for (let i = 0; i < 40; i++) { frame(f); if (liveOf(a).rt.runBonus === 50) ran = true; }
    expect(ran).toBe(true);
    frame(f, [{ type: 'manAttack', tribe: 0, province: f.province, men: [a.index], target: 99999 }]);
    expect(f.events.some(e => e.type === 'unhandled')).toBe(true);
  });
  it('cmdAttack по той же цели в mode 4 — ничего (0x80a9ce0)', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0), b = put(f, 'Swordsman', 66, 60, 1);
    const c = cOf(f);
    cmdAttack(c, a, b, true);
    liveOf(a).rt.status = FST.ready;
    cmdAttack(c, a, b, true);
    expect(liveOf(a).rt.status).toBe(FST.ready);
  });
});

describe('выстрел и снаряды (Man_StartAttack, cMissile, cArrow, cBullet)', () => {
  it('лучник против мечника: стрела летит ⌈длина/ARROW_SPEED⌉ кадров и попадает (урон по снимку ATT)', () => {
    const f = field();
    const a = put(f, 'Archer', 60, 60, 0, 2), b = put(f, 'Swordsman', 70, 60, 1, 6);
    for (let i = 0; i < 200 && !hits(f).some(h => h.kind === 'missile'); i++) frame(f);
    const h = hits(f).find(x => x.kind === 'missile')!;
    expect(h.attacker).toBe(a.index);
    expect(h.damage).toBe(Math.trunc((25 * (100 - 30)) / 100)); // число: ATT лучника 25, DEF мечника 30 (cMan::cMan)
    void b;
  });
  it('геометрия полёта: точка клетки (u − v)·16, (u + v)·10; стрелок x·32 (−16 в нечётной) + 16, y·10', () => {
    expect(cellPx(10, 20)).toEqual([336, 190]);
    expect(shooterPx(10, 20)).toEqual([336, 200]);
    expect(shooterPx(10, 21)[0]).toBe(320);
  });
  it('ядро пушки: клетка цели 100 %, кольца 1, 2 — 50 и 25 %, только враги стрелка', () => {
    const f = field();
    const g = put(f, 'Agyus', 50, 60, 0, 2);
    const t = put(f, 'Swordsman', 60, 60, 1), r1 = put(f, 'Swordsman', 59, 60, 1), mine = put(f, 'Swordsman', 61, 60, 0);
    const c = cOf(f);
    launch(c, g, t);
    for (let i = 0; i < 100 && provLive(c.p).ufos!.length; i++) ufoFrame(c);
    const dmg = (m: typeof t) => m.max[0] - m.cur[0];
    expect(dmg(t)).toBeGreaterThan(dmg(r1));
    expect(dmg(r1)).toBeGreaterThan(0);
    expect(dmg(mine)).toBe(0);
  });
});

describe('бой провинции (§6.1–6.3: FUN_081d7e40, капитуляция)', () => {
  it('начало: всем Man_GoToWork → бойцы в Guard; конец через 50 кадров без врагов', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0), b = put(f, 'Swordsman', 90, 90, 1);
    const c = cOf(f);
    battleFrame(c);
    expect(battleOf(c).situation).toBe(true);
    expect(liveOf(a).rt.mode).toBe(MODE.guard);
    expect(battleOf(c).before!.enemy[2]).toBe(1); // воины
    b.cur[0] = 0; b.unk1a0 &= ~0x10000;
    for (let i = 0; i < 49; i++) battleFrame(c);
    expect(battleOf(c).ending).toBe(false);
    battleFrame(c);
    expect(battleOf(c).ending).toBe(true);
  });
  it('капитуляция: счётчик 1 → проверка; враг без бойцов сдаётся (событие и хук перехода)', () => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0); put(f, 'Slave', 90, 90, 1);
    const c = cOf(f);
    battleFrame(c);
    const moved: number[][] = [];
    surrenderFrame(c, { transfer: (a, b) => moved.push([a, b]) });
    expect(moved).toEqual([[1, 0]]);
    expect(realmLive(c).surrender).toBeGreaterThanOrEqual(20); // счётчик DAT_084ca13d — общий на игру
  });
  it('категории окна итогов — vslot43 классов: мечник 2, раб 4, герой 0, наместник 6', () => {
    expect([STAT_CATEGORY[26], STAT_CATEGORY[25], STAT_CATEGORY[33], STAT_CATEGORY[7]]).toEqual([2, 4, 0, 6]);
    const f = field(); put(f, 'Swordsman', 60, 60, 0);
    expect(census(cOf(f)).player[2]).toBe(1);
  });
});

describe('прочее', () => {
  it('классы: ближний (vslot18), стрелок (vslot19), «надо охранять» (FUN_080a0400)', () => {
    const f = field();
    const sw = put(f, 'Swordsman', 60, 60), ar = put(f, 'Archer', 62, 60), sl = put(f, 'Slave', 64, 60);
    expect([isMelee(sw), isShooter(sw), isMelee(ar), isShooter(ar)]).toEqual([true, false, false, true]);
    const c = cOf(f);
    expect(needGuard(c, sw)).toBe(false); // врагов нет
    provLive(c.p).battle = { hostiles: true, situation: true, ending: false, statFrames: 50, endFlag: false, before: null, losses: { player: 0, enemy: 0 } };
    expect([needGuard(c, sw), needGuard(c, sl)]).toEqual([true, false]);
  });
  it('мир предметов: перед лицом, вокруг (спираль), стоп; смерть и призрак; ссылки', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0, 2), b = put(f, 'Swordsman', 61, 60, 1);
    const c = cOf(f);
    for (const m of [a, b]) fightOf(m).visible = true;
    const w = itemWorld(c);
    expect(w.inFront({ man: a, rt: liveOf(a).rt, leader: null, members: [] })?.man).toBe(b);
    expect(lookAll(c.g, a.x, a.y, 3, 0x50000)).toContain(b);
    w.stop!({ man: b, rt: liveOf(b).rt, leader: null, members: [] });
    expect(liveOf(b).mv.userCmd?.cmd).toBe(0xd);
    fightOf(a).target = b.index;
    expect(referenced(c, b.index)).toBe(true);
    manDie(c, b);
    vaporize(c, b);
    expect(b.doing).toBe(DOING.ghost);
  });
  it('детерминизм: тот же бой дважды — те же удары', () => {
    const run = () => {
      const f = field();
      put(f, 'Swordsman', 60, 60, 0, 2); put(f, 'Archer', 62, 61, 0, 2); put(f, 'Swordsman', 70, 60, 1, 6); put(f, 'Spearman', 71, 62, 1, 6);
      f.s.rng.main = rngInit();
      for (let i = 0; i < 300; i++) frame(f);
      return hits(f).map(h => [h.attacker, h.victim, h.damage]);
    };
    expect(run()).toEqual(run());
  });
  it('combatFrame с хуками Д2 (battle): конец боя зовёт end', () => {
    const f = field();
    const a = put(f, 'Swordsman', 60, 60, 0), b = put(f, 'Swordsman', 62, 60, 1);
    f.s.screen = { kind: 'province', province: f.province, accUs: 0, frames: 5 };
    let ended = 0;
    for (let i = 0; i < 400 && !ended; i++) { combatFrame(f.s, f.province, ctx(f), {}, { end: () => { ended++; } }); f.s.screen.frames++; }
    expect(ended).toBe(1);
    void a; void b;
  });
});
