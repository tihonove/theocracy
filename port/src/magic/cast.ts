// Заклинание от приказа до конца: проверка приказа (знает ли, хватает ли маны), концентрация, Spell_Finish (цена и опыт),
// действие класса, отмена — stages/4-balance/out/balance/{spells,mana}.md. Живое состояние — Province.magic (не в .tsg).
// Пометки: ✅ эталон, 📖 код, ❓ предположение.

import type { Command, GameState, Province, SimContext, Params, Man } from '../core/index.ts';
import { getMana, manaXp, spendMana } from './mana.ts';
import { addXp, alive, manByIndex } from './men.ts';
import { PHASE, SPELL_CLASSES, knowsSpell, spellCost, spellInfo, type ActiveSpell, type SpellClass, type SpellWorld } from './spells.ts';

/** Живое состояние провинции у магии: заклинания в работе по порядку создания (список cSpell провинции ❓ порядок). */
export interface ProvinceMagic { spells: ActiveSpell[] }

declare module '../core/save/types.ts' {
  interface Province { magic?: ProvinceMagic }
}

declare module '../core/command.ts' {
  interface EventMap {
    /** Приказ принят: концентрация началась. */
    spellStarted: { province: number; spell: number; caster: number; tribe: number };
    /** Spell_Finish: мана списана, жрецу опыт. */
    spellCast: { province: number; spell: number; caster: number; tribe: number; cost: number; xp: number };
    /** Отмена (vslot10): не хватило маны в конце концентрации, заклинатель погиб. */
    spellCancelled: { province: number; spell: number; caster: number; tribe: number; reason: 'mana' | 'caster' };
    /** Конец действия (фаза 4). */
    spellEnded: { province: number; spell: number; caster: number; tribe: number };
  }
}

export const magicOf = (p: Province): ProvinceMagic => (p.magic ??= { spells: [] });

/** Реестр классов (по умолчанию — SPELL_CLASSES; тесты и лаборатория могут подменить). */
export type SpellClasses = Readonly<Partial<Record<number, SpellClass>>>;

/** cSpell::TotalCost 0x81599a0 и её встроенные копии в cMan (приказ): цена ≤ мана сферы **жреца** (structs.md cSpell +0x39c);
 *  у сферы ≥ 5 — всегда хватает (списания не будет) ❓ (оригинал читает mana[5] за массивом). */
export function canAfford(s: GameState, caster: Man, cost: number): boolean {
  const t = s.save.game.tribes[caster.tribe];
  if (!t) return false;
  return caster.sphere >= t.mana.length || cost <= getMana(t, caster.sphere);
}

/** Spell_Finish 0x8157ce0 📖 mana.md §4: цена ≠ 0 — Tribe_SpendMana(племя заклинателя, цена, сфера заклинания); отказ —
 *  отмена (vslot10), иначе живому жрецу (hp > 0, doing ∉ {2, 10}) Man_AddXP(⌊MANA_TO_EXPERIENCE_PERCENT·цена/100⌋).
 *  Возвращает опыт или null при отмене. */
export function spellFinish(s: GameState, p: Province, sp: ActiveSpell, P: Params): number | null {
  if (sp.cost === 0) return 0;
  const caster = manByIndex(p, sp.caster);
  const t = caster ? s.save.game.tribes[caster.tribe] : undefined;
  if (!caster || !t || !spendMana(t, sp.cost, sp.sphere)) return null;
  if (!alive(caster)) return 0;
  const xp = manaXp(sp.cost, P);
  addXp(s, p, caster, xp, P);
  return xp;
}

/** Исполнить команду cast (приказ игрока/ИИ): провинция, жрец, знание, мана, класс. true — команда магии (исполнена или
 *  отвергнута событием unhandled). */
export function castCommand(s: GameState, c: Extract<Command, { type: 'cast' }>, ctx: SimContext, classes: SpellClasses): boolean {
  const reject = (why: string) => { ctx.emit({ type: 'unhandled', command: c, reason: `магия: ${why}` }); return true; };
  const province = c.province ?? (s.screen.kind === 'province' ? s.screen.province : -1);
  const p = s.save.game.realm.provinces.items[province];
  if (!p) return reject('нет провинции');
  const sp = spellInfo(c.spell);
  if (!sp) return reject(`нет заклинания ${c.spell} (1…33)`);
  // Кнопка панели «выбрать заклинание» (man-extra.ts) шлёт cast без заклинателя — выбор, а не приказ; вид — кусок Д ❓
  const caster = c.caster !== undefined ? manByIndex(p, c.caster) : null;
  if (!caster || caster.tribe !== c.tribe || !alive(caster)) return reject('нет заклинателя');
  if (!knowsSpell(caster, sp)) return reject(`${sp.name} не знает`);
  const cost = spellCost(sp, ctx.params);
  if (!canAfford(s, caster, cost)) return reject('не хватает маны');
  const cls = classes[sp.no];
  if (!cls) return reject(`${sp.name} (${sp.cls}) ещё не реализовано`);
  const m = magicOf(p);
  if (m.spells.some(x => x.caster === caster.index)) return reject('жрец уже колдует'); // cMan +0x1ac currentSpell — одно ❓
  m.spells.push({ no: sp.no, sphere: sp.sphere, tribe: c.tribe, caster: caster.index, target: c.target ?? 0, x: c.x ?? -1, y: c.y ?? -1,
    cost, phase: PHASE.conc, frame: 0, data: {} });
  ctx.emit({ type: 'spellStarted', province, spell: sp.no, caster: caster.index, tribe: c.tribe });
  return true;
}

/** Кадр заклинаний провинции (часть cProvince::Do: cSpell::Process 0x8158260 каждого) 📖 spells.md «Как устроено»:
 *  в концентрации жрец мёртв — отмена (Spell_CheckCasterHurt 0x8157a00; «тяжело ранен» и смерть во время действия ❓ —
 *  дело классов, кусок «33 заклинания»); концентрация идёт
 *  concFrames кадров, в конце Spell_Finish (нет маны — отмена); затем vslot8 класса до true. */
export function spellsFrame(s: GameState, province: number, ctx: SimContext, classes: SpellClasses): void {
  const p = s.save.game.realm.provinces.items[province];
  const m = p?.magic;
  if (!p || !m || !m.spells.length) return;
  const w: SpellWorld = { s, p, province, ctx };
  const keep: ActiveSpell[] = [];
  for (const sp of m.spells) {
    const cls = classes[sp.no];
    const ev = { province, spell: sp.no, caster: sp.caster, tribe: sp.tribe };
    const caster = manByIndex(p, sp.caster);
    if (!cls) continue;
    if (sp.phase === PHASE.conc && (!caster || !alive(caster))) {
      cls.cancel?.(sp, w);
      ctx.emit({ type: 'spellCancelled', ...ev, reason: 'caster' });
      continue;
    }
    if (sp.phase === PHASE.conc) {
      sp.frame++;
      if (sp.frame < cls.concFrames(sp, w)) { keep.push(sp); continue; }
      const xp = spellFinish(s, p, sp, ctx.params);
      if (xp === null) {
        cls.cancel?.(sp, w);
        ctx.emit({ type: 'spellCancelled', ...ev, reason: 'mana' });
        continue;
      }
      ctx.emit({ type: 'spellCast', ...ev, cost: sp.cost, xp });
      sp.phase = PHASE.act;
      sp.frame = 0;
      cls.begin?.(sp, w);
      keep.push(sp);
      continue;
    }
    sp.frame++;
    if (cls.tick(sp, w)) {
      sp.phase = PHASE.end;
      ctx.emit({ type: 'spellEnded', ...ev });
      continue;
    }
    keep.push(sp);
  }
  m.spells = keep;
}
