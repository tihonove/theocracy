// Этап 10, К2: связка Realm с приложением — tribe%d.dsc из файлов игры (шов World.tribeDescr) и ответ другой стороны в
// Diplomacy: событие исполнителя diplomacyResult → окно cDipTextBox (ключ english.sdb diplomacy_<действие>_accept|reject_<N>).
import { describe, expect, it } from 'vitest';
import { offerAnswerKey, realmPanelsOnEvents, TRIBE_DSC_FILES, tribeDescrFrom } from '../src/app/realm-world.ts';
import { realmPanelsIdle } from '../src/app/panels/realm.ts';
import { Resources } from '../src/view/index.ts';
import { DSC_PEACE } from '../src/realm/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';

describe('tribe%d.dsc из файлов игры', () => {
  it('загружены — числа; нет — null', async () => {
    const res = new Resources(diskFiles());
    const f = tribeDescrFrom(res);
    expect(f(1)).toBeNull();
    await res.load(TRIBE_DSC_FILES);
    expect(f(1)![DSC_PEACE]).toBe(120);
    expect(f(1)).toBe(f(1)); // кэш
  });
});

describe('ответ в Diplomacy по событию', () => {
  it('ключи english.sdb; без окна — ничего; чужое племя — ничего', () => {
    expect(offerAnswerKey('requestPeace', true, 3)).toBe('diplomacy_requestpeace_accept_3');
    expect(offerAnswerKey('offerAlliance', false, 1)).toBe('diplomacy_offeralliance_reject_1');
    expect(offerAnswerKey('declareWar', true, 1)).toBeNull();
    const idle = realmPanelsIdle();
    const ev = [{ type: 'diplomacyResult' as const, tribe: 0, other: 2, action: 'requestPeace', accepted: false, before: 1 }];
    expect(realmPanelsOnEvents(idle, ev, 0)).toBe(idle);
    const open = { ...idle, diplomacy: { tribes: [1, 2], sel: 2, dialog: null } };
    expect(realmPanelsOnEvents(open, ev, 0)!.diplomacy!.answer).toBe('diplomacy_requestpeace_reject_2');
    expect(realmPanelsOnEvents(open, ev, 5)!.diplomacy!.answer).toBeUndefined();
    expect(realmPanelsOnEvents(undefined, ev, 0)).toBeUndefined();
  });
});
