// Живое состояние человека и провинции для движения и боя — поля cMan/cProvince, которых нет в .tsg (mechanics.md §7).
// Одно место: `Man.combat` = ManRuntime куска Б (таймеры, перезарядка, скорость, mode/status) + поля движения и приказа.
// Как `work` у экономики: необязательное поле человека, в сохранение не пишется, сериализуемо (JSON, structuredClone).
// После загрузки поля нет — первое обращение создаёт его как Man_ResetRuntime 0x8095130: mode 6 (Rest), status 0xd,
// frame 0, endFrame 1, unk_164 = 1 📖.

import type { Man, Province } from '../core/index.ts';
import { newRuntime, type ManRuntime } from './fighter.ts';
import type { DragonUfo } from './dragon.ts';
import type { LightningUfo } from './lightning.ts';

/** Режимы cMan +0x104 (таблица 0x8317190) 📖. */
export const MODE = { move: 0, toBuilding: 1, pickUp: 3, attack: 4, rest: 6, guard: 7, patrol: 8, teleport: 9, follow: 10, cast: 11 } as const; // число: коды mode
/** Статусы cMan +0x108, нужные движению 📖. */
export const STATUS = { walk: 0, needRoute: 1, walkBld: 2, needRouteBld: 3, stand: 0xd, gather: 0x10 } as const; // число: коды status
/** doing +0x11c 📖: 0 стоит, 1 идёт, 2 умирает, 3 переминается, 4 удар, 5 выстрел, 7 заклинание, 10 призрак. */
export const DOING = { stand: 0, walk: 1, dying: 2, fidget: 3, ghost: 10 } as const; // число: коды doing

/** Состояние запроса пути cRouteSearchInterface +0x14c 📖. */
export const RS = { none: 0, greedy: 1, wave: 2, done: 3, fail: 4 } as const; // число: rsState

/** Отложенный приказ игрока (+0x98 userCmd и аргументы +0x9c…+0xad) 📖. */
export interface UserCmd {
  /** 1 идти в точку, 2 в здание, 5 выйти из здания, 0xa/0xb/0xc колдовать на человека/в точку/без цели, 0xd стоп,
   *  0xe охранять здесь, 0xf Guard, 0x10 охранять точку, 0x11 патруль (patrol.ts). */
  cmd: number;
  x?: number; y?: number; building?: number;
  /** +0xa9/+0xab userCmdX2/Y2 — вторая точка (0x11 патруль: B; x, y — A). */
  x2?: number; y2?: number;
  /** +0x9c userCmdMan — номер человека (приказ 7 «атаковать», 0xa «колдовать на человека»). */
  man?: number;
  /** +0xad «флаг команды» (cmdFlag после исполнения). */
  flag: boolean;
  /** Выход (5), поставленный самим MoveTo порта (идти из здания ❓, orders.ts moveTo), — с работы не снимает. */
  keepWork?: boolean;
}

/** Поля движения cMan (не в .tsg). */
export interface ManMove {
  /** +0x120 кадр анимации, +0x121 endFrame, +0x168 накопитель шага. */
  frame: number; endFrame: number; stepAcc: number;
  /** +0x98 отложенный приказ; +0x10c cmdFlag. */
  userCmd: UserCmd | null; cmdFlag: boolean;
  /** +0x16c/+0x170 цель-точка, +0x174 цель-здание (хэндл, 0 — нет). */
  destX: number; destY: number; destBuilding: number;
  /** +0x177/+0x17b точка охраны. */
  guardX: number; guardY: number;
  /** Запрос пути (+0x138…+0x14c): откуда, куда, здание, состояние; rsLinked — запрос в списке сервера (+0x128/+0x12c ≠ 0). */
  rsFromX: number; rsFromY: number; rsToX: number; rsToY: number; rsBuilding: number; rsState: number; rsLinked?: boolean;
  /** +0x150 текущее направление (8 — взять из пути), +0x151 повторов, +0x152 грубый путь, +0x153 кадров в очереди. */
  rsDir: number; rsRepeat: number; rsCoarse: number; rsDelay: number;
  /** +0x158 путь (направления «к старту»; null — нет), +0x15c позиция (−1 — кончился), +0x160 длина. */
  route: number[] | null; routePos: number; routeLen: number;
  /** +0x164 кадров подряд упёрся, +0x1a4 таймер перезапроса, +0x17f таймер «застрял» (20/50), +0x122 (20 при ходьбе). */
  blockWait: number; findRouteCounter: number; unk17f: number; unk122: number;
  /** +0x1fc joinRetryCounter — подчинённый в Rest проверяет место у командира раз в 10/30 кадров. */
  joinRetry: number;
  /** +0x1a6 счётчик ожидания отряда IsTeamReady (FUN_0809ec90: +1/+3 за вызов, ≥ 100 — готов; Move — 0). */
  teamWait?: number;
  /** Строй (vslot17): «есть назначения» (unk_211), «осмотр строя без задержки» (unk_212, vslot16), «сбросить путь, если
   *  назначений нет» (unk_270). Осмотр строя — запрос +0x22c (ManFight.lookF). */
  formBusy?: boolean; form212?: boolean; form270?: boolean;
  /** Строй: состояние своего боя командира (attackState +0x274, Man_AttackInFormation 0x80b1570). */
  formAttack?: number;
  /** Ключ цели шва экономики stepToward (смена цели — новый запрос). */
  goalKey: string;
  /** Кадр провинции, когда шов stepToward последний раз считал таймеры (для людей экономики). */
  seenFrame: number;
}

/** Запрос осмотра человека (встроенный cLookAroundInterface, cMan +0x19c) — mechanics.md §4.4 📖. */
export interface LookReq {
  /** +0x18 тип (0 — не игрок, 1 — игрок, 6 — проверка одного человека, 10 — пусто), +0x0c/+0x10 центр, +0x14 радиус. */
  type: number; cx: number; cy: number; radius: number;
  /** +0x1c маска племён, +0x20 требуемые флаги tribeMask, +0x24 человек (тип 6). */
  mask: number; flags: number; man: number;
  /** +0x40 задержка (short), +0x39 найденный (номер человека, 0 — никого), +0x38 «готов». */
  delay: number; found: number; ready: boolean;
  /** Тип 5 (FUN_08065930, осмотр строя): найденные — номера людей в порядке обхода (tPtrSet командира +0x218). Этап 26. */
  set?: number[];
  /** Тип 9 (FUN_08065e10): колбэк +0x30 — 'casting' (FUN_08244fa0 иезуита: каста ≠ 27 и currentSpell ≠ 0). Этап 9. */
  pred?: 'casting';
}

/** Поля боя cMan (не в .tsg): цели, атакующие, маска событий анимации, осмотр, биты видимости 📖. */
export interface ManFight {
  /** +0x10d target (BloodThirst), +0x10f attackTarget (AttackPerson/Guard), +0x111/+0x115 targetX/Y. */
  target: number; attackTarget: number; targetX: number; targetY: number;
  /** +0x183 сколько бьют этого человека (Man_OnAttackedBy ++, раз в 100 кадров −1). */
  attackers: number;
  /** +0x123 маска уже сработавших событий кадров анимации (бит 1 выстрел, 2 удар, 4/8 заклинание). */
  events: number;
  /** +0x1ac currentSpell — объект заклинания (номер шва SpellCaster, 0 — нет), +0x1b4 spellNo — выбранная кнопка 0…5
   *  (−1 — нет; после каждого приказа колдовать 0). Этап 9. */
  spell?: number; spellNo?: number;
  /** +0x19c осмотр. */
  look: LookReq;
  /** cMan_ChPriest +0x210 — второй запрос осмотра иезуита (свой, «кто колдует»; в очереди сервера — как −номер). Этап 9. */
  look2?: LookReq;
  /** cFormationLeader +0x22c — осмотр строя (тип 5; в очереди сервера — как −(0x10000 + номер)). Этап 26. */
  lookF?: LookReq;
  /** Биты tribeMask (+0x1a0), которые пишет cMan::Process: 18 «виден», 19 «не отравлен» (в .tsg — как были) 📖. */
  visible: boolean; clean: boolean;
}

export interface ManCombat { rt: ManRuntime; mv: ManMove; ft?: ManFight }

/** Снаряд в ufoList провинции (cMissile, mechanics.md §1.1 шаг 11): полёт в пикселях вида, попадание по прилёте 📖. */
export interface Missile {
  /** Класс по виду снаряда vslot10: 0 cArrow, 1 cSpear, 2 cBullet (мушкет), 3 cBullet/cRocket (пушка, Wonderbow). */
  kind: number;
  /** +0xc стрелок, +0xe цель (номер человека, 0 — нет), +0x51 каста стрелка (cBullet). */
  shooter: number; target: number; caste: number;
  /** +0x18/+0x1c точка стрелка (пиксели), +0x30/+0x34 клетка цели; +0x28/+0x2c старт (пиксели), +0x10/+0x14 вектор, +0x38 длина, +0x3c пройдено, +0x40 скорость. */
  bx: number; by: number; tx: number; ty: number; sx: number; sy: number; dx: number; dy: number; len: number; done: number; speed: number;
  /** +0x49 ATT, запомненный при выстреле (−1 — нет). */
  att: number;
  /** cBullet +0x50: первый кадр полёта ещё не был (пересчёт старта по таблице выстрела). */
  first: boolean;
  /** Номер вставки в ufoList (общий со вспышками cAnimUFO — animufo.ts; этап 25). */
  seq?: number;
}

/** Спрайт вспышки/взрыва cAnimUFO (data/bullet/<fx>.spn) — этап 25. */
export type AnimFx = 'gunshoot' | 'musketshoot' | 'gunboom' | 'musketboom';
/** Вспышка выстрела или взрыв cAnimUFO (0x24 байт: +0xc кадр, +0x10 шаг, +0x14 спрайт, +0x18 режим, +0x1c/+0x20 точка мира) 📖
 *  этап 25 (animufo.ts). */
export interface AnimUfo {
  fx: AnimFx; frame: number; step: number; mode: number; x: number; y: number;
  /** Номер вставки в ufoList; hold — вставлен в этом кадре за последним узлом обхода (шагнёт со следующего кадра). */
  seq: number; hold?: boolean;
}

/** Заклинание в ufoList провинции (cSpell — объект модуля магии, шов SpellCaster) 📖 этап 9: снаряды и заклинания идут в
 *  одном списке в порядке вставки. */
export interface SpellUfo { spell: number }
/** ufoList: снаряды, заклинания, семья дракона М6 (cDragon, cDragonBall, cDragonSplash — dragon.ts) и молния cLightningUFO
 *  (lightning.ts) — этап 23. */
export type Ufo = Missile | SpellUfo | DragonUfo | LightningUfo;
export const isSpellUfo = (u: Ufo): u is SpellUfo => 'spell' in u;
/** Снаряд cMissile (не заклинание, не дракон и не молния). */
export const isMissile = (u: Ufo): u is Missile => !('spell' in u) && !('lightning' in u) && !('kind' in u && typeof u.kind === 'string');

/** Состояние боя провинции (FUN_081d7e40, cProvince +0x40a4c…+0x40e7c) 📖. */
export interface BattleState {
  /** +0x40e7c hostilesPresent, +0x40a4c battleSituation, +0x40a9c battleEnding, +0x40aa0 battleStatFrames, +0x40aad. */
  hostiles: boolean; situation: boolean; ending: boolean; statFrames: number; endFlag: boolean;
  /** Снимки окна итогов «до» (FUN_081c78c0(this, 1)): живые по 7 категориям — игрок, враги. */
  before: { player: number[]; enemy: number[] } | null;
  /** Потери по ходу боя (смерти в кадре боя, счётчик порта ❓ — у оригинала его нет): игрок, враги. */
  losses: { player: number; enemy: number };
  /** Данные окна итогов последнего конца боя (cVOBattleStat) — вид только рисует. */
  summary?: BattleSummary | null;
}

/** Окно итогов боя cVOBattleStat (FUN_081d81d0) 📖: «Victory»/«Defeat» и живые по 7 категориям (vslot43: 0 герои, 1 жрецы,
 *  2 воины, 3 работники, 4 рабы, 5 животные, 6 наместник) — у игрока и у врагов (все не-игроки, кроме племени 9), до боя и
 *  после. */
export interface BattleSummary {
  victory: boolean;
  before: { player: number[]; enemy: number[] };
  after: { player: number[]; enemy: number[] };
}

/** Живое состояние провинции: очередь запросов пути (список @0x8641120 — номера людей по порядку постановки), очередь
 *  осмотра (сервер @0x859ae40), траты серверов прошлого кадра (DAT_0865aa84 путь, DAT_0865aa88 осмотр), накопленная цена
 *  немедленных проверок (сервер +0x18), снаряды (ufoList), бой (счётчик капитуляции — общий на игру, battle.ts realmLive). */
export interface ProvinceCombat {
  queue: number[];
  looks?: number[]; routeSpent?: number; lookSpent?: number; lookAcc?: number;
  /** Последний уровень волны TD (DAT_08641168) и окна (DAT_086411c8) — цена в квоте пути. */
  tdLevel?: number; winLevel?: number;
  ufos?: Ufo[]; battle?: BattleState;
  /** Вспышки и взрывы cAnimUFO (у оригинала — в ufoList; animufo.ts) и счётчик вставок ufoList — этап 25. */
  anims?: AnimUfo[]; seq?: number;
  /** Сдвиг общего счётчика кадров игры (VM_GetFrameCounter: яд раз в 10 кадров, attackers раз в 100) от кадров провинции ❓ —
   *  у оригинала счётчик идёт с запуска игры; в .tsg его нет, порт считает от входа (0). */
  vmBase?: number;
}

declare module '../core/command.ts' {
  interface EventMap {
    /** Удар или попадание (Man_TakeMeleeHit / Man_TakeMissileHit). */
    manHit: { province: number; attacker: number; victim: number; damage: number; kind: 'melee' | 'missile' | 'spell'; killed: boolean;
      /** Клетка жертвы при ударе (+0xeb, +0xed) — «battleonposition» кнопки боя (этап 69, app/battle-button.ts). */
      x: number; y: number };
    /** Смерть (FUN_080974d0). */
    manDied: { province: number; man: number; tribe: number };
    /** У убитого были предметы (FUN_080a83b0 — выпадают cMitemObj, событие itemDropped на каждый). */
    itemsLost: { province: number; man: number; items: number };
    /** «Battle situation begin» / «Battle situation end.» (FUN_081d7e40). */
    battleBegin: { province: number };
    battleEnd: { province: number; playerAlive: boolean; enemyAlive: boolean; losses: { player: number; enemy: number };
      /** Окно итогов (BattleSummary): победа и живые по категориям до/после. */
      victory: boolean; before: { player: number[]; enemy: number[] }; after: { player: number[]; enemy: number[] } };
    /** Капитуляция: племя `from` сдаётся племени `to` (Province_TransferTribe(…, 1): люди — рабами победителя). */
    surrender: { province: number; from: number; to: number };
    // ---- для звука (этап 21; stages/21-sound/out/events-gap.md §1): правила их не читают
    /** Кадр анимации со звуком (cMan::PlayManSound FUN_0809fec0): r1, r2 — значения x двух Rnd игрового ГСЧ, потраченных
     *  на выбор сэмпла и приоритета; x, y — клетка людей в момент вызова; shape — +0xb1, row — кадр анимации. */
    manSound: { province: number; man: number; caste: number; shape: number; doing: number; row: number; x: number; y: number; r1: number; r2: number };
    /** Приказ игрока выделенным (FUN_081de5d0 команды 0x19/0x1a/0x1e → FUN_081c1c30): люди по порядку команды. */
    orderAck: { province: number; tribe: number; men: { man: number; caste: number; x: number; y: number }[] };
    /** Ослеплённый живой в кадре (cMan::Process 0x80a1252): timer — blindTimer до уменьшения, index — Man.index. */
    manBlind: { province: number; man: number; timer: number; x: number; y: number };
    /** Снаряд долетел и бахнул (cBullet::vslot2: ядро пушки — всегда, пуля мушкетёра — по живой цели): клетка цели. */
    missileHit: { province: number; caste: number; x: number; y: number };
  }
}

declare module '../core/save/types.ts' {
  interface Man { combat?: ManCombat }
  interface Province { combat?: ProvinceCombat }
}

const ROUTE_UNSET = -1; // число: позиция пути «кончился» (0xffffffff как u32)
const BLOCK_RESET = 1; // число: +0x164 := 1 (Man_ResetRuntime)
const END_FRAME_RESET = 1; // число: endFrame := 1 (Man_ResetRuntime)

export function newMove(): ManMove {
  return {
    frame: 0, endFrame: END_FRAME_RESET, stepAcc: 0, userCmd: null, cmdFlag: false, destX: 0, destY: 0, destBuilding: 0,
    guardX: 0, guardY: 0, rsFromX: -1, rsFromY: -1, rsToX: -1, rsToY: -1, rsBuilding: 0, rsState: RS.none,
    rsDir: 8, rsRepeat: 0, rsCoarse: 0, rsDelay: 0, route: null, routePos: ROUTE_UNSET, routeLen: 0, // число: rsDir 8 — нет
    blockWait: BLOCK_RESET, findRouteCounter: 0, unk17f: 0, unk122: 0, joinRetry: 0, goalKey: '', seenFrame: -1,
  };
}

/** Man_ResetRuntime 0x8095130 📖: mode 6, status 0xd, frame 0, endFrame 1, таймеры 0. */
export function resetLive(m: Man): ManCombat {
  const rt = newRuntime(m);
  rt.mode = MODE.rest; rt.status = STATUS.stand;
  return (m.combat = { rt, mv: newMove() });
}
export const liveOf = (m: Man): ManCombat => m.combat ?? resetLive(m);
/** posFlags +0xf8 (Man.unkF8): бит 0x80 — человек в наборе выделения SelectedMen провинции (FUN_080ac9d0; Add 0x81c053b,
 *  смерть FUN_080974d0 снимает) 📖 этап 27. */
export const SELECTED = 0x80; // число: бит posFlags «выделен»
/** FUN_081c03d0(SelectedMen, племя): сколько выделено людей племени (у порта — по флагу 0x80). */
export function selectedCount(p: Province, tribe: number): number {
  const l = p.men[tribe];
  if (!l) return 0;
  let n = 0;
  for (const g of l.groups) { if (g.leader.unkF8 & SELECTED) n++; for (const m of g.members) if (m.unkF8 & SELECTED) n++; }
  for (const m of l.singles) if (m.unkF8 & SELECTED) n++;
  return n;
}

export const provLive = (p: Province): ProvinceCombat => (p.combat ??= { queue: [] });

const LOOK_NONE = 10; // число: тип осмотра 10 — «пусто» (FUN_08065090: +0x18 := 10)
const BIT_VISIBLE = 0x40000, BIT_CLEAN = 0x80000; // число: биты tribeMask 18 «виден», 19 «не отравлен»
export const newLook = (): LookReq => ({ type: LOOK_NONE, cx: 0, cy: 0, radius: 0, mask: 0, flags: 0, man: 0, delay: LOOK_NONE, found: 0, ready: false });
/** Поля боя человека (создаются при первом обращении; биты видимости — из сохранённого tribeMask). */
export function fightOf(m: Man): ManFight {
  const lv = liveOf(m);
  return (lv.ft ??= { target: 0, attackTarget: 0, targetX: 0, targetY: 0, attackers: 0, events: 0, look: newLook(),
    visible: (m.unk1a0 & BIT_VISIBLE) !== 0, clean: (m.unk1a0 & BIT_CLEAN) !== 0 });
}
