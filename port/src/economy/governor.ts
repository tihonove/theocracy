// Наместник (governor.md, governor-jobs.md) 📖: покупка во дворце (Palace_BuyGovernor 0x828f7a0), проверка «есть наместник»
// (Province_HasGovernor 0x81d8610), веса работ cJobHandler (SetJob 0x80b8de0, SetJobKeepSum 0x80b8e50, Normalize 0x80b8d20),
// включение (Governor_Enable 0x80ba300) и раздача работ (Governor_Run 0x80ba970 и его части — ниже, по порядку вызова).
// Код оригинала: readable/_other/080b0000-080bffff.c 0x80b8830…0x80ba970. В эталоне не сверено (assumptions.md).
//
// Поля cJob в сохранении (cJob::cJob(stream) 0x80b86c0): type +0xc; value +0x12 — вес 0…10000; flag (бит 15) — замок
// ползунка +0x11; unk14 — цель мастеров +0x14; unk18 — цель рабов +0x18; unk10 — работа включена +0x10 📖.
// Флаг «не хватило мест» (+0x1c) и «наместник раздаёт» (+0xc5) в сохранение не идут — в порте не хранятся.

import type { Building, GameState, Job, Man, Params, Province, SimContext } from '../core/index.ts';
import { specialCell } from '../core/index.ts';
import { C, R } from './ids.ts';
import { T, isDemolished, producedOf, roomOf, specOf, typeOf } from './buildings.ts';
import { alive, assign, buildingByIndex, createMan, putInBuilding, isWorker, leaveBuildingClosed, unassign, workBuildingOf, VOID_REASON } from './men.ts';
import { governorJewelsMissing, schoolSlavesNeeded } from './formulas.ts';
import { subResource, recount } from './stock.ts';
import { educatedCaste, teachesForever } from './school.ts';
import { goToWork, leaveBuildingOpen, sendToCell } from './work.ts';

/** Province_HasGovernor 0x81d8610: живой одиночка касты 7 у владельца и здание типа 0x26 (дворец) 📖. */
export function hasGovernor(p: Province): boolean {
  const gov = (p.men[p.owner]?.singles ?? []).some(m => m.casteField === C.Governor && alive(m));
  return gov && p.buildings.some(b => b.type === T.Bossbld);
}

/** Есть живой наместник племени дворца (cBld_Bossbld::vslot64 0x828f710) 📖. */
const palaceHasGovernor = (p: Province, tribe: number): boolean =>
  (p.men[tribe]?.singles ?? []).some(m => m.casteField === C.Governor && alive(m));

/** Palace_BuyGovernor 0x828f7a0: наместника ещё нет и драгоценностей хватает (Palace_GovernorJewelsMissing = 0) — создать
 *  человека касты 7 в дворце (cProvince::CreateMan vslot56 → Man_InitInBuilding), приказ «выйти» (FUN_080a8b60: userCmd 5)
 *  и списать EGY_DB_GOVERNOR_ARA из казны (FUN_081d4770(prov, 6, цена)) 📖 ✅ G1, B7. Выход: в открытой провинции приказ
 *  исполняет первый же кадр человека (Man_ProcessUserCommand → cProvince::LeaveBuilding vslot36: место выхода дворца
 *  FUN_081b4360, +0xfc = 3) — порт выводит сразу (этап 34, строка 3 bugs.md) ✅ b34-gov и _setup/chain/3 эталона: после
 *  покупки наместник вне дворца, на месте выхода, +0xfc = 3; в кадре через 0,5 с — у дворца, в дворце никого. В закрытой
 *  провинции приказ не исполняется (живое поле) — остаётся в дворце. */
export function buyGovernor(st: GameState, index: number, building: number, ctx: SimContext): boolean {
  const p = st.save.game.realm.provinces.items[index];
  const b = p.buildings.find(x => x.index === building && x.type === T.Bossbld);
  if (!b || palaceHasGovernor(p, b.tribe)) return false;
  const treasury = st.save.game.tribes[p.owner].jewel;
  if (governorJewelsMissing(treasury, ctx.params) !== 0) return false;
  const gov = createMan(st, p, C.Governor, b.tribe, VOID_REASON.born, ctx);
  putInBuilding(b, gov);
  if (st.screen.kind === 'province' && st.screen.province === index) leaveBuildingOpen(st, index, p, gov, ctx); // userCmd 5 ❓ кадр
  subResource(st.save.game, p, recount(st.save.game, p, ctx.params), R.jewel, ctx.params.EGY_DB_GOVERNOR_ARA);
  return true;
}

/** Palace_CanUpgradeToECenter 0x8290970 (cBld_Bossbld::vslot27): казна ≥ JEWEL_TO_ECENTER 📖 construction.md «Прочие
 *  требования». */
export const canUpgradeToECenter = (treasury: number, params: Params): boolean => treasury >= params.JEWEL_TO_ECENTER;

/** Palace_UpgradeToECenter 0x8290900 (cBld_Bossbld::vslot28): списать JEWEL_TO_ECENTER из казны (FUN_081d4770(prov, 6, цена)),
 *  upgraded (+0x230) = 1 📖. Не хватает — у оригинала Fatal «Education Center : Not enough jewel to upgrade!!!», порт
 *  отказывает. Кнопка есть, только пока дворец не улучшен (cVOBldPalace::Update: vslot26 = upgraded → группы нет),
 *  и нажимается при vslot27 📖 — порт отказывает и улучшенному. В эталоне не сверено ❓ (assumptions.md). */
export function upgradeToECenter(st: GameState, index: number, building: number, ctx: SimContext): boolean {
  const p = st.save.game.realm.provinces.items[index];
  const b = p.buildings.find(x => x.index === building && x.type === T.Bossbld);
  if (!b || b.upgraded) return false;
  if (!canUpgradeToECenter(st.save.game.tribes[p.owner].jewel, ctx.params)) return false;
  subResource(st.save.game, p, recount(st.save.game, p, ctx.params), R.jewel, ctx.params.JEWEL_TO_ECENTER);
  b.upgraded = 1;
  return true;
}

// ------------------------------------------------------------------ веса работ (cJobHandler)

/** Вес работы ≤ 10000 (сотые доли процента) — cJobHandler::SetJob 0x80b8de0 📖 governor-jobs.md. */
export const JOB_WEIGHT_MAX = 10000; // число: «Too big weight for job» (cJobHandler::SetJob)
/** Работа 8 «rest» — свободные рабы (provinfo_rest_slave); 7 — стройка (cJob::GetResource) 📖. */
export const JOB_REST = 8, JOB_BUILD = 7; // число: типы cJob (cJob::GetWorker / GetResource)

/** cJobHandler::SetJob 0x80b8de0: задать вес работы (тип 0…8); больше 10000 или нет такой работы — отказ 📖. */
export function setJobWeight(p: Province, job: number, value: number): boolean {
  if (!(value >= 0 && value <= JOB_WEIGHT_MAX)) return false;
  const j = p.jobs.find(x => x.type === job);
  if (!j) return false;
  j.value = Math.trunc(value);
  return true;
}

/** cJobHandler::SetJobKeepSum 0x80b8e50 (ползунок Province Info, cVOJobWindow::Notify 0x8084370): запертый или незапертых
 *  включённых меньше 2 — ничего; иначе вес = value, остальные незапертые включённые — пропорционально до суммы 10000 📖. */
export function setJobKeepSum(p: Province, job: number, value: number): boolean {
  const j = p.jobs.find(x => x.type === job);
  if (!j || j.flag || !(value >= 0 && value <= JOB_WEIGHT_MAX)) return false;
  if (p.jobs.filter(x => x.unk10 && !x.flag).length < 2) return false; // число: «bVar4 < 2»
  j.value = Math.trunc(value);
  let left = JOB_WEIGHT_MAX, rest = 0;
  for (const x of p.jobs) {
    if (!x.unk10) continue;
    if (x.type === job || x.flag) left -= x.value; else rest += x.value;
  }
  if (left < 0) { j.value = (j.value + left) & U16; left = 0; } // (short)(+0x12) += (short)iVar6 — ushort, как у оригинала 📖
  for (const x of p.jobs)
    if (x.type !== job && x.unk10 && !x.flag) x.value = rest === 0 ? 1 : Math.trunc((x.value * left) / rest) & U16;
  return true;
}
const U16 = 0xffff; // число: вес — ushort (+0x12)

/** Мастер работы (cJob::GetWorker 0x80b88a0, таблица 0x84c8f62 = [15,15,19,20,20,20,14]): кукуруза/мясо — земледелец,
 *  дерево — лесоруб, камень/золото/нефрит — шахтёр, драгоценности — ювелир, стройка — строитель, rest — нет (0x2a) 📖. */
export function jobWorker(job: number): number {
  if (job === JOB_BUILD) return C.Builder;
  if (job === JOB_REST) return C.none;
  return MASTER_BY_RESOURCE[job] ?? C.none;
}
/** Таблица 0x84c8f62: каста мастера по производимому ресурсу (её же берёт AssignMasters) 📖. */
const MASTER_BY_RESOURCE: readonly number[] = [C.Farmer, C.Farmer, C.Woodc, C.Miner, C.Miner, C.Miner, C.Kezmuves];
/** Ресурс работы (cJob::GetResource 0x80b8830): 0…6 — свой, 7 и 8 — 7 (нет) 📖. */
const jobResource = (job: number): number => (job < R.count ? job : R.none);

/** cJob::IsBuildingForJob 0x80b8900: не снесено; стройка — здание строится; иначе готово, ресурс совпадает, у шахты запас
 *  +0x188 ≠ 0; работа 8 — никакое 📖. */
export function isBuildingForJob(job: number, b: Building): boolean {
  if (job === JOB_REST || isDemolished(b)) return false;
  if (job === JOB_BUILD) { if (b.underConstruction) return true; }
  else if (b.underConstruction) return false;
  if (specOf(b.type).kind === 'mine' && (b.deposit ?? 0) === 0) return false;
  const r = jobResource(job);
  return r !== R.none && producedOf(b) === r;
}

/** cJobHandler::UpdateEnabled 0x80b9510: цели обнулить; работа включена, если есть её здание; rest — всегда 📖. */
export function updateEnabled(p: Province): void {
  for (const j of p.jobs) {
    j.unk18 = 0; j.unk14 = 0;
    j.unk10 = j.type === JOB_REST || p.buildings.some(b => isBuildingForJob(j.type, b)) ? 1 : 0;
  }
}

/** cJobHandler::Normalize 0x80b8d20: выключенным вес 0; незапертые включённые — вес·(10000 − Σзапертых)/Σнезапертых
 *  (Σ = 0 — делитель = число работ, ошибка игры: веса и так 0) 📖. */
export function normalizeJobs(p: Province): void {
  let avail = JOB_WEIGHT_MAX, sum = 0;
  for (const j of p.jobs) if (j.unk10) { if (j.flag) avail -= j.value; else sum += j.value; }
  if (avail < 0) avail = 0;
  if (sum === 0) sum = p.jobs.length;
  for (const j of p.jobs) {
    if (!j.unk10) j.value = 0;
    else if (!j.flag) j.value = Math.trunc((j.value * avail) / sum) & U16;
  }
}

// ------------------------------------------------------------------ кто свободен

/** Касты, у которых cMan vslot42 = 6 или 7 (жрецы JudasPriest*: 6, верховный — 7) — наместник их не трогает 📖
 *  (cMan_JudasPriest::vslot42; у BigVampire/Vampire тоже 6, у ChPriest 7 — но они не работники). */
const PRIEST: ReadonlySet<number> = new Set([C.JudasPriest, C.JudasPriest2, C.JudasPriest3, C.JudasPriest4, C.JudasPriest5]);
/** Tent и RoadStone_* (cBld_Tent/cBld_RoadStone::vslot34 — «не выгонять») 📖. */
const KEEP_INSIDE: ReadonlySet<number> = new Set(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E'].map(typeOf));

/** cJobHandler::IsFreeWorker 0x80b9080: жив; не в Tent/RoadStone; работник; не жрец; при anyAssigned = false — ещё и не
 *  назначен (vslot 0xf0 = 0) 📖. Проверка «идёт в Tent/RoadStone» (mode 1, +0x174) — поля нет в сохранении ❓ (не делается). */
export function isFreeWorker(p: Province, m: Man, anyAssigned: boolean, bld: BldOf = i => buildingByIndex(p, i)): boolean {
  if (!alive(m)) return false;
  const inside = bld(m.building);
  if (inside && KEEP_INSIDE.has(inside.type)) return false;
  if (!isWorker(m) || PRIEST.has(m.casteField)) return false;
  return anyAssigned || !bld(m.workBuilding ?? 0); // = workBuildingOf (работник — проверено выше)
}

/** cJobHandler::CountFreeMen 0x80b9180: свободные (не назначенные) одиночки владельца по кастам (+0xb3) 📖. */
export function countFreeMen(p: Province, bld?: BldOf): number[] {
  const n = new Array<number>(C.none).fill(0);
  for (const m of p.men[p.owner]?.singles ?? []) if (isFreeWorker(p, m, false, bld)) n[m.casteField]++;
  return n;
}

/** Постройка по хэндлу (как buildingByIndex: 0 — нет, иначе первая в списке с этим хэндлом). */
type BldOf = (index: number) => Building | undefined;
/** Этап 72 (замечание 42, скорость): словарь хэндл → первая постройка списка на один Governor_Run. Внутри прохода наместника
 *  список построек и их хэндлы не меняются (назначение, снятие, «на работу», «скучающие» трогают только людей и слоты построек),
 *  поэтому ответ тот же, что у buildingByIndex (поиск по списку на каждого человека — было люди × постройки). */
function buildingsOf(p: Province): BldOf {
  const by = new Map<number, Building>();
  for (const b of p.buildings) if (!by.has(b.index)) by.set(b.index, b);
  return i => (i === 0 ? undefined : by.get(i));
}

// ------------------------------------------------------------------ раздача (Governor_Run)

/** Школы (vslot41), казармы (vslot42) по типам; размер школы для Governor_SendToSchools (типы 0x18/0x1b/0x1d/0x1e — большие,
 *  0x14/0x17/0x1a/0x1f — средние, прочие — малые) 📖. */
const SCHOOL_A: ReadonlySet<number> = new Set(['School1', 'School2', 'School3', 'Schoolb1', 'Schoolb2', 'Schoolb3'].map(typeOf));
const BARRACK: ReadonlySet<number> = new Set(['Barrack1', 'Barracka1', 'Barracka2', 'Barrackb1', 'Barrackb2', 'Barrackb3'].map(typeOf));
const BIG: ReadonlySet<number> = new Set(['School3', 'Schoolb3', 'Barrackb3', 'Barracka1'].map(typeOf));
const MIDDLE: ReadonlySet<number> = new Set(['Barrackb2', 'School2', 'Schoolb2', 'Barracka2'].map(typeOf));
/** Рабов не снимают: Hall of Wonders (6), логова (8, 12) 📖. */
const KEEP_SLAVES: ReadonlySet<number> = new Set(['Armourer', 'Jaguarlair', 'Lamal'].map(typeOf));
/** cSchoolBuilding (vslot24): школы, казармы, дворец, логова, пирамиды 📖. */
const isSchoolClass = (b: Building): boolean => ['school', 'animal', 'pyramid'].includes(specOf(b.type).kind);

/** Состояние раздачи — глобалы оригинала: DAT_085a5b08 (есть Education Centre), DAT_085a5a60 (учатся по касте),
 *  курсоры списка людей DAT_085a5a4c (рабы) и DAT_085a5a48 (мастера). */
interface Run { st: GameState; p: Province; index: number; params: Params; ctx: SimContext; edu: boolean; taught: number[];
  men: Man[]; slaveCur: number; masterCur: number; bld: BldOf }

/** School_SlavesNeeded 0x81b9420 с записью: у пирамид count = min(count, рабов) пишется в здание (+0x228) 📖. */
export function slavesNeededOf(b: Building): number {
  const n = schoolSlavesNeeded(b.school?.educateCount ?? 0, b.assignedMen[C.Slave], teachesForever(b));
  if (b.school && !teachesForever(b)) b.school.educateCount = n;
  return n;
}

/** Governor_UnassignSlaves 0x80b9250: снять рабов (одиночки владельца, IsFreeWorker(1)), кроме Hall of Wonders и логов;
 *  в пирамидах/дворце остаются в пределах School_SlavesNeeded; в школах и казармах — все (без Education Centre) или
 *  единственный в пределах квоты касты; со стройки, снесённых и прочих — снимают всегда 📖. */
function unassignSlaves(r: Run): void {
  for (const m of r.men) {
    if (m.casteField !== C.Slave || !isFreeWorker(r.p, m, true, r.bld)) continue;
    const b = r.bld(m.workBuilding ?? 0); // = workBuildingOf (работник — isFreeWorker)
    if (!b) continue;
    if (!keepSlave(r, b)) unassign(r.p, m);
  }
}
function keepSlave(r: Run, b: Building): boolean {
  if (b.underConstruction || isDemolished(b)) return false;
  if (KEEP_SLAVES.has(b.type)) return true;
  if (!isSchoolClass(b)) return false;
  if (!SCHOOL_A.has(b.type) && !BARRACK.has(b.type)) return b.assignedMen[C.Slave] <= slavesNeededOf(b);
  const caste = educatedCaste(b);
  if (!r.edu) return true;
  if (b.assignedMen[C.Slave] === 1 && caste !== C.none) {
    r.taught[caste]++;
    if (r.taught[caste] <= r.p.eduQuota[caste]) return true;
    r.taught[caste] = r.p.eduQuota[caste];
  }
  return false;
}

/** Governor_UnassignMasters 0x80b9470: снять всех годных мастеров каст 20/14/15/19/8 📖. */
function unassignMasters(r: Run): void {
  const masters = new Set([C.Miner, C.Kezmuves, C.Farmer, C.Woodc, C.Builder]);
  for (const m of r.men) if (isFreeWorker(r.p, m, true, r.bld) && masters.has(m.casteField)) unassign(r.p, m);
}

/** Назначить (cProvince::vslot60) и отправить на работу (Man_GoToWork 0x80a02b0) 📖. */
function sendTo(r: Run, m: Man, b: Building): boolean {
  if (!assign(r.p, m, b, r.params)) return false;
  goToWork(r.st, r.index, m);
  return true;
}

/** Следующий свободный раб с курсора DAT_085a5a4c (курсор стоит на нём) или null. */
function nextFreeSlave(r: Run): Man | null {
  for (; r.slaveCur < r.men.length; r.slaveCur++) {
    const m = r.men[r.slaveCur];
    if (m.casteField === C.Slave && isFreeWorker(r.p, m, false, r.bld)) return m;
  }
  return null;
}

/** Governor_SendToSchools 0x80ba5d0 (только с Education Centre): по касте нужно = квота − уже учатся; доля больших школ,
 *  потом средних, потом малых (у малых — min(нужно − больших, малых): ошибка игры, средние не вычитаются); затем по зданиям
 *  в порядке списка — пустой школе (рабов не назначено) нужной касты по одному свободному рабу 📖. */
function sendToSchools(r: Run): void {
  if (!r.edu) return;
  r.slaveCur = 0;
  const big = new Array<number>(C.none).fill(0), mid = big.slice(), small = big.slice();
  const sizeOf = (b: Building) => (BIG.has(b.type) ? big : MIDDLE.has(b.type) ? mid : small);
  const empty = (b: Building) => !b.underConstruction && !isDemolished(b) && b.assignedMen[C.Slave] === 0 && educatedCaste(b) !== C.none;
  for (const b of r.p.buildings) if (empty(b)) sizeOf(b)[educatedCaste(b)]++;
  for (let c = 0; c < C.none; c++) {
    let need = r.p.eduQuota[c] - r.taught[c];
    if (need === 0) { big[c] = 0; mid[c] = 0; small[c] = 0; continue; }
    if (need <= big[c]) { big[c] = need; mid[c] = 0; small[c] = 0; continue; }
    need -= big[c];
    if (need <= mid[c]) { mid[c] = need; small[c] = 0; continue; }
    small[c] = Math.min(need, small[c]);
  }
  for (const b of r.p.buildings) {
    if (!empty(b)) continue;
    const m = nextFreeSlave(r);
    if (!m) return;
    const c = educatedCaste(b), arr = sizeOf(b);
    if (arr[c] === 0) continue;
    arr[c]--;
    sendTo(r, m, b);
    r.taught[c]++;
  }
}

/** cJobHandler::CalcJobQuotas 0x80b9590: мастера касты c — ⌊w·N_c/Σw её работ⌋, остаток по одному — работе с наименьшим
 *  M/(w·N_c/Σw) (первой при равенстве, порог 1978.0); рабы — ⌊w·N/Σw всех⌋, остаток — работе с наибольшим w·N/Σw − S 📖. */
export function calcJobQuotas(p: Province, free: readonly number[]): void {
  for (let c = 0; c < C.none; c++) {
    const mine = (j: Job) => c === C.Slave || jobWorker(j.type) === c;
    const total = p.jobs.filter(mine).reduce((s, j) => s + j.value, 0);
    if (total === 0) continue;
    const n = free[c];
    let sum = 0;
    if (c === C.Slave) {
      for (const j of p.jobs) { j.unk18 = Math.floor((j.value * n) / total); sum += j.unk18; }
      while (sum < n) {
        let best: Job | null = null, bestD = 0; // дефицит в долях 1/total: w·N − S·total
        for (const j of p.jobs) {
          const d = j.value * n - j.unk18 * total;
          if (j.value !== 0 && d > bestD) { best = j; bestD = d; }
        }
        if (!best) throw new Error('Province Info : Nem tudtam elosztani a maradekot');
        best.unk18++; sum++;
      }
      continue;
    }
    const jobs = p.jobs.filter(mine);
    for (const j of jobs) { j.unk14 = Math.floor((j.value * n) / total); sum += j.unk14; }
    while (sum < n) {
      let best: Job | null = null, bn = RATIO_START, bd = 1; // отношение M·total/(w·N) как дробь bn/bd
      for (const j of jobs) {
        if (j.value === 0) continue;
        const num = j.unk14 * total, den = j.value * n;
        if (num * bd < bn * den) { best = j; bn = num; bd = den; }
      }
      if (!best) throw new Error('Province Info : Nem tudtam elosztani a maradekot');
      best.unk14++; sum++;
    }
  }
}
const RATIO_START = 1978; // число: начальный минимум «dVar2 = 1978.0» в CalcJobQuotas (больше любого отношения)

/** cJobHandler::AssignMasters 0x80ba400: до k мастеров с курсора: на стройку — строители, иначе — каста по ресурсу здания
 *  (таблица 0x84c8f62); отказ AssignMan — стоп 📖. */
function assignMasters(r: Run, b: Building, k: number): number {
  let n = 0;
  for (; r.masterCur < r.men.length; r.masterCur++) {
    if (n >= k) return n;
    const m = r.men[r.masterCur];
    const fits = b.underConstruction ? m.casteField === C.Builder
      : !isDemolished(b) && m.casteField === (MASTER_BY_RESOURCE[producedOf(b)] ?? C.none);
    if (fits && isFreeWorker(r.p, m, false, r.bld)) {
      if (!sendTo(r, m, b)) return n;
      n++;
    }
  }
  return n;
}

/** cJobHandler::AssignSlaves 0x80ba510: до k рабов с общего курсора; отказ AssignMan — стоп 📖. */
function assignSlaves(r: Run, b: Building, k: number): number {
  let n = 0;
  for (; r.slaveCur < r.men.length; r.slaveCur++) {
    if (n >= k) return n;
    const m = r.men[r.slaveCur];
    if (isFreeWorker(r.p, m, false, r.bld) && m.casteField === C.Slave) {
      if (!sendTo(r, m, b)) return n;
      n++;
    }
  }
  return n;
}

const HALF = 0.5; // число: порог округления «acc ≥ 0,5» и ⌊acc + 0,5⌋ (FPU в режиме усечения) в SendMen2Buildings

/** cJobHandler::SendMen2Buildings 0x80b9840 📖: по каждой работе ≠ 8 её здания с весом 65535 − room; по убыванию веса
 *  (при равенстве — раньше в списке): каждому сначала 1 раб (пока < S), мастера — накопителем M·w/W (≥ 0,5 →
 *  min(⌊acc + 0,5⌋, room − рабов)); затем рабы — накопителем S·w/W − уже рабов. Курсор рабов общий на все работы,
 *  курсор мастеров — свой у работы. Возвращает работы, где не хватило мест (+0x1c, в сохранение не идёт). */
function sendMen2Buildings(r: Run): number[] {
  const short: number[] = [];
  r.slaveCur = 0;
  for (const j of r.p.jobs) {
    if (j.type === JOB_REST) continue;
    r.masterCur = 0;
    const nodes = r.p.buildings.filter(b => isBuildingForJob(j.type, b))
      .map(b => ({ b, wm: U16 - roomOf(b.type, r.params), ws: U16 - roomOf(b.type, r.params) }));
    if (nodes.length === 0) continue;
    const W = nodes.reduce((s, x) => s + x.wm, 0);
    let first = 0, acc = 0;
    const pick = (key: 'wm' | 'ws', list: typeof nodes) => list.reduce((best, x) => (x[key] > best[key] ? x : best), list[0]);
    while (W !== 0) {
      const x = pick('wm', nodes);
      if (x.wm === 0) break;
      if (x.ws !== 0 && first < j.unk18) { assignSlaves(r, x.b, 1); first++; }
      acc += (j.unk14 * x.wm) / W;
      if (acc >= HALF) {
        const room = (roomOf(x.b.type, r.params) - x.b.assignedMen[C.Slave]) >>> 0;
        const want = Math.trunc(acc + HALF);
        acc -= assignMasters(r, x.b, want < room ? want : room);
      }
      x.wm = 0;
    }
    if (acc > HALF) short.push(j.type);
    acc = 0;
    const left = nodes.slice();
    while (left.length && W !== 0) {
      const x = pick('ws', left);
      if (x.ws === 0) break;
      acc = (j.unk18 * x.ws) / W + acc - x.b.assignedMen[C.Slave];
      if (acc >= HALF) acc -= assignSlaves(r, x.b, Math.trunc(acc + HALF));
      left.splice(left.indexOf(x), 1);
    }
    if (acc > HALF) short.push(j.type);
  }
  boringMen(r);
  return short;
}

/** Хвост SendMen2Buildings: «скучающие» (свободные неназначенные одиночки владельца), если у провинции есть особая клетка
 *  (+0x40f78/7c ≠ −1). Открытая провинция (realMode): клетка — тайл 0x2aa/0x299 карты (cProvince::vslot1), люди идут к
 *  ближайшему свободному месту у неё (FUN_08151160; в порте — к самой клетке ❓, поиск места — этап 8). Закрытая: поле
 *  после загрузки = (0, 0) (конструктор cProvince из потока) — «задано»; люди выходят из здания и теряют место
 *  (+0xfc = 0, +0x100 = 0, x = y = −1) 📖 — при входе их расставит FUN_081ca040. Что клетка в закрытой провинции после
 *  посещения (остаётся от карты) — порт не помнит, считает (0, 0) ❓. */
function boringMen(r: Run): void {
  const open = r.st.screen.kind === 'province' && r.st.screen.province === r.index;
  const t = open ? r.ctx.terrain?.(r.index) ?? null : null;
  const cell = t ? specialCell(t) : null;
  if (open && !cell) return;
  for (const m of r.men) {
    if (!isFreeWorker(r.p, m, false, r.bld)) continue;
    if (cell) { sendToCell(r.st, r.index, m, cell); continue; }
    if (m.building !== 0) leaveBuildingClosed(r.p, m);
    m.voidPosReason = VOID_REASON.born; m.unk100 = 0; m.x = NO_POS; m.y = NO_POS;
  }
}
const NO_POS = 0xffff; // число: «нет места» x = y = 0xffff (Man_SetPos(-1, -1))

/** Governor_Run 0x80ba970 📖 governor-jobs.md: только владелец < 11 и наместник включён (+0x1c). Education Centre — дворец
 *  с upgraded (cBld_Bossbld::vslot26); без него квоты обучения = 0, с ним — 0 у каст, которым не учит ни одно здание.
 *  Затем: снять (рабов, потом мастеров), школы, включённость, нормировка, свободные; есть — квоты и раздача.
 *  Возвращает работы, где не хватило мест (для панели; в сохранение не идёт). */
export function governorRun(st: GameState, index: number, ctx: SimContext): number[] {
  const p = st.save.game.realm.provinces.items[index];
  if (p.owner >= TRIBES || !p.governorOn) return [];
  const edu = p.buildings.some(b => b.type === T.Bossbld && !!b.upgraded);
  if (!edu) p.eduQuota.fill(0);
  else {
    const taught = new Set(p.buildings.map(educatedCaste));
    for (let c = 0; c < C.none; c++) if (!taught.has(c)) p.eduQuota[c] = 0;
  }
  const r: Run = { st, p, index, params: ctx.params, ctx, edu, taught: new Array<number>(C.none).fill(0),
    men: [...(p.men[p.owner]?.singles ?? [])], slaveCur: 0, masterCur: 0, bld: buildingsOf(p) };
  unassignSlaves(r);
  unassignMasters(r);
  sendToSchools(r);
  updateEnabled(p);
  normalizeJobs(p);
  const free = countFreeMen(p, r.bld);
  if (!free.some(n => n > 0)) return [];
  calcJobQuotas(p, free);
  return sendMen2Buildings(r);
}
const TRIBES = 11; // число: племён (owner < 0xb — не «никто»)

/** Governor_Enable 0x80ba300 (кнопка Province Info «Enable governor»): включить; веса = раскладка рабов (раб на работе —
 *  +1 каждой работе, которой подходит его здание; свободный — +1 работе 8); сразу раздача 📖. */
export function governorEnable(st: GameState, index: number, ctx: SimContext): void {
  const p = st.save.game.realm.provinces.items[index];
  p.governorOn = 1;
  for (const j of p.jobs) j.value = 0;
  for (const m of p.men[p.owner]?.singles ?? []) {
    if (m.casteField !== C.Slave) continue;
    const b = workBuildingOf(p, m);
    for (const j of p.jobs) if (b ? isBuildingForJob(j.type, b) : j.type === JOB_REST) j.value = (j.value + 1) & U16;
  }
  governorRun(st, index, ctx);
}

/** Выключить наместника (+0x1c = 0) и снять замки ползунков (cJobHandler::UnlockAll 0x80b9060) 📖. */
export function governorDisable(p: Province): void {
  p.governorOn = 0;
  for (const j of p.jobs) j.flag = false;
}

export type { Params };
