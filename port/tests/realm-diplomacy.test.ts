// Этап 10, кусок К2: дипломатия (stages/4-balance/out/balance/diplomacy.md): отношения и предикаты (§1), действия и ответ
// ИИ (§2, cEmpireAI::AcceptPeace 0x8052a80 / AcceptAlliance 0x8052a20, цены — tribe%d.dsc), казна при захвате (§4,
// Province_ChangeOwner 0x81d6570), вливание союзника (§5, ALLIED_JOIN_YEARS, Province_Annex 0x81d69a0).
import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState } from '../src/core/index.ts';
import {
  aiAccepts, allyAnnex, bordersClosed, changeOwner, DSC_ALLIANCE, DSC_PEACE, hasTradeTreaty, isAllied, isAtWar, isFriendly,
  isHostileOrWar, isKnown, isNeutral, isSameSide, isSelfOrAllied, noConsent, offer, provincesOf, realmCtx, REL,
} from '../src/realm/index.ts';
import { ctxOf, runDays, selap, start, tribeDescr } from './lib/realm.ts';

const rel = (s: GameState, a: number, b: number, r: number) => { s.save.game.tribes[a].relation[b] = r; s.save.game.tribes[b].relation[a] = r; };
const dip = (s: GameState, ev: GameEvent[] = []) => ({ s, ctx: ctxOf(s, selap(), ev), today: s.save.game.realm.day, dirty: () => {} });

describe('цены tribe%d.dsc (diplomacy.md §2, таблица)', () => {
  it('мир/союз за провинцию: Axocopan 120/650, Yaxuna 160/550, Huatepec 40/690, Iztahuacan 140/650, Teotitlan 200/990', () => {
    const t = [1, 2, 3, 4, 5].map(i => [tribeDescr(i)![DSC_PEACE], tribeDescr(i)![DSC_ALLIANCE]]);
    expect(t).toEqual([[120, 650], [160, 550], [40, 690], [140, 650], [200, 990]]);
  });
});

describe('предикаты (diplomacy.md §1)', () => {
  it('шкала 0…5 и проверки cTribe::Is*', () => {
    const t = start().save.game.tribes;
    for (const [r, war, hw, closed, neutral, friendly, trade, allied] of [
      [REL.war, 1, 1, 0, 0, 0, 0, 0], [REL.hostile, 0, 1, 1, 0, 0, 0, 0], [REL.neutral, 0, 0, 0, 1, 0, 0, 0],
      [REL.friendly, 0, 0, 0, 1, 1, 1, 0], [REL.allied, 0, 0, 0, 1, 1, 0, 1],
    ]) {
      t[0].relation[1] = r;
      expect([isAtWar(t, 0, 1), isHostileOrWar(t, 0, 1), bordersClosed(t, 0, 1), isNeutral(t, 0, 1), isFriendly(t, 0, 1),
        hasTradeTreaty(t, 0, 1), isAllied(t, 0, 1)].map(Number)).toEqual([war, hw, closed, neutral, friendly, trade, allied]);
    }
    t[0].relation[1] = 0;
    expect(isKnown(t, 0, 1)).toBe(false);
    expect(isSelfOrAllied(t, 0, 0)).toBe(true);
    t[0].relation[9] = 5;
    expect(isSameSide(t, 0, 9)).toBe(false); // племена 9/10 — никогда не «свои» (cTribe::IsSameSide)
  });
});

describe('действия без согласия (Declare War, Break Alliance, Terminate Trade, Close Borders)', () => {
  it('Declare War у обоих = 1, дата смены = сегодня; Break Alliance 5 → 3 даты не меняет (Tribe_Modification: «если не союз»)', () => {
    const s = start(), g = s.save.game;
    rel(s, 0, 1, REL.neutral);
    const ev = runDays(s, 1, [{ type: 'diplomacy', tribe: 0, other: 1, action: 'declareWar' }]);
    expect([g.tribes[0].relation[1], g.tribes[1].relation[0]]).toEqual([REL.war, REL.war]);
    expect(g.tribes[0].modification[1]).toBe(g.realm.day - 1); // команда — до суток
    expect(ev.find(e => e.type === 'diplomacyResult')).toMatchObject({ accepted: true, before: REL.neutral });
    rel(s, 0, 1, REL.allied); g.tribes[0].modification[1] = 7;
    runDays(s, 1, [{ type: 'diplomacy', tribe: 0, other: 1, action: 'breakAlliance' }]);
    expect(g.tribes[0].relation[1]).toBe(REL.neutral);
    expect(g.tribes[0].modification[1]).toBe(7);
  });
  it('нет нужного отношения — ничего; Close Borders 3 → 2, Terminate Trade 4 → 3; объявление войны игроку — письмо', () => {
    const s = start(), g = s.save.game, ev: GameEvent[] = [];
    rel(s, 0, 2, REL.neutral);
    expect(noConsent(dip(s), 'breakAlliance', 2, 0)).toBe(false);
    expect(noConsent(dip(s), 'closeBorders', 2, 0)).toBe(true);
    expect(g.tribes[2].relation[0]).toBe(REL.hostile);
    rel(s, 0, 2, REL.friendly);
    expect(noConsent(dip(s), 'terminateTradeTreaty', 2, 0)).toBe(true);
    expect(g.tribes[0].relation[2]).toBe(REL.neutral);
    expect(noConsent(dip(s, ev), 'declareWar', 0, 2)).toBe(true); // ИИ 2 → игрок (получатель — игрок)
    expect(ev).toContainEqual({ type: 'diplomacyLetter', tribe: 2, code: 6, before: REL.neutral });
    expect(noConsent(dip(s), 'declareWar', 0, 2)).toBe(false); // уже война
    rel(s, 0, 4, REL.unknown);
    expect(noConsent(dip(s), 'declareWar', 4, 0)).toBe(false); // незнакомы (Fatal в оригинале)
    expect(noConsent(dip(s), 'declareWar', 6, 0)).toBe(false); // испанцы вне дипломатии (CheckValidTribe)
  });
});

describe('предложения с суммой и ответ ИИ (cEmpireAI::AcceptPeace / AcceptAlliance)', () => {
  it('Request Peace у Axocopan: J = 120·P − 1 — отказ, 120·P — мир, казна −J у игрока, +J у ИИ', () => {
    const s = start(), g = s.save.game;
    rel(s, 0, 1, REL.war);
    const P = provincesOf(g.realm, 1), price = 120 * P;
    g.tribes[0].jewel = 100000;
    let ev = runDays(s, 1, [{ type: 'diplomacyOffer', tribe: 0, other: 1, action: 'requestPeace', jewels: price - 1 }]);
    expect(ev.find(e => e.type === 'diplomacyResult')).toMatchObject({ accepted: false });
    expect(g.tribes[0].relation[1]).toBe(REL.war);
    expect(g.tribes[0].jewel).toBe(100000);
    const j1 = g.tribes[1].jewel;
    ev = runDays(s, 1, [{ type: 'diplomacyOffer', tribe: 0, other: 1, action: 'requestPeace', jewels: price }]);
    expect(ev.find(e => e.type === 'diplomacyResult')).toMatchObject({ accepted: true, action: 'requestPeace' });
    expect([g.tribes[0].relation[1], g.tribes[1].relation[0]]).toEqual([REL.neutral, REL.neutral]);
    expect(g.tribes[0].jewel).toBe(100000 - price);
    expect(g.tribes[1].jewel).toBe(j1 + price);
  });
  it('Offer Alliance Huatepec: порог 690·P; Yaxuna ← Huatepec — всегда; нет tribe%d.dsc — отказ', () => {
    const s = start(), g = s.save.game;
    rel(s, 0, 3, REL.neutral);
    const P = provincesOf(g.realm, 3);
    g.tribes[0].jewel = 690 * P;
    expect(offer(dip(s), 'offerAlliance', 3, 0, 690 * P - 1)).toBe(false);
    expect(offer(dip(s), 'offerAlliance', 3, 0, 690 * P)).toBe(true);
    expect(g.tribes[3].relation[0]).toBe(REL.allied);
    expect(g.tribes[0].jewel).toBe(0);
    const ai2 = g.empireAI[2]!;
    expect(aiAccepts(ai2, 3, 0, 'alliance', g.realm, 2, tribeDescr)).toBe(true);
    expect(aiAccepts(ai2, 3, 0, 'peace', g.realm, 2, tribeDescr)).toBe(true);
    expect(aiAccepts(g.empireAI[1]!, 0, 1e9, 'peace', g.realm, 1, undefined)).toBe(false);
  });
  it('Offer Trade Treaty, Open Borders, Request Aid — ИИ всегда отказывает; Axocopan — сразу', () => {
    const s = start();
    rel(s, 0, 1, REL.neutral); rel(s, 0, 2, REL.hostile);
    expect(offer(dip(s), 'offerTradeTreaty', 1, 0, 1e6)).toBe(false);
    expect(offer(dip(s), 'offerTradeTreaty', 2, 0, 1e6)).toBe(false);
    expect(offer(dip(s), 'openBorders', 2, 0, 1e6)).toBe(false);
    expect(offer(dip(s), 'requestAid', 2, 0, 5)).toBe(false);
    expect(offer(dip(s), 'requestPeace', 0, 2, 5)).toBe(false); // получатель — игрок: ИИ так не делает
  });
});

describe('казна при захвате и вливание союзника', () => {
  it('Province_ChangeOwner: победитель (< 6) берёт казна/провинций побеждённого; люди и постройки — новому; emptyDays = 0', () => {
    const s = start(), g = s.save.game, ev: GameEvent[] = [];
    const prov = g.realm.provinces.items.findIndex(p => p.owner === 1);
    g.tribes[1].jewel = 1000;
    const n = provincesOf(g.realm, 1), j0 = g.tribes[0].jewel;
    g.realm.provinces.items[prov].emptyDays = 5;
    changeOwner(s, prov, 0, ctxOf(s, selap(), ev), () => {});
    const p = g.realm.provinces.items[prov];
    expect(p.owner).toBe(0);
    expect(g.tribes[0].jewel).toBe(j0 + Math.trunc(1000 / n));
    expect(g.tribes[1].jewel).toBe(1000 - Math.trunc(1000 / n));
    expect(p.buildings.every(b => b.tribe === 0)).toBe(true);
    expect(p.men[1].groups.length + p.men[1].singles.length).toBe(0);
    expect(p.emptyDays).toBe(0);
    expect(ev).toContainEqual({ type: 'provinceOwner', province: prov, from: 1, to: 0 });
  });
  it('Province_ChangeOwner сам на себя (победа на своей провинции): GetJewels читается после прибавки — 450 → 450 + 225 − ⌊675/2⌋ = 338 (✅ эталон А3); Axocopan 2833 → 2775 (✅ Е1, 7 провинций)', () => {
    const s = start(), g = s.save.game;
    const mine = g.realm.provinces.items.findIndex(p => p.owner === 0);
    const n = provincesOf(g.realm, 0);
    g.tribes[0].jewel = 450; // число: казна А3 (K0)
    changeOwner(s, mine, 0, ctxOf(s), () => {});
    const add = Math.trunc(450 / n), j = 450 + add; // число: казна А3
    expect(g.tribes[0].jewel).toBe(j - Math.trunc(j / n));
    if (n === 2) expect(g.tribes[0].jewel).toBe(338); // число: ✅ А3 (K0: 2 провинции)
    const ax = g.realm.provinces.items.findIndex(p => p.owner === 1), m = provincesOf(g.realm, 1);
    g.tribes[1].jewel = 2833; // число: казна Axocopan в B0
    changeOwner(s, ax, 1, ctxOf(s), () => {});
    const k = 2833 + Math.trunc(2833 / m); // число: казна Axocopan в B0
    expect(g.tribes[1].jewel).toBe(k - Math.trunc(k / m));
    if (m === 7) expect(g.tribes[1].jewel).toBe(2775); // число: ✅ Е1
  });
  it('союз ≥ ALLIED_JOIN_YEARS·365 суток и кратно 7 — провинция союзника переходит игроку; не кратно — нет', () => {
    const s = start(), g = s.save.game, p = selap();
    rel(s, 0, 1, REL.allied);
    const n = provincesOf(g.realm, 1);
    const T = 365 * p.ALLIED_JOIN_YEARS, k = Math.ceil(T / 7) * 7; // первые сутки ≥ порога, кратные 7
    g.tribes[0].modification[1] = g.realm.day - k - 1;
    const rc = realmCtx(s, ctxOf(s));
    allyAnnex(rc, p);
    expect(provincesOf(g.realm, 1)).toBe(n); // не кратно 7
    g.tribes[0].modification[1] = g.realm.day - k;
    allyAnnex(rc, p);
    expect(provincesOf(g.realm, 1)).toBe(n - 1);
    expect(rc.ctx.rng.count).toBe(1); // один Rnd на союзника
    g.tribes[0].modification[1] = g.realm.day - (k - 7);
    expect(k - 7 < T).toBe(true);
    allyAnnex(rc, p);
    expect(provincesOf(g.realm, 1)).toBe(n - 1); // ещё нет 10 лет
  });
});
