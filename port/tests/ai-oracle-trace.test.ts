// Сверка ИИ державы с эталоном по вехам .tsg и трассе памяти ai.jsonl (этап 11, критерий 3; scenarios.md «Сверка порта»).
// Записи — work/11-ai/scenarios/<id>/ (нет — тест пропускается; срезы в git — tests/ai-oracle-records.test.ts).
// Схема: веха .tsg + ГСЧ той же даты из ai.jsonl (трасса шла без перезагрузки) → сутки портом (Realm, экономика, ИИ
// настоящие) → каждые сутки строка ai.jsonl (ГСЧ, владельцы, казна, отношения, давность, у всех ИИ: шаг, lastGrowthTime,
// 44 записи [армия, остаток, дни, армия столицы, затухание, отряд, таймер]; отряды Realm) и на датах вех — память ИИ из
// .tsg целиком (+ запас героев, команды отрядов). Сравнение побитовое.
import { describe, expect, it } from 'vitest';
import { CASTES, rngNext, type GameEvent, type GameState, type ManList } from '../src/core/index.ts';
import {
  aiLines, aiRecord, aiSave, aiView, asLine, hasAi, lineView, runTo, vehicle,
} from './lib/ai-oracle.ts';
import { diff, flat, show } from './lib/realm-oracle.ts';

const REC: Record<string, string> = { daily: 'trace-daily', long: 'trace-long' };
const saves = (id: string) => aiRecord<{ saves: { file: string; day: number }[] }>(REC[id] ?? id).saves;
const HERO_DEATH = { day: 518662, calls: 4 }; // число: смерть героя игрока от голода — 4 вызова ГСЧ эталона (ai-oracle-records)

/** Прогон от вехи `from` до `to` (по умолчанию — до конца трассы): расхождения со строками трассы и вехами. */
function chain(id: string, from: string, to?: number, prep?: (s: GameState) => void): { bad: string[]; s: GameState; ev: GameEvent[]; lines: number; tsg: number } {
  const s = vehicle(id, from);
  prep?.(s);
  const lines = new Map(aiLines(id).map(l => [l.day, l]));
  const sv = saves(id);
  const end = to ?? Math.max(sv[sv.length - 1].day, ...lines.keys());
  const bad: string[] = [];
  let nl = 0, nt = 0;
  const ev = runTo(s, end, undefined, st => {
    const d = st.save.game.realm.day;
    if (id === 'long' && d === HERO_DEATH.day) for (let k = 0; k < HERO_DEATH.calls; k++) rngNext(st.rng.main);
    const l = lines.get(d);
    if (l) {
      nl++;
      const x = show(diff({ ...asLine(aiView(st.save)), rng: { ...st.rng.main, x: st.rng.main.x >>> 0 } }, { ...lineView(l), rng: l.rng }), 6);
      if (x) bad.push(`ai.jsonl ${d}:\n${x}`);
    }
    for (const v of sv.filter(x => x.day === d && x.file !== from)) {
      nt++;
      const x = show(diff(aiView(st.save), aiView(aiSave(id, v.file))), 6);
      if (x) bad.push(`${v.file} ${d}:\n${x}`);
    }
  });
  return { bad, s, ev, lines: nl, tsg: nt };
}
const has = (id: string) => hasAi(id, 'ai.jsonl');

describe.skipIf(!has('daily'))('С1 daily: веха → сутки → следующая веха (16 вех подряд) и сплошь', () => {
  it.each(Array.from({ length: 15 }, (_, k) => k + 1))('t%i + 1 сутки = следующая веха и строка трассы (ГСЧ тоже)', k => {
    const f = `t${String(k).padStart(2, '0')}.tsg`, s = vehicle('daily', f);
    const r = chain('daily', f, s.save.game.realm.day + 1);
    expect(r.bad.join('\n')).toBe('');
    expect([r.lines, r.tsg]).toEqual([1, 1]);
  });
  it('t01 → 518074 сплошь: переброска Yaxuna 29 → 36 на 518073 (таймер ≤ 5 → отряд, новый таймер ⌊2001·Rnd⌋)', () => {
    const r = chain('daily', 't01.tsg');
    expect(r.bad.join('\n')).toBe('');
    expect(r.ev.filter(e => e.type === 'aiScout')).toEqual([{ type: 'aiScout', tribe: 2, from: 29, to: 36 }]); // число: С1
  });
});

describe.skipIf(!has('long'))('С2 long: вехи по 50 суток (829 суток, рост Δt 5, 11 переброск)', () => {
  const sv = saves('long');
  it.each(sv.slice(0, -1).map((v, i) => [v.file, sv[i + 1].file] as const))('%s → %s: память ИИ, владельцы, отряды; трасса каждые сутки', (a, b) => {
    const r = chain('long', a, sv.find(x => x.file === b)!.day);
    expect(r.bad.join('\n')).toBe('');
    expect(r.tsg).toBe(1);
  });
  it('a001 → конец (518887) сплошь: одно расхождение ГСЧ — смерть героя игрока (518662, +4 вызова, не ИИ), с поправкой — побитово', () => {
    const r = chain('long', 'a001.tsg');
    expect(r.bad.join('\n')).toBe('');
    expect(r.ev.filter(e => e.type === 'aiScout')).toHaveLength(11); // число: переброски С2 (scenarios.md С13)
    expect(r.lines).toBeGreaterThan(800); // число: строк трассы (827 − пропуски)
  });
});

describe.skipIf(!has('date-jump'))('С11 date-jump: консольная date +365 → рост с Δt = 367', () => {
  it('t00 (518426, после date) → t06: Grow 518429 Δt = 370 (lastGrowthTime 518059; 22: 200 → 203), все вехи и ГСЧ', () => {
    const r = chain('date-jump', 't00.tsg');
    expect(r.bad.join('\n')).toBe('');
    expect(r.ev.find(e => e.type === 'aiGrow' && (e as { tribe: number }).tribe === 1)).toMatchObject({ dt: 370 }); // число: 518429 − 518059 (в scenarios.md С11 было «367» — описка)
    expect(r.s.save.game.empireAI[1]!.provinces[22].army).toBe(203); // число: ⌊200·367/20800⌋ = 3
  });
  it('10 вызовов ГСЧ после date — 5 родов в провинции игрока (экономика: createMan → 2 вызова), не ИИ', () => {
    const s = vehicle('date-jump', 't00.tsg'), c0 = s.rng.main.count;
    const ev = runTo(s, s.save.game.realm.day + 1);
    expect(s.rng.main.count - c0).toBe(10); // число: эталон 0 → 10 (date-jump.json)
    expect(ev.filter(e => e.type === 'born').reduce((a, e) => a + (e as { count: number }).count, 0)).toBe(5); // число: 5 родов
  });
});

describe.skipIf(!has('declare-war'))('С10 declare-war: Yaxuna (тип «война всем») объявляет войну знакомому соседу-игроку', () => {
  it('t00 → t03: на шаге 3 (518061) relation 0↔2 = 1, modification = 518061; 24 без людей уходит нейтралам 518071', () => {
    const r = chain('declare-war', 't00.tsg');
    expect(r.bad.join('\n')).toBe('');
    const g = r.s.save.game;
    expect([g.tribes[0].relation[2], g.tribes[2].relation[0], g.tribes[2].modification[0]]).toEqual([1, 1, 518061]); // число: С10
    expect(g.realm.provinces.items[24].owner).toBe(7); // число: провинция 24 → нейтралы (экономика: пустая провинция игрока)
  });
});

describe.skipIf(!has('attack-neutral'))('С3 attack-neutral: поход Axocopan на нейтральную 30', () => {
  it('t00 → after: шаг 2 на 518075 (6 шансов + баллы + источник), 37 → 30, взято 206; бой 206 против 40 → 30 к Axocopan (166); знакомство с Iztahuacan', () => {
    const r = chain('attack-neutral', 't00.tsg');
    expect(r.bad.join('\n')).toBe('');
    expect(r.ev.filter(e => e.type === 'aiAttack')).toEqual([{ type: 'aiAttack', tribe: 1, from: 37, to: 30, armies: 206 }]); // число: С3
    expect(r.ev.filter(e => e.type === 'aiBattle')).toEqual([{ type: 'aiBattle', tribe: 7, province: 30, attacker: 1, armies: 206, lost: 40, captured: true }]); // число: С3
    const g = r.s.save.game;
    expect([g.realm.provinces.items[30].owner, g.tribes[1].relation[4], g.tribes[4].relation[1], g.tribes[1].jewel]).toEqual([1, 3, 3, 2833]); // число: С3
    expect(aiSave('attack-neutral', 'arr.tsg').game.empireAI[1]!.provinces[30].army).toBe(166); // число: 206 − 40 (дальше — рост с потолком 30)
  });
});

describe.skipIf(!has('attack-player-men'))('С4 attack-player-men: поход на провинцию игрока с людьми — армия → люди отряда (ArmyToUnit)', () => {
  it('t00 → arr: поход 31 → 25 (295), прибытие 518117; память ИИ и отряды = arr.tsg', () => {
    const r = chain('attack-player-men', 't00.tsg', 518117); // число: прибытие
    expect(r.bad.join('\n')).toBe('');
    expect(r.ev.filter(e => e.type === 'aiAttack')).toEqual([{ type: 'aiAttack', tribe: 1, from: 31, to: 25, armies: 295 }]); // число: С4
  });
  it('люди у входа в 25 = arr.tsg побитово: 295 по весам + герой (Spearman_Hero), номер, каста, опыт, сытость, направление, HP/ST/ATT/DEF, место', () => {
    const r = chain('attack-player-men', 'dep.tsg', 518117); // число: прибытие
    const o = aiSave('attack-player-men', 'arr.tsg');
    const ep = (l: ManList[]) => ({ groups: l.map(x => x.groups.map(g => [g.leader.index, g.members.length])), men: l.flatMap(x => flat(x)).map(m => [m.index, CASTES[m.casteField], m.xp, m.food, m.dir, m.cur.join('/'), m.max.join('/'), m.x, m.y, m.doing]) });
    const port = ep(r.s.save.game.realm.provinces.items[25].enterPositions.map(e => e.men)), want = ep(o.game.realm.provinces.items[25].enterPositions.map(e => e.men)); // число: провинция 25
    expect(show(diff(port, want), 10)).toBe('');
    expect(want.men).toHaveLength(296); // число: 295 + герой
    expect(want.men.filter(m => m[1] === 'Spearman_Hero')).toHaveLength(1);
    expect(want.men.filter(m => m[1] === 'Comm1')).toHaveLength(0); // командиров при ArmyToUnit нет — их ставит тактический ИИ в провинции
  });
});

describe.skipIf(!has('attack-player-empty'))('С5 attack-player-empty: пустая провинция игрока уходит нейтралам (правило экономики, не ИИ)', () => {
  it('dep (518069) → 518071: 25 → нейтралы (Province_EatHealBirth, 10 суток без людей), трасса и ГСЧ побитово', () => {
    const r = chain('attack-player-empty', 'dep.tsg');
    expect(r.bad.join('\n')).toBe('');
    expect(r.s.save.game.realm.provinces.items[25].owner).toBe(7); // число: провинция 25 → нейтралы
    expect(r.ev.filter(e => e.type === 'aiAttack')).toHaveLength(0); // поход вышел раньше (518066, 169) — в dep.tsg уже в пути
  });
});

describe.skipIf(!has('attack-player-empty2'))('С6 attack-player-empty2: отряд ИИ входит в пустую провинцию игрока', () => {
  it('t00 → near (518115) побитово; затем killtribe 0 в 25 (как в эталоне) → 518116: отряд 295 в 25, 25 → Axocopan без боя, отряд исчез', () => {
    const r = chain('attack-player-empty2', 't00.tsg', 518115); // число: near.tsg
    expect(r.bad.join('\n')).toBe('');
    const s = vehicle('attack-player-empty2', 'near.tsg');
    s.save.game.realm.provinces.items[25].men[0] = { groups: [], singles: [] }; // killtribe 0 (консоль эталона в 25 — ГСЧ кадров провинции порт не повторяет)
    const ev = runTo(s, 518117); // число: сутки прихода (эталон: 518116 → GAME OVER в том же кадре)
    expect(ev.filter(e => e.type === 'provinceOwner')).toEqual([{ type: 'provinceOwner', province: 25, from: 0, to: 1 }]); // число: С6
    expect(s.save.game.realm.realmUnits.items.filter(u => u.fields[4] === 1)).toHaveLength(0); // число: племя 1 (F.tribe)
    expect(s.save.game.empireAI[1]!.provinces[25].army).toBe(295); // остаток — AddForce в провинцию (ai.md §6, UCMDEnter_Enter 📖; эталон — GAME OVER в том же кадре)
  });
});

describe.skipIf(!has('enter-32-escape'))('С9 enter-32-escape: отряд игрока идёт 25 → 32 — ИИ тем временем', () => {
  it('t01 → t04 (518073 → 518107): переброска, память ИИ, отряды (в т. ч. отряд игрока) — побитово', () => {
    const r = chain('enter-32-escape', 't01.tsg');
    expect(r.bad.join('\n')).toBe('');
    expect(r.tsg).toBe(3); // число: t02, t03, t04
  });
});
