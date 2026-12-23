// Дипломатия — cTribe (diplomacy.md) 📖: отношения relation[11] (+8), дата смены modification[11] (+0x56), казна jewel (+1).
// Действия (Tribe_* 0x815a740…0x815ae30, cTribe::DeclareWar 0x815ac70) зовутся у ПОЛУЧАТЕЛЯ с «от кого» и признаком
// «распространить» (1 — с панели/ИИ): получатель решает (ИИ — cEmpireAI::AcceptPeace/AcceptAlliance), затем ставит своё
// отношение и зовёт то же действие у другой стороны с признаком 0 (та ставит своё, платит, карта Realm перерисовывается).

import type { EmpireAI, GameState, Realm, SimContext, Tribe } from '../core/index.ts';

export type TribeView = readonly Tribe[];

/** Шкала relation (cTribe::RelationName 0x815a600) 📖. */
export const REL = { unknown: 0, war: 1, hostile: 2, neutral: 3, friendly: 4, allied: 5 } as const; // число: значения relation
/** Дипломатия только между племенами 0…5 (Tribe_CheckValidTribe 0x815a6c0: «> 5» — Fatal) 📖. */
export const DIP_TRIBES = 6; // число: Tribe_CheckValidTribe («5 < param»)
export const TRIBE_ITEMS = 9, TRIBE_TEN = 10; // число: племена 9 (предметы на карте) и 10 (cTribe::IsSameSide)

const rel = (t: TribeView, a: number, b: number): number => t[a]?.relation[b] ?? REL.unknown;

/** Tribe_IsKnown 0x815a??? (relation ≠ 0); сам с собой — Fatal в оригинале, здесь ложь. */
export const isKnown = (t: TribeView, a: number, b: number): boolean => a !== b && rel(t, a, b) !== REL.unknown;
export const isAllied = (t: TribeView, a: number, b: number): boolean => rel(t, a, b) === REL.allied; // Tribe_IsAllied 0x815a1e0
export const isAtWar = (t: TribeView, a: number, b: number): boolean => rel(t, a, b) === REL.war; // cTribe::IsAtWar 0x815a550
export const isHostileOrWar = (t: TribeView, a: number, b: number): boolean => { const r = rel(t, a, b); return r === REL.war || r === REL.hostile; }; // 0x815a510
export const bordersClosed = (t: TribeView, a: number, b: number): boolean => rel(t, a, b) === REL.hostile; // 0x815a4a0
export const isNeutral = (t: TribeView, a: number, b: number): boolean => rel(t, a, b) >= REL.neutral; // 0x815a360: 3…5
export const isFriendly = (t: TribeView, a: number, b: number): boolean => rel(t, a, b) >= REL.friendly; // 0x815a260: 4…5
export const hasTradeTreaty = (t: TribeView, a: number, b: number): boolean => rel(t, a, b) === REL.friendly; // 0x815a2e0
/** cTribe::IsSelfOrAllied 0x815a220: «я сам» или знакомы и союз — город проходим для маршрута. */
export const isSelfOrAllied = (t: TribeView, a: number, b: number): boolean => a === b || (isKnown(t, a, b) && isAllied(t, a, b));
/** cTribe::IsSameSide 0x815a590: сам или союзник; с племенами 9/10 — никогда (кроме себя). */
export function isSameSide(t: TribeView, a: number, b: number): boolean {
  if (a === b) return true;
  if (a === TRIBE_ITEMS || b === TRIBE_ITEMS || a === TRIBE_TEN || b === TRIBE_TEN) return false;
  return isKnown(t, a, b) && isAllied(t, a, b);
}

/** Tribe_Modification 0x8159e60: если ещё НЕ союзники — modification[b] = сегодня (зовётся до смены отношения). */
function modification(tr: Tribe, b: number, today: number): void {
  if (tr.relation[b] !== REL.allied) tr.modification[b] = today;
}

export interface DipCtx { s: GameState; ctx: SimContext; today: number; dirty: () => void }

/** Установка отношения одной стороной (общая часть всех Tribe_*): дата (если b < 6) и relation. */
function setRel(d: DipCtx, a: number, b: number, v: number): void {
  const tr = d.s.save.game.tribes[a];
  if (b < DIP_TRIBES) modification(tr, b, d.today);
  tr.relation[b] = v;
}

const valid = (a: number, b: number): boolean => a < DIP_TRIBES && b < DIP_TRIBES && a !== b;

/** Действия без согласия: из `from` в `to` у обоих (Declare War → 1, Break Alliance 5 → 3, Terminate Trade 4 → 3,
 *  Close Borders 3 → 2). Возвращает, изменилось ли. Письмо игроку — когда «получатель» — игрок (FUN_08162390 коды 6, 0, 2, 4). */
const NO_CONSENT = {
  declareWar: { from: null, to: REL.war, letter: 6 }, // число: cTribe::DeclareWar 0x815ac70 (≠ 1 → 1), письмо 6
  breakAlliance: { from: REL.allied, to: REL.neutral, letter: 0 }, // число: Tribe_BreakAlliance 0x815a740, письмо 0
  terminateTradeTreaty: { from: REL.friendly, to: REL.neutral, letter: 2 }, // число: Tribe_TerminateTradeTreaty 0x815a900, письмо 2
  closeBorders: { from: REL.neutral, to: REL.hostile, letter: 4 }, // число: Tribe_CloseBorders 0x815aac0, письмо 4
} as const;
export type NoConsentAction = keyof typeof NO_CONSENT;
export const isNoConsent = (a: string): a is NoConsentAction => a in NO_CONSENT;

/** Действие без согласия у получателя `rec` от `from` (распространить = 1). */
export function noConsent(d: DipCtx, action: NoConsentAction, rec: number, from: number, propagate = true): boolean {
  const t = d.s.save.game.tribes;
  if (!valid(rec, from) || !isKnown(t, rec, from)) return false; // Fatal «ain't known» / CheckValidTribe
  const spec = NO_CONSENT[action];
  const cur = rel(t, rec, from);
  if (spec.from === null ? cur === spec.to : cur !== spec.from) return false;
  if (propagate) {
    noConsent(d, action, from, rec, false);
    if (rec === d.s.save.game.playerTribe) {
      // FUN_08162390: перед циклом окна — FUN_081f93f0 (замок времени на каждое письмо, парного отпирания нет — время после
      // закрытия стоит, пока игрок не нажмёт Pause) 📖 ✅ этап 90; затем окно — сутки прерываются (core/step.ts dayRest)
      d.ctx.dispatch({ type: 'timeLock' });
      d.ctx.emit({ type: 'diplomacyLetter', tribe: from, code: spec.letter, before: cur });
    }
  } else d.dirty();
  setRel(d, rec, from, spec.to);
  return true;
}

/** Предложения с суммой (cDipJewelBox): новое отношение (null — без смены) и правило согласия ИИ. */
const OFFERS = {
  requestPeace: { to: REL.neutral }, // число: Tribe_RequestPeace 0x815ad30 → 3
  offerAlliance: { to: REL.allied }, // число: Tribe_OfferAlliance 0x815a800 → 5
  offerTradeTreaty: { to: REL.friendly }, // число: Tribe_OfferTradeTreaty 0x815a9c0 → 4
  openBorders: { to: REL.neutral }, // число: Tribe_OpenBorders 0x815ab80 → 3
  requestAid: { to: null }, // Tribe_RequestAid 0x815ae30 — только казна
} as const;
export type OfferAction = keyof typeof OFFERS;
export const isOffer = (a: string): a is OfferAction => a in OFFERS;

/** Числа tribe%d.dsc: мир и союз за провинцию — значения 25 и 26 (TRIBE_FIELDS загрузчика) 📖. */
export const DSC_PEACE = 25, DSC_ALLIANCE = 26; // число: номера значений tribe%d.dsc (peacePricePerProvince, alliancePricePerProvince)
const YAXUNA = 2, HUATEPEC = 3; // число: исключение cEmpireAI::AcceptPeace/AcceptAlliance (tribe 2 ← 3 — всегда)
const AXOCOPAN = 1; // число: Tribe_OfferTradeTreaty — «*this == 1» → сразу отказ

/** Провинций племени (ProvList_NextOwn — счётчик байтом) 📖. */
export function provincesOf(realm: Realm, tribe: number): number {
  let n = 0;
  for (const p of realm.provinces.items) if (p.owner === tribe) n++;
  return n & BYTE_MASK;
}
const BYTE_MASK = 0xff; // число: счётчик байтом (bVar2 в cEmpireAI::AcceptPeace)

/** cEmpireAI::AcceptPeace 0x8052a80 / AcceptAlliance 0x8052a20: Yaxuna ← Huatepec — всегда; иначе провинций·цена ≤ J.
 *  Цена — из tribe%d.dsc по номеру файла cEmpireAI+1 (нет файла — отказ ❓). */
export function aiAccepts(ai: EmpireAI, from: number, jewels: number, kind: 'peace' | 'alliance', realm: Realm, owner: number,
  descr: SimContext['tribeDescr']): boolean {
  if (ai.tribe === YAXUNA && from === HUATEPEC) return true;
  const dsc = descr?.(ai.tribe);
  if (!dsc) return false;
  const price = dsc[kind === 'peace' ? DSC_PEACE : DSC_ALLIANCE];
  return provincesOf(realm, owner) * price <= jewels >>> 0;
}

/** Предложение у получателя `rec` от `from` с суммой J (распространить = 1). Возвращает согласие. Получатель — игрок:
 *  решает игрок письмом-вопросом (FUN_08162390) — в порте ИИ таких предложений не делает (diplomacy.md §3), отказ ❓. */
export function offer(d: DipCtx, action: OfferAction, rec: number, from: number, jewels: number, propagate = true): boolean {
  const g = d.s.save.game, t = g.tribes;
  if (!valid(rec, from) || !isKnown(t, rec, from)) return false;
  if (action === 'offerTradeTreaty' && rec === AXOCOPAN) return false;
  const to = OFFERS[action].to;
  let ok = false;
  if (propagate) {
    if (rec !== g.playerTribe) {
      const ai = g.empireAI[rec];
      if (ai && action === 'requestPeace') ok = aiAccepts(ai, from, jewels, 'peace', g.realm, rec, d.ctx.tribeDescr);
      else if (ai && action === 'offerAlliance') ok = aiAccepts(ai, from, jewels, 'alliance', g.realm, rec, d.ctx.tribeDescr);
    }
    if (!ok) return false;
    if (jewels) t[rec].jewel = (t[rec].jewel + jewels) >>> 0; // Tribe_AddJewels
    if (to !== null) setRel(d, rec, from, to);
    offer(d, action, from, rec, jewels, false);
    return true;
  }
  if (to !== null) { setRel(d, rec, from, to); d.dirty(); }
  if (jewels) t[rec].jewel = Math.max(0, t[rec].jewel - jewels) >>> 0; // Tribe_SubJewels («Not enough» — Fatal; окно не даёт больше казны)
  return true;
}

/** Знакомство (Tribe_Init 0x815a6e0, рекурсивно): relation = 3 у обоих. */
export function meet(t: Tribe[], a: number, b: number): void {
  if (t[a].relation[b] === REL.unknown) t[a].relation[b] = REL.neutral;
  if (t[b].relation[a] === REL.unknown) t[b].relation[a] = REL.neutral;
}
