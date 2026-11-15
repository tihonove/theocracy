// Юнит-тесты формул людей и боя (src/combat): у каждой — документ stages/4-balance/out/balance/combat.md (раздел) и
// функция оригинала; числа, сверенные в эталоне (✅ этап 1: 28 за удар, опыт = урон; ✅ verified.md K1), — таблицами.
// Остальное — 📖 по коду (числа selap.txt — колонка effective params.tsv). Сводка — stages/8-combat/out/formulas.md.
import { describe, expect, it } from 'vitest';
import { CASTE_PROPS, rngInit, rndScaled, type Params } from '../src/core/index.ts';
import {
  addBonus, addHideTime, addHp, addMeleeRes, addMissileRes, addStamina, addVisionBonus, addXp, attackDelay, attackRange, blind,
  bulletHits, bulletRingPercent, BULLET_RINGS, CASTE_COMBAT, clearStun, combatOf, formationLeaderPct, frameTick, hideTick,
  isAlive, isEnemyTribe, isHidden, leaderPctOf, manaXp, meleeBase, meleeHit, missileBase, missileHit, poisonTick, recalc,
  resisted, reveal, setAttackCooldown, setFear, setInForest, setMagicRes, setPoison, shootStamina, spellDelay, spellHit,
  spellHitXp, stun, terrainSpeed, timersTick, tireDelta, tireKindOf, tireStep, updateSpeed, updateVision, CAP_VISION,
  CELL_DESERT, CELL_FOREST, CELL_SWAMP, GUARD_DEFAULT, TIRE_DEFAULT, MODE_ATTACK, STATUS_RUN, BROKEN_DELAY, DOING_GHOST,
  HP, ST, ATT, DEF,
} from '../src/combat/index.ts';
import { selap, withParams } from './lib/economy.ts';
import { envOf, man, type TestEnv } from './lib/combat.ts';

const P = selap();
const stats = (f: { man: { max: number[] } }) => f.man.max.slice();

describe('combat.md §2 — Man_RecalcStats 0x80937f0 (максимумы, рост от опыта, доля HP/ST, ATT/DEF от ST)', () => {
  it('мечник-новичок своего племени: 120/12000/40/30 (✅ этап 1: maninfo)', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    expect(stats(f)).toEqual([120, 12000, 40, 30]);
    expect(f.man.cur).toEqual([120, 12000, 40, 30]);
  });
  it('рост от опыта линейный: xp 500 → 155/15500/55/40; потолок опыта 1000 → ветеран 190/19000/70/50 (Man_AddXP 0x8098d70)', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    addXp(f, 500, env);
    expect([f.man.xp, ...stats(f)]).toEqual([500, 155, 15500, 55, 40]);
    addXp(f, 2000, env);
    expect([f.man.xp, ...stats(f)]).toEqual([1000, 190, 19000, 70, 50]);
  });
  it('качество племени (только одиночная игра): мечник племени 1 (100/120/110/100) — ATT 44 (verified.md, «не проверено»)', () => {
    const env = envOf(), f = man(env, 'Swordsman', 1);
    expect(stats(f)).toEqual([120, 14400, 44, 30]);
  });
  it('HP и ST сохраняют долю при пересчёте (old·new/oldMax), ATT/DEF при ST_*_PERCENT 100 — максимум', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    f.man.cur[HP] = 60; f.man.cur[ST] = 6000;
    addXp(f, 1000, env);
    expect(f.man.cur).toEqual([95, 9500, 70, 50]);
  });
  it('ST_ATTACK_PERCENT 50: ATT = max·50/100 + max·50·st/maxSt/100 (0x80937f0)', () => {
    const env = envOf(undefined, withParams({ ST_ATTACK_PERCENT: 50, ST_DEFENSE_PERCENT: 0 })), f = man(env, 'Swordsman');
    addStamina(f, -6000, env);
    expect(f.man.cur).toEqual([120, 6000, 30, 15]);
  });
  it('потолки HP 300, ST 25000, ATT 200, DEF 90 (.data 0x84c861d…)', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    for (const [s, n] of [[HP, 999], [ST, 99999], [ATT, 999], [DEF, 999]]) addBonus(f, s, n, env);
    expect(stats(f)).toEqual([300, 25000, 200, 90]);
  });
  it('строй (§6): мечник-новичок под командиром — 120/18000/50/40 (40,5 → 40); каста-лидер процент не берёт', () => {
    const env = envOf(), lead = man(env, 'Comm1');
    expect(lead.man.leadPct).toEqual(formationLeaderPct(P));
    expect(formationLeaderPct(P)).toEqual([100, 150, 125, 135]);
    const f = man(env, 'Swordsman', 0, 0, lead);
    expect(stats(f)).toEqual([120, 18000, 50, 40]);
    const sub = man(env, 'Cortes', 0, 0, lead); // каста-лидер (IS_LEADER_CASTE) в отряде
    expect(leaderPctOf(sub)).toEqual([100, 100, 100, 100]);
    expect(stats(sub)).toEqual(CASTE_PROPS[13]!.novice);
  });
  it('смерть: HP < 1 → HP 0 и FUN_080974d0 (env.die); каста 5 (предмет на карте) — HP к максимуму', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    addHp(f, -500, env);
    expect([f.man.cur[HP], env.dead]).toEqual([0, [f]]);
    expect(isAlive(f.man)).toBe(false);
    addHp(f, 50, env); // мёртвого сеттеры не трогают
    expect(f.man.cur[HP]).toBe(0);
    const it5 = man(env, 'MitemObj');
    it5.man.cur[HP] = 0; recalc(it5, env);
    expect(it5.man.cur[HP]).toBe(it5.man.max[HP]);
    expect(env.dead).toHaveLength(1);
  });
});

describe('combat.md §1 — сеттеры cMan (проверка «жив»)', () => {
  it('Man_AddStamina 0x8098920: обрезка [0, max]; Man_AddHP 0x80988c0 — обрезка [0, max]', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    addStamina(f, -99999, env); expect(f.man.cur[ST]).toBe(0);
    addStamina(f, 99999, env); expect(f.man.cur[ST]).toBe(12000);
    addHp(f, 500, env); expect(f.man.cur[HP]).toBe(120);
  });
  it('Man_AddMeleeRes/MissileRes 0x8099000/0x8099060: не больше 100; Man_SetMagicRes 0x8098fa0 — присвоение (5 — всем)', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    addMeleeRes(f, 70, env); addMeleeRes(f, 70, env); addMissileRes(f, 80, env);
    expect([f.man.meleeRes, f.man.missileRes]).toEqual([100, 80]);
    setMagicRes(f, -70, 3, env); expect(f.man.magicRes).toEqual([0, 0, 0, -70, 0]);
    setMagicRes(f, 100, 5, env); expect(f.man.magicRes).toEqual([100, 100, 100, 100, 100]);
  });
  it('Man_Stun/Blind 0x8098bf0/0x8098b70 — остановка и таймер; Man_SetFear 0x8098d30 — только если 0; Man_SetPoison 0x8098c80 — иммунитет', () => {
    const env = envOf(), f = man(env, 'Swordsman'), stopped: unknown[] = [];
    stun(f, 120, x => stopped.push(x)); blind(f, 240, x => stopped.push(x));
    expect([f.rt.stunTimer, f.rt.blindTimer, stopped.length]).toEqual([120, 240, 2]);
    clearStun(f); expect(f.rt.stunTimer).toBe(0);
    setFear(f, 500); setFear(f, 7); expect(f.rt.fearTimer).toBe(500);
    setPoison(f, 110); expect(f.man.poisoned).toBe(1);
    setPoison(f, 0); expect(f.man.poisoned).toBe(0);
    const h = man(env, 'Swordsman_Hero'); setPoison(h, 1); expect(h.man.poisoned).toBe(0); // poisonImmune
    addVisionBonus(f, 4); expect(f.man.visionBase).toBe(11);
  });
});

describe('combat.md §3 — Man_TakeMeleeHit 0x8097860 (ближний удар)', () => {
  it('урон ATT·(100 − DEF)/100 — мечник по мечнику 28 (✅ этап 1), опыт = урон (✅ этап 1)', () => {
    const env = envOf(), a = man(env, 'Swordsman'), v = man(env, 'Swordsman', 1);
    expect(meleeBase(40, 30)).toBe(28);
    expect(meleeHit(v, a, env)).toEqual({ damage: 28, killed: false });
    expect([v.man.cur[HP], a.man.xp]).toEqual([92, 28]);
  });
  it.each([[40, 30, 28], [25, 30, 17], [44, 10, 39], [90, 30, 63], [200, 90, 20], [77, 61, 30]])(
    'meleeBase(ATT %i, DEF %i) = %i', (att, def, d) => { expect(meleeBase(att, def)).toBe(d); });
  it('убийство: опыт + XP_FOR_KILL (100) — 28 + 100 (combat.md «Что проверить» п. 2)', () => {
    const env = envOf(), a = man(env, 'Swordsman'), v = man(env, 'Swordsman', 1);
    addHp(v, -100, env);
    expect(meleeHit(v, a, env)).toEqual({ damage: 28, killed: true });
    expect(a.man.xp).toBe(128);
    expect(meleeHit(v, a, env)).toBeNull(); // мёртвого не бьют
  });
  it('meleeRes (Moon2): × (100 − res)/100, обрезка [0, 100]', () => {
    const env = envOf(), a = man(env, 'Swordsman'), v = man(env, 'Swordsman', 1);
    v.man.meleeRes = 50;
    expect(meleeHit(v, a, env)?.damage).toBe(14);
    expect([resisted(28, 50), resisted(28, -20), resisted(28, 150)]).toEqual([14, 28, 0]);
  });
});

describe('combat.md §3 — Man_TakeMissileHit 0x8097c90 (снаряд)', () => {
  it('✅ K1: лучник (ATT 25) по мечнику (DEF 30) — 17, опыт лучника +17', () => {
    const env = envOf(), a = man(env, 'Archer'), v = man(env, 'Swordsman', 1);
    expect(missileHit(v, a, 100, env)).toEqual({ damage: 17, killed: false });
    expect([a.man.xp, v.man.cur[HP], v.rt.shooter]).toEqual([17, 103, a.man.index]);
  });
  it('ядро пушки по кольцам 0/1/2: 100/50/25 % (cBullet), только врагам стрелка', () => {
    const env = envOf();
    expect(Array.from({ length: BULLET_RINGS }, (_, k) => bulletRingPercent(k))).toEqual([100, 50, 25]);
    expect([missileBase(170, 30, 100), missileBase(170, 30, 50), missileBase(170, 30, 25)]).toEqual([119, 59, 29]);
    expect([bulletHits(1, 0, env), bulletHits(0, 0, env), bulletHits(9, 0, env), bulletHits(1, 9, env)]).toEqual([true, false, false, false]);
  });
  it('запомненный ATT (+0x49 ≥ 0) — без поправок стрелка; стрелка нет — без поправок и опыта; missileRes (Soul2)', () => {
    const env = envOf(), a = man(env, 'Archer'), v = man(env, 'Swordsman', 1);
    expect(missileHit(v, a, 100, env, 50)?.damage).toBe(35);
    expect(missileHit(v, null, 100, env)?.damage).toBe(0);
    expect(missileHit(v, null, 100, env, 25)).toEqual({ damage: 17, killed: false });
    expect(a.man.xp).toBe(35);
    v.man.missileRes = 80;
    expect(missileHit(v, a, 100, env)?.damage).toBe(3);
  });
});

describe('combat.md §3 — Man_TakeSpellHit 0x8098180 (заклинание)', () => {
  it('только врагам заклинателя; d·(100 − magicRes)/100; отрицательное сопротивление = 0; сфера 5 — без сопротивления', () => {
    const env = envOf(), c = man(env, 'JudasPriest'), v = man(env, 'Swordsman', 1);
    expect(spellHit(v, { caster: c, sphere: 0 }, 50, env)?.damage).toBe(50);
    v.man.magicRes[0] = 50;
    expect(spellHit(v, { caster: c, sphere: 0 }, 50, env)?.damage).toBe(25);
    v.man.magicRes[3] = -70;
    expect(spellHit(v, { caster: c, sphere: 3 }, 10, env)?.damage).toBe(10);
    expect(spellHit(v, { caster: c, sphere: 5 }, 10, env)?.damage).toBe(10);
    expect(spellHit(man(env, 'Swordsman'), { caster: c, sphere: 0 }, 50, env)).toBeNull(); // своё племя
    expect(spellHit(man(env, 'Swordsman', 9), { caster: c, sphere: 0 }, 50, env)).toBeNull(); // племя 9 (союз)
    const nine = man(env, 'JudasPriest', 9);
    expect(spellHit(man(env, 'Swordsman'), { caster: nine, sphere: 0 }, 5, env)?.damage).toBe(5); // заклинатель племени 9 — всем
    expect(spellHit(v, { caster: null, sphere: 5 }, 5, env)?.damage).toBe(5);
  });
  it('опыт за попадание (int)(d·SPELLHIT_TO_EXPERIENCE_PERCENT/100) = 0; за ману ⌊33·цена/100⌋ (Spell_Finish 0x8157ce0)', () => {
    const env = envOf(), c = man(env, 'JudasPriest'), v = man(env, 'Swordsman', 1);
    spellHit(v, { caster: c, sphere: 0 }, 50, env);
    expect(c.man.xp).toBe(0);
    expect([spellHitXp(50, P), spellHitXp(50, withParams({ SPELLHIT_TO_EXPERIENCE_PERCENT: 30 })), manaXp(100, P), manaXp(10, P), manaXp(250, P)])
      .toEqual([0, 15, 33, 3, 82]);
  });
  it('враг: не своё, отношение ≠ 5 (союз), не племя 9', () => {
    const env = envOf();
    expect([isEnemyTribe(0, 1, env), isEnemyTribe(0, 0, env), isEnemyTribe(0, 9, env), isEnemyTribe(0, 10, env)]).toEqual([true, false, false, false]);
  });
});

describe('combat.md §4 — перезарядка и выносливость (cMan::Process 0x80a0c60, BloodThirst 0x809dd30)', () => {
  it('базовые перезарядки vslot8/9 (castes.gen.ts из классов): мечник 12, лучник 3, мушкетёр 20, пушка 40 (combat.md §4)', () => {
    expect([CASTE_COMBAT[26]?.meleeDelay, CASTE_COMBAT[6]?.shootDelay, CASTE_COMBAT[18]?.shootDelay, CASTE_COMBAT[16]?.shootDelay]).toEqual([12, 3, 20, 40]);
    expect([combatOf(6)?.missile, combatOf(1)?.missile, combatOf(18)?.missile, combatOf(16)?.missile, combatOf(26)?.missile]).toEqual([0, 1, 2, 3, 4]);
    expect([combatOf(9), combatOf(5), CAP_VISION, GUARD_DEFAULT, TIRE_DEFAULT]).toEqual([null, null, 20, 1, 1]);
  });
  it.each([[12000, 12], [6000, 30], [0, 48], [9000, 21]])('перезарядка мечника при ST %i из 12000 — %i (×1 … ×4)', (st, want) => {
    expect(attackDelay(12, st, 12000, P)).toBe(want);
  });
  it('ST < 0 — 10000; setAttackCooldown берёт vslot8/vslot9', () => {
    expect(attackDelay(12, -1, 12000, P)).toBe(BROKEN_DELAY);
    const env = envOf(), f = man(env, 'Spearman');
    setAttackCooldown(f, false, P); expect(f.rt.cooldown).toBe(20);
    setAttackCooldown(f, true, P); expect(f.rt.cooldown).toBe(25);
  });
  it('после заклинания: жрецы PRIEST_GUARD_DELAY 24, вампир 40, король вампиров 36', () => {
    expect([0, 21, 22, 23, 24, 38, 39, 26].map(c => spellDelay(c, P))).toEqual([24, 24, 24, 24, 24, 40, 36, null]);
  });
  it('таблица status → вид (0x8317100): ходьба 0,2,14,15,18; бег 4; покой 1,3,13,16; удар 6,11,20; выстрел 8,22; заклинание 23,25', () => {
    const got = Array.from({ length: 26 }, (_, s) => tireKindOf(s) ?? '-').join(' ');
    expect(got).toBe('walk rest walk rest run - hit - shoot - - hit - rest walk walk rest - walk - hit - shoot cast - cast');
  });
  // ✅ нет; 📖 combat.md §4 таблица: −13 при полной ST, линейно до 0 у 80 %; бег ×1,5; покой +47; удар −33 (до 50 %); …
  it.each([
    ['ходьба, полная ST', 0, 12000, 0, -13], ['ходьба, ST 10800', 0, 10800, 0, -6], ['ходьба на 80 %', 2, 9600, 0, null],
    ['бег (runBonus 50)', 4, 12000, 50, -19], ['покой', 1, 12000, 0, 47], ['удар', 6, 6001, 0, -33], ['удар на 50 %', 11, 6000, 0, null],
    ['выстрел копья', 22, 12000, 0, -12], ['заклинание', 23, 3001, 0, -22], ['заклинание на 25 %', 25, 3000, 0, null], ['нет', 5, 12000, 0, null],
  ])('tireDelta: %s', (_n, status, st, run, want) => {
    const env = envOf(), f = man(env, status === 22 ? 'Spearman' : 'Swordsman');
    f.man.cur[ST] = st; f.rt.status = status; f.rt.runBonus = run;
    expect(tireDelta(f, P)).toBe(want);
  });
  it('выстрел по виду снаряда: стрела −8, копьё −12, пуля −10, ядро −10; 4 — «Void missile type»', () => {
    expect([0, 1, 2, 3].map(k => shootStamina(k, P))).toEqual([-8, -12, -10, -10]);
    expect(() => shootStamina(4, P)).toThrow(/Void missile/);
  });
  it('шаг раз в TIRE_SPEED + 1 = 2 кадра, только у бойца; ходьбой ST не ниже 80 %', () => {
    const env = envOf(), f = man(env, 'Swordsman'), s = man(env, 'Slave');
    f.rt.status = 0; s.rt.status = 0;
    for (let i = 0; i < 4; i++) { tireStep(f, env); tireStep(s, env); }
    expect([f.man.cur[ST], s.man.cur[ST]]).toEqual([12000 - 13 - 12, 8000]);
    for (let i = 0; i < 20000; i++) tireStep(f, env);
    expect(f.man.cur[ST]).toBeGreaterThan(9600);
    f.rt.tireCounter = 0; tireStep(f, env, false); // флаг усталости выключен — только счётчик −1 (байт)
    expect(f.rt.tireCounter).toBe(255);
  });
});

describe('combat.md §7 — скорость (Man_GetTerrainSpeed 0x8099400, Man_UpdateSpeed 0x80995f0)', () => {
  it.each([[null, 100], [0, 100], [CELL_FOREST, 60], [CELL_SWAMP, 40], [CELL_DESERT, 75]])('мечник, полная ST, клетка %s → %i', (cell, v) => {
    const env = envOf(), f = man(env, 'Swordsman');
    expect(terrainSpeed(f, cell, P)).toBe(v);
  });
  it('у бойца скорость ·ST/maxSt и < 20 → 0; у не-бойца — нет', () => {
    const env = envOf(), f = man(env, 'Swordsman'), s = man(env, 'Slave');
    f.man.cur[ST] = 6000;
    expect([terrainSpeed(f, null, P), terrainSpeed(f, CELL_FOREST, P), terrainSpeed(f, CELL_SWAMP, P)]).toEqual([50, 30, 20]);
    f.man.cur[ST] = 1000;
    expect(terrainSpeed(f, null, P)).toBe(0);
    s.man.cur[ST] = 100;
    expect(terrainSpeed(s, CELL_SWAMP, P)).toBe(40);
    f.man.max[ST] = 0;
    expect(terrainSpeed(f, null, P)).toBe(0);
  });
  it('ягуар с хозяином: min(200, 130·125/100) = 162', () => {
    const env = envOf(), mo = man(env, 'MoJaguar'), j = man(env, 'Jaguar', 0, 0, mo);
    expect([terrainSpeed(j, null, P), terrainSpeed(man(env, 'Jaguar'), null, P)]).toEqual([162, 200]);
  });
  it('бег в атаку: mode 4, status 4, цель жива, ближе 11 клеток, ST ≥ 70 % → +50 %', () => {
    const env = envOf(), f = man(env, 'Swordsman'), t = man(env, 'Swordsman', 1);
    f.rt.mode = MODE_ATTACK; f.rt.status = STATUS_RUN;
    expect(updateSpeed(f, null, P, { f: t, cells: 10 })).toBe(150);
    expect(updateSpeed(f, null, P, { f: t, cells: 11 })).toBe(100);
    f.man.cur[ST] = 8399; // < 70 %
    expect([updateSpeed(f, null, P, { f: t, cells: 1 }), f.rt.runBonus]).toEqual([69, 0]);
  });
});

describe('combat.md §7 — обзор (Man_UpdateVision 0x8093cd0), дальность (Man_GetAttackRange 0x80a6d20)', () => {
  it('обзор = min(база, 20); в лесу ×40 % (не меньше 1) у стоящего на карте в открытой провинции', () => {
    const env = envOf(), f = man(env, 'Swordsman'), spy = man(env, 'Spy');
    addVisionBonus(spy, 4);
    expect([updateVision(f, true, true, P), updateVision(spy, true, true, P)]).toEqual([7, 20]);
    setInForest(f, true);
    expect([updateVision(f, true, true, P), updateVision(f, false, true, P), updateVision(f, true, false, P)]).toEqual([2, 7, 7]);
    f.man.visionBase = 2;
    expect(updateVision(f, true, true, P)).toBe(1);
  });
  it('дальность при охране: стрелок vslot12 (лучник 13, мушкетёр 12, пушка 18, копейщик 7), жрец — Sun1/Moon1/…, прочие 2; не больше 3·обзор', () => {
    const env = envOf();
    const r = (name: string, guard = 1, look = 0) => { const f = man(env, name); f.rt.guardFlag = guard; updateVision(f, false, true, P); return attackRange(f, P, look); };
    expect([r('Archer'), r('Musketas'), r('Agyus'), r('Spearman'), r('Swordsman')]).toEqual([13, 12, 18, 7, 2]);
    expect([r('JudasPriest'), r('JudasPriest2'), r('JudasPriest3'), r('JudasPriest4'), r('JudasPriest5'), r('ChPriest'), r('Vampire')])
      .toEqual([P.Sun1_Range, P.Moon1_Range, 20, 0, P.Soul1_Range, 39, 21]);
    expect([r('Swordsman', 0, 5), r('Swordsman', 0, 50)]).toEqual([5, 21]);
  });
});

describe('combat.md §7, §8 — невидимость, яд, таймеры (cMan::Process)', () => {
  it('засада: в лесу hideTime держится на 1; засвет 20 кадров: невидим через 19 кадров в лесу; Man_IsHidden', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    hideTick(f, 0); expect([f.rt.hideTime, f.rt.revealTime, isHidden(f)]).toEqual([0, 19, false]);
    for (let i = 0; i < 18; i++) hideTick(f, CELL_FOREST);
    expect(isHidden(f)).toBe(false);
    hideTick(f, CELL_FOREST); expect([f.rt.hideTime, isHidden(f)]).toEqual([1, true]);
    reveal(f); expect(isHidden(f)).toBe(false);
    hideTick(f, null); expect(f.rt.revealTime).toBe(19);
    addHideTime(f, 100); hideTick(f, 0); expect([f.rt.hideTime, isHidden(f)]).toEqual([99, false]);
  });
  it('яд: −POISONDAMAGE (10) на кадрах, кратных 10', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    setPoison(f, 1);
    for (let fr = 0; fr < 30; fr++) poisonTick(f, fr, env);
    expect(f.man.cur[HP]).toBe(90);
  });
  it('перезарядка и ослепление −1 за кадр; frameTick — в порядке cMan::Process, мёртвого не трогает', () => {
    const env = envOf(), f = man(env, 'Swordsman');
    f.rt.cooldown = 2; f.rt.blindTimer = 1; f.rt.stunTimer = 5;
    timersTick(f); timersTick(f); timersTick(f);
    expect([f.rt.cooldown, f.rt.blindTimer, f.rt.stunTimer]).toEqual([0, 0, 5]);
    let reg = 0;
    f.rt.status = 1; f.man.cur[ST] = 100; setPoison(f, 1);
    frameTick(f, 10, CELL_FOREST, env, () => { reg++; });
    expect([f.man.cur[ST], f.rt.hideTime, f.man.cur[HP], reg]).toEqual([147, 1, 110, 1]);
    f.man.doing = DOING_GHOST;
    frameTick(f, 20, null, env, () => { reg++; });
    expect(reg).toBe(1);
  });
});

describe('Генератор случайностей в бою — только ядро (core/random.ts)', () => {
  it('rndScaled как в предметах: (int)(Rnd·n + k), отсечение', () => {
    const r = rngInit();
    const v = rndScaled(r, 51, 100);
    expect(v).toBeGreaterThanOrEqual(100);
    expect(v).toBeLessThanOrEqual(150);
  });
});

export const _params: Params = P; // тип для соседних тестов
export type { TestEnv };
