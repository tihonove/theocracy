// Связка Realm (этап 10) с приложением:
//   1) шов World.tribeDescr — числа data/descr/tribe/tribe%d.dsc из загруженных файлов игры (Resources, вид «text» —
//      RSA4096 расшифрован; разбор — загрузчик этапа 2, parseDscTribeText); не загружены — null (ответ ИИ — отказ);
//   2) событие исполнителя `diplomacyResult` (модуль realm) → окно ответа cDipTextBox в Diplomacy: ключ
//      diplomacy_<действие>_accept_<держава> / _reject_ (english.sdb; в cVODiplomacy::Notify 0x815d870, сообщение 0x17 —
//      таблицы DAT_08642c80/DAT_08642d20 … по номеру державы) 📖. Ответы без согласия ставит окно само (answerKey этапа 14).

import { parseDscTribeText } from '@loaders/formats/dsc.ts';
import type { GameEvent, TribeDescr } from '../core/index.ts';
import type { Resources } from '../view/index.ts';
import type { RealmPanelsState } from './panels/realm.ts';

const TRIBE_DSC = (t: number) => `data/descr/tribe/tribe${t}.dsc`;
const DSC_TRIBES = 8; // число: файлы tribe0…tribe7.dsc (cEmpireAI::cEmpireAI 0x805062b — sprintf «tribe%d.dsc»)
export const TRIBE_DSC_FILES: readonly string[] = Array.from({ length: DSC_TRIBES }, (_, t) => TRIBE_DSC(t));

/** World.tribeDescr по загруженным файлам. */
export function tribeDescrFrom(res: Resources): (t: number) => TribeDescr | null {
  const cache = new Map<number, TribeDescr | null>();
  return t => {
    if (cache.has(t)) return cache.get(t)!;
    const p = TRIBE_DSC(t);
    if (!res.has(p)) return null;
    let v: TribeDescr | null = null;
    try { v = Object.values(parseDscTribeText(res.text(p)).values); } catch { v = null; }
    cache.set(t, v);
    return v;
  };
}

/** Ключ текста ответа на предложение (кнопки JewelBox: Request Peace, Open Borders, Offer Trade Treaty, Offer Alliance,
 *  Request Aid) — english.sdb diplomacy_<действие>_accept|reject_<держава>. */
export function offerAnswerKey(action: string, accepted: boolean, other: number): string | null {
  const k: Readonly<Record<string, string>> = {
    requestPeace: 'requestpeace', openBorders: 'openborders', offerTradeTreaty: 'offertradetreaty', offerAlliance: 'offeralliance', requestAid: 'requestaid',
  };
  return k[action] ? `diplomacy_${k[action]}_${accepted ? 'accept' : 'reject'}_${other}` : null;
}

/** События такта → окно ответа Diplomacy (если окно открыто и это ответ на предложение игрока). */
export function realmPanelsOnEvents(r: RealmPanelsState | undefined, ev: readonly GameEvent[], tribe: number): RealmPanelsState | undefined {
  if (!r?.diplomacy) return r;
  for (const e of ev) {
    if (e.type !== 'diplomacyResult' || e.tribe !== tribe) continue;
    const key = offerAnswerKey(e.action, e.accepted, e.other);
    if (key) r = { ...r, diplomacy: { ...r.diplomacy!, answer: key } };
  }
  return r;
}
