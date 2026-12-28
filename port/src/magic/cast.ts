// Жизнь объекта заклинания для автомата жреца (шов ядра SpellCaster; жрец — модуль боя, combat/cast.ts) —
// stages/9-magic/out/mechanics.md §1.3 (конструкторы базы, cSpell::Process), §1.6 (отмена, деструктор, статистика),
// §2.2 (vslot29), §2.3 (проверка маны приказа), §2.6 (Spell_Finish), §4 (место в кадре: ufoList, шаг 11).
// Команда cast (приказ игрока/ИИ) — проверка и приказ жрецу через тело (SpellBody.order). Пометки: ✅ эталон, 📖 код, ❓.

import type { Command, GameState, Man, Params, Province, SimContext, SpellAim, SpellBody, SpellCaster } from '../core/index.ts';
import { PHASE, casterOf, withPhaseHook, type ActiveSpell, type SpellClass, type SpellWorld } from './base.ts';
import { cellPix, manPix, spriteFrames, vecLen } from './geometry.ts';
import { getMana, manaXp, spendMana } from './mana.ts';
import { addXp, alive, DOING_GHOST, manByIndex } from './men.ts';
import { AIM, aimOf, buttonOf, knowsSpell, spellCost, spellInfo, spellOfButton } from './spells.ts';

/** Живое состояние провинции у магии: объекты cSpell по порядку создания, следующий номер. */
export interface ProvinceMagic { spells: ActiveSpell[]; next?: number }

declare module '../core/save/types.ts' {
  interface Province { magic?: ProvinceMagic }
}

declare module '../core/command.ts' {
  interface EventMap {
    /** Объект заклинания создан (vslot29 → cSpell::cSpell → FUN_08157320: SetPhase(0) — звук ячейки 0); в ufoList ещё нет
     *  (этап 40, кусок Г: звук фазы 0 — здесь, а не при вставке). */
    spellCreated: { province: number; spell: number; caster: number; tribe: number; id: number };
    /** Заклинание встало в ufoList: жрец начал анимацию doing 7. */
    spellStarted: { province: number; spell: number; caster: number; tribe: number; id?: number };
    /** Spell_Finish: мана списана, жрецу опыт. */
    spellCast: { province: number; spell: number; caster: number; tribe: number; cost: number; xp: number; id?: number };
    /** Отмена (vslot10): не хватило маны в Spell_Finish, заклинатель погиб/ушёл. */
    spellCancelled: { province: number; spell: number; caster: number; tribe: number; reason: 'mana' | 'caster' };
    /** Объект удалён (деструктор): `damage` — totalDamage +0x34c. */
    spellEnded: { province: number; spell: number; caster: number; tribe: number; damage: number; id?: number };
    /** SetPhase FUN_08158d30 в шаге объекта (vslot8 класса): звук фазы FUN_08159430 (этап 21). id — номер объекта. */
    spellPhase: { province: number; spell: number; id: number; phase: number };
  }
}

export const magicOf = (p: Province): ProvinceMagic => (p.magic ??= { spells: [] });

/** Реестр классов (номер → класс; по умолчанию SPELL_CLASSES; тесты могут подменить). */
export type SpellClasses = Readonly<Partial<Record<number, SpellClass>>>;

const SPHERE_NONE = 5; // число: сфера «нет» (вампиры, иезуит) — без проверки и списания маны
const STAT_TRIBES = 11, STAT_SPELLS = 34, STAT_REC = 8, U32 = 4; // число: cSpellStat 11 племён × 34 номера × {count, damage} u32
const DIR_SCALE = 100; // число: dir = (target − start)·100 / L (конструктор «точка» 0x8156db0)
const VISION_RANGE = 3; // число: cSpell::vslot6 0x8158d00 — 3·обзор − 3

function worldOf(s: GameState, province: number, P: Params, ctx: Pick<SimContext, 'rng' | 'emit'>, body: SpellBody): SpellWorld | null {
  const p = s.save.game.realm.provinces.items[province];
  return p ? { s, p, province, P, rng: ctx.rng, emit: e => ctx.emit(e), body } : null;
}
const find = (w: SpellWorld, id: number): ActiveSpell | null => w.p.magic?.spells.find(x => x.id === id) ?? null;
const ev = (w: SpellWorld, sp: ActiveSpell) => ({ province: w.province, spell: sp.no, caster: sp.caster, tribe: sp.tribe });

/** cSpell::cSpell + конструктор класса 📖 §1.3: totalDamage 0, жрец, сфера, племя жреца, phase 0, frame 0, animFrames —
 *  кадров .sp0; start = pos = пиксель жреца (со сдвигом идущего); цель — человек (пиксель со сдвигом), точка (пиксель
 *  клетки без сдвига; dir = (target − start)·100 / L), нет. Затем класс: cost = <Spell>_MannaCost и свои поля. */
export function createSpell(w: SpellWorld, cls: SpellClass, no: number, caster: Man, aim: SpellAim): ActiveSpell {
  const info = spellInfo(no)!;
  const m = (w.p.magic ??= { spells: [] });
  const id = (m.next = (m.next ?? 0) + 1);
  const st = manPix(caster, w.body);
  const sp: ActiveSpell = {
    id, no, sphere: info.sphere, tribe: caster.tribe, caster: caster.index, target: 0,
    startX: st.x, startY: st.y, targetX: 0, targetY: 0, dirX: 0, dirY: 0, posX: st.x, posY: st.y,
    flightMode: 0, flightSteps: 0, flightAccel: 0, flightSpeed: 0, flightProgress: 0, flightFromX: 0, flightFromY: 0,
    spTurn: 0, spX: 0, spY: 0, spLeg: 0, spStep: 0, spDir: 0,
    cost: spellCost(info, w.P), phase: PHASE.wait, frame: 0, animFrames: cls.sprite ? spriteFrames(cls.sprite).length : 0,
    cancelled: false, totalDamage: 0, inserted: false, men: [], data: {},
  };
  if (cls.aim === 'man') {
    sp.target = aim.man;
    const t = w.body.man(aim.man);
    if (t) { const px = manPix(t, w.body); sp.targetX = px.x; sp.targetY = px.y; }
  } else if (cls.aim === 'point') {
    const px = cellPix(aim.x, aim.y);
    sp.targetX = px.x; sp.targetY = px.y;
    const dx = sp.targetX - sp.startX, dy = sp.targetY - sp.startY, L = vecLen(dx, dy);
    sp.dirX = Math.trunc((dx * DIR_SCALE) / L); sp.dirY = Math.trunc((dy * DIR_SCALE) / L);
  }
  m.spells.push(sp);
  cls.init?.(sp, w);
  return sp;
}

/** Деструктор ~cSpell 0x8158ee0 (+ класса до него) 📖 §1.6: статистика cSpellStat (count + 1, damage += totalDamage — и у
 *  несостоявшихся, ошибка SPELLSTAT_PHANTOM), жрец держит этот объект — отпустить, удалить из списка (и из ufoList). */
function destroySpell(w: SpellWorld, sp: ActiveSpell, classes: SpellClasses): void {
  classes[sp.no]?.destroy?.(sp, w);
  addSpellStat(w.s, sp.tribe, sp.no, sp.totalDamage);
  const c = w.body.man(sp.caster);
  if (c) w.body.detach(c, sp.id);
  const m = w.p.magic!;
  m.spells = m.spells.filter(x => x !== sp);
  w.emit({ type: 'spellEnded', ...ev(w, sp), damage: sp.totalDamage, id: sp.id });
}

/** FUN_081590e0 → FUN_08159320: stat[племя][номер] = {count + 1, damage + d} (u32, realm+0x854; в .tsg — 0xbb0 байт с
 *  +4 объекта ❓ раскладка по коду, эталоном не сверена). */
export function addSpellStat(s: GameState, tribe: number, no: number, damage: number): void {
  const b = s.save.game.realm.spellStat;
  if (tribe >= STAT_TRIBES || no >= STAT_SPELLS) return;
  const o = (tribe * STAT_SPELLS + no) * STAT_REC;
  if (o + STAT_REC > b.length) return;
  const rd = (k: number) => (b[k] | (b[k + 1] << 8) | (b[k + 2] << 16) | (b[k + 3] << 24)) >>> 0; // число: байты u32 LE
  const wr = (k: number, v: number) => { for (let i = 0; i < U32; i++) b[k + i] = (v >>> (8 * i)) & 0xff; }; // число: байты u32 LE
  wr(o, rd(o) + 1);
  wr(o + U32, rd(o + U32) + damage);
}

/** Spell_Finish 0x8157ce0 📖 §2.6: цена ≠ 0 — Tribe_SpendMana(племя жреца сейчас, цена, сфера заклинания): отказ — Cancel,
 *  иначе живому жрецу опыт ⌊MANA_TO_EXPERIENCE_PERCENT·цена/100⌋; фаза 1 (и при отмене). */
export function finishSpell(w: SpellWorld, sp: ActiveSpell): void {
  if (sp.cost !== 0) {
    const c = w.body.man(sp.caster);
    const t = c ? w.s.save.game.tribes[c.tribe] : undefined;
    if (!c || !t || !spendMana(t, sp.cost, sp.sphere)) {
      sp.cancelled = true;
      w.emit({ type: 'spellCancelled', ...ev(w, sp), reason: 'mana' });
    } else {
      const xp = alive(c) ? manaXp(sp.cost, w.P) : 0;
      if (alive(c)) addXp(w.s, w.p, c, xp, w.P);
      w.emit({ type: 'spellCast', ...ev(w, sp), cost: sp.cost, xp, id: sp.id });
    }
  }
  sp.phase = PHASE.finished;
}

/** cSpell::Process 0x8158260 📖 §1.3: жрец — призрак → casterIdx := 0; нет жреца — Cancel; отменён — удалить; phase > 1 —
 *  отцепить от жреца; полёт (фаза 2, flightMode 1); start := пиксель жреца; frame + 1; vslot8 класса; true — удалить. */
export function processSpell(w: SpellWorld, sp: ActiveSpell, cls: SpellClass | undefined, classes: SpellClasses): boolean {
  const g = w.body.man(sp.caster);
  if (g && g.doing === DOING_GHOST) sp.caster = 0;
  const c = sp.caster ? g : null;
  if (!c && !sp.cancelled) { sp.cancelled = true; w.emit({ type: 'spellCancelled', ...ev(w, sp), reason: 'caster' }); }
  if (sp.cancelled || !cls || !c) { destroySpell(w, sp, classes); return true; }
  if (sp.phase > PHASE.finished) w.body.detach(c, sp.id);
  if (sp.phase === PHASE.act && sp.flightMode === 1) {
    const D = 50000; // число: полёт — progress / 50000 (cSpell::Process 0x8158260)
    sp.posX = sp.flightFromX + Math.trunc(((sp.targetX - sp.flightFromX) * sp.flightProgress) / D);
    sp.posY = sp.flightFromY + Math.trunc(((sp.targetY - sp.flightFromY) * sp.flightProgress) / D);
    sp.flightSpeed += sp.flightAccel;
    sp.flightProgress += Math.max(sp.flightSpeed, 0);
    sp.flightSteps++;
  }
  const px = manPix(c, w.body);
  sp.startX = px.x; sp.startY = px.y;
  sp.frame++;
  const phased = (x: ActiveSpell, n: number) => w.emit({ type: 'spellPhase', province: w.province, spell: x.no, id: x.id, phase: n }); // этап 21: звук
  if (withPhaseHook(phased, () => cls.tick(sp, w))) { destroySpell(w, sp, classes); return true; }
  return false;
}

/** Шов SpellCaster над реестром классов (SimContext.spells). */
export function spellCaster(ctx: Pick<SimContext, 'params' | 'rng' | 'emit'>, classes: SpellClasses): SpellCaster {
  const W = (s: GameState, province: number, body: SpellBody) => worldOf(s, province, ctx.params, ctx, body);
  return {
    create(s, province, caster, button, aim, manaSphere, body) {
      const w = W(s, province, body);
      const no = spellOfButton(caster.caste, button);
      const cls = no ? classes[no] : undefined;
      if (!w || !cls) return null;
      const sp = createSpell(w, cls, no, caster, aim);
      ctx.emit({ type: 'spellCreated', province, spell: sp.no, caster: sp.caster, tribe: sp.tribe, id: sp.id }); // ctor: SetPhase(0)
      let enough = true;
      if (sp.sphere !== SPHERE_NONE) {
        const t = s.save.game.tribes[caster.tribe];
        const sphere = manaSphere === 'spell' ? sp.sphere : caster.sphere;
        enough = !!t && !((getMana(t, sphere) >>> 0) < (sp.cost >>> 0)); // беззнаково mana < TotalCost
      }
      return { id: sp.id, enough };
    },
    range(s, province, id, body) {
      const w = W(s, province, body);
      const sp = w && find(w, id);
      if (!w || !sp) return 0;
      const info = spellInfo(sp.no)!;
      if (info.rangeKey) return ctx.params[info.rangeKey];
      const c = casterOf(sp, w);
      return c ? body.vision(c) * VISION_RANGE - VISION_RANGE : 0;
    },
    insert(s, province, id) {
      const sp = s.save.game.realm.provinces.items[province]?.magic?.spells.find(x => x.id === id);
      if (!sp) return;
      sp.inserted = true;
      ctx.emit({ type: 'spellStarted', province, spell: sp.no, caster: sp.caster, tribe: sp.tribe, id: sp.id });
    },
    finish(s, province, id, body) {
      const w = W(s, province, body);
      const sp = w && find(w, id);
      if (w && sp) finishSpell(w, sp);
    },
    process(s, province, id, body) {
      const w = W(s, province, body);
      const sp = w && find(w, id);
      if (!w || !sp) return true;
      return processSpell(w, sp, classes[sp.no], classes);
    },
    destroy(s, province, id, body) {
      const w = W(s, province, body);
      const sp = w && find(w, id);
      if (w && sp) destroySpell(w, sp, classes);
    },
    release(s, province, id, body) {
      const w = W(s, province, body);
      const sp = w && find(w, id);
      if (!w || !sp) return;
      if (sp.inserted) { if (!sp.cancelled) { sp.cancelled = true; w.emit({ type: 'spellCancelled', ...ev(w, sp), reason: 'caster' }); } }
      else destroySpell(w, sp, classes);
    },
    aim: (caster, button) => { const no = spellOfButton(caster.caste, button); return no ? aimOf(no) : 0; }, // vslot32 (этап 17)
    ownSpellOn(s, province, m, body) { // prov.vslot44 0x81d3af0 (этап 17): заклинание в ufoList (vslot1 = 1), m в +0x388, заклинатель — племени m
      for (const sp of s.save.game.realm.provinces.items[province]?.magic?.spells ?? []) {
        if (!sp.inserted || !sp.men.includes(m.index)) continue;
        const c = body.man(sp.caster);
        if (c && c.doing !== DOING_GHOST && c.tribe === m.tribe) return true;
      }
      return false;
    },
  };
}

/** Выход из провинции 📖 §1.6: жрецы отпускают свои заклинания (ChangeToRealMode → FUN_080a6cc0: не в ufoList — удалить),
 *  затем ufoList удаляется целиком (cProvince::vslot2 — деструкторы по порядку). Тела нет (нет боя) — просто забыть. */
export function leaveProvinceSpells(s: GameState, province: number, ctx: SimContext, classes: SpellClasses): void {
  const p = s.save.game.realm.provinces.items[province];
  const m = p?.magic;
  if (!m) return;
  const body = ctx.spellBody?.(s, province) ?? null;
  const w = body && worldOf(s, province, ctx.params, ctx, body);
  if (w) for (const sp of [...m.spells.filter(x => !x.inserted), ...m.spells.filter(x => x.inserted)]) destroySpell(w, sp, classes);
  m.spells = [];
}

// ------------------------------------------------------------------ команда cast

/** Исполнить команду cast (приказ игрока/ИИ) 📖 §2.3: провинция, живой жрец племени, знает заклинание (кнопка у касты) —
 *  приказ телу: SelectSpell(кнопка) + CastSelf (тип цели 1) / CastAt (2, 3 — нужен человек) / CastAtPoint (4 — клетка).
 *  Мана проверяется исполнителем приказа (combat/cast.ts castOrder) — как в оригинале, с предупреждением. */
export function castCommand(s: GameState, c: Extract<Command, { type: 'cast' }>, ctx: SimContext): boolean {
  const reject = (why: string) => { ctx.emit({ type: 'unhandled', command: c, reason: `magic: ${why}` }); return true; };
  const province = c.province ?? (s.screen.kind === 'province' ? s.screen.province : -1);
  const p = s.save.game.realm.provinces.items[province];
  if (!p) return reject('no such province');
  const sp = spellInfo(c.spell);
  if (!sp) return reject(`no spell ${c.spell} (1…33)`);
  // Кнопка панели «выбрать заклинание» без заклинателя — выбор, а не приказ; вид — кусок Д ❓
  const caster = c.caster !== undefined ? manByIndex(p, c.caster) : null;
  if (!caster || caster.tribe !== c.tribe || !alive(caster)) return reject('no caster');
  if (!knowsSpell(caster, sp)) return reject(`${sp.name}: the caster does not know this spell`);
  const button = buttonOf(caster.caste, sp.no);
  const body = ctx.spellBody?.(s, province) ?? null;
  if (!body) return reject('no battle (men bodies) in the province');
  const aim = aimOf(sp.no);
  if (aim === AIM.none) { body.order(caster, button, 'self', { man: 0, x: caster.x, y: caster.y }); return true; }
  if (aim === AIM.point) {
    if (c.x === undefined || c.y === undefined) return reject(`${sp.name}: a target cell x, y is needed`);
    body.order(caster, button, 'point', { man: 0, x: c.x, y: c.y });
    return true;
  }
  const t = c.target !== undefined ? manByIndex(p, c.target) : null;
  if (!t) return reject(`${sp.name}: a target man is needed`);
  body.order(caster, button, 'man', { man: t.index, x: t.x, y: t.y });
  return true;
}
