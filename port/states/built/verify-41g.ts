// Состояния этапа 41, кусок Г (критерии 14, 15: туман в симуляции, засветка построек по кольцу, правая кнопка по стройке).
// Собраны кодом из состояний этапов 12 и 36 (MISSION_STATES m11-eve, FB36A_STATES fb36-site) правкой полей; модуль `states` —
// слой sim: знает только ядро. Сверка с эталоном — stages/41-verify-tails/out/part-g-fog.md.
import { BUILDING_TYPES, type GameState } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { MISSION_STATES } from './missions.ts';
import { FB36A_STATES } from './feedback-36a.ts';

const HOME = 25, WALL_PROV = 2; // число: провинции — своя на старте; М11 (стена)
const FOE = 3; // число: чужое племя (не союзник игрока в init.dat) — постройки «чужие»: обзора своего нет, светятся только кольцом
const TEOTITLAN = 5; // число: племя 5 (жрецы и воины 2 в init.dat)
const SYMBOL = 47; // число: cMI_Symbol_of_Power (тип предмета 0x2f)
const WALL_CENTER = { x: 0x27 * 3 + (~99 & 1), y: 99 * 3 }; // число: центр клетки людей тайла стены (0x27, 99) — (117, 297)
/** Постройки 25 рядом со стройкой лесопилки (40, 80), разной формы: храм Bossbld 477 и ещё две ближайшие. */
const FOREIGN = 3; // число: сколько построек сделать чужими

const built = (list: readonly BuiltState[], id: string): BuiltState => list.find(b => b.id === id)!;

export const VERIFY41G_STATES: readonly BuiltState[] = [
  {
    id: 'g41-site-foreign',
    title: 'Туман: чужие постройки у стройки лесопилки (кольцо засветки)',
    description: 'Как fb36-site (лесопилка в (40, 80)), и три ближайшие к ней готовые постройки 25 разной формы — племени 3 (правка ' +
      'Building.tribe). Своего обзора (FUN_081b0880) у них нет: светлыми они рисуются, только если хоть одна клетка следа видна, и ' +
      'тогда светят кольцо вокруг следа (FUN_081b6310) — счёт ядра core/fog.ts, тот же у вида и миссии М3 ✅ память эталона (28 — ' +
      'постройки Teotitlan, g-m3). Правый щелчок рабом по чужой постройке — тоже «в здание» (0x1a не смотрит племя 📖). Смотреть: ' +
      'view=play&cmd=enterProvince:province=25.',
    build(s: GameState, env?: BuildEnv) {
      const r = built(FB36A_STATES, 'fb36-site').build(s, env);
      const p = r.save.game.realm.provinces.items[HOME];
      const site = p.buildings.find(b => b.underConstruction && b.type === BUILDING_TYPES.indexOf('Hut'))!;
      const near = p.buildings.filter(b => b !== site && !b.underConstruction)
        .sort((a, b) => Math.hypot(a.x - site.x, a.y - site.y) - Math.hypot(b.x - site.x, b.y - site.y));
      const shapes = new Set<string>();
      for (const b of near) {
        if (shapes.size >= FOREIGN) break;
        const k = `${b.w}x${b.h}`;
        if (shapes.has(k)) continue;
        shapes.add(k); b.tribe = FOE;
      }
      return r;
    },
  },
  {
    id: 'g41-m11-foreign-key',
    title: 'М11: Symbol of Power у чужого у стены, людей игрока в тайле нет',
    description: 'Как m11-eve (М11 срок — завтра, в 2 — 10 мечников игрока), и воин Teotitlan провинции 2 — с cMI_Symbol_of_Power ' +
      'в центре клетки людей тайла стены (0x27, 99) = (117, 297) (правка Man.items, x, y; место при входе не меняется). Сутки → ' +
      'брифинг → вход в 2: стена стоит — Check 0x821e130 требует людей игрока в тайле (u32 [6] клетки — счётчик людей племени, ' +
      '✅ память эталона), до этапа 41 порт сносил её. Подвести своего в тайл — стена рушится.',
    build(s: GameState, env?: BuildEnv) {
      const r = built(MISSION_STATES, 'm11-eve').build(s, env);
      const p = r.save.game.realm.provinces.items[WALL_PROV];
      const l = p.men[TEOTITLAN];
      const m = l.singles[0] ?? l.groups[0]?.leader;
      if (!m) throw new Error('g41-m11-foreign-key: в 2 нет людей племени 5');
      m.items = [{ type: SYMBOL, flag: 0, handle: 0 }];
      m.x = WALL_CENTER.x; m.y = WALL_CENTER.y; m.building = 0;
      return r;
    },
  },
];
