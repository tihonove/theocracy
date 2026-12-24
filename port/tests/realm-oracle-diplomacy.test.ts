// Сверка дипломатии с эталоном (этап 10, критерий 3; stages/10-realm/out/scenarios.md «Дипломатия»): сохранение «до»
// (Load эталона) → казна игрока = J (в эталоне — консоль `jewel`, подмостки) → команда порта, как кнопка окна Diplomacy →
// relation, modification и казна обоих — против after.tsg эталона (всех 8 держав); ключ ответа cDipTextBox — против ключа,
// прочитанного с кадра эталона answer.png (scenarios.md, таблица Д1–Д6).
import { bldDiffs, showBld } from './lib/bld-fields.ts';
import { describe, expect, it } from 'vitest';
import { stepInPlace, type Command, type GameEvent, type SaveData } from '../src/core/index.ts';
import { offerAnswerKey } from '../src/app/realm-world.ts';
import { answerKey } from '../src/view/panels/realm/diplomacy.ts';
import { realmMods, selap, world } from './lib/realm.ts';
import { diff, records, scenSave, scenState, show } from './lib/realm-oracle.ts';

interface DipRec { before: string; jewelsSet: number | null; day: number }
const D = records<DipRec>('diplomacy');
const AXOCOPAN = 1; // число: держава Axocopan (P = 7 провинций в B0)

const CASES: [string, string, string][] = [ // id, действие, ключ ответа с кадра эталона (answer.png)
  ['d1-war', 'declareWar', 'diplomacy_declarewar_answer_neutral_1'],
  ['d2-peace-839', 'requestPeace', 'diplomacy_requestpeace_reject_1'],
  ['d3-peace-840', 'requestPeace', 'diplomacy_requestpeace_accept_1'],
  ['d4-ally-4549', 'offerAlliance', 'diplomacy_offeralliance_reject_1'],
  ['d5-ally-4550', 'offerAlliance', 'diplomacy_offeralliance_accept_1'],
  ['d6-break', 'breakAlliance', 'diplomacy_breakalliance_answer_1'],
];
const tribesView = (s: SaveData) => s.game.tribes.slice(0, 8).map(t => ({ jewel: t.jewel, relation: t.relation, modification: t.modification })); // число: 8 держав (cTribe ×8)

describe('Д1–Д6: Diplomacy против Axocopan (P = 7) — отношения, даты, казна обоих, ответ', () => {
  it.each(CASES)('%s: %s → %s', (id, action, key) => {
    const s = scenState(id), rec = D[id];
    if (rec.jewelsSet !== null) s.save.game.tribes[0].jewel = rec.jewelsSet;
    const before = s.save.game.tribes[0].relation[AXOCOPAN];
    const offer = action === 'requestPeace' || action === 'offerAlliance';
    const cmd = (offer
      ? { type: 'diplomacyOffer', tribe: 0, other: AXOCOPAN, action, jewels: rec.jewelsSet ?? 0 }
      : { type: 'diplomacy', tribe: 0, other: AXOCOPAN, action }) as Command;
    const ev: GameEvent[] = stepInPlace(s, { dtUs: 0, commands: [cmd] }, realmMods(), selap(), world());
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
    const res = ev.find(e => e.type === 'diplomacyResult') as { accepted: boolean } | undefined;
    expect(res).toBeDefined();
    const got = offer ? offerAnswerKey(action, res!.accepted, AXOCOPAN) : answerKey(action as 'declareWar', before, AXOCOPAN);
    expect(got).toBe(key);
    expect(show(diff(tribesView(s.save), tribesView(scenSave(id, 'after.tsg'))))).toBe('');
    expect(showBld(bldDiffs(s.save, scenSave(id, 'after.tsg')))).toBe(''); /* все поля построек — этап 95 */
    expect(s.save.game.realm.day).toBe(rec.day);
  });
});
