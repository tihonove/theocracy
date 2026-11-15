// Связка Realm (этап 10) с приложением:
//   1) шов World.tribeDescr — числа data/descr/tribe/tribe%d.dsc из загруженных файлов игры (Resources, вид «text» —
//      RSA4096 расшифрован; разбор — загрузчик этапа 2, parseDscTribeText); не загружены — null (ответ ИИ — отказ);
//   2) событие исполнителя `diplomacyResult` (модуль realm) → окно ответа cDipTextBox в Diplomacy: ключ
//      diplomacy_<действие>_accept_<держава> / _reject_ (english.sdb; в cVODiplomacy::Notify 0x815d870, сообщение 0x17 —
//      таблицы DAT_08642c80/DAT_08642d20 … по номеру державы) 📖. Ответы без согласия ставит окно само (answerKey этапа 14).

import { parseDscFormsText, parseDscTribeText } from '@loaders/formats/dsc.ts';
import type { GameEvent, TribeDescr } from '../core/index.ts';
import type { Resources } from '../view/index.ts';
import type { RealmPanelsState } from './panels/realm.ts';

const TRIBE_DSC = (t: number) => `data/descr/tribe/tribe${t}.dsc`;
const DSC_TRIBES = 8; // число: файлы tribe0…tribe7.dsc (cEmpireAI::cEmpireAI 0x805062b — sprintf «tribe%d.dsc»)
const TRIBE_FORMS = (t: number) => `data/descr/forms/tribe${t}.dsc`;
/** Файлы племён для загрузки заранее: tribe/tribe%d.dsc (этап 10) и forms/tribe%d.dsc — строй боевого ИИ (этап 17). */
export const TRIBE_DSC_FILES: readonly string[] = [
  ...Array.from({ length: DSC_TRIBES }, (_, t) => TRIBE_DSC(t)), ...Array.from({ length: DSC_TRIBES }, (_, t) => TRIBE_FORMS(t)),
];

const FORMS = 13, SIDE = 11; // число: формаций 0…12, 11×11 символов (cBattleFormations 0x8054bb0)
/** forms/tribe%d.dsc → 13 строк по 121 символу: символ k строки r формации id → [id][k·11 + r] (cBattleFormations 0x8054bb0:
 *  this[id·121 + k·11 + r]); формации, которых нет в файле, — 'O' (так их оставляет конструктор cBattleAI 0x805ed40). */
export function formsFromDsc(data: Uint8Array): string[] { return formsFrom(parseDscFormsText(data).formations); }
/** То же по разобранным формациям (загрузчик этапа 2: parseDsc → formations). */
export function formsFrom(formations: readonly { id: number; grid: readonly string[] }[]): string[] {
  const out = Array.from({ length: FORMS }, () => new Array<string>(SIDE * SIDE).fill('O'));
  for (const f of formations) {
    if (f.id < 0 || f.id >= FORMS) continue;
    f.grid.forEach((row, r) => { for (let k = 0; k < SIDE; k++) out[f.id][k * SIDE + r] = row[k] ?? 'O'; });
  }
  return out.map(a => a.join(''));
}

/** World.tribeForms по загруженным файлам (нет файла — null). */
export function tribeFormsFrom(res: Resources): (t: number) => readonly string[] | null {
  const cache = new Map<number, readonly string[] | null>();
  return t => {
    if (cache.has(t)) return cache.get(t)!;
    const p = TRIBE_FORMS(t);
    let v: readonly string[] | null = null;
    if (res.has(p)) try { v = formsFromDsc(res.text(p)); } catch { v = null; }
    cache.set(t, v);
    return v;
  };
}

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
