// Швы симуляции: интерфейсы модулей аспектов, их заглушки и набор модулей («какие настоящие, какие заглушки»).
// Модули общаются только через типы ядра: GameState, Command, GameEvent, Params, RngState. Друг друга не знают.
// Когда и в каком порядке такт зовёт модули — step.ts (порядок оригинала, time.md §3). Описание — stages/5-core/out/seams.md.

import type { Command, GameEvent } from './command.ts';
import type { Params } from './params/index.ts';
import type { RngState } from './random.ts';
import type { GameState } from './state.ts';
import type { Building, EmpireAI, MagicItem, Man } from './save/index.ts';
import type { ProvinceTerrain } from './placemen.ts';
import type { RuinMen } from './ruin.ts';
import { stoppedClock, manualClock, type Clock } from './clock.ts';
import type { GameEnd } from './gameend.ts';
import type { WalkAnim } from './walk.ts';

/** Отступления от правил оригинала — явный вход такта (stepInPlace, createRunner), не состояние: в GameState и .tsg их нет.
 *  Нет — всё как у оригинала (классика, лаборатория, тесты, сверки с эталоном). Задаёт приложение (app/web-mode.ts ViewMode.rules). */
export interface SimRules {
  /** Этап 107, вариант А (слово человека 2026-12-28): союзник, который уже отдаёт провинции (союзу ≥ ALLIED_JOIN_YEARS), игроку
   *  войну не объявляет — в EmpireAI_CalculateDiplomacy 0x8052ae0 игрок ему не цель (ai/empire.ts diplomacy). */
  readonly cedingAllyKeepsPeace?: boolean;
}

/** Что такт даёт модулю на вызов. */
export interface SimContext {
  readonly params: Params;
  /** RandomServer (state.rng.main) — единственный ГСЧ правил игры. */
  readonly rng: RngState;
  /** Отступления от оригинала (веб-режим, этап 107); нет — правила оригинала. */
  readonly rules?: SimRules;
  /** Событие для вида/звука/журнала. */
  emit(e: GameEvent): void;
  /** Исполнить команду тем же путём, что команду игрока (ИИ, миссии, скрипты). */
  dispatch(c: Command): void;
  /** Статические данные карты провинции (клетки и флаги, placemen.ts); нет — правила, которым нужна карта, пропускаются. */
  readonly terrain?: (province: number) => ProvinceTerrain | null;
  /** Шаг к цели настоящим поиском пути (шов модуля боя CombatModule.stepToward, этап 8) — для модулей, которые водят
   *  людей сами (экономика: носильщики, походы работников). Нет — свой жадный шаг. */
  readonly stepToward?: (s: GameState, province: number, man: Man, goal: StepGoal, arrive?: StepArrive) => number | null;
  /** Маска следа постройки (+0x5c, w·h; FUN_081b2c30) — шов модуля экономики EconomyModule.buildingMask (таблица следов у
   *  неё), этап 51: живой туман (core/fog.ts fogSync). Нет — по флагам карты (maskFromFlags ❓). */
  readonly buildingMask?: (b: Building) => readonly number[];
  /** Человек исполняет приказ модуля боя (идёт по приказу игрока, ещё не встал в простой) — другие модули его не водят
   *  (шов CombatModule.ordered, этап 8). Нет — никто не занят. */
  readonly manOrdered?: (man: Man) => boolean;
  /** Длина анимации (endFrame +0x121, FUN_0809bef0: строк .idx касты по shape +0xb1 и doing) — шов модуля боя
   *  CombatModule.animLength (таблица анимаций у него), этап 50: ворота логики cMan::Process у людей экономики. Нет — 1
   *  (анимация кончается каждый кадр, логика идёт каждый кадр). */
  readonly animLength?: (man: Man, doing: number) => number;
  /** На человека провинции есть ссылки живых в памяти (manRefs ≠ 0; шов CombatModule.referenced, этап 20). Нет — ссылок нет. */
  readonly manReferenced?: (s: GameState, province: number, man: number) => boolean;
  /** Сколько ссылок cManREF на человека провинции держат узлы ИИ (cAIMan боевого ИИ, +0xc; шов AiModule.refCount, этап 26).
   *  Нет — ИИ ссылок не держит. Модуль боя прибавляет их к своим (счётчик manRefs). */
  readonly aiRefs?: (s: GameState, province: number, man: number) => number;
  /** Описание племени data/descr/tribe/tribe%d.dsc (27 чисел по порядку TRIBE_FIELDS загрузчика этапа 2: цены мира/союза,
   *  армия, рост…); нет файла — null (правила, которым оно нужно, отвечают «нет»). Этап 10. */
  readonly tribeDescr?: (tribe: number) => TribeDescr | null;
  /** Заклинания для автомата жреца (шов модуля магии MagicModule.caster, этап 9): бой создаёт, шагает и удаляет объекты
   *  cSpell через него. Нет — жрецы не колдуют. */
  readonly spells?: SpellCaster;
  /** Люди провинции для заклинаний (шов модуля боя CombatModule.spellBody, этап 9). Нет — заклинаниям не с кем работать. */
  readonly spellBody?: (s: GameState, province: number) => SpellBody | null;
  /** Действия и геометрия боя для тактического ИИ (шов модуля боя CombatModule.battleOps, этап 17). Нет — ИИ боя нет. */
  readonly battleOps?: (s: GameState, province: number) => BattleOps | null;
  /** FUN_080a8b60(m, 1): приказ «выйти из здания» (userCmd 5) в памяти человека — и без карты (закрытая провинция, Realm):
   *  живёт до кадра провинции (исполнит Man_ProcessUserCommand) или до выхода из неё (ChangeToEmuMode стирает); в .tsg не
   *  пишется. Шов модуля боя CombatModule.leaveOrder, этап 47. */
  readonly leaveOrder?: (m: Man) => void;
  /** Шаблоны строя племени data/descr/forms/tribe%d.dsc: 13 строк по 121 символу (символ k строки r формации f —
   *  [f][k·11 + r], как в памяти cBattleFormations 0x8054bb0); нет файла — null. Этап 17. */
  readonly tribeForms?: (tribe: number) => readonly string[] | null;
  /** Шаг 14 кадра провинции — боевой ИИ (AiModule.provinceFrame; cProvince::Do: после миссий, до капитуляции). Зовёт модуль
   *  боя внутри своего кадра, когда в провинции враги (hostilesPresent). Нет — ничего. Этап 17. */
  readonly provinceAi?: (s: GameState, province: number) => void;
  /** Открытое содержимое текстового файла игры (RSA4096 расшифрован; data/mission/mancfg/misiNNN.man — расстановка людей
   *  миссий, этап 12); не загружен — null (правило пропускается). */
  readonly gameText?: (path: string) => Uint8Array | null;
  /** Вход в провинцию: подготовка карты (cProvince::vslot1 между AISpawnArmy +0x1a4 и AIPlaceWorkers — анимации карты,
   *  птицы, места выхода построек; CombatModule.mapPrep, EconomyModule.placeBuildings). Ядро даёт её модулю ИИ на время
   *  AiModule.provinceEnter (зовёт между SpawnArmy и PlaceWorkers); не позвал — ядро зовёт после. Этап 26. */
  readonly mapPrep?: () => void;
  /** cBuilding::vslot7 AddMan (шов экономики EconomyModule.addMan): есть место (menInside < room) — человек в списке людей
   *  постройки, true; нет — false. Для cProvince::EnterBuilding vslot35 вне реального режима (выход из провинции,
   *  ChangeToEmuMode — модуль боя; этап 39). Нет — места не считаются. */
  readonly addMan?: (s: GameState, province: number, b: Building, m: Man) => boolean;
  /** cBuilding::GetLeavingPos FUN_081b4360 (шов экономики EconomyModule.leavingPos): место выхода человека `m` из постройки `b`
   *  открытой провинции — по порядку мест выхода типа, предпочтение — клетка до входа; выбранное уходит в конец порядка.
   *  null — места нет (остаётся внутри). `push` — FUN_0809c070 «отойти»: человеку на первом по порядку занятом месте (клетка,
   *  направление места | 1), во время перебора. Для cProvince::LeaveBuilding vslot36 в реальном режиме (модуль боя; этап 50).
   *  Нет — модуль боя ищет место сам (первое свободное у клетки человека). */
  readonly leavingPos?: (s: GameState, province: number, b: Building, m: Man, push?: (at: ManCell, dir: number) => void) => ManCell | null;
  /** cMan_Lama::vslot52 0x8240240, часть «лама в постройке» (шов экономики EconomyModule.lamaUnload, этап 48): груз ламы `m`
   *  в постройку `b` (склад, потребитель/производитель ресурса, стройка — дерево и камень). Зовёт модуль боя из кадра
   *  человека (cMan::Process, до Man_ProcessUserCommand). Нет — груз остаётся на ламе. */
  readonly lamaUnload?: (m: Man, b: Building) => void;
  /** Man_GoToWork 0x80a02b0 работнику — часть экономики (шов EconomyModule.workerToWork, этап 73): поход экономики (цель
   *  +0x174 «в здание» к цели команды раба или к месту работы) снят, человек в простое; следующий кадр логики (cWorker::vslot52)
   *  выберет цель заново. Зовёт модуль боя в начале боя (FUN_081d7e40 → FUN_081c78c0 всем людям провинции). Нет — поход идёт. */
  readonly workerToWork?: (s: GameState, province: number, m: Man) => void;
  /** Постройки (FUN_0813c1b0) и люди экономики (cWorker — часть cMan::Process, шаг 9) открытой провинции — шов
   *  EconomyModule.menFrame, этап 73; у оригинала оба после FUN_081d7e40 (cProvince::Do FUN_081da420). Задан — модуль боя зовёт его после шага 4 (флаг hostilesPresent и начало боя этого
   *  кадра уже посчитаны), а economy.provinceFrame их не ведёт. Нет — они идут в economy.provinceFrame. */
  readonly economyMen?: (s: GameState, province: number) => void;
}

/** Клетка людей. */
export interface ManCell { x: number; y: number }

/** Матрица людей расстановки при входе (core/placemen.ts) для чужих модулей: свободна ли клетка (нет человека и тип годен),
 *  в ромбе ли она, поиск свободной FUN_08151160(клетка, 1, 1, 1) — сама клетка не в счёт. */
export interface EnterCells {
  inMen(x: number, y: number): boolean;
  free(x: number, y: number): boolean;
  search(x: number, y: number): ManCell | null;
}

/** Что даёт модуль боя тактическому ИИ (cBattleAI, этап 17; stages/17-ai-tactics/out/notes-battleai.md §13). Всё — над
 *  людьми открытой провинции; приказы исполняет автомат человека (модуль боя). */
export interface BattleOps {
  /** FUN_08151160: свободные клетки людей волной от `at` (не больше `need`, в порядке нахождения). */
  freePlaces(at: ManCell, need: number, mode: number, viaBld: boolean): ManCell[];
  /** FUN_08150e50: все свободные клетки в радиусе `radius` (≤ 45). */
  placesWithin(at: ManCell, radius: number, mode: number, viaBld: boolean): ManCell[];
  /** Поставить на карту в клетку (x, y := клетка, подклетка, voidPosReason 3; Man_PlaceOnMap). null — без места. */
  placeAt(m: Man, at: ManCell | null): void;
  /** vslot 0x10 «боец». */
  isFighter(m: Man): boolean;
  /** vtable +0xe4 (повысить) / +0xe0 (понизить): каста, 42 — нельзя. */
  promoteCaste(m: Man): number;
  demoteCaste(m: Man): number;
  /** FUN_08099190 CanLead. */
  canLead(leader: Man, caste: number): boolean;
  /** Man_CloneAsCaste 0x81bed40 (DemoteMan/PromoteMan): возврат — новый человек (с номером прежнего). */
  cloneAsCaste(m: Man, caste: number): Man;
  /** Province_ChangeOwner 0x81d6570, люди открытой провинции (после владельца и зданий): люди племени `to` — Man_CmdStop(1),
   *  люди прочих племён 0…7 → `to` (Province_TransferTribe 0x81d6340 с флагом `chain` — понижение «до упора»). Зовёт Realm,
   *  когда владельца меняет команда (Finish миссии, ИИ), а игрок внутри (этап 35). Нет — Realm переводит людей сам. */
  changeOwnerMen?(to: number, chain: boolean): void;
  /** Человек постройки, которую разрушают (cBuilding::vslot59, core/ruin.ts), в открытой провинции: внутри — Man_Die, снятый с
   *  работы — Man_GoToWork(0) и, если сидит в другой постройке, приказ «выйти» (этап 93). Нет — ядро делает это без карты. */
  ruinMen?: RuinMen;
  /** Province_TransferTribe 0x81d6340 в открытой провинции: люди племени `from` → `to` (vslot 0xbc, выход из здания, с `chain` —
   *  понижение «до упора» Man_CloneAsCaste), здания `from` → `to`. Зовёт Realm из автобоя (Emulate/Escape — флаг 1, игрок внутри;
   *  ✅ этап 51 e-win / e-lose). Нет — Realm переносит список сам без понижения. */
  transferTribeMen?(from: number, to: number, chain: boolean): void;
  /** cMan::ChangeToEmuMode 0x80965a0 человеку открытой провинции, уходящему в отряд (FUN_081e9d90, этап 108): снят с матрицы людей,
   *  выносливость полная, приказ доигран; `leader` — командир подчинённого. Нет — Realm даёт только полную выносливость. */
  toEmuMode?(m: Man, leader: Man | null): void;
  /** +0x40aad := 1 открытой провинции — цикл кадров прервётся после следующего cProvince::Do (Province_EmulatedBattle /
   *  Province_EmulatedEscape в конце, этап 51 ✅ e-lose). Нет — провинция живёт до конца боя (50 кадров без врагов). */
  endFlag?(): void;
  /** Man_AddInferior 0x80a7470 / RemoveFromTeam FUN_080a7870 / командир. */
  addInferior(leader: Man, m: Man): boolean;
  removeFromTeam(m: Man): void;
  leaderOf(m: Man): Man | null;
  /** Подчинённые командира по порядку списка (+0x10) / строевой ли он (vtable +0x98). */
  inferiors(leader: Man): readonly Man[];
  isFormationLeader(m: Man): boolean;
  /** FUN_080a7cf0: клетка (x, y) активной сетки строя командира (с обменом); человек в клетке (0 — пусто). */
  setPlace(leader: Man, m: Man, x: number, y: number): void;
  placeMan(leader: Man, x: number, y: number): number;
  /** Man_Die + Man_Vaporize. */
  kill(m: Man): void;
  /** FUN_0809c070: стоящему в клетке `at` (Rest/Guard, status 0xd) — отойти в соседнюю свободную по направлениям dir, dir+2…
   *  (FUN_081b4360 при выходе из постройки; этап 50). Нет — никто не отходит. */
  pushAside?(at: ManCell, dir: number): void;
  /** cProvince::Appear vslot32 0x81d1a80 человеку, поставленному на карту в реальном режиме (выход из постройки экономикой —
   *  cProvince::LeaveBuilding vslot36): «в лесу» +0xe8 по клетке карты, в лесу hideTime 0 → 1 (живое состояние боя). Нет —
   *  признак остаётся прежним до первого шага. Этап 87 (Б). */
  appear?(m: Man): void;
  /** prov.vslot36 (выйти из здания сразу) / prov.vslot35 (войти сразу; false — не вошёл). */
  leaveBuilding(m: Man): void;
  enterBuilding(m: Man, b: Building): boolean;
  /** cBuilding::vslot11 — пускает ли здание человека (FUN_081b4140, ветка «свой не боец при врагах»). */
  buildingAccepts(b: Building, m: Man): boolean;
  // ---- кадр (cBattleAI::Process, этап 17)
  /** hostilesPresent провинции (шаг 4 кадра). */
  hostiles(): boolean;
  /** FUN_080a85d0: приказ «идти в клетку» (userCmd 1) с флагом команды и «рекурсией» (подчинённым — строй/место у цели). */
  moveTo(m: Man, at: ManCell, cmdFlag: boolean, recursion: boolean): void;
  /** FUN_080a8b60(m, 1): выйти из здания (userCmd 5). */
  leaveOrder(m: Man): void;
  /** Man_CmdToBuilding(m, b, 1) 0x80a89b0 (вход в чужое — захват). */
  toBuilding(m: Man, b: Building): void;
  /** GetFormPosOnMap FUN_080a79b0. */
  formPos(m: Man): ManCell;
  /** Байт [0] клетки карты (X, Y); вне карты — null. Проходимость DAT_084c9320. */
  mapByte(X: number, Y: number): number | null;
  passable(byte: number): boolean;
  /** Постройка в клетке карты (FUN_0813bde0) или null. */
  buildingAt(X: number, Y: number): Building | null;
  /** FUN_081520e0: путь TD по клеткам карты — направления от `from` к `to` по порядку; нет — null. */
  tdRoute(from: ManCell, to: ManCell): number[] | null;
  /** FUN_081522b0: путь TD по клеткам карты от `from` к следу постройки — направления по порядку; нет — null (этап 39). */
  bldRoute?(from: ManCell, b: Building): number[] | null;
  /** FUN_0814fd20: есть ли точный путь по клеткам людей (окно 96×96) от `from` к `to`; свободу клеток задаёт `free` —
   *  матрица людей вызывающего (расстановка при входе, этап 39). */
  menReach?(from: ManCell, to: ManCell, free: (x: number, y: number) => boolean): boolean;
  /** Человек в клетке людей (manByIndex[клетка]) или null. */
  manAt(x: number, y: number): Man | null;
  /** FUN_080a8120 (взять предмет cMitemObj) + prov.vslot 0xdc (убрать объект с карты). true — взят. */
  takeItemFrom(m: Man, obj: Man): boolean;
  // ---- метки TD (cRouteSearchTD, клетки карты; нападающий ИИ — CalculateGroups 0x8062f10, Init 0x805f200)
  /** FUN_081540c0: снять все метки. */
  clearMarks(): void;
  /** FUN_08152cf0: метка `v` в клетке карты `c` и кольцах 1…r−1 (присваивание). */
  mark(c: ManCell, r: number, v: number): void;
  /** FUN_08153050: волна от клетки карты до соседства с меткой 1 (метки 2 не раскрываются), затем назад до клетки без метки;
   *  нет — null. */
  waveToMark(start: ManCell): ManCell | null;
  // ---- жрецы ИИ (AI_PriestCastSpells 0x80584f0, этап 17)
  /** vtable +0x80 (vslot30) «колдует сейчас» (Man.isHighPriest — vslot33). */
  isCaster(m: Man): boolean;
  /** Текущий обзор (+0xb0). */
  vision(m: Man): number;
  /** FUN_08065890: осмотр (тип 4, немедленно) — все племена 0…10, флаги 0x50000, d < r, по порядку спирали. */
  lookAll(at: ManCell, r: number): Man[];
  /** Man_CanRetaliate 0x809d2b0(v, a): a жив, враг v и смотрит на него. */
  canRetaliate(v: Man, a: Man): boolean;
  /** prov.vslot44 0x81d3af0: на человеке заклинание его племени (SpellCaster.ownSpellOn). */
  ownSpellOn(m: Man): boolean;
  /** SelectSpell FUN_080a9060 (spellNo := кнопка; тип цели 1 → CastSelf), CastAt FUN_080a90d0, CastAtPoint FUN_080a9110
   *  (оглушённому — ничего). */
  selectSpell(m: Man, button: number): void;
  castAt(m: Man, target: Man): void;
  castAtPoint(m: Man, at: ManCell): void;
}

// ------------------------------------------------------------------ заклинания: жрец (бой) ↔ объект cSpell (магия), этап 9

/** Цель приказа «колдовать»: человек (Man.index, cMan +0x10f attackTarget) и/или клетка людей (+0x16c/+0x170 dest). */
export interface SpellAim { man: number; x: number; y: number }

/** Что даёт модуль магии автомату жреца (stages/9-magic/out/mechanics.md §2, §4). Объект заклинания — номер (≠ 0). */
export interface SpellCaster {
  /** vslot29 жреца (заклинание кнопки `button` 0…5 по классу касты) + проверка маны приказа (беззнаково `mana < цена`,
   *  сфера заклинания 5 — без проверки). `manaSphere`: сфера, чья мана сверяется ('spell' — приказ игрока FUN_080a9e60,
   *  'caster' — автоцель vslot13 и охрана: Tribe_GetMana(племя, сфера жреца)). null — каста не колдует / класса нет. */
  create(s: GameState, province: number, caster: Man, button: number, aim: SpellAim, manaSphere: 'spell' | 'caster', body: SpellBody):
    { id: number; enough: boolean } | null;
  /** vslot6 GetRange (байт берёт вызывающий). */
  range(s: GameState, province: number, id: number, body: SpellBody): number;
  /** prov.vslot37: объект встал в ufoList (с этого кадра его шагает шаг 11). */
  insert(s: GameState, province: number, id: number): void;
  /** Spell_Finish 0x8157ce0: списание маны, опыт жрецу, фаза 1. */
  finish(s: GameState, province: number, id: number, body: SpellBody): void;
  /** cSpell::Process 0x8158260 (шаг 11, ufoList): true — удалить узел (объект уже удалён). Нет объекта — true. */
  process(s: GameState, province: number, id: number, body: SpellBody): boolean;
  /** Деструктор (vslot0(3)): снять эффекты класса, статистика, удалить. Нет объекта — ничего. */
  destroy(s: GameState, province: number, id: number, body: SpellBody): void;
  /** FUN_080a6cc0(жрец, spell, 1): объект в ufoList — Cancel (vslot10), иначе удалить. */
  release(s: GameState, province: number, id: number, body: SpellBody): void;
  /** vslot32 (+0x88) жреца: тип цели заклинания кнопки `button` (1 — без цели, 2 враг, 3 свой, 4 точка; нет — 0). Этап 17. */
  aim(caster: Man, button: number): number;
  /** prov.vslot44 0x81d3af0: в ufoList есть заклинание, чьи люди (+0x388) включают `m`, а заклинатель (жив, не призрак) — его
   *  племени. Этап 17 (жрецы ИИ). */
  ownSpellOn(s: GameState, province: number, m: Man, body: SpellBody): boolean;
}

/** Люди для заклинаний — тело cMan в руках модуля боя. Номера — Man.index. Все «Man_*» — как в оригинале (проверки «жив»
 *  внутри). */
export interface SpellBody {
  /** manByIndex: человек провинции (и призрак, doing 10); нет — null. */
  man(idx: number): Man | null;
  /** Человек в клетке сетки людей; вне сетки — null. */
  at(x: number, y: number): Man | null;
  /** Кадр анимации, её длина и накопитель шага (+0x120, +0x121, +0x168) — для сдвига идущего FUN_080997e0. */
  anim(m: Man): WalkAnim;
  /** Текущий обзор (Man_UpdateVision, cMan +0x84 ❓ имя) — база дальности cSpell::GetRange = 3·обзор − 3. */
  vision(m: Man): number;
  /** Man_TakeSpellHit 0x8098180: урон `d` сферы `sphere` от заклинателя `caster` (Man.index; 0/призрак — без него). */
  spellHit(victim: Man, caster: number, sphere: number, d: number): void;
  /** Man_AddBonusHP/ST/ATT/DEF (stat 0…3). */
  addBonus(m: Man, stat: number, n: number): void;
  /** Man_AddMeleeRes / Man_AddMissileRes (+= min(n, 100 − res)), Man_SetMagicRes (присвоить; сфера 5 — всем). */
  addMeleeRes(m: Man, n: number): void;
  addMissileRes(m: Man, n: number): void;
  setMagicRes(m: Man, n: number, sphere: number): void;
  /** Man_Blind / Man_Stun (живому — стоп и таймер), Man_ClearStun, Man_AddHideTime (без проверки «жив»). */
  blind(m: Man, frames: number): void;
  stun(m: Man, frames: number): void;
  clearStun(m: Man): void;
  addHideTime(m: Man, n: number): void;
  /** Живые hideTime +0xe0 / revealTime +0xe4 (Man_IsVisibleToPlayer 0x8099a30 — миссия М3, Finish 0x82195c0). Нет — как при
   *  Appear (0, 0). Этап 41. */
  hide?(m: Man): { hideTime: number; revealTime: number };
  /** cProvince::CreateMan vslot55 0x81d79b0 (реальный режим): клетка вне сетки, занята или непроходима — null; иначе новый
   *  человек касты в клетке (cMan::cMan — 2 Rnd), на карте и в списке племени. */
  createMan(x: number, y: number, caste: number, tribe: number): Man | null;
  /** Хозяин ягуара cMan_Jaguar +0x20c (cManREF; FUN_08240000 — пишет cSpell_Nature6::vslot8 0x8271750: жрец, если жив и не
   *  призрак, иначе 0): по нему FollowMaster 0x823f5c0 ведёт ягуара и делает диким. Нет — ягуар без хозяина. Этап 41. */
  setMaster?(m: Man, master: Man | null): void;
  /** SetDoing 0x809bf60. */
  setDoing(m: Man, doing: number): void;
  /** Man_Die 0x8098980. */
  die(m: Man): void;
  /** FUN_080a8120 (+ FUN_080a81f0): предмет человеку — в конец (мест нет — false), надеть, если класс в маске касты и нет
   *  надетого того же класса (прибавки cMI vslot1). Нет — предмет кладут ненадетым (миссии без модуля боя). Этап 41. */
  giveItem?(m: Man, item: MagicItem): boolean;
  /** cMan +0x1ac currentSpell (0 — нет). */
  currentSpell(m: Man): number;
  /** FUN_080a6cc0(m, id, 0): если m держит `id` — отпустить (currentSpell := 0). */
  detach(m: Man, id: number): void;
  /** Приказ жрецу (SelectSpell + CastSelf/CastAt/CastAtPoint, userCmd 0xc/0xa/0xb; оглушённому — ничего). */
  order(m: Man, button: number, kind: 'self' | 'man' | 'point', aim: SpellAim): void;
  /** Man_AddHP 0x80988c0 (живому: hp += n, обрезка [0, maxHp], пересчёт); Man_SetPoison 0x8098c80 (живому). Этап 9 (Nature2/5, Soul1). */
  addHp(m: Man, n: number): void;
  setPoison(m: Man, n: number): void;
  /** Man_CloneAsCaste 0x81bed40 (живому): новый человек касты `caste` на месте, номер — прежний (обмен номеров), опыт —
   *  только бойцу, у ламы предметы падают; старый — Man_Die (выход из отряда). Возврат — новый (неживой — тот же). Nature4. */
  cloneAsCaste(m: Man, caste: number): Man;
  /** Man_SetTribe 0x8098b00: cProvince::vslot45 (без отряда: отряд распадается) + Man_GoToWork. Nature4, Soul6. */
  setTribe(m: Man, tribe: number): void;
  /** Man_Teleport 0x80a8b20: отложенная команда userCmd 4 в клетку (исполнит автомат человека: mode 9). Soul5. */
  teleport(m: Man, x: number, y: number): void;
  /** Осмотр вокруг клетки (сервер осмотра, тип 9 немедленно, FUN_0814aea0): живые и видимые (0x50000) с d < r, у кого
   *  (mask & tribeMask) ≠ 0 (по умолчанию все племена 0…10), у края сетки — только 1 < x < w−1, 1 < y < h−1; порядок спирали. */
  lookAll(x: number, y: number, r: number, mask?: number): Man[];
  /** Байт [0] клетки карты под клеткой людей (x/3, (y/6)·2 по таблице DAT_0865a420); вне карты (X < 0, X ≥ W, Y < 0, Y ≥ H) —
   *  null. Stars3 (шаг вихря: флаг постройки 0x40). Этап 9. */
  mapCell(x: number, y: number): number | null;
}

/** Числа tribe%d.dsc по порядку файла (@loaders/formats/dsc.ts TRIBE_FIELDS): [25] — мир за провинцию, [26] — союз. */
export type TribeDescr = readonly number[];

/** Цель шага: клетка людей или здание (хэндл Building.index). `order` — цель выдана в этом кадре приказом (Man_CmdToBuilding,
 *  FUN_080a85d0): прежний путь сброшен, запрос заново, даже если цель та же (этап 50). */
export type StepGoal = ({ x: number; y: number } | { building: number }) & { order?: true };
/** Шаг в след целевой постройки (TryStep FUN_0809c890, status 2): модуль, который водит человека, решает сам — коснуться
 *  (носильщик), войти (prov.vslot35) или отказ; true — вошёл (TryStep 1: шаг удался), false — нет (TryStep 0: WalkToTarget
 *  считает это упором — unk_164 + 1). Этап 50. */
export type StepArrive = () => boolean;
/** Ответ stepToward «стоять в этом кадре» (ждёт путь, поворачивается, упёрся). Направление 0…7 — шагнуть; −1 — дошёл
 *  (точка); null — шов не может (нет карты). */
export const STEP_WAIT = -2; // число: код ответа шва (не направление 0…7 и не −1)

/** Статические данные мира для такта (не состояние: из файлов игры). Даёт приложение (app/terrain.ts). */
export interface World {
  /** `framed` — край мира с рамкой (GameState.edgeFramed; нет — с рамкой). */
  terrain(province: number, framed?: boolean): ProvinceTerrain | null;
  /** tribe%d.dsc (SimContext.tribeDescr); нет — null. */
  tribeDescr?(tribe: number): TribeDescr | null;
  /** data/descr/forms/tribe%d.dsc (SimContext.tribeForms); нет — null. Этап 17. */
  tribeForms?(tribe: number): readonly string[] | null;
  /** Текстовый файл игры (SimContext.gameText); нет — null. Этап 12. */
  gameText?(path: string): Uint8Array | null;
}

/** Общее у модулей симуляции. Модуль меняет переданное состояние на месте (такт работает на копии — step()). */
export interface SimModule {
  /** Имя реализации: 'stub', 'original', … */
  readonly impl: string;
  /** Исполнить команду, если она его; вернуть true — исполнена. Ни один модуль не взял — событие unhandled. */
  command?(s: GameState, c: Command, ctx: SimContext): boolean;
}

/** Экономика провинций (этап 7): проход по провинциям после суток — FUN_081faba0: cProvince::Emulate
 *  (производство за игровые секунды), EatHealBirth (FUN_081db7e0), третий проход ❓. */
export interface EconomyModule extends SimModule {
  provincesPass(s: GameState, ctx: SimContext): void;
  /** Вход в провинцию (часть cProvince::vslot1 0x81c81d0 до realMode = 1): наместник, Emulate и EatHealBirth за сегодня —
   *  раньше маны ИИ и расстановки людей (FUN_081ca040). Нет — ничего. */
  provinceEnter?(s: GameState, province: number, ctx: SimContext): void;
  /** Кадр открытой провинции: здания (FUN_0813c1b0 — стадия шахты, носильщики) и походы работников; первым в cProvince::Do
   *  (здания — до людей FUN_08147c40). Нет — ничего. */
  provinceFrame?(s: GameState, province: number, ctx: SimContext): void;
  /** Маска следа постройки типа `type` (+0x5c, w·h) — SimContext.buildingMask. Нет — шва нет. Этап 51. */
  buildingMask?(type: number): readonly number[] | null;
  /** Выход из провинции (часть cProvince::vslot2 0x81c9110): снесённые постройки (+0xb9) выселяются и удаляются из списка
   *  (Building_EvictMen 0x81b8a00, FUN_0813bd40), затем наместник Governor_Run ✅ e7-demolish. Нет — ничего. */
  provinceLeave?(s: GameState, province: number, ctx: SimContext): void;
  /** Вход в провинцию: Place всех построек (vslot1 +0xb27, FUN_0813c120 → FUN_081b3850 → FUN_081b0410 — порядок мест выхода
   *  типа перемешивается, ГСЧ; SimContext.mapPrep, после анимаций и птиц). Нет — ничего. Этап 26. */
  placeBuildings?(s: GameState, province: number, ctx: SimContext): void;
  /** Расстановка при входе (FUN_081ca040, проходы работников, этап 39): вернуть работника `m` в постройку его работы `b` —
   *  FUN_081b78e0 (не раб) или Building_CanTakeWorker 0x81b7930 (раб: внутрь по квоте носильщиков, иначе носильщиком на путь
   *  FUN_081b7c40 — место на карте и команда раба). true — взят (внутри или носильщиком); false — ядро ставит его у постройки
   *  (FUN_081ce810). `cells` — матрица людей расстановки. Нет — работники остаются, где были (как до этапа 39). */
  takeWorker?(s: GameState, province: number, b: Building, m: Man, cells: EnterCells, ctx: SimContext): boolean;
  /** cBuilding::vslot7 (AddMan): есть место (menInside < room) — в список людей постройки, true. Нет — ядро не впускает. */
  addMan?(s: GameState, province: number, b: Building, m: Man, ctx: SimContext): boolean;
  /** cBuilding::GetLeavingPos FUN_081b4360 (места выхода типа постройки; см. SimContext.leavingPos). Нет — модуль боя ищет сам. */
  leavingPos?(s: GameState, province: number, b: Building, m: Man, ctx: SimContext, push?: (at: ManCell, dir: number) => void): ManCell | null;
  /** cMan_Lama::vslot52 — лама в постройке сдаёт груз (SimContext.lamaUnload). Нет — шва нет. Этап 48. */
  lamaUnload?(m: Man, b: Building, ctx: SimContext): void;
  /** Man_GoToWork работнику — снять поход экономики (SimContext.workerToWork). Нет — шва нет. Этап 73. */
  workerToWork?(s: GameState, province: number, m: Man, ctx: SimContext): void;
  /** Кадр построек и людей экономики (SimContext.economyMen). Нет — их ведёт provinceFrame. Этап 73. */
  menFrame?(s: GameState, province: number, ctx: SimContext): void;
  /** Состояние принято прогоном (createRunner — загрузка, новая партия): поля, которые конструкторы-из-потока оригинала
   *  берут из selap.txt, а не из файла (вместимость складов +0xae — Store1_InitCommon 0x82dc480 ✅ B2). Нет — ничего. */
  loaded?(s: GameState, params: Params): void;
}

/** Realm (этап 10): отряды на дорогах, города, дороги, отношения племён. */
export interface RealmModule extends SimModule {
  /** Отряды cRealmUnit получают N суток разом, до суточного цикла (FUN_082cd2a0 в FUN_081f97e0). */
  unitsAdvance(s: GameState, days: number, ctx: SimContext): void;
  /** Суточные дела Realm (FUN_081f94a0 после миссий и ИИ): перекрёстки/города, дороги, перебежки провинций. */
  day(s: GameState, ctx: SimContext): void;
  /** Выход из провинции, после отпирания/запирания таймера и до проверки исхода (FUN_081fa470 → FUN_081fa220): люди в
   *  постройках-выходах (RoadStone_N/S/W/E, Tent) уходят отрядом Realm. Нет — ничего. Этап 10. */
  provinceLeave?(s: GameState, province: number, ctx: SimContext): void;
}

/** Бой и люди в провинции (этап 8): тактика за кадр провинции (cProvince::Do: люди, постройки, снаряды). */
export interface CombatModule extends SimModule {
  provinceFrame(s: GameState, province: number, ctx: SimContext): void;
  /** provinceFrame зовёт SimContext.economyMen после шага 4 (флаг и начало боя). Нет — ядро не задаёт economyMen. Этап 73. */
  economyMenAfterFlag?: boolean;
  /** Живой туман открытой провинции после кадра (люди и круги Nature1 — снятие/постановка кругов в порядке кадра, core/fog.ts
   *  fogSync; этап 51). Нет — туман считает вид с нуля. */
  fogFrame?(s: GameState, province: number, ctx: SimContext): void;
  /** Выход игрока из провинции — начало cProvince::vslot2 0x81c9110: FUN_081c9da0 → cMan::ChangeToEmuMode 0x80965a0 у всех
   *  людей списков провинции (до удаления ufoList и экономики выхода). Нет — ничего. Этап 26. */
  provinceLeave?(s: GameState, province: number, ctx: SimContext): void;
  /** Шаг к цели настоящим путём для чужого модуля (SimContext.stepToward): см. StepGoal, STEP_WAIT. Нет — нет шва. */
  stepToward?(s: GameState, province: number, man: Man, goal: StepGoal, ctx: SimContext, arrive?: StepArrive): number | null;
  /** Человек занят приказом боя (SimContext.manOrdered). */
  ordered?(man: Man): boolean;
  /** Длина анимации человека (SimContext.animLength, этап 50). */
  animLength?(man: Man, doing: number): number;
  /** Ссылки живых на человека провинции (SimContext.manReferenced): призрак со ссылками не удаляется. */
  referenced?(s: GameState, province: number, man: number): boolean;
  /** Люди провинции для заклинаний (SimContext.spellBody, этап 9). Нет карты — null. */
  spellBody?(s: GameState, province: number, ctx: SimContext): SpellBody | null;
  /** Действия и геометрия для тактического ИИ (SimContext.battleOps, этап 17). Нет карты — null. */
  battleOps?(s: GameState, province: number, ctx: SimContext): BattleOps | null;
  /** Приказ «выйти» (userCmd 5) в памяти человека, и в закрытой провинции (SimContext.leaveOrder, этап 47). */
  leaveOrder?(m: Man): void;
  /** Вход в провинцию, до cProvince::vslot1 (оболочка FUN_080bb590+0x103: боковая панель — 2 × cVOManInfo, ГСЧ). Этап 26. */
  shellEnter?(s: GameState, province: number, ctx: SimContext): void;
  /** Вход: анимации карты и птицы (vslot1 +0x3d1, +0xa7a — ГСЧ; SimContext.mapPrep). Этап 26. */
  mapPrep?(s: GameState, province: number, ctx: SimContext): void;
  /** Вход: земля радара (vslot1 +0xdd0, после MissionList_Start — ГСЧ). Этап 26. */
  radarPrep?(s: GameState, province: number, ctx: SimContext): void;
  /** Man_PlaceOnMap 0x8095860 при входе, ветка патруля (2 Rnd): клетка, куда встать; null — остаться. `search` — FUN_08151160
   *  по матрице уже поставленных (нет — по сетке боя). Этап 88. */
  patrolEnter?(s: GameState, province: number, m: Man, ctx: SimContext, search?: (x: number, y: number) => ManCell | null): ManCell | null;
}

/** Магия (этап 9): заклинания (команда cast) и их действие в кадре провинции. */
export interface MagicModule extends SimModule {
  provinceFrame(s: GameState, province: number, ctx: SimContext): void;
  /** Проход провинций после суток Realm, ДО economy.provincesPass (FUN_081faba0 → cProvince::Emulate → Building_Emulate →
   *  vslot14 cPyramidBuilding::Tick 0x81b9ba0: мана пирамид и выдача жертв). Модуль читает Province.lastEmulateDay раньше,
   *  чем экономика его сдвинет; `days` — сколько суток прошло в этом кадре Realm. Нет — ничего. Этап 9. */
  provincesPass?(s: GameState, days: number, ctx: SimContext): void;
  /** Объекты заклинаний для автомата жреца (SimContext.spells). Нет — жрецы не колдуют. Этап 9. */
  caster?(ctx: SimContext): SpellCaster;
  /** Выход из провинции (cMan::ChangeToRealMode → FUN_080a6cc0, cProvince::vslot2 0x81c9110: все объекты ufoList
   *  удаляются — деструкторы заклинаний), до экономики выхода ❓ порядок. Нет — ничего. Этап 9. */
  provinceLeave?(s: GameState, province: number, ctx: SimContext): void;
}

/** Что видит ИИ племени. `state` — только чтение; своё — память `memory` (в оригинале cEmpireAI, пишется в .tsg). */
export interface AiObservation {
  readonly tribe: number;
  readonly state: Readonly<GameState>;
  /** Память ИИ этого племени (state.save.game.empireAI[tribe]); менять можно только её. */
  readonly memory: EmpireAI | null;
}

/** ИИ (этап 11). Решает за племя и отдаёт ТЕ ЖЕ команды, что игрок (стройка, работы, обучение, походы, дипломатия,
 *  заклинания…) — поэтому возможна реализация, которая сама ведёт провинции и ресурсы. Оригинальный ИИ
 *  («армия числом», cEmpireAI) — одна из реализаций: его автомат живёт в memory и меняет мир командами. */
export interface AiModule extends SimModule {
  /** Раз в сутки за каждое племя 0…7, кроме игрока (FUN_081f94a0 → FUN_0815af50). Команды исполняются сразу. */
  think(obs: AiObservation, ctx: SimContext): readonly Command[];
  /** ИИ боя в кадре провинции (cBattleAI::Process из cProvince::Do, шаг 14), если реализация его ведёт. Зовёт модуль боя
   *  (SimContext.provinceAi) внутри кадра при hostilesPresent; ядро отдельно не зовёт (этап 17). */
  provinceFrame?(s: GameState, province: number, ctx: SimContext): void;
  /** Вход игрока в провинцию (cProvince::vslot1 0x81c81d0, после маны ИИ, до расстановки людей без места FUN_081ca040):
   *  владелец 0…7 не игрок — cTribe::AISpawnArmy, затем cTribe::AIPlaceWorkers. Нет — ничего. Этап 11. */
  provinceEnter?(s: GameState, province: number, ctx: SimContext): void;
  /** Выход игрока из провинции (cProvince::vslot2 0x81c9110, после экономики выхода, до Realm): владелец (на момент
   *  входа — DAT_0865aa8c) 0…7 не игрок — cTribe::AIMenToArmy. `ownerAtEnter` — владелец при входе. Нет — ничего. Этап 11. */
  provinceLeave?(s: GameState, province: number, ownerAtEnter: number, ctx: SimContext): void;
  /** SetupBattleAI 0x8060ec0 (cProvince::vslot1, после SpawnArmy/PlaceWorkers в порте): создать боевой ИИ провинции. true —
   *  создан: расстановка людей без места (FUN_081ca040) пропускает племена 0…7, кроме игрока. Этап 17. */
  battleSetup?(s: GameState, province: number, ctx: SimContext): boolean;
  /** cBattleAI::Init 0x805f200 (после расстановки людей без места, до точек входа). Этап 17. */
  battleInit?(s: GameState, province: number, ctx: SimContext): void;
  /** Ссылки cManREF на человека `man`, которые держит ИИ (узлы cAIMan боевого ИИ провинции; SimContext.aiRefs). Этап 26. */
  refCount?(s: GameState, province: number, man: number): number;
}

/** Миссии Prophecy (этап 12): сценарий и обработчик миссий (iScenario/iMissionHandler). */
export interface MissionsModule extends SimModule {
  /** Сутки сценария — первым делом в FUN_081f94a0 (vslot +0x10 объекта сценария realm+0x1f394). */
  day(s: GameState, ctx: SimContext): void;
  /** После прохода провинций — FUN_081fa6a0 (❓ события сценария со случайностью). */
  afterDays(s: GameState, ctx: SimContext): void;
  /** Каждый кадр Realm и при выходе из провинции — FUN_081fa4f0: победа/поражение или null. Исход с кодом (GameEnd —
   *  Realm_CheckGameEnd, vslot +0x18 обработчика) ядро передаёт в событие outcome. */
  check(s: GameState, ctx: SimContext): 'won' | 'lost' | GameEnd | null;
  /** Вход игрока в провинцию — в конце cProvince::vslot1 0x81c81d0 (после людей без места): список миссий провинции
   *  (handler.vslot1 0x8216310) и MissionList_Start 0x820f370 (0x81c8f83). Нет — ничего. Этап 12. */
  provinceEnter?(s: GameState, province: number, ctx: SimContext): void;
  /** Кадр открытой провинции — MissionList_TickResults 0x820f300 (шаг 13 cProvince::Do 0x81da420: после боя и магии, до
   *  боевого ИИ). Нет — ничего. Этап 12. */
  provinceFrame?(s: GameState, province: number, ctx: SimContext): void;
  /** Выход из провинции — первым (FUN_080bb590: MissionList_OnLeaveProvince 0x820f2c0, MissionList_FinishDecided
   *  0x820f0c0 — до cProvince::vslot2). Нет — ничего. Этап 12. */
  provinceLeave?(s: GameState, province: number, ctx: SimContext): void;
  /** Владелец провинции сменился (событие provinceOwner любого модуля — Province_ChangeOwner 0x81d68c1: к испанцам —
   *  молчаливый провал миссий провинции). Ядро зовёт его из ctx.emit. Нет — ничего. Этап 12. */
  ownerChanged?(s: GameState, province: number, from: number, to: number, ctx: SimContext): void;
  /** MissionList_AnyKeepsBattle 0x820f1a0 (ИЛИ слота 15 по списку миссий провинции): «миссия держит бой». FUN_081d7e40
   *  (hostilesPresent) при входе — ИЛИ к врагам; отсюда edgeMargin = 0 (вход без рамки края мира). Нет — false. Этап 51. */
  keepsBattle?(s: GameState, province: number): boolean;
  /** FUN_0820f240: у всех миссий списка провинции исход решён (пустой — да). FUN_081d7e40 при провинции 0x2b: не все решены —
   *  «враг». Нет — true. Этап 51. */
  allDone?(s: GameState, province: number): boolean;
}

/** Слушатель звука — камера вида провинции (этап 21; stages/21-sound/out/sound-code.md §4, §7). Камера — состояние вида, не
 *  симуляции: её даёт приложение (Runner.listener); нет — звук берёт камеру из сохранения провинции (viewX/viewY/enterView). */
export interface SoundListener {
  /** cProvince+0x40b30: 0 ближний, 1 дальний, 2 карта провинции. */
  view: number;
  /** Камера cProvince+0x40dc0/+0x40dc4 — пиксели текущего вида. */
  x: number; y: number;
  /** Окно карты (+0x40dc8 → +0x30/+0x34): 800×546 или с боковой панелью 640×546. */
  w: number; h: number;
}

/** Что такт даёт звуку на кадр (после play): камера вида (null — из сохранения) и статическая карта провинции (шов World). */
export interface SoundFrame {
  listener: SoundListener | null;
  terrain(province: number): ProvinceTerrain | null;
}

/** Звуки вида и ввода — вне такта (stages/21-sound/out/events-gap.md §3): нажатие кнопки (cVOAButton::Press), ползунок тащат
 *  (cVOSlider), выбор людей, щелчок по карте Realm / провинции, кнопки дворца и пирамиды, подтверждение сноса, боковая панель едет. */
export type UiSound =
  /** id — какая кнопка: у каждой cVOAButton свой AO (повторное нажатие той же кнопки перезапускает её звук, другой — нет ✅). */
  | { kind: 'button'; id?: string } | { kind: 'select' } | { kind: 'realmClick' }
  /** Отладочная клавиша n в ближнем виде (FUN_081e2330 case 0x19) — button2; в порте клавиши нет. */
  | { kind: 'debugKeyN' }
  | { kind: 'slider'; on: boolean }
  /** Выезд боковой панели (cVOSidePanel::vslot2 0x080fd1e0, событие 15): ensure — PlayLoop, если не звучит (FUN_081a3110 +
   *  FUN_081a3070); play — PlayLoop (тот же cAO — на новый канал); stop — Stop (FUN_081a30b0). Этап 24. */
  | { kind: 'sidePanel'; act: 'ensure' | 'play' | 'stop' }
  | { kind: 'governor' } | { kind: 'ceremony' } | { kind: 'demolish' }
  /** Отказ места постройки «в руке» — в обработке нажатия (FUN_081e0510 case 5: FUN_081a3000(…, 0xb)); этап 24, кусок Г. */
  | { kind: 'cannot' }
  /** Кнопка паузы cVOTime (сообщения «timevo» FUN_081af410: 0 — Press, 1 — Release; шлют запирание/отпирание времени Realm
   *  FUN_081f93f0 / FUN_081f9430 / FUN_081f9470): press — нажать (звук, если не нажата), release — отжать, click — щелчок
   *  мышью (нажата — отжать без звука, иначе нажать). События ядра paused/resumed звук разбирает сам. */
  | { kind: 'timeButton'; act: 'press' | 'release' | 'click' };

/** Звук (этап 21): слушает события такта, кадр вида и интерфейс. Симуляцию не меняет; микшер платформы (WebAudio) — за швом
 *  модуля звука. */
export interface SoundModule {
  readonly impl: string;
  play(events: readonly GameEvent[], s: Readonly<GameState>): void;
  /** Каждый такт прогона после play: dt мкс; кадр провинции (screen.frames вырос) — петли фона и построек, громкость по
   *  положению. Нет — ничего. */
  frame?(s: Readonly<GameState>, dtUs: number, f: SoundFrame): void;
  /** Звук вида/ввода (кнопка, ползунок…). Нет — ничего. */
  ui?(u: UiSound, s: Readonly<GameState> | null): void;
}

/** Все швы: аспекты симуляции + звук + часы. */
export interface ModuleSet {
  economy: EconomyModule;
  combat: CombatModule;
  magic: MagicModule;
  realm: RealmModule;
  ai: AiModule;
  missions: MissionsModule;
  sound: SoundModule;
  clock: Clock;
}

export type Aspect = keyof ModuleSet;
export const SIM_ASPECTS = ['economy', 'combat', 'magic', 'realm', 'ai', 'missions'] as const;
export const ASPECTS: readonly Aspect[] = [...SIM_ASPECTS, 'sound', 'clock'];
/** Какой этап заменяет заглушку (sprints/sprint-3.md). */
export const ASPECT_STAGE: Readonly<Record<Aspect, string>> = {
  economy: '7-economy', combat: '8-combat', magic: '9-magic', realm: '10-realm', ai: '11-ai',
  missions: '12-missions', sound: '21-sound', clock: '5-core (real — src/platform/clock.ts)',
};

// ------------------------------------------------------------------ заглушки

const nothing = (): void => {};

/** Заглушки: ничего не делают и команд не берут; ИИ ничего не решает; миссии без исхода; звук немой; часы стоят. */
export const STUBS: { readonly [A in Aspect]: () => ModuleSet[A] } = {
  economy: () => ({ impl: 'stub', provincesPass: nothing }),
  combat: () => ({ impl: 'stub', provinceFrame: nothing }),
  magic: () => ({ impl: 'stub', provinceFrame: nothing }),
  realm: () => ({ impl: 'stub', unitsAdvance: nothing, day: nothing }),
  ai: () => ({ impl: 'stub', think: () => [] }),
  missions: () => ({ impl: 'stub', day: nothing, afterDays: nothing, check: () => null }),
  sound: () => ({ impl: 'mute', play: nothing }),
  clock: () => stoppedClock(),
};

// ------------------------------------------------------------------ набор модулей

/** Реализации по аспекту и имени. Ядро знает только заглушки; настоящие модули добавляет приложение (лаборатория). */
export type ModuleRegistry = { [A in Aspect]?: Readonly<Record<string, () => ModuleSet[A]>> };

/** Заглушки ядра под своими именами + управляемые часы. */
export const CORE_REGISTRY: ModuleRegistry = {
  economy: { stub: STUBS.economy }, combat: { stub: STUBS.combat }, magic: { stub: STUBS.magic },
  realm: { stub: STUBS.realm }, ai: { stub: STUBS.ai }, missions: { stub: STUBS.missions },
  sound: { mute: STUBS.sound, stub: STUBS.sound },
  clock: { stopped: STUBS.clock, stub: STUBS.clock, manual: () => manualClock() },
};

/** Описание набора: аспект → имя реализации. Строка `economy=stub,ai=original` — часть адреса лаборатории. */
export type ModuleSpec = { [A in Aspect]?: string };

export function parseModuleSpec(text: string): ModuleSpec {
  const spec: Record<string, string> = {};
  for (const part of text.split(',').map(p => p.trim()).filter(Boolean)) {
    const m = /^([a-z]+)=([A-Za-z0-9_-]+)$/.exec(part);
    if (!m) throw new Error(`module set: cannot parse “${part}” (expected aspect=implementation)`);
    if (!(ASPECTS as readonly string[]).includes(m[1])) throw new Error(`module set: no aspect “${m[1]}” (${ASPECTS.join(', ')})`);
    spec[m[1]] = m[2];
  }
  return spec as ModuleSpec;
}

/** Канонический вид: все аспекты по порядку ASPECTS. */
export function formatModuleSpec(spec: ModuleSpec): string {
  return ASPECTS.filter(a => spec[a]).map(a => `${a}=${spec[a]}`).join(',');
}

/** Собрать набор: чего нет в описании — заглушка ядра. Неизвестная реализация — ошибка со списком доступных. */
export function resolveModules(spec: ModuleSpec | string = {}, registry: ModuleRegistry = {}): ModuleSet {
  const sp = typeof spec === 'string' ? parseModuleSpec(spec) : spec;
  const out: Partial<Record<Aspect, unknown>> = {};
  for (const a of ASPECTS) {
    const name = sp[a];
    if (!name) { out[a] = STUBS[a](); continue; }
    const impls: Record<string, () => unknown> = { ...CORE_REGISTRY[a], ...registry[a] };
    const make = impls[name];
    if (!make) throw new Error(`module set: “${a}” has no implementation “${name}” (available: ${Object.keys(impls).join(', ')})`);
    out[a] = make();
  }
  return out as ModuleSet;
}

/** Описание собранного набора (по полю impl). */
export function describeModules(m: ModuleSet): ModuleSpec {
  return Object.fromEntries(ASPECTS.map(a => [a, m[a].impl])) as ModuleSpec;
}
