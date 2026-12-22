// Жрец-заклинатель в автомате cMan (этап 9, stages/9-magic/out/mechanics.md §2, §4): приказы CastSelf/CastAt/CastAtPoint
// (userCmd 0xc/0xa/0xb → FUN_080a9e60/080aa030/080aa230), ветка mode 11 Cast в cMan::Process 0x80a6630…, автоцель vslot13,
// BloodThirst 0x12/0x17, охрана 7 (статусы 4, 0xd, 0x19), событие 8 анимации (Spell_Finish), смерть (FUN_080a6cc0).
// Объект заклинания (cSpell) — у модуля магии, за швом ядра SpellCaster (MoveCtx.spells); здесь — только жрец, ufoList и
// тело людей для заклинаний (SpellBody). Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { IS_LEADER_CASTE, type Man, type SpellAim, type SpellBody } from '../core/index.ts';
import { spellHit } from './damage.ts';
import { addBonus, addHideTime, addHp, addMeleeRes, addMissileRes, blind, clearStun, isAlive, setMagicRes, setPoison, stun } from './fighter.ts';
import { freeCell, inMen, manAt, moveInGrid } from './grid.ts';
import { cloneAsCaste, transferMan } from './capture.ts';
import { freePositions } from './route.ts';
import { FLAGS, lookAll, postCastingLook, seeNow, takeCasting } from './look.ts';
import { MODE, fightOf, liveOf, provLive, resetLive, type UserCmd } from './live.ts';
import { appear, fighterFor, goToWork, setDoing, speedNow, type MoveCtx } from './move.ts';
import { dequeue } from './requests.ts';
import { construct, place, recalcNew } from './drop.ts';
import { cmdStop, groupOf, kill, removeFromTeam } from './squad.ts';
import { FST, attackTargetOf, chase, defend, dropRoute, face, isCaster } from './fight.ts';
import { dirTo, manToMapCell, mapIndex } from './grid.ts';
import { addLightning } from './lightning.ts';
import { takeItem } from './pickup.ts';
import { setMaster } from './jaguar.ts';

/** Коды приказа «колдовать» userCmd (FUN_080a90d0 / 080a9110 / 080a90a0) 📖. */
export const CMD_CAST = { man: 0xa, point: 0xb, self: 0xc } as const; // число: коды userCmd
const DOING_CAST = 7; // число: doing 7 — анимация заклинания (*_cast.idx)
const EV_SPELL_END = 8; // число: бит события анимации «Spell_Finish» (.idx, столбец 3)
const GHOST = 10; // число: doing 10 — призрак
const C_CHPRIEST = 27; // число: каста cMan_ChPriest (автоцель vslot13 её пропускает)
const SPHERE_NATURE = 3; // число: жрец Природы сам не нападает (vslot13)
const STAT_CAP = 0xff; // число: GetRange & 0xff — радиус немедленной проверки байтом
const CTOR_DIR = 4; // число: dir := 4 в конструкторах cMan_Shadow / cMan_Stonewarrior
const CTOR_FIXED: ReadonlySet<number> = new Set([3, 4]); // число: касты Shadow, Stonewarrior (dir 4, poisonImmune 1) — как createMan экономики

const byIdx = (c: MoveCtx, i: number): Man | null => (i ? c.g.byIndex.get(i) ?? null : null);

/** Тело людей для заклинаний над кадром боя (шов SpellBody) — одно на MoveCtx 📖 (функции Man_* — fighter.ts, damage.ts). */
export function bodyOf(c: MoveCtx): SpellBody {
  if (c.body) return c.body;
  const f = (m: Man) => fighterFor(c, m);
  const stop = (x: { man: Man }) => cmdStop(x.man);
  const body: SpellBody = {
    man: i => byIdx(c, i),
    at: (x, y) => (inMen(c.g, x, y) ? manAt(c.g, x, y) : null),
    anim: m => { const mv = liveOf(m).mv; return { frame: mv.frame, endFrame: mv.endFrame, stepAcc: mv.stepAcc }; },
    vision: m => liveOf(m).rt.vision,
    spellHit: (v, casterIdx, sphere, d) => {
      const cm = byIdx(c, casterIdx);
      const r = spellHit(f(v), { sphere, caster: cm && cm.doing !== GHOST ? f(cm) : null }, d, c.env, c.world);
      if (r) c.emit?.({ type: 'manHit', province: c.province, attacker: casterIdx, victim: v.index, damage: r.damage, kind: 'spell', killed: r.killed, x: v.x, y: v.y });
    },
    addBonus: (m, st, n) => addBonus(f(m), st, n, c.env),
    addMeleeRes: (m, n) => addMeleeRes(f(m), n, c.env),
    addMissileRes: (m, n) => addMissileRes(f(m), n, c.env),
    setMagicRes: (m, n, sphere) => setMagicRes(f(m), n, sphere, c.env),
    blind: (m, n) => blind(f(m), n, stop),
    stun: (m, n) => stun(f(m), n, stop),
    clearStun: m => clearStun(f(m)),
    addHideTime: (m, n) => addHideTime(f(m), n),
    hide: m => { const rt = liveOf(m).rt; return { hideTime: rt.hideTime, revealTime: rt.revealTime }; }, // +0xe0 / +0xe4 (М3, этап 41)
    createMan: (x, y, caste, tribe) => {
      if (!inMen(c.g, x, y) || !freeCell(c.g, x, y)) return null; // CreateMan: занята или непроходима (клетка рамки — тоже ❓)
      const m = construct(c, caste, tribe, x, y);
      if (CTOR_FIXED.has(caste)) { m.dir = CTOR_DIR; m.poisonImmune = 1; }
      recalcNew(c, m);
      resetLive(m);
      place(c, m);
      c.relink?.();
      goToWork(c, m); // Man_PlaceOnMap 0x8095860 (CreateManAt vslot55 0x81d79b0, realMode) → Man_GoToWork: SetDoing(0) — кадр 0 анимации стояния (этап 27, ✅ nature6: ягуары endFrame 12 с кадра создания)
      appear(c, m); // Man_PlaceOnMap: после Man_GoToWork — cProvince::Appear (cMan.c 1139…1142): «в лесу» по клетке (этап 87, Б)
      return m;
    },
    setMaster: (m, master) => setMaster(m, master), // cMan_Jaguar +0x20c (FUN_08240000) — этап 41
    setDoing: (m, d) => { setDoing(c, m, d); },
    die: m => kill(c, m),
    giveItem: (m, it) => takeItem(c, m, it), // FUN_080a8120 + FUN_080a81f0 (герои и награды миссий: Finish М2…М10)
    currentSpell: m => fightOf(m).spell ?? 0,
    detach: (m, id) => { const ft = fightOf(m); if (ft.spell === id) ft.spell = 0; },
    order: (m, button, kind, aim) => {
      if (!isAlive(m)) return;
      const ft = fightOf(m), lv = liveOf(m);
      ft.spellNo = button; // SelectSpell FUN_080a9060
      if (lv.rt.stunTimer) return; // CastSelf/CastAt/CastAtPoint: оглушённому — ничего
      const cmd = kind === 'self' ? CMD_CAST.self : kind === 'man' ? CMD_CAST.man : CMD_CAST.point;
      lv.mv.userCmd = { cmd, man: aim.man, x: aim.x, y: aim.y, flag: true };
    },
    addHp: (m, n) => addHp(f(m), n, c.env),
    setPoison: (m, n) => setPoison(f(m), n),
    cloneAsCaste: (m, caste) => {
      if (!isAlive(m)) return m;
      leaveTeam(c, m); // Man_Die старого (FUN_080974d0): выход из отряда — как при смерти ❓ (прочее Man_Die не делается)
      return cloneAsCaste(c, m, caste);
    },
    setTribe: (m, tribe) => { transferMan(c, m, tribe, false); goToWork(c, m); }, // vslot45(m, t, 0); realMode → Man_GoToWork
    teleport: (m, x, y) => { liveOf(m).mv.userCmd = { cmd: CMD_TELEPORT, x, y, flag: false }; }, // UserCmd_Clear; userCmd 4
    lookAll: (x, y, r, mask) => lookAll(c.g, x, y, r, FLAGS.seen, mask, provLive(c.p)),
    mapCell: (x, y) => { // cSpell_Stars3::vslot8: X < 0 || X >= W || Y < 0 || Y >= H → нет (без поправки нечётной строки)
      if (x < 0 || y < 0) return null; // ❓ отрицательные: у оригинала индекс таблицы DAT_0865a420 вне её — не бывает в провинции
      const k = manToMapCell(x, y);
      return k.x < 0 || k.y < 0 || k.x >= c.g.W || k.y >= c.g.H ? null : c.g.map[mapIndex(c.g, k.x, k.y)];
    },
  };
  return (c.body = body);
}

/** Выход из отряда как при смерти (FUN_080a7870 у подчинённого; у командира — каждого подчинённого с головы) 📖. */
function leaveTeam(c: MoveCtx, m: Man): void {
  if (!IS_LEADER_CASTE[m.caste]) { removeFromTeam(c, m); return; }
  const g = groupOf(c, m);
  while (g && g.members.length) removeFromTeam(c, g.members[0]);
}

/** Команда Man_Teleport (userCmd 4) — Man_ProcessUserCommand case 4 → FUN_080a9bb0 📖 (cMan.c 0x80a9bb0): mode 9, молния
 *  cLightningUFO на старой клетке (в хвост ufoList — lightning.ts, этап 23), FUN_0809c5e0 (путь и цель-точка сняты),
 *  цель := клетка, findRouteCounter := 0. */
export const CMD_TELEPORT = 4; // число: код userCmd «телепорт» (Man_Teleport 0x80a8b20)
export function teleportOrder(c: MoveCtx, m: Man, x: number, y: number): void {
  const lv = liveOf(m), mv = lv.mv;
  lv.rt.mode = MODE.teleport;
  addLightning(c, m.x, m.y);
  dropRoute(mv);
  mv.destX = x; mv.destY = y; mv.findRouteCounter = 0;
}

/** Ветка mode 9 cMan::Process (cMan.c ~11628) 📖: FUN_08151160(dest, need 1, mode 1, без построек) — первое свободное место
 *  волной от клетки (сама клетка не берётся); есть — prov.vslot34 (перенести, Step 0x81d20c0), молния cLightningUFO в новой
 *  клетке (lightning.ts); нет — «Teleport is unsuccessful», остаётся. Затем Man_GoToWork(0). Шестой аргумент FUN_08151160 (0) — радиус по умолчанию ❓. */
export function teleportMode(c: MoveCtx, m: Man): void {
  const mv = liveOf(m).mv;
  const at = freePositions(c.g, { x: mv.destX, y: mv.destY }, 1, 1, false)[0];
  if (at) { moveInGrid(c.g, m, at); appear(c, m); addLightning(c, at.x, at.y); } // Step не в соседнюю: Disappear + Appear (cProvince.c 24301) — «в лесу» по новой клетке (этап 87, Б)
  goToWork(c, m);
}

/** Узел заклинания в ufoList (шаг 11): cSpell::Process; нет шва — удалить. */
export function spellUfoStep(c: MoveCtx, id: number): boolean {
  return c.spells ? c.spells.process(c.s, c.province, id, bodyOf(c)) : true;
}

/** cMan_ChPriest::vslot29 0x8245040: convertTimer := *(u16*)0x84c8b4d (= 1 в .data, в selap нет ❓ — перезаписывается ли
 *  при загрузке, не проверено) перед созданием заклинания 📖. Прочим — ничего. */
const CHPRIEST_CONVERT = 1; // число: .data 0x84c8b4d
function convertTimer(m: Man): void {
  if (m.caste === C_CHPRIEST) liveOf(m).rt.convertTimer = CHPRIEST_CONVERT;
}

/** cMan_ChPriest::vslot52 0x8244fc0 (иезуит, этап 9; зовётся в конце анимации перед Man_ProcessUserCommand) 📖: второй
 *  запрос осмотра (+0x210) «готов» → CastAt(найденный) FUN_080a90d0 (не оглушён: userCmd := 10 с человеком; осмотр никого
 *  не нашёл — найденный 0 (FUN_0814aea0), тогда исполнитель только сбросит приказ в простой, ошибка CHPRIEST_IDLE_RESET);
 *  затем снова поставить осмотр «кто колдует» вокруг себя с задержкой 10. ✅ этап 27, сцена chpriest (кадр в кадр). */
const CHPRIEST_LOOK_DELAY = 10; // число: задержка FUN_08065e10(…, 10)
export function chPriestLook(c: MoveCtx, m: Man): void {
  const pc = provLive(c.p);
  const r = takeCasting(m, i => byIdx(c, i));
  if (r.ready && !liveOf(m).rt.stunTimer) liveOf(m).mv.userCmd = { cmd: CMD_CAST.man, man: r.found?.index ?? 0, flag: false }; // UserCmd_Clear
  postCastingLook(pc, m, CHPRIEST_LOOK_DELAY);
}

/** Удалить currentSpell (vslot0(3)) и забыть. */
function dropSpell(c: MoveCtx, m: Man): void {
  const ft = fightOf(m);
  if (ft.spell && c.spells) c.spells.destroy(c.s, c.province, ft.spell, bodyOf(c));
  ft.spell = 0;
}

/** FUN_080a6cc0(m, currentSpell, 1) — смерть жреца (FUN_080974d0) 📖: объект в ufoList — Cancel, иначе удалить; currentSpell := 0. */
export function releaseSpell(c: MoveCtx, m: Man): void {
  const ft = m.combat?.ft;
  if (!ft?.spell) return;
  const id = ft.spell;
  ft.spell = 0;
  c.spells?.release(c.s, c.province, id, bodyOf(c));
}

/** prov.vslot37: заклинание — в хвост ufoList 📖. */
function insertSpell(c: MoveCtx, m: Man): void {
  const id = fightOf(m).spell ?? 0;
  if (!id || !c.spells) return;
  c.spells.insert(c.s, c.province, id);
  (provLive(c.p).ufos ??= []).push({ spell: id });
}

/** Spell_Finish в конце анимации, если события 8 не было (mode 11 0x19, BloodThirst 0x17, охрана 0x19) 📖. */
function finishIfNoEvent(c: MoveCtx, m: Man): void {
  const ft = fightOf(m);
  if (!(ft.events & EV_SPELL_END) && ft.spell && c.spells) c.spells.finish(c.s, c.province, ft.spell, bodyOf(c));
}

/** Событие 8 кадра анимации (Man_AttackStep 0x80a04b0): Spell_Finish(currentSpell). Событие 4 (StartConc) в анимациях
 *  каст не встречается (mechanics.md §1.5) — не делается. */
export function spellEvent(c: MoveCtx, m: Man): void {
  const ft = fightOf(m);
  if (ft.spell && c.spells) c.spells.finish(c.s, c.province, ft.spell, bodyOf(c));
}

/** Перезарядка после заклинания охраны/BloodThirst: PRIEST_GUARD_DELAY у каст 0, 21…24, VAMPIRE_GUARD_DELAY у 38,
 *  VAMPIREKING_GUARD_DELAY у 39; прочим — без изменений 📖. */
function guardDelay(c: MoveCtx, m: Man): void {
  const rt = liveOf(m).rt, P = c.params;
  if (m.caste === 0 || (m.caste >= 21 && m.caste <= 24)) rt.cooldown = P.PRIEST_GUARD_DELAY; // число: касты жрецов
  else if (m.caste === 38) rt.cooldown = P.VAMPIRE_GUARD_DELAY; // число: каста Vampire
  else if (m.caste === 39) rt.cooldown = P.VAMPIREKING_GUARD_DELAY; // число: каста BigVampire
}

/** Немедленная проверка «цель в GetRange» (FUN_08065bc0, тип 6, радиус — байт; `flags`: mode 11 — 0x10000 «жив», охрана и
 *  BloodThirst — 0x50000 «жив и виден») 📖. */
function spellReach(c: MoveCtx, m: Man, t: Man, flags: number): boolean {
  const id = fightOf(m).spell ?? 0;
  if (!id || !c.spells) return false;
  return seeNow(provLive(c.p), m.x, m.y, c.spells.range(c.s, c.province, id, bodyOf(c)) & STAT_CAP, t, flags);
}

/** Заклинание 1-й кнопки на врага `t` (vslot13 0x809d910 / охрана 0x80a4d2c) 📖: dest и attackTarget временно — на врага;
 *  старый currentSpell удалить; spellNo := 0 (vslot31), vslot29, spellNo вернуть; маны (сфера жреца) мало — удалить.
 *  Возврат: currentSpell есть и маны хватает. */
function autoSpell(c: MoveCtx, m: Man, t: Man, keepTarget: boolean): boolean {
  const lv = liveOf(m), ft = fightOf(m), mv = lv.mv;
  const dx = mv.destX, dy = mv.destY, at = ft.attackTarget, no = ft.spellNo ?? 0;
  mv.destX = t.x; mv.destY = t.y;
  ft.attackTarget = t.index;
  dropSpell(c, m);
  ft.spellNo = 0;
  const r = c.spells?.create(c.s, c.province, m, 0, { man: t.index, x: t.x, y: t.y }, 'caster', bodyOf(c)) ?? null;
  convertTimer(m);
  ft.spell = r?.id ?? 0;
  ft.spellNo = no; mv.destX = dx; mv.destY = dy;
  if (!keepTarget) ft.attackTarget = at;
  if (r && !r.enough) { dropSpell(c, m); return false; }
  return true;
}

/** Дальность заклинания 1-й кнопки жреца — пробный объект из FUN_080afdd0 (0x80aff75…0x80aff9e) 📖: spellNo := 0 (vslot31),
 *  vslot29 создаёт объект с целью `target`, его GetRange (vslot6), объект удалён; spellNo и attackTarget жреца возвращаются (здесь
 *  не меняются — цель уходит аргументом), currentSpell не трогается. Следы пробы, как у оригинала: конструктор Soul1 тратит 1 вызов
 *  ГСЧ, деструктор пишет cSpellStat. Нет магии (заглушка) — 0. */
export function probeRange(c: MoveCtx, m: Man, target: number): number {
  const mv = liveOf(m).mv, body = bodyOf(c);
  const r = c.spells?.create(c.s, c.province, m, 0, { man: target, x: mv.destX, y: mv.destY }, 'caster', body);
  if (!r) return 0;
  const range = c.spells!.range(c.s, c.province, r.id, body);
  c.spells!.destroy(c.s, c.province, r.id, body);
  return range;
}

/** vslot13: колдун (кроме иезуита и жреца Природы) нашёл врага — заклинание 1-й кнопки; маны нет — не нападает 📖. */
export function lookAutoSpell(c: MoveCtx, m: Man, t: Man): boolean {
  if (!isCaster(m) || m.caste === C_CHPRIEST || m.sphere === SPHERE_NATURE) return true;
  return autoSpell(c, m, t, false);
}

/** Охрана без дела (0xd), решено атаковать: колдуну — заклинание 1-й кнопки (attackTarget уже враг); маны нет — цель
 *  стрелка снята, атаки нет 📖. */
export function guardAutoSpell(c: MoveCtx, m: Man, t: Man): boolean {
  if (isCaster(m)) return autoSpell(c, m, t, true);
  return true;
}

/** BloodThirst 0x12 колдуна с заклинанием: цель в GetRange (видна) — поворот, смотрит — в ufoList, 0x17, doing 7 📖.
 *  null — заклинания нет или цель не в дальности (дальше — как у бойца: подход). */
export function bloodThirstCast(c: MoveCtx, m: Man, t: Man): boolean | null {
  if (!isCaster(m) || !fightOf(m).spell || !spellReach(c, m, t, FLAGS.seen)) return null;
  if (face(m, dirTo(m, t))) { insertSpell(c, m); liveOf(m).rt.status = FST.btCast; setDoing(c, m, DOING_CAST); }
  return true;
}
/** BloodThirst 0x17: Spell_Finish (если события не было), перезарядка; нападение кончилось 📖. */
export function bloodThirstCastEnd(c: MoveCtx, m: Man): void {
  finishIfNoEvent(c, m);
  guardDelay(c, m);
}

/** Охрана, статус 4: колдун с заклинанием, цель в GetRange (видна) — поворот; смотрит — в ufoList, 0x19, doing 7, путь
 *  снят; findRouteCounter 0. false — не колдует (дальше — путь бойца) 📖. */
export function guardCast(c: MoveCtx, m: Man, t: Man): boolean {
  if (!isCaster(m) || !fightOf(m).spell || !spellReach(c, m, t, FLAGS.seen)) return false;
  const lv = liveOf(m);
  if (face(m, dirTo(m, t))) { insertSpell(c, m); lv.rt.status = FST.guardCast; setDoing(c, m, DOING_CAST); dropRoute(lv.mv); }
  lv.mv.findRouteCounter = 0;
  return true;
}
/** Охрана 0x19: Spell_Finish (если не было), status 0xd, перезарядка 📖. */
export function guardCastEnd(c: MoveCtx, m: Man): void {
  finishIfNoEvent(c, m);
  liveOf(m).rt.status = FST.stand;
  guardDelay(c, m);
}

/** Исполнители приказа «колдовать» (FUN_080a9e60 / 080aa030 / 080aa230) 📖: spellNo = −1 — в простой; mode 11, status 4;
 *  на человека / в точку — шаг и запрос пути сняты; без цели — dest := своя клетка; attackTarget — человек или 0; dest —
 *  клетка (в точку); старый currentSpell удалить; vslot29; spellNo := 0 (ошибка SPELLNO_RESET — так в игре); маны (сфера
 *  заклинания) мало — удалить, игроку предупреждение. Режим 11 без заклинания уходит в простой на ветке Cast. */
export function castOrder(c: MoveCtx, m: Man, u: UserCmd): void {
  const lv = liveOf(m), rt = lv.rt, mv = lv.mv, ft = fightOf(m);
  if ((ft.spellNo ?? 0) === -1) { goToWork(c, m); return; }
  if (u.cmd === CMD_CAST.man) { const t = byIdx(c, u.man ?? 0); if (!t || !isAlive(t)) return; } // Man_ProcessUserCommand: цель жива
  rt.mode = MODE.cast; rt.status = FST.attack;
  if (u.cmd === CMD_CAST.self) { ft.attackTarget = 0; mv.destX = m.x; mv.destY = m.y; }
  else {
    dropRoute(mv); dequeue(c.p, m, true);
    ft.attackTarget = u.cmd === CMD_CAST.man ? u.man ?? 0 : 0;
    if (u.cmd === CMD_CAST.point) { mv.destX = u.x ?? -1; mv.destY = u.y ?? -1; }
  }
  mv.findRouteCounter = 0;
  dropSpell(c, m);
  const r = c.spells?.create(c.s, c.province, m, ft.spellNo ?? 0, { man: ft.attackTarget, x: mv.destX, y: mv.destY }, 'spell', bodyOf(c)) ?? null;
  convertTimer(m);
  ft.spellNo = 0; // vslot31
  ft.spell = r?.id ?? 0;
  if (r && !r.enough) {
    dropSpell(c, m);
    if (m.tribe === c.env.playerTribe) c.emit?.({ type: 'warning', text: 'warning_castmana' }); // cWarningMsg, ключ sdb этапа 1
  }
}

/** Ветка mode 11 Cast cMan::Process 📖 (objdump 0x80a6630…): нет currentSpell — в простой. Status 4: цель-человек жива —
 *  dest := её клетка, немедленная проверка «в GetRange» (флаг «жив» — невидимую можно); иначе Δx² + ⌊Δy²/4⌋ < R²
 *  (беззнаково) до dest. Не в дальности — шаг к dest (FUN_080a0ae0, dest восстанавливается); в дальности — смотрит на dest
 *  или стоит в ней: в ufoList, 0x19, doing 7; иначе поворот на 45°. 0x19 — Spell_Finish (если события 8 не было), простой.
 *  9/0xa/0xb — Man_Defend (кончил — 0xd); 0xd — скорость ≠ 0 → 4. */
export function castMode(c: MoveCtx, m: Man): void {
  const lv = liveOf(m), rt = lv.rt, mv = lv.mv, ft = fightOf(m);
  if (!ft.spell || !c.spells) { goToWork(c, m); return; }
  switch (rt.status) {
    case FST.attack: {
      const t = attackTargetOf(c, m);
      let near: boolean;
      if (!t) {
        const dx = mv.destX - m.x, dy = mv.destY - m.y;
        const R = c.spells.range(c.s, c.province, ft.spell, bodyOf(c));
        near = ((dx * dx + Math.trunc((dy * dy) / 4)) >>> 0) < (Math.imul(R, R) >>> 0); // число: ⌊Δy²/4⌋ (sar 2)
      } else {
        mv.destX = t.x; mv.destY = t.y;
        near = spellReach(c, m, t, FLAGS.alive);
      }
      if (!near) {
        const x = mv.destX, y = mv.destY;
        chase(c, m, x, y);
        mv.destX = x; mv.destY = y;
        return;
      }
      const want = dirTo(m, { x: mv.destX, y: mv.destY });
      if (((m.dir - want) & 7) === 0 || (m.x === mv.destX && m.y === mv.destY)) { // число: & 7 — направление
        insertSpell(c, m);
        rt.status = FST.guardCast;
        setDoing(c, m, DOING_CAST);
      } else face(m, want);
      return;
    }
    case FST.guardCast:
      finishIfNoEvent(c, m);
      goToWork(c, m);
      return;
    case FST.defend: case FST.defFace: case FST.defHit:
      if (!defend(c, m)) rt.status = FST.stand;
      return;
    case FST.stand:
      if (speedNow(c, m) !== 0) rt.status = FST.attack;
      return;
  }
}

