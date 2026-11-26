// Состояния каталога этапа 14, кусок Б (панели Realm): правки именованных полей стартового состояния. Смотреть в видах
// realm-* лаборатории (src/app/panels/realm-lab.ts). Правил игры здесь нет: числа — свои (показ), не баланс.
import type { GameState } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const TRIBE = 0; // число: племя игрока Prophecy
/** Отношения (Tribe.relation, cTribe::RelationName 0x815a600): 0 неизвестно, 1 война, 2 границы закрыты, 3 нейтралитет, 4 договор, 5 союз. */
const WAR = 1, HOSTILE = 2, NEUTRAL = 3, FRIENDLY = 4, ALLIED = 5; // число: значения relation
const UNIT_DX = 30; // число: сдвиг отряда от города (своё, чтобы не перекрывать город)
const UNKA4 = 0x1c; // число: RealmUnit.unkA4 — 0x1c байт (types.ts)
const SLOTS = 17; // число: слотов скоростей .gamesettings (core/save/gamesettings.ts)
const DIP_IDS = [1, 2, 3, 4, 5]; // число: державы списка Diplomacy (TribeName_1…5)

/** Отношение в обе стороны (изменения отношений в оригинале — у обеих сторон, notes/realm-diplomacy.md 📖). */
function relate(s: GameState, a: number, b: number, r: number): void {
  s.save.game.tribes[a].relation[b] = r;
  s.save.game.tribes[b].relation[a] = r;
}

export const REALM_PANEL_STATES: readonly BuiltState[] = [
  {
    id: 'realm-storage-limits',
    title: 'Realm: разные лимиты складов',
    description: 'Province.storageLimit (+0x40f4c 📖, окно Storage Limit) провинции 25 = 0, 7, 250, 1000, 12345, 99999 ' +
      '(предел ящика 99999 — DAT_084c8fad 📖): число в ящике cVONumberWindow — разряды справа налево, без ведущих нулей.',
    build(s) { s.save.game.realm.provinces.items[PROV_25].storageLimit.splice(0, 6, 0, 7, 250, 1000, 12345, 99999); return s; }, // число: свои значения показа
  },
  {
    id: 'realm-relations',
    title: 'Realm: все державы известны, отношения 1…5',
    description: 'Tribe.relation игрока (племя 0) и держав 1…5 (+0x8 + 4i 📖) = война, границы закрыты, нейтралитет, договор, союз — ' +
      'в Diplomacy пять строк с разным статусом (Wary, Hostile, Neutral, Friendly, Allied).',
    build(s) { [WAR, HOSTILE, NEUTRAL, FRIENDLY, ALLIED].forEach((r, i) => relate(s, TRIBE, DIP_IDS[i], r)); return s; },
  },
  {
    id: 'realm-allied',
    title: 'Realm: союз с Axocopan',
    description: 'Tribe.relation 0 ↔ 1 = 5 (союз): в Diplomacy у выбранной Axocopan — Break Alliance и Declare War (FUN_0815f450 📖).',
    build(s) { relate(s, TRIBE, 1, ALLIED); return s; },
  },
  {
    id: 'realm-war',
    title: 'Realm: война с Axocopan и Huatepec',
    description: 'Tribe.relation 0 ↔ 1 = 1 (война), 0 ↔ 3 = 1: две строки «Wary», у выбранной — только Request Peace (FUN_0815f450 📖).',
    build(s) { relate(s, TRIBE, 1, WAR); relate(s, TRIBE, 3, WAR); return s; }, // число: держава 3 — Huatepec (TribeName_3)
  },
  {
    id: 'realm-no-contact',
    title: 'Realm: ни одной известной державы',
    description: 'Tribe.relation игрока ко всем державам 1…5 = 0 (Tribe_IsKnown 📖): в Diplomacy текст diplomacy_no_tribes «You have no contact with other tribes».',
    build(s) { for (const id of DIP_IDS) relate(s, TRIBE, id, 0); return s; },
  },
  {
    id: 'realm-caravan',
    title: 'Realm: свой отряд (караван) у Halls of Freedom',
    description: 'В realm.realmUnits добавлен отряд игрока (cRealmUnit 📖; поля — как у отряда сохранения эталона oracle/s3-built ✅, ' +
      'племя fields[4] = 0, точка fields[10..11] — у города провинции 25, subject fields[0] = 25 + 1 (+0x24, номер + 1 ✅ кадр торговли), людей нет): ' +
      'два левых клика по нему — Transportation Panel (режим Tharm0 — без лам).',
    build(s) {
      const r = s.save.game.realm, p = r.provinces.items[PROV_25], c = r.crosses.items[p.town]?.fields ?? [0, 0];
      const fields = [PROV_25 + 1, 0, 0, 0, TRIBE, 1, 4, 0, 78, 0, c[0] + UNIT_DX, c[1], 1, 0]; // число: поля отряда oracle/s3-built (UNIT_FIELDS ❓), сдвиг от города
      r.realmUnits.items.push({
        cmds: { step: 3, items: [] }, currentCmd: 0, unkA4: new Array<number>(UNKA4).fill(0), unkC4: 0, province: 0, // число: шаг коллекции как у эталона
        men: { groups: [], singles: [] }, id: 0, fields, unk28: [0, 0, 0, 0, 0, 0], unk2e: [0, 0, 0, 0, 0, 0], tail: [0, 0, 0, 0, 0],
      });
      return s;
    },
  },
  {
    id: 'realm-settings',
    title: 'Realm: свои настройки игрока',
    description: 'GameState.settings (.gamesettings, Д-20 ✅ поля — набор settings-s3-built; в .tsg не пишется — кроме scroll = settings51 +0x51): Trap Mouse 1, scroll 150, ' +
      'громкость 200, ambient 300, CD Tracks выкл., скорости сообщений 0/1/−1 по кругу — ползунки и кружки окна Settings.',
    build(s) {
      const slots = Array.from({ length: SLOTS }, (_, i) => [0, 1, 0xffffffff][i % 3]); // число: скорости 0 / 1 / −1 (u32) по кругу
      const st = { mouse: 1, value51: 150, volume: 200, ambient: 300, slots, unkLast: 0 }; // число: свои значения показа
      s.settings = st;
      s.save.game.settings51 = st.value51;
      return s;
    },
  },
];
